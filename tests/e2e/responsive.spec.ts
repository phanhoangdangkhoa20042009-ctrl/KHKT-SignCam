import { test, expect } from '@playwright/test';
import {
  DESKTOP_DIFF_THRESHOLD,
  PAGES,
  SMOKE_VIEWPORTS,
  VIEWPORTS,
  captureAndCompareDesktopBaseline,
  captureMobileScreenshot,
  ensureAuditDirs,
  formatAuditSummaryLine,
  isReportOnlyMode,
  runDomAudit,
  waitForPageStable,
  warmUpVite,
  writeCellAndFlushReport,
  type AuditCellResult,
  type DesktopVisualDiff,
} from './helpers/mobileAuditHelper';

const REPORT_ONLY = isReportOnlyMode();

test.use({
  browserName: 'chromium',
  permissions: ['camera', 'microphone'],
  deviceScaleFactor: 1,
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
    ],
  },
});

test.beforeAll(async ({ browser }) => {
  ensureAuditDirs();
  await warmUpVite(browser);
});

// ============================================================================
// 1. App Shell Smoke Checks (mobile / tablet / desktop + drawer switch)
// ============================================================================
for (const vp of SMOKE_VIEWPORTS) {
  test.describe(`Smoke shell — ${vp.name} (${vp.width}x${vp.height})`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.isMobile,
      hasTouch: vp.hasTouch,
    });

    test(`Responsive layout — ${vp.name} (${vp.width}x${vp.height})`, async ({ page }) => {
      test.setTimeout(90000);
      await page.goto('/app/dich-pov', { waitUntil: 'domcontentloaded', timeout: 45000 });
      await expect(page.locator('.app-shell')).toBeVisible({ timeout: 20000 });
      await expect(page.locator('#pageTitle')).toBeVisible({ timeout: 20000 });

      const sidebar = page.locator('#appSidebar');
      const mobileNav = page.locator('#mobileBottomNav');
      const hasNavigation = (await sidebar.isVisible()) || (await mobileNav.isVisible());
      expect(hasNavigation).toBe(true);

      const moreBtn = page.locator('#btnMobileMenuMore');
      if (vp.width <= 768 && (await moreBtn.isVisible())) {
        await moreBtn.click();
        await page.waitForTimeout(350);
      }
      await page.locator('#appSidebar button[data-mode="learn"]').click({ force: vp.width <= 768 });
      await expect(page.locator('#workspaceTutor')).toBeVisible({ timeout: 15000 });
    });
  });
}

