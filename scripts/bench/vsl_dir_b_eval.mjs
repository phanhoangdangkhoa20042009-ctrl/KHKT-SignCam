#!/usr/bin/env node
/**
 * VSL Direction B Evaluator (50-Sentence Realistic Vietnamese Benchmark)
 * Evaluates the live `vietnameseToSignParser.js` + `vslGrammarEngine.js` pipeline
 * against `tests/fixtures/vsl_sentences_50.json` and `public/models/vsl_robot_motion_library.json`.
 *
 * Usage:
 *   node scripts/bench/vsl_dir_b_eval.mjs
 *   node scripts/bench/vsl_dir_b_eval.mjs --json
 *   node scripts/bench/vsl_dir_b_eval.mjs --engine=parser|reorder|grammar
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  VSL_PHRASE_DICTIONARY,
  parseVietnameseToSignGloss,
  reorderToVslGloss
} from '../../src/conversation/vietnameseToSignParser.js';
import {
  VSLGrammarEngine,
  VSL_LEXICON,
  VSL_STOPWORDS
} from '../../src/conversation/vslGrammarEngine.js';
import {
  SUPPORTED_POSE_KEYS,
  resolvePoseKey
} from '../../src/avatar/poses/poseKeyResolver.js';
import { CORE_CALIBRATED_PROCEDURAL_KEYS } from '../../src/avatar/motion/vslMotionLibrary.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');

const FIXTURE_PATH = path.join(ROOT, 'tests/fixtures/vsl_sentences_50.json');
const MOTION_LIB_PATH = path.join(ROOT, 'public/models/vsl_robot_motion_library.json');

function stripDiacritics(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function properNounToLetterTokens(phrase) {
  const clean = stripDiacritics(phrase).toLowerCase().replace(/[^a-z0-9]/g, '');
  return [...clean].map((ch) => `letter_${ch}`);
}

function isLetterToken(tok) {
  return typeof tok === 'string' && tok.startsWith('letter_');
}

/**
 * Classify emitted `letter_*` tokens into:
 * - intended proper-noun letter tokens (matching expectedProperNouns in order)
 * - unintended non-proper-noun letter tokens
 */
