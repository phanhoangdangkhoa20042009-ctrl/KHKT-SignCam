
import { test, expect } from '@playwright/test';

test('TTS audio output works across modes', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') pageErrors.push(msg.text()); });
  page.on('pageerror', err => pageErrors.push(err.message));

  await page.goto('http://localhost:5173/app');

  // Click Speak Current button (TTS)
  await page.click('#btnSpeakCurrent');
  await page.waitForTimeout(1000);

  // Navigate to another mode and test TTS there
  await page.click('button[data-mode="speech-tutor"]');
  await page.waitForTimeout(500);

  await page.click('#btnPlayPhonemeAudio');
  await page.waitForTimeout(1000);

  // Verify no critical TTS errors
  const ttsErrors = pageErrors.filter(e => e.includes('speechSynthesis') || e.includes('TTS') || e.includes('utterance'));
  expect(ttsErrors.length).toBe(0, `TTS errors: ${ttsErrors.join(', ')}`);
});
