const { chromium } = require('@playwright/test');
const fs = require('fs');

async function main() {
  console.log('[TTS] 1. Node.js dang tai file am thanh tieng Viet tu Google Translate...');
  const text = 'Xin chào, tôi là trợ lý SignCam. Loa phần cứng hoạt động rất tốt.';
  const url = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=' + encodeURIComponent(text);

  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
    }
  });

  if (!res.ok) {
    throw new Error('Khong tai duoc audio: ' + res.status + ' ' + res.statusText);
  }

  const mp3ArrayBuffer = await res.arrayBuffer();
  const mp3Base64 = Buffer.from(mp3ArrayBuffer).toString('base64');
  console.log(`[TTS] Da tai xong ${mp3ArrayBuffer.byteLength} bytes MP3. 2. Chromium dang giai ma sang PCM 16kHz...`);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  const pcmBase64 = await page.evaluate(async (b64) => {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const ctx = new OfflineAudioContext(1, 16000 * 5, 16000);
    const decoded = await ctx.decodeAudioData(bytes.buffer);
    const targetFrames = Math.ceil(decoded.duration * 16000);
    const renderCtx = new OfflineAudioContext(1, targetFrames, 16000);
    const src = renderCtx.createBufferSource();
    src.buffer = decoded;
    src.connect(renderCtx.destination);
    src.start();
    const rendered = await renderCtx.startRendering();
    const float32 = rendered.getChannelData(0);
    const int16 = new Int16Array(float32.length);
    for (let i = 0; i < float32.length; i++) {
      let s = float32[i] * 2.2;
      int16[i] = Math.max(-32768, Math.min(32767, Math.round(s * 32767)));
    }
    const uint8 = new Uint8Array(int16.buffer);
    let outBinary = '';
    for (let i = 0; i < uint8.length; i++) {
      outBinary += String.fromCharCode(uint8[i]);
    }
    return btoa(outBinary);
  }, mp3Base64);

  const buffer = Buffer.from(pcmBase64, 'base64');
  fs.writeFileSync('scripts/test_sample.pcm', buffer);
  console.log(`[TTS SUCCESS] Da tao scripts/test_sample.pcm voi ${buffer.length / 2} mau PCM 16kHz (${((buffer.length / 2) / 16000).toFixed(2)} giay)!`);
  await browser.close();
}

main().catch(err => {
  console.error('[TTS ERROR]', err);
  process.exit(1);
});
