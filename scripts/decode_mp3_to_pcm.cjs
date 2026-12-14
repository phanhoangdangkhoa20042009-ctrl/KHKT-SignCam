/**
 * Giải mã âm thanh Google Translate TTS Tiếng Việt sang Raw PCM 16kHz 16-bit Mono
 * Sử dụng Playwright Chromium OfflineAudioContext - chuẩn xác 100%, không cần cài ffmpeg.
 */
const { chromium } = require('@playwright/test');
const fs = require('fs');

async function textToPcm(text, outPath) {
  const url = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=' + encodeURIComponent(text);
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const mp3Buf = await res.arrayBuffer();
  const mp3Base64 = Buffer.from(mp3Buf).toString('base64');

  const browser = await chromium.launch({ headless: true });
  let pcmBase64;
  try {
    const page = await browser.newPage();

    pcmBase64 = await page.evaluate(async (b64) => {
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

      const ctx = new OfflineAudioContext(1, 16000 * 5, 16000);
      const decoded = await ctx.decodeAudioData(bytes.buffer);
      const targetFrames = Math.ceil(decoded.duration * 16000);
      if (!Number.isFinite(targetFrames) || targetFrames <= 0) {
        throw new Error('Decoded audio has zero frames');
      }
      const renderCtx = new OfflineAudioContext(1, targetFrames, 16000);
      const src = renderCtx.createBufferSource();
      src.buffer = decoded;
      src.connect(renderCtx.destination);
      src.start();

      const rendered = await renderCtx.startRendering();
      const float32 = rendered.getChannelData(0);
      const int16 = new Int16Array(float32.length);
      for (let i = 0; i < float32.length; i++) {
        let s = float32[i] * 0.90; // Biên độ chuẩn 0.90 chống clipping bão hòa sóng âm, phát âm trong trẻo
        int16[i] = Math.max(-32768, Math.min(32767, Math.round(s * 32767)));
      }
      const uint8 = new Uint8Array(int16.buffer);
      let out = '';
      for (let i = 0; i < uint8.length; i++) out += String.fromCharCode(uint8[i]);
      return btoa(out);
    }, mp3Base64);
  } finally {
    await browser.close();
  }

  const buffer = Buffer.from(pcmBase64, 'base64');
  if (outPath) {
    fs.writeFileSync(outPath, buffer);
  }
  return buffer;
}

if (process.argv.length >= 3) {
  const text = process.argv[2];
  const out = process.argv[3] || 'scripts/temp_speech.pcm';
  textToPcm(text, out).then(buf => {
    console.log(`OK:${buf.length / 2}`);
  }).catch(e => {
    console.error('ERR:' + e.message);
    process.exit(1);
  });
}

module.exports = { textToPcm };
