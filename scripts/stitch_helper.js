#!/usr/bin/env node
/**
 * stitch_helper.js
 * CLI helper for integrating 68 Antigravity Design System Skills with Google Stitch (StitchMCP).
 */

import fs from 'fs';
import path from 'path';

const skillsDir = 'C:\\Users\\ADMIN\\.gemini\\config\\skills';

const validStitchFonts = new Set([
  "BE_VIETNAM_PRO","EPILOGUE","INTER","LEXEND","MANROPE","NEWSREADER","NOTO_SERIF",
  "PLUS_JAKARTA_SANS","PUBLIC_SANS","SPACE_GROTESK","SPLINE_SANS","WORK_SANS","DOMINE",
  "LIBRE_CASLON_TEXT","EB_GARAMOND","LITERATA","SOURCE_SERIF_4","MONTSERRAT","METROPHOBIC",
  "SOURCE_SANS_3","NUNITO_SANS","ARIMO","HANKEN_GROTESK","RUBIK","GEIST","DM_SANS",
  "IBM_PLEX_SANS","SORA","ANYBODY","ANTON","ARCHIVO_NARROW","ATKINSON_HYPERLEGIBLE_NEXT",
  "BARLOW_CONDENSED","BEBAS_NEUE","BODONI_MODA","BRICOLAGE_GROTESQUE","CHIVO","CLIMATE_CRISIS",
  "COMFORTAA","COURIER_PRIME","FIRA_SANS","GOOGLE_SANS","GOOGLE_SANS_CODE","GOOGLE_SANS_FLEX",
  "GOOGLE_SANS_MONO","GOOGLE_SANS_TEXT","IBM_PLEX_SERIF","JETBRAINS_MONO","KARLA",
  "LIBRE_FRANKLIN","MERRIWEATHER","NOTO_SANS","OPEN_SANS","OSWALD","OUTFIT","PLAYFAIR_DISPLAY",
  "POIRET_ONE","QUESTRIAL","QUICKSAND","RALEWAY","ROBOTO_FLEX","SPACE_MONO","SYNE","VOLLKORN"
]);

const validRoundness = new Set(["ROUND_FOUR", "ROUND_EIGHT", "ROUND_TWELVE", "ROUND_FULL"]);
const validColorModes = new Set(["LIGHT", "DARK"]);

