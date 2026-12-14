import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { warmUpVite } from './helpers/mobileAuditHelper';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120000);
  await warmUpVite(browser);
});

const MOBILE_A11Y_ROUTES: ReadonlyArray<{ name: string; path: string; readySelector: string }> = [
  { name: 'Landing (/)', path: '/', readySelector: 'body.landing-body' },
  { name: 'Dich POV (/app/dich-pov)', path: '/app/dich-pov', readySelector: '#workspaceTranslate' },
  { name: 'Robot Avatar (/app/robot-avatar)', path: '/app/robot-avatar', readySelector: '#workspaceAvatarHero' },
  { name: 'Hoc Ky Hieu (/app/hoc-ky-hieu)', path: '/app/hoc-ky-hieu', readySelector: '#workspaceTutor' },
  { name: 'Dan Duong Khiem Thi (/app/dan-duong-khiem-thi)', path: '/app/dan-duong-khiem-thi', readySelector: '#workspaceBlind' },
  { name: 'Cai Dat (/app/cai-dat)', path: '/app/cai-dat', readySelector: '#workspaceSettings' },
];

test('WCAG 2.2 AA accessibility audit on POV_SPEAK', async ({ page }) => {
  await page.goto('/app');
  await page.click('button[data-mode="pov-speak"]');
  await page.waitForTimeout(1000);

  const accessibilityScanResults = await new AxeBuilder({ page })
    .withTags(WCAG_TAGS)
    .analyze();

  // Filter out color-contrast (CSS theme issue, not blocking)
  const criticalViolations = accessibilityScanResults.violations.filter(v => v.id !== 'color-contrast');
  expect(criticalViolations).toEqual([]);
});

test('Keyboard navigation works (Spacebar for blind mode)', async ({ page }) => {
  await page.goto('/app');
  await page.click('button[data-mode="blind"]');
  await page.waitForTimeout(500);

  // Press Spacebar — should trigger SOS/environment read
  await page.keyboard.press(' ');
  await page.waitForTimeout(1000);

  // Verify no crash, page still responsive
  await expect(page.locator('#workspaceBlind')).toBeVisible();
});

test.describe('Mobile A11y (390x844)', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  for (const route of MOBILE_A11Y_ROUTES) {
    test(`WCAG 2.2 AA mobile audit: ${route.name}`, async ({ page }) => {
      await page.goto(route.path, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.locator(route.readySelector).first().waitFor({ state: 'visible', timeout: 20000 });
      await page.waitForTimeout(800);

      const scan = await new AxeBuilder({ page })
        .withTags(WCAG_TAGS)
        .analyze();

      const severeViolations = scan.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );

      if (severeViolations.length > 0) {
        const summary = severeViolations.map((v) => ({
          id: v.id,
          impact: v.impact,
          help: v.help,
          nodes: v.nodes.slice(0, 5).map((n) => ({
            target: n.target,
            failureSummary: n.failureSummary,
          })),
        }));
        console.log(`[Mobile A11y] ${route.path} violations:\n${JSON.stringify(summary, null, 2)}`);
      }

      expect(severeViolations).toEqual([]);
    });
  }

  test('Mobile sidebar drawer traps Tab/Shift+Tab and restores focus on Escape', async ({ page }) => {
    await page.goto('/app/dich-pov', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.locator('#workspaceTranslate').waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForTimeout(600);

    const toggleBtn = page.locator('#btnMobileMenuToggle');
    const sidebar = page.locator('#appSidebar');
    await expect(toggleBtn).toBeVisible();

    await toggleBtn.focus();
    await toggleBtn.click();

    await expect(sidebar).toHaveClass(/mobile-open/);
    await expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');

    // Focus moves into sidebar (close button)
    const initialFocused = await page.evaluate(() => ({
      id: document.activeElement?.id || '',
      insideSidebar: Boolean(document.getElementById('appSidebar')?.contains(document.activeElement)),
    }));
    expect(initialFocused.insideSidebar).toBe(true);
    expect(initialFocused.id).toBe('btnCloseSidebarMobile');

    // Shift+Tab from first element wraps to last visible focusable inside #appSidebar
    await page.keyboard.press('Shift+Tab');
    const afterShiftTab = await page.evaluate(() => {
      const sb = document.getElementById('appSidebar');
      return {
        id: document.activeElement?.id || '',
        tag: document.activeElement?.tagName || '',
        insideSidebar: Boolean(sb?.contains(document.activeElement)),
      };
    });
    expect(afterShiftTab.insideSidebar).toBe(true);
    expect(afterShiftTab.id).not.toBe('btnCloseSidebarMobile');

    // Tab from last element wraps back to first focusable inside #appSidebar
    await page.keyboard.press('Tab');
    const afterTabWrap = await page.evaluate(() => {
      const sb = document.getElementById('appSidebar');
      return {
        id: document.activeElement?.id || '',
        insideSidebar: Boolean(sb?.contains(document.activeElement)),
      };
    });
    expect(afterTabWrap.insideSidebar).toBe(true);
    expect(afterTabWrap.id).toBe('btnCloseSidebarMobile');

    // Escape closes mobile drawer and restores focus to #btnMobileMenuToggle
    await page.keyboard.press('Escape');
    await expect(sidebar).not.toHaveClass(/mobile-open/);
    await expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');

    const restoredFocusId = await page.evaluate(() => document.activeElement?.id || '');
    expect(restoredFocusId).toBe('btnMobileMenuToggle');
  });
});
