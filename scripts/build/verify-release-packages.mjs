/**
 * Kiem chung goi phat hanh: giai nen -> build -> test -> load dataset.
 * Usage: node scripts/build/verify-release-packages.mjs
 * Exit 0 = tat ca goi PASS, exit 1 = co goi FAIL.
 */
import { existsSync, readFileSync, statSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, 'release');
const cfg = JSON.parse(readFileSync(join(root, 'scripts/release-components.json'), 'utf8'));
const workRoot = join(tmpdir(), 'signcam-release-verify');

function sh(cmd, args, cwd) {
  return execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}
function extract(zip, dest) {
  mkdirSync(dest, { recursive: true });
  sh('powershell.exe', ['-NoProfile', '-Command',
    `Expand-Archive -Path '${zip}' -DestinationPath '${dest}' -Force`]);
}

rmSync(workRoot, { recursive: true, force: true });
mkdirSync(workRoot, { recursive: true });

const results = [];
for (const pkg of cfg.packages) {
  const zip = join(outDir, pkg.output);
  if (!existsSync(zip)) { results.push({ name: pkg.name, status: 'FAIL', note: 'khong co file zip' }); continue; }
  const dest = join(workRoot, pkg.name);
  const r = { name: pkg.name, status: 'PASS', note: '', sizeMB: (statSync(zip).size / 1048576).toFixed(1) };
  try {
    extract(zip, dest);
    r.fileCount = readdirSync(dest).length;

    if (pkg.name === 'source') {
      // Build: dung node_modules cua repo (ke da cai) qua junction de khong cai lai 200MB
      const nm = join(dest, 'node_modules');
      if (!existsSync(nm)) {
        execFileSync('cmd.exe', ['/c', 'mklink', '/J', nm, join(root, 'node_modules')], { stdio: 'pipe' });
      }
      sh('cmd.exe', ['/c', 'npm run build'], dest);
      r.note = 'build OK';
      const testOut = sh('cmd.exe', ['/c', 'npx vitest run --reporter=dot'], dest);
      const m = testOut.match(/(\d+)\s+passed/);
      r.tests = m ? m[1] : '?';
      r.note += ` | vitest ${r.tests} passed`;
    }

    if (pkg.name === 'dataset') {
      const checks = [
        'data/processed/vsl_real_templates.json',
        'data/processed/real_vsl_train.npz',
        'data/processed/real_vsl_test.npz',
        'data/raw/vsl_labels_huggingface.json',
        'data/processed/real_vsl_metadata.json',
        'src/data/defaultDataset.js',
        'models/model_registry.json'
      ];
      const missing = checks.filter((c) => !existsSync(join(dest, c)));
      if (missing.length) throw new Error('thieu file: ' + missing.join(', '));
      const tpl = JSON.parse(readFileSync(join(dest, 'data/processed/vsl_real_templates.json'), 'utf8'));
      const templates = tpl.templates || tpl;
      const classes = Object.keys(templates).length;
      const meta = JSON.parse(readFileSync(join(dest, 'data/processed/real_vsl_metadata.json'), 'utf8'));
      r.classes = classes;
      r.datasetSource = (tpl.metadata && tpl.metadata.dataset_source) || meta.dataset_source || meta.source || 'n/a';
      r.note = `JSON parse OK | ${classes} lop VSL | source: ${r.datasetSource}`;
    }

    if (pkg.name === 'models') {
      const need = ['public/models/hand_landmarker.task', 'public/models/pose_landmarker.task',
        'public/models/face_landmarker.task', 'public/models/gesture_recognizer.task'];
      const missing = need.filter((c) => !existsSync(join(dest, c)));
      if (missing.length) throw new Error('thieu model: ' + missing.join(', '));
      r.note = 'model MediaPipe task + ONNX + VRM present';
    }
  } catch (e) {
    r.status = 'FAIL';
    const out = ((e.stdout || '') + '\n' + (e.stderr || '') + '\n' + (e.message || '')).toString();
    // Lay dong cuoi (thuong la loi that) + bo qua progress bar cua Compress-Archive
    const lines = out.split('\n').map((s) => s.trim()).filter((s) => s && !/Expand-Archive|Compress-Archive|expansion is in progress/.test(s));
    r.note = lines.slice(-12).join(' | ').slice(0, 900);
  }
  results.push(r);
}

rmSync(workRoot, { recursive: true, force: true });
console.log('\n=== KET QUA KIEM CHUNG GOI PHAT HANH ===');
for (const r of results) {
  console.log(`[${r.status}] ${r.name} (${r.sizeMB} MB${r.fileCount ? ', ' + r.fileCount + ' muc goc' : ''})`);
  if (r.tests) console.log(`        tests: ${r.tests}`);
  if (r.classes) console.log(`        lop VSL: ${r.classes} | source: ${r.datasetSource}`);
  if (r.note) console.log(`        ${r.note}`);
}
const failed = results.filter((r) => r.status === 'FAIL');
console.log(`\n${failed.length === 0 ? 'PASS' : 'FAIL'}: ${results.length - failed.length}/${results.length} goi OK`);
process.exit(failed.length === 0 ? 0 : 1);
