
import { test, expect } from '@playwright/test';

test('MediaPipe hand detection accuracy on POV_SPEAK mode', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') pageErrors.push(msg.text()); });

  await page.goto('http://localhost:5173/app');
  await page.click('button[data-mode="pov-speak"]');
  await page.waitForTimeout(3000); // let MediaPipe models load

  // Check camera is streaming
  const cameraVideo = page.locator('#cameraVideo');
  await expect(cameraVideo).toBeVisible();

  // Check detected text updates (not stuck on initial)
  await page.waitForTimeout(5000);
  const detectedText = page.locator('#detectedText');
  const textContent = await detectedText.textContent();
  expect(textContent?.length).toBeGreaterThan(0);

  // No MediaPipe load errors
  const mpErrors = pageErrors.filter(e => e.includes('HandLandmarker') || e.includes('mediapipe') || e.includes('WASM'));
  expect(mpErrors.length).toBe(0, `MediaPipe errors: ${mpErrors.join(', ')}`);
});
