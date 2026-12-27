/**
 * 2K+ UI capture for the physical poster (real app states only, no injected fake data).
 * Element-level screenshots (deviceScaleFactor 2.5) so sidebar/header branding never appears.
 * Output: docs/poster/physical/assets/ui/*.png + ui_manifest.json
 */
import { chromium } from 'playwright';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'assets', 'ui');
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://127.0.0.1:5173';
const FORBIDDEN = ['suachuadanhda', 'KhoaPhan', 'Khoa Phan', 'KHKT', 'web.app', 'localhost', 'ADMIN', 'Gemini'];

async function ready(url) {
  try { return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; }
}
async function ensureServer() {
  if (await ready(`${BASE}/app.html`)) return null;
  const proc = spawn(process.execPath, [path.join(REPO, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: REPO, stdio: 'ignore', windowsHide: true });
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (await ready(`${BASE}/app.html`)) return proc;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Vite dev server did not start');
}

const MANIFEST_PATH = path.join(OUT, 'ui_manifest.json');
const manifest = fs.existsSync(MANIFEST_PATH) ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8').replace(/^\uFEFF/, '')) : {};
const ONLY = process.argv[2] ? process.argv[2].split(',') : null;
async function shotElement(page, name, locator, note) {
  if (ONLY && !ONLY.includes(name)) return;
  try { await locator.scrollIntoViewIfNeeded({ timeout: 8000 }); } catch { console.log(`SKIP ${name}: element not found`); return; }
  await page.waitForTimeout(400);
  const text = (await locator.innerText().catch(() => '')) || '';
  const hits = FORBIDDEN.filter((f) => text.toLowerCase().includes(f.toLowerCase()));
  const file = path.join(OUT, `${name}.png`);
  await locator.screenshot({ path: file, animations: 'allow' });
  const buf = fs.readFileSync(file);
  manifest[name] = { file: `${name}.png`, widthPx: buf.readUInt32BE(16), heightPx: buf.readUInt32BE(20), forbiddenHits: hits, note };
  console.log(`${name}: ${manifest[name].widthPx}x${manifest[name].heightPx} forbidden=${JSON.stringify(hits)}`);
}

const server = await ensureServer();
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: Number(process.env.DSF || 2.5), permissions: [] });
  const page = await ctx.newPage();
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  await page.goto(`${BASE}/app.html`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForSelector('#navHubAvatar', { state: 'visible', timeout: 120000 });
  await page.waitForTimeout(6000);
  // Hide toasts / cookie-like overlays so they never cover content
  await page.addStyleTag({ content: '.toast, .toast-container, [class*="toast"], #permissionOverlay { display:none !important; }' });

  const want = (...names) => !ONLY || names.some((n) => ONLY.includes(n));
  const block = async (names, fn) => { if (!want(...names)) return; try { await fn(); } catch (e) { console.log(`BLOCK FAIL ${names.join(',')}: ${e.message.split('\n')[0]}`); } };

  // 1) Robot Avatar: sentence translation + robot mid-gesture
  await block(['ui_robot_sentence', 'ui_robot_pose_xinchao', 'ui_robot_pose_camon', 'ui_robot_pose_yeuthuong', 'ui_robot_pose_giupdo'], async () => {
  await page.locator('#navHubAvatar').click();
  await page.waitForTimeout(2500);
  await page.locator('#inputAvatarSpeechTranslate').fill('Xin chÃ o báº¡n, cáº£m Æ¡n báº¡n');
  await page.locator('#btnTranslateToAvatar').click();
  await page.waitForTimeout(1600);
  const heroCard = page.locator('.hero-card-header').first().locator('xpath=..');
  await shotElement(page, 'ui_robot_sentence', heroCard, 'Robot 3D dá»‹ch cÃ¢u tiáº¿ng Viá»‡t sang chuá»—i kÃ½ hiá»‡u VSL');

  // 2) Robot pose strip: three different signs (canvas stage only)
  const stage = page.locator('.hero-canvas-stage').first();
  for (const [label, name] of [['Xin chÃ o', 'ui_robot_pose_xinchao'], ['Cáº£m Æ¡n', 'ui_robot_pose_camon'], ['TÃ´i yÃªu báº¡n (ILY)', 'ui_robot_pose_yeuthuong'], ['Cáº§n giÃºp Ä‘á»¡', 'ui_robot_pose_giupdo']]) {
    if (ONLY && !ONLY.includes(name)) continue;
    const btn = page.locator('button', { hasText: label }).last();
    if (await btn.count()) {
      await btn.click();
      await page.waitForTimeout(1300);
      await shotElement(page, name, stage, `Robot 3D thá»±c hiá»‡n kÃ½ hiá»‡u "${label}"`);
    } else {
      console.log(`SKIP ${name}: button "${label}" not found`);
    }
  }
  });

  // 3) Learn VSL lesson: robot demo card (avoid third-party video frame)
  await block(['ui_learn_robot'], async () => {
  await page.locator('#navHubPractice').click();
  await page.waitForTimeout(2500);
  const chip = page.locator('#curriculumChipsList button', { hasText: 'Cáº£m Æ¡n' }).first();
  if (await chip.count()) { await chip.click(); await page.waitForTimeout(1800); }
  const tutorCard = page.locator('#tutorAvatarCanvas').locator('xpath=ancestor::*[contains(@class,"card")][1]');
  await shotElement(page, 'ui_learn_robot', tutorCard, 'BÃ i há»c kÃ½ hiá»‡u: robot lÃ m máº«u tá»«ng bÆ°á»›c');
  });

  // 4) Speech tutor: categories + 3D mouth model
  await block(['ui_speech_categories', 'ui_speech_mouth'], async () => {
  await page.locator('#navHubSpeechTutor').click();
  await page.waitForTimeout(2500);
  await shotElement(page, 'ui_speech_categories', page.locator('.speech-cat-tabs-strip').first(), 'CÃ¡c nhÃ³m bÃ i luyá»‡n phÃ¡t Ã¢m');
  await page.locator('#speechCatTones').click();
  await page.waitForTimeout(1500);
  await page.locator('#btnMouthViewSide35').click();
  await page.waitForTimeout(2200);
  await shotElement(page, 'ui_speech_mouth', page.locator('.speech-dual-station-grid').first(), 'MÃ´ hÃ¬nh miá»‡ng 3D hÆ°á»›ng dáº«n phÃ¡t Ã¢m');
  });

  // 5) Blind guidance radar (night + day)
  await block(['ui_blind_radar_night', 'ui_blind_panel'], async () => {
  await page.locator('#navHubBlind').click();
  await page.waitForTimeout(2500);
  await page.locator('#btnBlindViewRadar').click();
  await page.waitForTimeout(1500);
  await page.locator('#btnBlindNightMode').click();
  await page.waitForTimeout(1800);
  await shotElement(page, 'ui_blind_radar_night', page.locator('#blindRadarStageContainer'), 'Ra-Ä‘a 180Â° cháº¿ Ä‘á»™ Ä‘Ãªm');
  const blindPanel = page.locator('#btnBlindViewRadar').locator('xpath=ancestor::*[contains(@class,"card")][1]');
  await shotElement(page, 'ui_blind_panel', blindPanel, 'Báº£ng Ä‘iá»u khiá»ƒn dáº«n Ä‘Æ°á»ng khiáº¿m thá»‹');
  });

  // 6) Hearing assist DSP panel
  await block(['ui_hearing_dsp'], async () => {
  await page.locator('#navHubHearing').click();
  await page.waitForTimeout(2500);
  await shotElement(page, 'ui_hearing_dsp', page.locator('#workspaceHearing'), 'Trá»£ thÃ­nh: khuáº¿ch Ä‘áº¡i vÃ  lá»c á»“n');
  });
} finally {
  await browser.close();
  if (server) spawnSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
}
fs.writeFileSync(path.join(OUT, 'ui_manifest.json'), JSON.stringify(manifest, null, 2));
const bad = Object.entries(manifest).filter(([, v]) => v.forbiddenHits.length);
console.log(bad.length ? `FORBIDDEN TEXT FOUND in: ${bad.map(([k]) => k).join(', ')}` : 'All captures anonymized.');

