import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
const ROUTES = ['/app/dich-pov', '/app/robot-avatar', '/app/quan-sat-doi-dien', '/app/hoc-ky-hieu', '/app/luyen-phat-am', '/app/dan-duong-khiem-thi', '/app/tro-thinh', '/app/cai-dat'];
const BUTTONS = ['btnBlindDayMode', 'btnBlindEnvHome', 'btnBlindEnvPublic', 'btnBlindEnvQuiet', 'btnBlindEnvStreet', 'btnBlindEnvVoice', 'btnBlindNightMode', 'btnBlindSosAlarm', 'btnBlindViewCamera', 'btnBlindViewRadar', 'btnBlindViewSplit', 'btnCancelCustomChip', 'btnCancelEditLink', 'btnClearData', 'btnClearHistory', 'btnCloseCustomChip', 'btnCloseEditLink', 'btnCloseIotModal', 'btnCloseSettings', 'btnCloseSidebarMobile', 'btnCloseStudio', 'btnConnectBle', 'btnConnectEspWs', 'btnEditLessonLink', 'btnEditSpeechLessonLink', 'btnExportData', 'btnFlipCamera', 'btnHeroNextStep', 'btnHeroPlayPause', 'btnHeroPrevStep', 'btnHeroReplay', 'btnInstallApk', 'btnMicAvatarTranslate', 'btnMobileMenuMore', 'btnMobileMenuToggle', 'btnNextBlindLesson', 'btnNextBlindLesson2', 'btnOpenSettings', 'btnPlayPhonemeAudio', 'btnQuizRestart', 'btnQuizSkip', 'btnRecalibrate', 'btnRecordStudio', 'btnResetDefaultDataset', 'btnResumeCamera', 'btnRunIotDiag', 'btnSaveCustomChip', 'btnSaveEditLink', 'btnSettingConnectBle', 'btnSettingConnectEsp', 'btnSettingHandLeft', 'btnSettingHandRight', 'btnSettingLangEn', 'btnSettingLangVi', 'btnSettingOpenIotDiag', 'btnSettingThemeBright', 'btnSettingThemeDark', 'btnSettingToggleCamera', 'btnSpeakCurrent', 'btnSpeakEnvironment', 'btnSpeakLesson', 'btnSpeakLesson2', 'btnStartFindObject', 'btnStartStudioRecord', 'btnStopFindObject', 'btnTestHaptic', 'btnThemeToggle', 'btnToggleAudio', 'btnToggleCamera', 'btnToggleHighContrast', 'btnToggleLang', 'btnToggleLeftHanded', 'btnToggleSim', 'btnToggleSpeechPractice', 'btnToggleTranslating', 'btnTranslateToAvatar', 'btnTriggerHapticPulse', 'btnTutorNextStep', 'btnTutorPlayPause', 'btnTutorPrevStep', 'btnTutorReplay'];
const DANGEROUS = new Set(['btnClearData', 'btnResetDefaultDataset', 'btnInstallApk', 'btnConnectBle', 'btnSettingConnectBle', 'btnConnectEspWs', 'btnSettingConnectEsp', 'btnBlindSosAlarm']);
test('E5 - audit 81 nut app.html', async ({ page }) => {
  test.setTimeout(600000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  const rows: string[] = [];
  fs.mkdirSync('test-results', { recursive: true });
  fs.writeFileSync('test-results/e5-buttons.csv', 'route,button,visible,outcome,changed,after\n', 'utf8');
  for (const route of ROUTES) {
    await page.goto(route);
    await page.waitForTimeout(1500);
    for (const id of BUTTONS) {
      const loc = page.locator('#' + id);
      if ((await loc.count()) === 0) continue;
      if (DANGEROUS.has(id)) { rows.push([route, id, 'SKIPPED_DANGEROUS', '', ''].join(',')); continue; }
      const visible = await loc.first().isVisible().catch(() => false);
      const before = await page.evaluate(() => (document.querySelector('#appToastText')?.textContent || '') + '|' + document.querySelectorAll('.modal.active').length);
      let outcome = 'CLICKED_JS';
      try { await loc.first().evaluate((el) => (el as HTMLElement).click()); } catch (e) { outcome = 'CLICK_FAIL:' + String(e).split('\n')[0]; }
      await page.waitForTimeout(300);
      const after = await page.evaluate(() => (document.querySelector('#appToastText')?.textContent || '') + '|' + document.querySelectorAll('.modal.active').length);
      const changed = before !== after ? 'CHANGED' : 'SILENT';
      const line = [route, id, visible ? 'VISIBLE' : 'HIDDEN', outcome, changed, String(after).replace(/,/g, ';')].join(',');
      rows.push(line);
      fs.appendFileSync('test-results/e5-buttons.csv', line + '\n', 'utf8');
      console.log('E5 ' + route + ' ' + id + ' ' + (visible ? 'VISIBLE' : 'HIDDEN') + ' ' + outcome + ' ' + changed);
      await page.keyboard.press('Escape');
    }
  }
  fs.mkdirSync('test-results', { recursive: true });
  fs.writeFileSync('test-results/e5-buttons.csv', 'route,button,visible,outcome,changed,after\n' + rows.join('\n'), 'utf8');
  console.log('E5_ROWS=' + rows.length + ' E5_ERRORS=' + errors.length);
  console.log('E5_ERRORS_LIST=' + JSON.stringify(errors.slice(0, 20)));
  expect(rows.length).toBeGreaterThan(0);
});
test('E5 - audit 5 nut landing index.html', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/');
  await page.waitForTimeout(1500);
  for (const id of ['btnFontSm', 'btnFontMd', 'btnFontLg', 'btnToggleContrast', 'btnToggleHaptic']) {
    const loc = page.locator('#' + id);
    console.log('E5_LANDING ' + id + ' count=' + (await loc.count()));
    if ((await loc.count()) > 0) { await loc.first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(300); }
  }
});