function classifyLetterTokens(tokens, expectedProperNouns = []) {
  const used = new Array(tokens.length).fill(false);
  const matchedProperNouns = [];
  const missedProperNouns = [];

  for (const pn of expectedProperNouns) {
    const seq = properNounToLetterTokens(pn);
    if (seq.length === 0) continue;

    // Find contiguous unused match for the proper noun's letter sequence.
    // Prefer an exact isolated letter_* run match first; fallback to any contiguous match.
    let foundStart = -1;
    let fallbackStart = -1;
    for (let i = 0; i <= tokens.length - seq.length; i++) {
      let ok = true;
      for (let j = 0; j < seq.length; j++) {
        if (used[i + j] || tokens[i + j] !== seq[j]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        const leftBoundary = i === 0 || !isLetterToken(tokens[i - 1]) || used[i - 1];
        const rightBoundary =
          i + seq.length === tokens.length || !isLetterToken(tokens[i + seq.length]);
        if (leftBoundary && rightBoundary) {
          foundStart = i;
          break;
        }
        if (fallbackStart === -1) {
          fallbackStart = i;
        }
      }
    }

    const start = foundStart !== -1 ? foundStart : fallbackStart;
    if (start !== -1) {
      for (let j = 0; j < seq.length; j++) {
        used[start + j] = true;
      }
      matchedProperNouns.push(pn);
    } else {
      missedProperNouns.push(pn);
    }
  }

  let totalLetters = 0;
  let properNounLetters = 0;
  let unintendedLetters = 0;
  for (let i = 0; i < tokens.length; i++) {
    if (!isLetterToken(tokens[i])) continue;
    totalLetters += 1;
    if (used[i]) {
      properNounLetters += 1;
    } else {
      unintendedLetters += 1;
    }
  }

  return {
    totalLetters,
    properNounLetters,
    unintendedLetters,
    matchedProperNouns,
    missedProperNouns
  };
}

function runPipeline(engine, text) {
  if (engine === 'grammar') {
    const tokens = VSLGrammarEngine.parseToVSLSequence(text);
    const nmm = VSLGrammarEngine.getNonManualMarkers(text);
    const nmmTag = nmm.browLower ? 'question' : nmm.headShake ? 'negation' : nmm.smile ? 'affirmation' : 'neutral';
    return { tokens, nmmTag };
  }
  if (engine === 'reorder') {
    const parsed = parseVietnameseToSignGloss(text);
    const tokens = reorderToVslGloss(text);
    return { tokens, nmmTag: parsed.nmmTag };
  }
  const parsed = parseVietnameseToSignGloss(text);
  return { tokens: parsed.tokens, nmmTag: parsed.nmmTag };
}

export function evaluateDirectionB({ engine = 'parser' } = {}) {
  const sentences = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'));
  const motionLib = JSON.parse(fs.readFileSync(MOTION_LIB_PATH, 'utf8'));
  const signs = motionLib.signs || {};
  const totalMotionSigns = Object.keys(signs).length;

  // Build poseKey -> slugs index from motion library
  const poseKeySet = new Set(Object.values(signs).map((s) => s.poseKey));
  const verifiedCanonicalCount = Object.values(signs).filter((s) => s.verifiedCanonical === true).length;

  const perSentence = [];
  let totalTokens = 0;
  let totalLetterTokens = 0;
  let totalProperNounLetterTokens = 0;
  let totalUnintendedLetterTokens = 0;
  let sentencesWithAnyLetter = 0;
  let sentencesWithUnintendedLetter = 0;
  let totalExpectedProperNouns = 0;
  let totalMatchedProperNouns = 0;
  let totalSignTokens = 0;
  let totalUnresolvedSignTokens = 0;

  const uniqueSignTokens = new Set();
  const uniqueMotionSignsDirect = new Set();
  const uniqueMotionSignsActiveVideo3D = new Set();
  const uniqueMotionPoseKeys = new Set();
  const byCategory = {};

  for (const item of sentences) {
    const { tokens, nmmTag } = runPipeline(engine, item.text);
    const letterStats = classifyLetterTokens(tokens, item.expectedProperNouns);
    const signTokens = tokens.filter((t) => !isLetterToken(t));

    totalTokens += tokens.length;
    totalSignTokens += signTokens.length;
    totalLetterTokens += letterStats.totalLetters;
    totalProperNounLetterTokens += letterStats.properNounLetters;
    totalUnintendedLetterTokens += letterStats.unintendedLetters;
    totalExpectedProperNouns += item.expectedProperNouns.length;
    totalMatchedProperNouns += letterStats.matchedProperNouns.length;

    if (letterStats.totalLetters > 0) sentencesWithAnyLetter += 1;
    if (letterStats.unintendedLetters > 0) sentencesWithUnintendedLetter += 1;

    const motionDirectInSentence = [];
    const unresolvedInSentence = [];
    for (const tok of signTokens) {
      uniqueSignTokens.add(tok);
      if (signs[tok]) {
        uniqueMotionSignsDirect.add(tok);
        motionDirectInSentence.push(tok);
        const isCoreBlocked =
          CORE_CALIBRATED_PROCEDURAL_KEYS.has(tok) && signs[tok].verifiedCanonical !== true;
        if (!isCoreBlocked) {
          uniqueMotionSignsActiveVideo3D.add(tok);
        }
      }
      if (poseKeySet.has(tok)) {
        uniqueMotionPoseKeys.add(tok);
      }
      const resolved = resolvePoseKey(tok);
      if (!resolved && !signs[tok]) {
        totalUnresolvedSignTokens += 1;
        unresolvedInSentence.push(tok);
      }
    }

    const cat = byCategory[item.category] || {
      sentences: 0,
      totalTokens: 0,
      letterTokens: 0,
      properNounLetters: 0,
      unintendedLetters: 0,
      sentencesWithAnyLetter: 0,
      sentencesWithUnintendedLetter: 0
    };
    cat.sentences += 1;
    cat.totalTokens += tokens.length;
    cat.letterTokens += letterStats.totalLetters;
    cat.properNounLetters += letterStats.properNounLetters;
    cat.unintendedLetters += letterStats.unintendedLetters;
    if (letterStats.totalLetters > 0) cat.sentencesWithAnyLetter += 1;
    if (letterStats.unintendedLetters > 0) cat.sentencesWithUnintendedLetter += 1;
    byCategory[item.category] = cat;

    perSentence.push({
      id: item.id,
      category: item.category,
      text: item.text,
      expectedProperNouns: item.expectedProperNouns,
      nmmTag,
      totalTokens: tokens.length,
      signTokenCount: signTokens.length,
      letterTokenCount: letterStats.totalLetters,
      properNounLetterCount: letterStats.properNounLetters,
      unintendedLetterCount: letterStats.unintendedLetters,
      letterPct: tokens.length > 0 ? +(100 * letterStats.totalLetters / tokens.length).toFixed(2) : 0,
      unintendedLetterPct: tokens.length > 0 ? +(100 * letterStats.unintendedLetters / tokens.length).toFixed(2) : 0,
      matchedProperNouns: letterStats.matchedProperNouns,
      missedProperNouns: letterStats.missedProperNouns,
      motionDirectCount: motionDirectInSentence.length,
      unresolvedSignTokens: unresolvedInSentence,
      tokens
    });
  }

  const nonProperNounTokenDenom = totalTokens - totalProperNounLetterTokens;
  const pct = (num, den) => (den > 0 ? +(100 * num / den).toFixed(2) : 0);

  // Dictionary vs Motion Library static coverage audit
  const dictTokenSet = new Set(VSL_PHRASE_DICTIONARY.map((e) => e.token));
  const motionSlugs = Object.keys(signs);
  const dictMatchedSlugs = motionSlugs.filter((s) => dictTokenSet.has(s));
  const dictUnreachedSlugs = motionSlugs.filter((s) => !dictTokenSet.has(s));
  const dictTokensWithoutMotionClip = [...dictTokenSet].filter((t) => !signs[t]);

  const summary = {
    engine,
    totalSentences: sentences.length,
    totalTokens,
    totalSignTokens,
    totalLetterTokens,
    letterTokenPct: pct(totalLetterTokens, totalTokens),
    totalProperNounLetterTokens,
    totalUnintendedLetterTokens,
    unintendedLetterOfAllTokensPct: pct(totalUnintendedLetterTokens, totalTokens),
    unintendedLetterOfNonProperNounTokensPct: pct(totalUnintendedLetterTokens, nonProperNounTokenDenom),
    sentencesWithAnyLetter,
    sentencesWithAnyLetterPct: pct(sentencesWithAnyLetter, sentences.length),
    sentencesWithUnintendedLetter,
    sentencesWithUnintendedLetterPct: pct(sentencesWithUnintendedLetter, sentences.length),
    expectedProperNounsCount: totalExpectedProperNouns,
    matchedProperNounsCount: totalMatchedProperNouns,
    properNounRecallPct: pct(totalMatchedProperNouns, totalExpectedProperNouns),
    totalUnresolvedSignTokens,
    uniqueSignTokensEmitted: uniqueSignTokens.size,
    uniqueMotionSignsExercised: uniqueMotionSignsDirect.size,
    totalMotionLibrarySigns: totalMotionSigns,
    motionLibraryCoveragePct: pct(uniqueMotionSignsDirect.size, totalMotionSigns),
    uniqueMotionSignsActiveVideo3D: uniqueMotionSignsActiveVideo3D.size,
    uniqueMotionPoseKeysExercised: uniqueMotionPoseKeys.size,
    staticAudit: {
      dictEntries: VSL_PHRASE_DICTIONARY.length,
      dictUniqueTokens: dictTokenSet.size,
      vslGrammarLexiconEntries: VSL_LEXICON.size,
      vslGrammarStopwords: VSL_STOPWORDS.size,
      supportedPoseKeysCount: SUPPORTED_POSE_KEYS.size,
      motionLibTotalSigns: totalMotionSigns,
      motionLibUniquePoseKeys: poseKeySet.size,
      motionLibVerifiedCanonicalCount: verifiedCanonicalCount,
      motionLibReachedByDictExact: dictMatchedSlugs.length,
      motionLibUnreachedByDictExact: dictUnreachedSlugs.length,
      dictTokensMissingFromMotionLib: dictTokensWithoutMotionClip.length
    }
  };

  const worstOffenders = [...perSentence]
    .sort((a, b) => b.unintendedLetterCount - a.unintendedLetterCount || b.unintendedLetterPct - a.unintendedLetterPct);

  return {
    summary,
    byCategory,
    worstOffenders,
    perSentence
  };
}

function printHumanReport(report, grammarComparison) {
  const s = report.summary;
  console.log('====================================================================');
  console.log(`VSL DIRECTION B BASELINE EVALUATION (${s.engine})`);
  console.log('====================================================================');
  console.log(`Sentences evaluated                      : ${s.totalSentences}`);
  console.log(`Total tokens emitted                     : ${s.totalTokens} (sign=${s.totalSignTokens}, letter_*=${s.totalLetterTokens})`);
  console.log(`% token letter_* (all)                   : ${s.totalLetterTokens}/${s.totalTokens} (${s.letterTokenPct}%)`);
  console.log(`  - Intended proper-noun letter_*        : ${s.totalProperNounLetterTokens}`);
  console.log(`  - Unintended non-proper-noun letter_*  : ${s.totalUnintendedLetterTokens}`);
  console.log(`% non-proper-noun token letter_* (/all)  : ${s.totalUnintendedLetterTokens}/${s.totalTokens} (${s.unintendedLetterOfAllTokensPct}%)`);
  console.log(`% non-proper-noun token letter_* (/nonPN): ${s.totalUnintendedLetterTokens}/${s.totalTokens - s.totalProperNounLetterTokens} (${s.unintendedLetterOfNonProperNounTokensPct}%)`);
  console.log(`Sentences with ANY letter_*              : ${s.sentencesWithAnyLetter}/${s.totalSentences} (${s.sentencesWithAnyLetterPct}%)`);
  console.log(`Sentences with UNINTENDED letter_*       : ${s.sentencesWithUnintendedLetter}/${s.totalSentences} (${s.sentencesWithUnintendedLetterPct}%)`);
  console.log(`Proper noun fingerspell recall           : ${s.matchedProperNounsCount}/${s.expectedProperNounsCount} (${s.properNounRecallPct}%)`);
  console.log(`Unique sign tokens emitted               : ${s.uniqueSignTokensEmitted}`);
  console.log(`Unique motion-lib signs exercised        : ${s.uniqueMotionSignsExercised}/${s.totalMotionLibrarySigns} (${s.motionLibraryCoveragePct}%)`);
  console.log(`  - Active video_3d (not core-blocked)   : ${s.uniqueMotionSignsActiveVideo3D}/${s.totalMotionLibrarySigns}`);
  console.log(`Static dict vs motion-lib reachability   : ${s.staticAudit.motionLibReachedByDictExact}/${s.staticAudit.motionLibTotalSigns} reached, ${s.staticAudit.motionLibUnreachedByDictExact} unreached`);
  console.log('');

  console.log('--- CATEGORY BREAKDOWN ---');
  for (const [cat, st] of Object.entries(report.byCategory)) {
    const lPct = st.totalTokens ? (100 * st.letterTokens / st.totalTokens).toFixed(1) : '0.0';
    const uPct = st.totalTokens ? (100 * st.unintendedLetters / st.totalTokens).toFixed(1) : '0.0';
    console.log(
      `${cat.padEnd(24)} | sent=${st.sentences} | tok=${String(st.totalTokens).padStart(3)} | letter=${String(st.letterTokens).padStart(3)} (${lPct.padStart(5)}%) | unint=${String(st.unintendedLetters).padStart(3)} (${uPct.padStart(5)}%) | sentUnint=${st.sentencesWithUnintendedLetter}/${st.sentences}`
    );
  }
  console.log('');

  console.log('--- TOP 15 WORST OFFENDERS (BY UNINTENDED letter_* COUNT) ---');
  for (const r of report.worstOffenders.slice(0, 15)) {
    console.log(
      `${r.id} [${r.category}] unint=${r.unintendedLetterCount}/${r.totalTokens} (${r.unintendedLetterPct}%) sign=${r.signTokenCount} pn=${r.properNounLetterCount} nmm=${r.nmmTag}`
    );
    console.log(`    Text  : ${r.text}`);
    console.log(`    Tokens: ${r.tokens.join(' ')}`);
  }
  console.log('');

  if (grammarComparison) {
    const g = grammarComparison.summary;
    console.log('--- SECONDARY COMPARISON: VSLGrammarEngine.parseToVSLSequence (ORPHANED) ---');
    console.log(
      `Total tokens=${g.totalTokens} | letter_*=${g.totalLetterTokens} (${g.letterTokenPct}%) | unintended=${g.totalUnintendedLetterTokens} (${g.unintendedLetterOfAllTokensPct}% of all, ${g.unintendedLetterOfNonProperNounTokensPct}% of non-PN) | sentWithUnint=${g.sentencesWithUnintendedLetter}/${g.totalSentences} (${g.sentencesWithUnintendedLetterPct}%) | motionLib=${g.uniqueMotionSignsExercised}/${g.totalMotionLibrarySigns}`
    );
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const args = process.argv.slice(2);
  const jsonMode = args.includes('--json');
  const engineArg = args.find((a) => a.startsWith('--engine='));
  const engine = engineArg ? engineArg.split('=')[1] : 'parser';

  const report = evaluateDirectionB({ engine });
  const grammarComparison = engine === 'parser' ? evaluateDirectionB({ engine: 'grammar' }) : null;

  if (jsonMode) {
    console.log(JSON.stringify({ primary: report, grammarEngineComparison: grammarComparison }, null, 2));
  } else {
    printHumanReport(report, grammarComparison);
  }
}