// ============================================================================
// 2. Full 7 Viewports x 9 Pages Responsive & Mobile Audit Matrix (63 cells)
// ============================================================================
for (const vp of VIEWPORTS) {
  test.describe(`Matrix ${vp.label} (${vp.isMobile ? 'mobile' : 'desktop'})`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.isMobile,
      hasTouch: vp.hasTouch,
    });

    for (const pg of PAGES) {
      test(`audit [${vp.id}] ${pg.slug} (${pg.path})`, async ({ page }) => {
        test.setTimeout(90000);
        ensureAuditDirs();

        const consoleErrors: string[] = [];
        const pageErrors: string[] = [];
        page.on('console', (msg) => {
          if (msg.type() === 'error') {
            consoleErrors.push(msg.text().slice(0, 240));
          }
        });
        page.on('pageerror', (err) => {
          pageErrors.push(String(err).slice(0, 240));
        });

        await page.goto(pg.path, { waitUntil: 'domcontentloaded', timeout: 45000 });
        await waitForPageStable(page, pg.readySelector);

        const metrics = await runDomAudit(page, pg.slug, vp.width);

        let screenshotPath: string | undefined;
        let desktopDiff: DesktopVisualDiff | undefined;
        if (vp.captureBaseline) {
          const desktopResult = await captureAndCompareDesktopBaseline(page, pg.slug);
          screenshotPath = desktopResult.screenshotPath;
          desktopDiff = desktopResult.diff;
        } else if (vp.captureMobileShot) {
          screenshotPath = await captureMobileScreenshot(page, vp.id, pg.slug);
        }

        const cell: AuditCellResult = {
          pageSlug: pg.slug,
          pagePath: pg.path,
          pageLabel: pg.label,
          viewportId: vp.id,
          width: vp.width,
          height: vp.height,
          isMobile: vp.isMobile,
          ...metrics,
          consoleErrors,
          pageErrors,
          screenshotPath,
          desktopDiff,
        };
        writeCellAndFlushReport(cell);
        console.log(formatAuditSummaryLine(cell));

        if (!REPORT_ONLY) {
          expect(
            metrics.overflow.overflowPx,
            `Horizontal overflow ${metrics.overflow.overflowPx}px (iw=${metrics.overflow.innerWidth}, vp=${vp.width}) on ${pg.slug}@${vp.id}`,
          ).toBe(0);
          expect(
            metrics.overflow.zoomedOut,
            `Viewport zoom-out detected (iw=${metrics.overflow.innerWidth} > vp=${vp.width}) on ${pg.slug}@${vp.id}`,
          ).toBe(false);
          expect(
            metrics.overflow.offenders.length,
            `Overflow offenders (${metrics.overflow.offenders.map((o) => `${o.selector}:+${o.overflowBy}px`).join(', ')}) on ${pg.slug}@${vp.id}`,
          ).toBe(0);

          expect(
            metrics.overlap.count,
            `Overlap count (${metrics.overlap.count}, bottomClearance=${metrics.overlap.bottomClearanceCount}) on ${pg.slug}@${vp.id}`,
          ).toBe(0);
          expect(
            metrics.occluded.count,
            `Occluded count (${metrics.occluded.count}) on ${pg.slug}@${vp.id}`,
          ).toBe(0);
          expect(
            pageErrors.length,
            `Uncaught page errors (${pageErrors.join(' | ')}) on ${pg.slug}@${vp.id}`,
          ).toBe(0);

          if (vp.width <= 1024) {
            expect(
              metrics.smallTouch.count,
              `Touch targets <44px (${metrics.smallTouch.count}) on ${pg.slug}@${vp.id}`,
            ).toBe(0);
            if (pg.slug === 'blind') {
              expect(
                metrics.smallTouch.blindPrimaryUnder56.length,
                `Blind primary buttons <56px (${metrics.smallTouch.blindPrimaryUnder56.map((b) => `${b.selector}:${b.height}px`).join(', ')}) on ${pg.slug}@${vp.id}`,
              ).toBe(0);
            }
            expect(
              metrics.smallFont.count,
              `Visible text <12px (${metrics.smallFont.count}) on ${pg.slug}@${vp.id}`,
            ).toBe(0);
            expect(
              metrics.smallFont.bodyBelow14,
              `Body font ${metrics.smallFont.bodyFontSizePx}px < 14px on ${pg.slug}@${vp.id}`,
            ).toBe(false);
            expect(
              metrics.smallFont.subtitlesBelow18.length,
              `Live subtitles <18px (${metrics.smallFont.subtitlesBelow18.map((s) => `${s.selector}:${s.fontSizePx}px`).join(', ')}) on ${pg.slug}@${vp.id}`,
            ).toBe(0);
          }

          if (vp.captureBaseline && desktopDiff) {
            expect(
              desktopDiff.baselineFound,
              `Desktop baseline PNG missing at ${desktopDiff.baselinePath}`,
            ).toBe(true);
            expect(
              desktopDiff.dimensionMismatch,
              `Desktop baseline dimension mismatch on ${pg.slug}@${vp.id}`,
            ).toBe(false);
            expect(
              desktopDiff.diffPixelRatio,
              `Desktop visual diff ${(desktopDiff.diffPixelRatio * 100).toFixed(2)}% > ${(DESKTOP_DIFF_THRESHOLD * 100).toFixed(1)}% on ${pg.slug}@${vp.id}`,
            ).toBeLessThanOrEqual(DESKTOP_DIFF_THRESHOLD);
          }
        }
      });
    }
  });
}
