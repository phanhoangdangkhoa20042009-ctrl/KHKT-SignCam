import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
const CHECKS = [
  { route: '/app/dan-duong-khiem-thi', id: 'btnBlindDayMode' },
  { route: '/app/dan-duong-khiem-thi', id: 'btnBlindNightMode' },
  { route: '/app/dan-duong-khiem-thi', id: 'btnSpeakEnvironment' },
  { route: '/app/dan-duong-khiem-thi', id: 'btnSpeakLesson2' },
  { route: '/app/dan-duong-khiem-thi', id: 'btnStartFindObject' },
  { route: '/app/dan-duong-khiem-thi', id: 'btnStopFindObject' },
  { route: '/app/robot-avatar', id: 'btnHeroNextStep' },
  { route: '/app/robot-avatar', id: 'btnHeroPlayPause' },
  { route: '/app/robot-avatar', id: 'btnHeroPrevStep' },
  { route: '/app/robot-avatar', id: 'btnHeroReplay' },
  { route: '/app/robot-avatar', id: 'btnMicAvatarTranslate' },
  { route: '/app/robot-avatar', id: 'btnTranslateToAvatar' },
  { route: '/app/hoc-ky-hieu', id: 'btnEditLessonLink' },
  { route: '/app/hoc-ky-hieu', id: 'btnTutorNextStep' },
  { route: '/app/hoc-ky-hieu', id: 'btnTutorPlayPause' },
  { route: '/app/hoc-ky-hieu', id: 'btnTutorPrevStep' },
  { route: '/app/hoc-ky-hieu', id: 'btnTutorReplay' },
  { route: '/app/luyen-phat-am', id: 'btnEditSpeechLessonLink' },
  { route: '/app/luyen-phat-am', id: 'btnPlayPhonemeAudio' },
  { route: '/app/cai-dat', id: 'btnOpenSettings' },
  { route: '/app/cai-dat', id: 'btnRecordStudio' },
  { route: '/app/cai-dat', id: 'btnSettingOpenIotDiag' },
  { route: '/app/dich-pov', id: 'btnClearHistory' },
  { route: '/app/dich-pov', id: 'btnFlipCamera' },
  { route: '/app/dich-pov', id: 'btnToggleAudio' },
];
const getIndicator = (id) => {
  const app = (window as any).app;
  const t = (s) => document.querySelector(s)?.textContent || '';
  const cl = (s) => document.querySelector(s)?.className || '';
  if (id === 'btnBlindDayMode' || id === 'btnBlindNightMode') return String(app?.mobilityAssistant?.mode || app?.mobilityAssistant?.currentMode || t('#blindModeLabel'));
  if (id === 'btnClearHistory') return String(document.querySelector('#dialogueList')?.children.length || 0);
  if (id === 'btnEditLessonLink' || id === 'btnEditSpeechLessonLink') return cl('#editLinkModal');
  if (id === 'btnFlipCamera') return t('#activeHandLabel') + '|' + String(localStorage.getItem('signcam_camera_flip') || '') + '|' + String(app?.cameraMgr?.isFlipped ?? '');
  if (id.indexOf('btnHero') === 0) return t('#heroAvatarCurrentPose') + '|' + t('#iconHeroPlay') + '|' + t('#textHeroPlay') + '|' + String(app?.heroAvatarRenderer?.isPlaying ?? '') + '|' + String(app?.heroAvatarRenderer?.threeEngine?.animTime ?? '') + '|' + String(app?.heroAvatarRenderer?.currentPoseKey || '');
  if (id === 'btnMicAvatarTranslate') return t('#appToastText');
  if (id === 'btnOpenSettings') return cl('#settingsModal');
  if (id === 'btnPlayPhonemeAudio') return String(document.querySelector('audio')?.paused ?? 'no-audio');
  if (id === 'btnRecordStudio') return cl('#studioModal');
  if (id === 'btnSettingOpenIotDiag') return cl('#iotModal');
  if (id === 'btnSpeakEnvironment') return t('#appToastText') + '|' + String(app?.mobilityAssistant?.safetyStatus || '');
  if (id === 'btnSpeakLesson2') return t('#blindLessonTitle2');
  if (id === 'btnStartFindObject' || id === 'btnStopFindObject') return t('#finderTargetBadge') + '|' + t('#finderLiveBanner');
  if (id === 'btnToggleAudio') return t('#audioIcon');
  if (id === 'btnTranslateToAvatar') return t('#heroAvatarCurrentPose');
  if (id.indexOf('btnTutor') === 0) return String(app?.activeLesson?.id || '') + '|' + t('#iconTutorPlay') + '|' + t('#textTutorPlay') + '|' + String(app?.tutorAvatarRenderer?.isPlaying ?? '') + '|' + String(app?.tutorAvatarRenderer?.threeEngine?.animTime ?? '') + '|' + String(app?.tutorAvatarRenderer?.currentPoseKey || '');
  return t('#appToastText');
};
test('E5 - kiem tra lai 25 nut VISIBLE+SILENT bang chi so rieng', async ({ page }) => {
  test.setTimeout(300000);
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  fs.mkdirSync('test-results', { recursive: true });
  fs.writeFileSync('test-results/e5-visible-silent.csv', 'route,button,before,after,result' + String.fromCharCode(10), 'utf8');
  const rows = [];
  for (const c of CHECKS) {
    await page.goto(c.route);
    await page.waitForTimeout(1500);
    const loc = page.locator('#' + c.id);
    if ((await loc.count()) === 0) continue;
    if (c.id === 'btnTranslateToAvatar') { await page.locator('#inputAvatarSpeechTranslate').fill('Xin chào').catch(() => {}); }
    const before = await page.evaluate(getIndicator, c.id);
    try { await loc.first().evaluate((el) => el.click()); } catch (e) { continue; }
    await page.waitForTimeout(400);
    const after = await page.evaluate(getIndicator, c.id);
    const result = before !== after ? 'CHANGED_SPECIFIC' : 'SILENT_SPECIFIC';
    const line = c.route + ',' + c.id + ',' + String(before).replace(/,/g, ';') + ',' + String(after).replace(/,/g, ';') + ',' + result;
    rows.push(line);
    fs.appendFileSync('test-results/e5-visible-silent.csv', line + String.fromCharCode(10), 'utf8');
    console.log('E5SILENT ' + line);
    await page.keyboard.press('Escape');
  }
  console.log('E5SILENT_ROWS=' + rows.length + ' E5SILENT_ERRORS=' + errors.length);
  expect(rows.length).toBeGreaterThan(0);
});
