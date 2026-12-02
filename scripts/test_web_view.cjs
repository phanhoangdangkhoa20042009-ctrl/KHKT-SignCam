const { chromium } = require('playwright');
const path = require('path');

async function testWeb() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  console.log('[TEST] Navigating to http://localhost:5173/app/dich-pov ...');
  await page.goto('http://localhost:5173/app/dich-pov', { waitUntil: 'domcontentloaded', timeout: 15000 });

  // Wait 3 seconds for camera manager to connect and receive frames
  await page.waitForTimeout(3000);

  const domState = await page.evaluate(() => {
    const video = document.getElementById('cameraVideo');
    const canvas = document.getElementById('espCanvas');
    const overlay = document.getElementById('cameraStandbyOverlay');
    const label = document.getElementById('cameraSourceLabel');
    return {
      videoDisplay: video ? window.getComputedStyle(video).display : null,
      canvasDisplay: canvas ? window.getComputedStyle(canvas).display : null,
      canvasWidth: canvas ? canvas.width : 0,
      canvasHeight: canvas ? canvas.height : 0,
      overlayDisplay: overlay ? window.getComputedStyle(overlay).display : null,
      label: label ? label.textContent : null
    };
  });

  console.log('[DOM STATE]', JSON.stringify(domState, null, 2));

  const outPath = path.resolve('reports/esp32_camera_live_web.png');
  await page.screenshot({ path: outPath, fullPage: false });
  console.log('[SCREENSHOT SAVED]', outPath);

  await browser.close();
}

testWeb().catch(err => {
  console.error('[TEST ERROR]', err);
  process.exit(1);
});