function parseDesignMd(skillName) {
  const designPath = path.join(skillsDir, skillName, 'DESIGN.md');
  if (!fs.existsSync(designPath)) {
    throw new Error(`Skill ${skillName} not found at ${designPath}`);
  }
  const content = fs.readFileSync(designPath, 'utf8');
  
  // Extract stitch block
  const headlineMatch = content.match(/headlineFont:\s*["']?([^"'\r\n]+)/i);
  const bodyMatch = content.match(/bodyFont:\s*["']?([^"'\r\n]+)/i);
  const labelMatch = content.match(/labelFont:\s*["']?([^"'\r\n]+)/i);
  const colorModeMatch = content.match(/colorMode:\s*["']?([^"'\r\n]+)/i);
  const roundnessMatch = content.match(/roundness:\s*["']?([^"'\r\n]+)/i);
  const customColorMatch = content.match(/customColor:\s*["']?([^"'\r\n]+)/i);
  const nameMatch = content.match(/name:\s*["']?([^"'\r\n]+)/i);

  const headlineFont = headlineMatch ? headlineMatch[1].trim() : 'INTER';
  const bodyFont = bodyMatch ? bodyMatch[1].trim() : 'INTER';
  const labelFont = labelMatch ? labelMatch[1].trim() : 'JETBRAINS_MONO';
  const colorMode = colorModeMatch ? colorModeMatch[1].trim() : 'LIGHT';
  const roundness = roundnessMatch ? roundnessMatch[1].trim() : 'ROUND_EIGHT';
  const customColor = customColorMatch ? customColorMatch[1].trim() : '#000000';
  const displayName = nameMatch ? nameMatch[1].trim() : skillName;

  return {
    skillName,
    displayName,
    content,
    stitch: {
      headlineFont,
      bodyFont,
      labelFont,
      colorMode,
      roundness,
      customColor
    }
  };
}

function listSkills() {
  const folders = fs.readdirSync(skillsDir, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => d.name);

  console.log(`\n================================================================`);
  console.log(`  STITCH MCP COMPATIBLE SKILLS REGISTRY (${folders.length} SKILLS)`);
  console.log(`================================================================\n`);
  console.log(`| Skill Name        | Headline Font       | Color Mode | Roundness     | Primary Color |`);
  console.log(`|-------------------|---------------------|------------|---------------|---------------|`);

  for (const f of folders) {
    try {
      const data = parseDesignMd(f);
      const s = data.stitch;
      const pad = (str, len) => str.padEnd(len).slice(0, len);
      console.log(`| ${pad(f, 17)} | ${pad(s.headlineFont, 19)} | ${pad(s.colorMode, 10)} | ${pad(s.roundness, 13)} | ${pad(s.customColor, 13)} |`);
    } catch (e) {
      // skip
    }
  }
}

function getSkillPayload(skillName, projectId = "PROJECT_ID_PLACEHOLDER") {
  const data = parseDesignMd(skillName);
  const s = data.stitch;
  
  const payload = {
    projectId,
    designSystem: {
      displayName: `${data.displayName} Design System`,
      theme: {
        colorMode: s.colorMode,
        customColor: s.customColor,
        headlineFont: s.headlineFont,
        bodyFont: s.bodyFont,
        labelFont: s.labelFont,
        roundness: s.roundness,
        designMd: data.content
      }
    }
  };

  const base64Content = Buffer.from(data.content, 'utf8').toString('base64');

  console.log(`\n=== STITCH MCP PAYLOAD FOR: ${skillName} ===\n`);
  console.log(`Tool: StitchMCP.create_design_system`);
  console.log(`Arguments:`);
  console.log(JSON.stringify(payload, null, 2));
  console.log(`\nBase64 encoded DESIGN.md for upload_design_md: (length: ${base64Content.length})`);
  console.log(base64Content.slice(0, 80) + '...');
}

function validateAll() {
  const folders = fs.readdirSync(skillsDir, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => d.name);

  let errors = 0;
  for (const f of folders) {
    try {
      const data = parseDesignMd(f);
      const s = data.stitch;

      if (!validStitchFonts.has(s.headlineFont)) {
        console.error(`[FAIL] ${f}: Invalid headlineFont "${s.headlineFont}"`);
        errors++;
      }
      if (!validStitchFonts.has(s.bodyFont)) {
        console.error(`[FAIL] ${f}: Invalid bodyFont "${s.bodyFont}"`);
        errors++;
      }
      if (!validStitchFonts.has(s.labelFont)) {
        console.error(`[FAIL] ${f}: Invalid labelFont "${s.labelFont}"`);
        errors++;
      }
      if (!validRoundness.has(s.roundness)) {
        console.error(`[FAIL] ${f}: Invalid roundness "${s.roundness}"`);
        errors++;
      }
      if (!validColorModes.has(s.colorMode)) {
        console.error(`[FAIL] ${f}: Invalid colorMode "${s.colorMode}"`);
        errors++;
      }
    } catch (e) {
      console.error(`[FAIL] ${f}: ${e.message}`);
      errors++;
    }
  }

  if (errors === 0) {
    console.log(`\n[SUCCESS] ALL ${folders.length} SKILLS ARE 100% VALID AND COMPLIANT WITH STITCH MCP!`);
  } else {
    console.error(`\n[ERROR] Found ${errors} validation errors.`);
    process.exit(1);
  }
}

// Command dispatcher
const args = process.argv.slice(2);
const command = args[0] || 'list';

if (command === 'list') {
  listSkills();
} else if (command === 'get') {
  const skill = args[1];
  if (!skill) {
    console.error('Usage: node stitch_helper.js get <skill_name> [projectId]');
    process.exit(1);
  }
  getSkillPayload(skill, args[2]);
} else if (command === 'validate') {
  validateAll();
} else {
  console.log('Usage: node stitch_helper.js [list | get <skill> | validate]');
}
