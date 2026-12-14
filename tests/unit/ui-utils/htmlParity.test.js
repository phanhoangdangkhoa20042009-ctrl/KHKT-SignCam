import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  checkHtmlParity,
  syncSpaHtml,
} from '../../../scripts/build/sync-spa-html.mjs';

const REPO_ROOT = resolve(process.cwd());
const APP_HTML_PATH = join(REPO_ROOT, 'app.html');
const SPA_HTML_PATH = join(REPO_ROOT, 'spa.html');
const SYNC_SCRIPT_PATH = join(REPO_ROOT, 'scripts', 'build', 'sync-spa-html.mjs');

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

describe('Q4 HTML Parity Guard (app.html <-> spa.html)', () => {
  it('verifies app.html and spa.html both exist and are 100% byte-identical (SHA-256 & byte length)', () => {
    expect(existsSync(APP_HTML_PATH), 'app.html must exist at repo root').toBe(true);
    expect(existsSync(SPA_HTML_PATH), 'spa.html must exist at repo root').toBe(true);

    const appBuf = readFileSync(APP_HTML_PATH);
    const spaBuf = readFileSync(SPA_HTML_PATH);

    expect(appBuf.length).toBeGreaterThan(0);
    expect(spaBuf.length).toBe(appBuf.length);
    expect(sha256(spaBuf)).toBe(sha256(appBuf));
    expect(Buffer.compare(appBuf, spaBuf)).toBe(0);
  });

  it('verifies line 1 starts with <!DOCTYPE html> in both app.html and spa.html', () => {
    for (const [label, filePath] of [
      ['app.html', APP_HTML_PATH],
      ['spa.html', SPA_HTML_PATH],
    ]) {
      const buf = readFileSync(filePath);
      const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
      expect(hasBom, `${label} must not start with a UTF-8 BOM`).toBe(false);

      const firstLine = buf.toString('utf8').split(/\r?\n/, 1)[0];
      expect(
        firstLine.startsWith('<!DOCTYPE html>'),
        `${label} line 1 must start with <!DOCTYPE html>, got: ${JSON.stringify(firstLine)}`
      ).toBe(true);
    }
  });

  it('exits 0 when running scripts/build/sync-spa-html.mjs --check', () => {
    expect(existsSync(SYNC_SCRIPT_PATH), 'sync-spa-html.mjs must exist').toBe(true);

    const result = spawnSync(process.execPath, [SYNC_SCRIPT_PATH, '--check'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });

    expect(result.error).toBeUndefined();
    expect(result.status, `stderr: ${result.stderr}\nstdout: ${result.stdout}`).toBe(0);
    expect(result.stdout).toContain('[sync-spa-html] OK:');
  });

  it('detects CRLF-vs-LF drift with explicit diagnostics and syncs verbatim via syncSpaHtml', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'signcam-html-parity-'));
    try {
      const tempApp = join(tempDir, 'app.html');
      const tempSpa = join(tempDir, 'spa.html');
      const lfHtml = '<!DOCTYPE html>\n<html lang="vi">\n<body>OK</body>\n</html>\n';
      const crlfHtml = lfHtml.replace(/\n/g, '\r\n');

      writeFileSync(tempApp, lfHtml, 'utf8');
      writeFileSync(tempSpa, crlfHtml, 'utf8');

      const mismatch = checkHtmlParity({ appPath: tempApp, spaPath: tempSpa });
      expect(mismatch.ok).toBe(false);
      expect(mismatch.exitCode).toBe(1);
      expect(mismatch.eolOnlyDrift).toBe(true);
      expect(mismatch.message).toContain('CRLF-vs-LF');
      expect(mismatch.message).toContain(`sha256=${mismatch.appSha}`);
      expect(mismatch.message).toContain(`sha256=${mismatch.spaSha}`);

      const synced = syncSpaHtml({ appPath: tempApp, spaPath: tempSpa });
      expect(synced.ok).toBe(true);
      expect(synced.exitCode).toBe(0);
      expect(synced.spaSha).toBe(synced.appSha);

      const postCheck = checkHtmlParity({ appPath: tempApp, spaPath: tempSpa });
      expect(postCheck.ok).toBe(true);
      expect(postCheck.exitCode).toBe(0);
      expect(readFileSync(tempSpa, 'utf8').startsWith('<!DOCTYPE html>\n')).toBe(true);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
