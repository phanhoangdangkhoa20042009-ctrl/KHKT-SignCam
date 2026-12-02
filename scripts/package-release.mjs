/**
 * Script dong goi phat hanh SignCam (source / dataset / models).
 *
 * Usage:
 *   node scripts/package-release.mjs --dry-run   # chi in danh sach + dung luong
 *   node scripts/package-release.mjs             # tao zip + MANIFEST + SHA256SUMS
 *
 * Output: release/<package>.zip, release/MANIFEST-v<version>.json, release/SHA256SUMS.txt
 * Khong them dependency: dung Compress-Archive (Windows) + node:crypto.
 */
import {
  readdirSync, statSync, existsSync, mkdirSync, rmSync, cpSync,
  readFileSync, writeFileSync
} from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const cfg = JSON.parse(readFileSync(join(root, 'scripts/release-components.json'), 'utf8'));
const dryRun = process.argv.includes('--dry-run');
const outDir = join(root, 'release');
const stageRoot = join(outDir, '.staging');
const MAX_FILE_MB = 100;

function globToRegex(pattern) {
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '*') {
      if (pattern[i + 1] === '*') {
        // '**' -> bat ky chuoi (ke ca dau '/')
        if (pattern[i + 2] === '/') { re += '(?:.*/)?'; i += 2; }
        else { re += '.*'; i += 1; }
      } else {
        re += '[^/]*';
      }
    } else if ('.+^${}()|[]\\?'.includes(c)) {
      re += '\\' + c;
    } else {
      re += c;
    }
  }
  return new RegExp('^' + re + '$');
}

function walk(dir, out = []) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.isFile()) out.push(p);
  }
  return out;
}

function excludeCheck(rel, excludes) {
  return excludes.some((p) => {
    if (globToRegex(p).test(rel)) return true;
    // Thu muc: loai toan bo file ben trong (vd 'android/app/src/main/assets/public')
    const base = p.split('*')[0].replace(/\/+$/, '');
    if (base && !base.includes('?') && (rel === base || rel.startsWith(base + '/'))) return true;
    return false;
  });
}

function collect(pkg) {
  const includeRes = pkg.includes.map(globToRegex);
  const excludes = pkg.excludes || [];
  const picked = [];
  const dropped = [];

  for (const inc of pkg.includes) {
    const base = join(root, inc);
    if (!existsSync(base)) { dropped.push({ path: inc, reason: 'khong ton tai' }); continue; }
    const st = statSync(base);
    const files = st.isDirectory() ? walk(base) : [base];
    for (const f of files) {
      const rel = relative(root, f).split(sep).join('/');
      const sizeMB = statSync(f).size / (1024 * 1024);
      if (sizeMB > MAX_FILE_MB) { dropped.push({ path: rel, reason: `> ${MAX_FILE_MB}MB (${sizeMB.toFixed(1)}MB)` }); continue; }
      if (excludeCheck(rel, excludes)) continue;
      if (!picked.includes(rel)) picked.push(rel);
    }
  }
  return { files: picked.sort(), dropped };
}

function sha256File(abs) {
  return createHash('sha256').update(readFileSync(abs)).digest('hex').toUpperCase();
}

function zipDir(stageDir, outFile) {
  const ps = `Compress-Archive -Path '${stageDir}\\*' -DestinationPath '${outFile}' -CompressionLevel Optimal -Force`;
  execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { stdio: 'pipe' });
}

mkdirSync(outDir, { recursive: true });
const packages = [];

for (const pkg of cfg.packages) {
  const { files, dropped } = collect(pkg);
  const totalMB = files.reduce((s, f) => s + statSync(join(root, f)).size, 0) / (1024 * 1024);
  console.log(`\n=== ${pkg.name} ===`);
  console.log(`  file: ${files.length} | tong dung luong: ${totalMB.toFixed(1)} MB`);
  if (dropped.length) {
    console.log(`  DA LOAI ${dropped.length} file:`);
    dropped.slice(0, 12).forEach((d) => console.log(`    - ${d.path} (${d.reason})`));
  }
  if (dryRun) { packages.push({ ...pkg, files, totalMB, dropped }); continue; }

  const stageDir = join(stageRoot, pkg.name);
  rmSync(stageDir, { recursive: true, force: true });
  mkdirSync(stageDir, { recursive: true });
  for (const rel of files) {
    const dest = join(stageDir, rel);
    mkdirSync(join(dest, '..'), { recursive: true });
    cpSync(join(root, rel), dest);
  }

  const outFile = join(outDir, pkg.output);
  rmSync(outFile, { force: true });
  zipDir(stageDir, outFile);
  rmSync(stageDir, { recursive: true, force: true });

  const bytes = statSync(outFile).size;
  const sha = sha256File(outFile);
  console.log(`  -> ${pkg.output}  ${(bytes / (1024 * 1024)).toFixed(1)} MB  sha256=${sha.slice(0, 16)}...`);
  packages.push({
    name: pkg.name,
    file: pkg.output,
    description: pkg.description,
    bytes,
    sha256: sha,
    fileCount: files.length,
    sourceBytes: Math.round(totalMB * 1024 * 1024),
    droppedFiles: dropped
  });
}

if (dryRun) {
  console.log('\n[DRY-RUN] khong tao file. Dung len thu muc release/ neu chay khong co --dry-run.');
  process.exit(0);
}

rmSync(stageRoot, { recursive: true, force: true });

const manifest = {
  release: {
    version: cfg.version,
    builtAt: new Date().toISOString(),
    gitCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
    project: 'KHKT SignCam - He thong dich Ngon ngu Ky hieu VSL'
  },
  packages
};
writeFileSync(join(outDir, `MANIFEST-v${cfg.version}.json`), JSON.stringify(manifest, null, 2), 'utf8');

const sums = packages.map((p) => `${p.sha256}  ${p.file}`).join('\n') + '\n';
writeFileSync(join(outDir, 'SHA256SUMS.txt'), sums, 'utf8');

console.log(`\nMANIFEST-v${cfg.version}.json + SHA256SUMS.txt da tao trong release/`);
