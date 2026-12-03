
import { test, expect } from '@playwright/test';

test('LEARN flow: watch → practice → score → progress', async ({ page }) => {
  await page.goto('http://localhost:5173/app');
  // Navigate to LEARN mode
  await page.click('button[data-mode="learn"]');
  await page.waitForTimeout(500);

  // Verify tutor workspace loaded
  await expect(page.locator('#workspaceTutor')).toBeVisible();
  await expect(page.locator('#tutorAvatarCanvas')).toBeVisible();

  // Check curriculum chips exist
  await expect(page.locator('#curriculumChipsList')).toBeVisible();
  const chips = page.locator('#curriculumChipsList button');
  expect(await chips.count()).toBeGreaterThan(0);

  // Click first lesson
  await chips.first().click();
  await page.waitForTimeout(300);

  // Verify lesson loaded
  await expect(page.locator('#tutorPoseBadge')).toBeVisible();
  await expect(page.locator('#quizQuestionTitle')).toBeVisible();

  // Verify score elements exist
  await expect(page.locator('#quizScoreVal')).toBeVisible();
  await expect(page.locator('#quizStreakVal')).toBeVisible();

  // Navigate to practice tab if exists
  // Verify tutor video exists (practice area)
  await expect(page.locator('#tutorVideo')).toBeVisible({ timeout: 10000 });
});
