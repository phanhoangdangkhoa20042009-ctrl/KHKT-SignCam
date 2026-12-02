const { chromium } = require('playwright');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({
    headless: false, // Heads-up: need real device access
    args: [
      '--use-fake-ui-for-media-stream',
      '--no-sandbox'
    ]
  });
  const context = await browser.newContext({
    permissions: ['camera']
  });
  const page = await context.newPage();

  await page.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded' });

  try {
    const res = await page.evaluate(async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } }
        });
        const v = document.createElement('video');
        v.autoplay = true;
        v.playsInline = true;
        v.srcObject = stream;
        document.body.appendChild(v);
        await v.play();
        await new Promise(r => setTimeout(r, 1500));

        const cvs = document.createElement('canvas');
        cvs.width = v.videoWidth;
        cvs.height = v.videoHeight;
        const ctx = cvs.getContext('2d');
        ctx.drawImage(v, 0, 0);
        stream.getTracks().forEach(t => t.stop());
        return {
          ok: true,
          width: v.videoWidth,
          height: v.videoHeight,
          dataUrl: cvs.toDataURL('image/jpeg', 0.9)
        };
      } catch (err) {
        return { ok: false, error: err.name + ': ' + err.message };
      }
    });

    console.log('Capture result:', res.ok ? `${res.width}x${res.height}` : res.error);
    if (res.ok && res.dataUrl) {
      const base64Data = res.dataUrl.replace(/^data:image\/jpeg;base64,/, '');
      const outPath = 'C:/Users/ADMIN/.gemini/antigravity/brain/2c34e347-febd-4acb-b11e-e834b7a66d80/laptop_webcam_snap.jpg';
      fs.writeFileSync(outPath, Buffer.from(base64Data, 'base64'));
      console.log('Saved laptop webcam snapshot to:', outPath);
    }
  } catch (e) {
    console.error('Test error:', e);
  } finally {
    await browser.close();
  }
})();
