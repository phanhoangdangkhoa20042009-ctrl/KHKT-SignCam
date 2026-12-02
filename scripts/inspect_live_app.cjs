const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    permissions: ['camera', 'microphone']
  });
  const page = await context.newPage();
  
  page.on('console', msg => console.log('[BROWSER LOG]', msg.text()));
  page.on('pageerror', err => console.log('[BROWSER ERR]', err.message));

  console.log('Navigating to http://localhost:5173/app/dich-pov ...');
  await page.goto('http://localhost:5173/app/dich-pov', { waitUntil: 'domcontentloaded', timeout: 10000 });
  await page.waitForTimeout(2000);

  const shotPath = 'C:/Users/ADMIN/.gemini/antigravity/brain/2c34e347-febd-4acb-b11e-e834b7a66d80/live_dich_pov_view.png';
  await page.screenshot({ path: shotPath, fullPage: true });
  console.log('Screenshot saved to', shotPath);

  // Evaluate state
  const state = await page.evaluate(() => {
    const video = document.getElementById('cameraVideo');
    const canvas = document.getElementById('espCanvas');
    const detected = document.getElementById('detectedText');
    const sentence = document.getElementById('sentenceFullText');
    const camMgr = window.app?.cameraMgr;
    return {
      sourceType: camMgr?.sourceType,
      isStreaming: camMgr?.isStreaming,
      videoDisplay: video ? window.getComputedStyle(video).display : null,
      videoWidth: video ? video.videoWidth : null,
      videoHeight: video ? video.videoHeight : null,
      canvasDisplay: canvas ? window.getComputedStyle(canvas).display : null,
      canvasWidth: canvas ? canvas.width : null,
      canvasHeight: canvas ? canvas.height : null,
      detectedText: detected?.textContent,
      sentenceText: sentence?.textContent
    };
  });
  console.log('App DOM State:', JSON.stringify(state, null, 2));

  await browser.close();
})();
