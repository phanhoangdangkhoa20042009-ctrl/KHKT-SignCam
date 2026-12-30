import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const ROOT_DIR = path.resolve(process.cwd());

const MONITORED_DIRS = [
  '.github/workflows',
  'scripts',
  '.claude',
  '.cline',
  '.gemini',
  '.agents/workflows',
  'docs',
];

const AGENT_JSON_CONFIGS = [
  '.claude/settings.json',
  '.cline/settings.json',
  '.cline/mcp.json',
  '.gemini/settings.json',
];

function walkFiles(dirPath) {
  if (!fs.existsSync(dirPath)) return [];
  const results = [];
  const stack = [dirPath];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile()) {
        results.push(fullPath);
      }
    }
  }
  return results;
}

function readFirstLine(filePath) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(256);
    const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
    if (bytesRead === 0) return '';
    return buf.subarray(0, bytesRead).toString('utf8').split(/\r?\n/, 1)[0];
  } finally {
    fs.closeSync(fd);
  }
}

describe('Repo Hygiene — Diff Markers, Agent Config JSON & CI Workflow (C-01, H-01, H-12, NEW-H-01)', () => {
  it('has 0 stray `++ b/` diff markers on line 1 across workflows, scripts, agent configs, and docs', () => {
    const offenders = [];

    for (const relDir of MONITORED_DIRS) {
      const absDir = path.join(ROOT_DIR, relDir);
      for (const filePath of walkFiles(absDir)) {
        const firstLine = readFirstLine(filePath);
        if (/^\+\+ b\//.test(firstLine)) {
          const relPath = path.relative(ROOT_DIR, filePath).replace(/\\/g, '/');
          offenders.push(`${relPath}: ${firstLine}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  it('parses all agent JSON config files cleanly with JSON.parse', () => {
    for (const relPath of AGENT_JSON_CONFIGS) {
      const absPath = path.join(ROOT_DIR, relPath);
      expect(fs.existsSync(absPath), `Expected ${relPath} to exist`).toBe(true);
      const raw = fs.readFileSync(absPath, 'utf8');
      expect(raw.startsWith('++ b/'), `${relPath} must not start with diff marker`).toBe(false);
      const parsed = JSON.parse(raw);
      expect(parsed && typeof parsed === 'object' && !Array.isArray(parsed)).toBe(true);
    }
  });

  it('validates .github/workflows/ci.yml hygiene and hardened job configuration', () => {
    const ciPath = path.join(ROOT_DIR, '.github/workflows/ci.yml');
    const content = fs.readFileSync(ciPath, 'utf8');
    const lines = content.split(/\r?\n/);

    // No stray diff headers or bogus Solidity scanner
    expect(lines[0]).toBe('name: CI/CD Pipeline');
    expect(content).not.toContain('++ b/');
    expect(content).not.toContain('trailofbits/slither');

    // Minimal top-level permissions
    expect(content).toMatch(/^permissions:\s*\r?\n\s+contents:\s*read/m);

    // No broken headed E2E / detached dev server anti-pattern
    expect(content).not.toContain('npm run dev &');
    expect(content).not.toContain('--headed');
    expect(content).toContain('npx playwright test responsive a11y routes mode-switching e6-toast-360');

    // Security job has setup-node and does not mask failures with `|| true`
    const securityBlockMatch = content.match(/^  security:\r?\n([\s\S]*?)(?=^  [a-zA-Z0-9_-]+:|(?![\s\S]))/m);
    expect(securityBlockMatch).not.toBeNull();
    const securityBlock = securityBlockMatch[1];
    expect(securityBlock).toContain('actions/setup-node@v4');
    expect(securityBlock).toContain('npm audit --audit-level=high');
    expect(securityBlock).not.toContain('|| true');

    // Python pytest job is present
    expect(content).toMatch(/^  pytest:/m);
    expect(content).toContain('pytest src/khkt_signcam/ tests/test_gemini_token_proxy.py');

    // Deploy job preserves Firebase projectId
    expect(content).toMatch(/^  deploy:/m);
    expect(content).toContain('projectId: suachuadanhda-bnh');
  });
});
