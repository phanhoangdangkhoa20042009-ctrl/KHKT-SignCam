const { chromium } = require('@playwright/test');

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  console.log('1. Mo http://localhost:5173/app/dich-pov...');
  await page.goto('http://localhost:5173/app/dich-pov', { waitUntil: 'domcontentloaded' });

  await page.waitForTimeout(2000);

  // Kiem tra nguon camera
  const camInfo = await page.evaluate(() => {
    const canvas = document.getElementById('espCanvas');
    return {
      canvasExists: Boolean(canvas),
      canvasWidth: canvas ? canvas.width : 0,
      canvasHeight: canvas ? canvas.height : 0,
      sourceType: window.app && window.app.cameraMgr ? window.app.cameraMgr.sourceType : null,
      isStreaming: window.app && window.app.cameraMgr ? window.app.cameraMgr._isStreaming : false
    };
  });
  console.log('2. Thong tin Camera tren Web App:', camInfo);

  // Kiem tra thu phat am thanh qua TTS xuong Loa ESP32
  console.log('3. Goi tts.speak("Xin chào bạn")...');
  const speakResult = await page.evaluate(async () => {
    if (!window.app || !window.app.tts) return false;
    return await window.app.tts._streamPcmToEsp32('Xin chào bạn');
  });
  console.log('4. Ket qua stream PCM tu Web xuong ESP32:', speakResult);

  await page.waitForTimeout(2500);

  // Chup anh man hinh Web App
  await page.screenshot({ path: 'scripts/web_app_voice_verified.png' });
  console.log('5. Da luu anh man hinh scripts/web_app_voice_verified.png');

  await browser.close();
}

main().catch(err => {
  console.error('Loi:', err);
  process.exit(1);
});
