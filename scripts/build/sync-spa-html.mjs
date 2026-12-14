#!/usr/bin/env node
/**
 * Q4 Safe Parity Sync between canonical `app.html` and mirror `spa.html`.
 *
 * Usage:
 *   node scripts/build/sync-spa-html.mjs --check   # (default) verify 100% byte parity
 *   node scripts/build/sync-spa-html.mjs --write   # copy app.html verbatim -> spa.html
 *
 * Invariants:
 *   - `app.html` is the sole canonical editable SPA source.
 *   - `<!DOCTYPE html>` MUST remain at byte 0 / line 1 in both files (never altered).
 *   - Raw byte copy preserves exact UTF-8 bytes and LF/CRLF line endings.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DEFAULT_APP_HTML = resolve(REPO_ROOT, 'app.html');
export const DEFAULT_SPA_HTML = resolve(REPO_ROOT, 'spa.html');

const DOCTYPE_PREFIX = '<!DOCTYPE html>';

export function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

export function countLineEndings(buffer) {
  let crlf = 0;
  let lfOnly = 0;
  let crOnly = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    const byte = buffer[i];
    if (byte === 0x0d) {
      if (i + 1 < buffer.length && buffer[i + 1] === 0x0a) {
        crlf += 1;
        i += 1;
      } else {
        crOnly += 1;
      }
    } else if (byte === 0x0a) {
      lfOnly += 1;
    }
  }
  return { crlf, lfOnly, crOnly };
}

export function normalizeCrlfToLf(buffer) {
  return Buffer.from(buffer.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
}

export function hasDoctypeOnLine1(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return false;
  }
  const firstLine = buffer.subarray(0, 64).toString('utf8').split(/\r?\n/, 1)[0];
  return firstLine.startsWith(DOCTYPE_PREFIX);
}

function findFirstDiffOffset(bufA, bufB) {
  const minLen = Math.min(bufA.length, bufB.length);
  for (let i = 0; i < minLen; i += 1) {
    if (bufA[i] !== bufB[i]) return i;
  }
  return bufA.length === bufB.length ? -1 : minLen;
}

export function checkHtmlParity({
  appPath = DEFAULT_APP_HTML,
  spaPath = DEFAULT_SPA_HTML,
} = {}) {
  const missing = [];
  if (!existsSync(appPath)) missing.push(appPath);
  if (!existsSync(spaPath)) missing.push(spaPath);
  if (missing.length > 0) {
    return {
      ok: false,
      exitCode: 1,
      message: `[sync-spa-html] ERROR: Missing required HTML file(s): ${missing.join(', ')}`,
    };
  }

  const appBuf = readFileSync(appPath);
  const spaBuf = readFileSync(spaPath);
  const appSha = sha256Hex(appBuf);
  const spaSha = sha256Hex(spaBuf);
  const appEol = countLineEndings(appBuf);
  const spaEol = countLineEndings(spaBuf);

  if (!hasDoctypeOnLine1(appBuf)) {
    return {
      ok: false,
      exitCode: 1,
      appBytes: appBuf.length,
      spaBytes: spaBuf.length,
      appSha,
      spaSha,
      message:
        `[sync-spa-html] ERROR: app.html line 1 does not start with "${DOCTYPE_PREFIX}" (or has a UTF-8 BOM). ` +
        `Keep "${DOCTYPE_PREFIX}" strictly on line 1 to prevent HTML Quirks Mode.`,
    };
  }

  if (!hasDoctypeOnLine1(spaBuf)) {
    return {
      ok: false,
      exitCode: 1,
      appBytes: appBuf.length,
      spaBytes: spaBuf.length,
      appSha,
      spaSha,
      message:
        `[sync-spa-html] ERROR: spa.html line 1 does not start with "${DOCTYPE_PREFIX}" (or has a UTF-8 BOM). ` +
        `Run: node scripts/build/sync-spa-html.mjs --write`,
    };
  }

  if (Buffer.compare(appBuf, spaBuf) === 0) {
    return {
      ok: true,
      exitCode: 0,
      appBytes: appBuf.length,
      spaBytes: spaBuf.length,
      appSha,
      spaSha,
      eolOnlyDrift: false,
      message: `[sync-spa-html] OK: app.html and spa.html are byte-identical (${appBuf.length} bytes, sha256=${appSha}).`,
    };
  }

  const eolOnlyDrift =
    Buffer.compare(normalizeCrlfToLf(appBuf), normalizeCrlfToLf(spaBuf)) === 0;
  const eolDiffers =
    appEol.crlf !== spaEol.crlf ||
    appEol.lfOnly !== spaEol.lfOnly ||
    appEol.crOnly !== spaEol.crOnly;
  const firstDiffByte = findFirstDiffOffset(appBuf, spaBuf);

  const lines = [
    '[sync-spa-html] ERROR: app.html and spa.html are NOT byte-identical!',
    `  app.html: ${appBuf.length} bytes | sha256=${appSha} | EOL(CRLF=${appEol.crlf}, LF=${appEol.lfOnly})`,
    `  spa.html: ${spaBuf.length} bytes | sha256=${spaSha} | EOL(CRLF=${spaEol.crlf}, LF=${spaEol.lfOnly})`,
    `  first differing byte offset: ${firstDiffByte}`,
  ];

  if (eolOnlyDrift) {
    lines.push(
      '  hint: CRLF-vs-LF line-ending drift detected (content is identical after normalizing CRLF to LF).'
    );
  } else if (eolDiffers) {
    lines.push(
      '  hint: Both content AND CRLF-vs-LF line-ending counts differ between app.html and spa.html.'
    );
  } else {
    lines.push(
      '  hint: Content differs (line-ending style matches; check recent edits to app.html or spa.html).'
    );
  }

  lines.push(
    '  fix: Edit app.html as the canonical source, then run: node scripts/build/sync-spa-html.mjs --write (or npm run sync:html)'
  );

  return {
    ok: false,
    exitCode: 1,
    appBytes: appBuf.length,
    spaBytes: spaBuf.length,
    appSha,
    spaSha,
    eolOnlyDrift,
    firstDiffByte,
    message: lines.join('\n'),
  };
}

export function syncSpaHtml({
  appPath = DEFAULT_APP_HTML,
  spaPath = DEFAULT_SPA_HTML,
} = {}) {
  if (!existsSync(appPath)) {
    return {
      ok: false,
      exitCode: 1,
      message: `[sync-spa-html] ERROR: Canonical source not found: ${appPath}`,
    };
  }

  const appBuf = readFileSync(appPath);
  if (!hasDoctypeOnLine1(appBuf)) {
    return {
      ok: false,
      exitCode: 1,
      message:
        `[sync-spa-html] ERROR: Refusing to sync because app.html line 1 does not start with "${DOCTYPE_PREFIX}" (or has a UTF-8 BOM).`,
    };
  }

  // Raw byte-for-byte copy preserves exact UTF-8 bytes, EOL style, and line 1 <!DOCTYPE html>.
  copyFileSync(appPath, spaPath);

  const spaBuf = readFileSync(spaPath);
  const appSha = sha256Hex(appBuf);
  const spaSha = sha256Hex(spaBuf);

  if (Buffer.compare(appBuf, spaBuf) !== 0 || appSha !== spaSha || !hasDoctypeOnLine1(spaBuf)) {
    return {
      ok: false,
      exitCode: 1,
      appBytes: appBuf.length,
      spaBytes: spaBuf.length,
      appSha,
      spaSha,
      message:
        `[sync-spa-html] ERROR: Post-write verification failed!\n` +
        `  app.html: ${appBuf.length} bytes | sha256=${appSha}\n` +
        `  spa.html: ${spaBuf.length} bytes | sha256=${spaSha}`,
    };
  }

  return {
    ok: true,
    exitCode: 0,
    appBytes: appBuf.length,
    spaBytes: spaBuf.length,
    appSha,
    spaSha,
    message: `[sync-spa-html] SYNCED: app.html -> spa.html (${spaBuf.length} bytes, sha256=${spaSha}).`,
  };
}

function runCli(argv) {
  const args = new Set(argv);
  if (args.has('--help') || args.has('-h')) {
    console.log(
      'Usage: node scripts/build/sync-spa-html.mjs [--check | --write]\n' +
        '  --check  Verify app.html and spa.html are 100% byte-identical (default)\n' +
        '  --write  Copy app.html verbatim to spa.html and verify SHA-256 parity'
    );
    return 0;
  }

  const unknown = argv.filter((arg) => arg !== '--check' && arg !== '--write');
  if (unknown.length > 0 || (args.has('--check') && args.has('--write'))) {
    console.error(
      `[sync-spa-html] ERROR: Invalid arguments (${argv.join(' ')}). Use either --check or --write.`
    );
    return 2;
  }

  const result = args.has('--write') ? syncSpaHtml() : checkHtmlParity();
  if (result.ok) {
    console.log(result.message);
  } else {
    console.error(result.message);
  }
  return result.exitCode;
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  resolve(process.argv[1]).toLowerCase() === resolve(fileURLToPath(import.meta.url)).toLowerCase();

if (isDirectExecution) {
  process.exit(runCli(process.argv.slice(2)));
}
