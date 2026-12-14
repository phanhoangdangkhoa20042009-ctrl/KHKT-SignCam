import type { Browser, Page } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

export interface ViewportDef {
  id: string;
  label: string;
  width: number;
  height: number;
  isMobile: boolean;
  hasTouch: boolean;
  captureBaseline?: boolean;
  captureMobileShot?: boolean;
}

export interface PageDef {
  slug: string;
  path: string;
  label: string;
  readySelector: string;
}

export interface SmokeViewportDef {
  name: string;
  width: number;
  height: number;
  isMobile: boolean;
  hasTouch: boolean;
}

export interface OverflowOffender {
  selector: string;
  left: number;
  right: number;
  width: number;
  overflowBy: number;
}

export interface OverlapDefect {
  selectorA: string;
  selectorB: string;
  areaPx2: number;
  rectA: { x: number; y: number; w: number; h: number };
  rectB: { x: number; y: number; w: number; h: number };
  posA: string;
  posB: string;
  kind?: 'flow-vs-flow' | 'fixed-vs-fixed' | 'floating-vs-flow' | 'bottom-clearance';
}

export interface OccludedDefect {
  target: string;
  targetRect: { x: number; y: number; w: number; h: number };
  covering: string;
  coveringZIndex: string;
  coveringPosition: string;
  point: { x: number; y: number };
  reason?: 'elementFromPoint' | 'toast-overlay' | 'bottom-clearance';
}

export interface SmallTouchDefect {
  selector: string;
  width: number;
  height: number;
  text: string;
}

export interface AdjacentGapDefect {
  selectorA: string;
  selectorB: string;
  gapPx: number;
  axis: 'horizontal' | 'vertical';
}

export interface SmallFontDefect {
  selector: string;
  fontSizePx: number;
  text: string;
}

export interface SubtitleNote {
  selector: string;
  fontSizePx: number;
  text: string;
}

export interface VisualMaskRect {
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DesktopVisualDiff {
  baselinePath: string;
  currentPath: string;
  baselineFound: boolean;
  dimensionMismatch: boolean;
  width: number;
  height: number;
  totalPixels: number;
  diffPixels: number;
  diffPixelRatio: number;
  rawDiffPixels?: number;
  rawDiffPixelRatio?: number;
  maskedRegions?: VisualMaskRect[];
  channelThreshold: number;
}

export interface DomAuditMetrics {
  overflow: {
    hasOverflow: boolean;
    viewportWidth: number;
    scrollWidth: number;
    innerWidth: number;
    zoomedOut: boolean;
    overflowPx: number;
    bodyScrollWidth: number;
    offenders: OverflowOffender[];
  };
  overlap: {
    count: number;
    items: OverlapDefect[];
    bottomClearanceCount: number;
    overlayIntendedElements: string[];
  };
  occluded: {
    count: number;
    items: OccludedDefect[];
  };
  smallTouch: {
    applicable: boolean;
    count: number;
    items: SmallTouchDefect[];
    blindPrimaryUnder56: SmallTouchDefect[];
    tightSpacingCount: number;
    tightSpacingSamples: AdjacentGapDefect[];
  };
  smallFont: {
    count: number;
    items: SmallFontDefect[];
    bodyFontSizePx: number;
    bodyBelow14: boolean;
    subtitlesBelow18: SubtitleNote[];
  };
}

export interface AuditCellResult extends DomAuditMetrics {
  pageSlug: string;
  pagePath: string;
  pageLabel: string;
  viewportId: string;
  width: number;
  height: number;
  isMobile: boolean;
  consoleErrors: string[];
  pageErrors: string[];
  screenshotPath?: string;
  desktopDiff?: DesktopVisualDiff;
}

export const ARTIFACT_ROOT = path.resolve(process.cwd(), 'tests/e2e/artifacts');
export const CELLS_DIR = path.join(ARTIFACT_ROOT, 'mobile-audit-cells');
export const REPORT_JSON_PATH = path.join(ARTIFACT_ROOT, 'mobile-audit-latest.json');
export const DESKTOP_BASELINE_DIR = path.resolve(process.cwd(), 'tests/e2e/baselines/desktop-1280x800');
export const DESKTOP_CURRENT_DIR = path.join(ARTIFACT_ROOT, 'desktop-1280x800-current');
export const MOBILE_SHOTS_DIR = path.join(ARTIFACT_ROOT, 'mobile-latest');

export const DESKTOP_DIFF_THRESHOLD = 0.01;
export const DESKTOP_CHANNEL_TOLERANCE = 16;

export const SMOKE_VIEWPORTS: SmokeViewportDef[] = [
  { name: 'mobile', width: 375, height: 667, isMobile: true, hasTouch: true },
  { name: 'tablet', width: 768, height: 1024, isMobile: true, hasTouch: true },
  { name: 'desktop', width: 1440, height: 900, isMobile: false, hasTouch: false },
];

export const VIEWPORTS: ViewportDef[] = [
  { id: '360x640', label: '360x640', width: 360, height: 640, isMobile: true, hasTouch: true, captureMobileShot: true },
  { id: '375x667', label: '375x667', width: 375, height: 667, isMobile: true, hasTouch: true },
  { id: '390x844', label: '390x844', width: 390, height: 844, isMobile: true, hasTouch: true },
  { id: '412x915', label: '412x915', width: 412, height: 915, isMobile: true, hasTouch: true },
  { id: '667x375', label: '667x375', width: 667, height: 375, isMobile: true, hasTouch: true, captureMobileShot: true },
  { id: '768x1024', label: '768x1024', width: 768, height: 1024, isMobile: true, hasTouch: true },
  { id: '1280x800', label: '1280x800', width: 1280, height: 800, isMobile: false, hasTouch: false, captureBaseline: true },
];

export const PAGES: PageDef[] = [
  { slug: 'landing', path: '/', label: 'Landing (/)', readySelector: 'body.landing-body' },
  { slug: 'pov-speak', path: '/app/dich-pov', label: 'pov-speak', readySelector: '#workspaceTranslate' },
  { slug: 'pov-avatar', path: '/app/robot-avatar', label: 'pov-avatar', readySelector: '#workspaceAvatarHero' },
  { slug: 'observer', path: '/app/quan-sat-doi-dien', label: 'observer', readySelector: '#workspaceTranslate' },
  { slug: 'learn', path: '/app/hoc-ky-hieu', label: 'learn', readySelector: '#workspaceTutor' },
  { slug: 'speech-tutor', path: '/app/luyen-phat-am', label: 'speech-tutor', readySelector: '#workspaceSpeechTutor' },
  { slug: 'blind', path: '/app/dan-duong-khiem-thi', label: 'blind', readySelector: '#workspaceBlind' },
  { slug: 'hearing', path: '/app/tro-thinh', label: 'hearing', readySelector: '#workspaceHearing' },
  { slug: 'settings', path: '/app/cai-dat', label: 'settings', readySelector: '#workspaceSettings' },
];

export const BLIND_PRIMARY_BUTTON_IDS: readonly string[] = [
  'btnSpeakEnvironment',
  'btnBlindThreeZoneScan',
  'btnBlindGeminiLive',
  'btnBlindEnvVoice',
  'btnBlindSosAlarm',
  'btnStartFindObject',
  'btnBlindLiveTargetSubmit',
  'btnSpeakLesson2',
  'btnBlindEnvStreet',
  'btnBlindEnvHome',
  'btnBlindEnvPublic',
  'btnBlindEnvQuiet',
];

export const LIVE_SUBTITLE_SELECTORS: readonly string[] = [
  '#detectedText',
  '#sentenceFullText',
  '#heroPhraseHintText',
  '#blindVoiceTranscript',
  '#blindGeminiLiveTranscript',
];

export const FIXED_SHELL_SELECTOR = '#mobileBottomNav, #mobileBottomDock, .app-topbar, .tactile-nav';
export const FIXED_BOTTOM_BAR_SELECTOR = '#mobileBottomNav, #mobileBottomDock';

export function isReportOnlyMode(): boolean {
  return process.env.MOBILE_AUDIT_REPORT_ONLY === '1' || process.env.MOBILE_AUDIT_MODE === 'report';
}

export function ensureAuditDirs(): void {
  fs.mkdirSync(ARTIFACT_ROOT, { recursive: true });
  fs.mkdirSync(CELLS_DIR, { recursive: true });
  fs.mkdirSync(DESKTOP_BASELINE_DIR, { recursive: true });
  fs.mkdirSync(DESKTOP_CURRENT_DIR, { recursive: true });
  fs.mkdirSync(path.join(MOBILE_SHOTS_DIR, '360x640'), { recursive: true });
  fs.mkdirSync(path.join(MOBILE_SHOTS_DIR, '667x375'), { recursive: true });
}

let viteWarmedUp = false;

export async function warmUpVite(browser: Browser): Promise<void> {
  if (viteWarmedUp) return;
  viteWarmedUp = true;
  const maxAttempts = 2;
  let lastError: unknown = null;
  const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173';

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, baseURL });
    const page = await ctx.newPage();
    try {
      await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForTimeout(400);
      await page.goto('/app/dich-pov', { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.locator('.app-shell').first().waitFor({ state: 'visible', timeout: 30000 }).catch(() => undefined);
      await page.waitForTimeout(500);
      return;
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        console.warn(`[warmUpVite] attempt ${attempt} failed (${String(err)}), retrying once...`);
      }
    } finally {
      await page.goto('about:blank').catch(() => undefined);
      await ctx.close().catch(() => undefined);
    }
  }

  viteWarmedUp = false;
  throw lastError;
}

export async function waitForPageStable(page: Page, readySelector: string): Promise<void> {
  await page.locator(readySelector).first().waitFor({ state: 'visible', timeout: 20000 });
  await page.evaluate(async () => {
    const fontsReady = document.fonts ? document.fonts.ready.catch(() => undefined) : Promise.resolve();
    await Promise.race([fontsReady, new Promise((r) => setTimeout(r, 2000))]);
  });
  await page.waitForTimeout(1200);
}

export async function runDomAudit(page: Page, pageSlug: string, vpWidth: number): Promise<DomAuditMetrics> {
  return page.evaluate(
    ({ slug, viewportWidth, blindPrimaryIds, liveSubtitleSelectors, fixedShellSel, fixedBottomSel }) => {
      const iw = window.innerWidth;
      const ih = window.innerHeight;
      const de = document.documentElement;
      const blindIdSet = new Set(blindPrimaryIds);

      function buildSelector(el: Element | null): string {
        if (!el) return '(null)';
        const tag = el.tagName.toLowerCase();
        if (el.id) return `${tag}#${el.id}`;
        const cls =
          typeof el.className === 'string'
            ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 3).join('.')
            : '';
        const modeAttr = el.getAttribute('data-mode');
        const roleAttr = el.getAttribute('role');
        let sel = cls ? `${tag}.${cls}` : tag;
        if (modeAttr) sel += `[data-mode="${modeAttr}"]`;
        else if (roleAttr) sel += `[role="${roleAttr}"]`;
        const parent = el.parentElement;
        if (parent && !el.id) {
          const siblings = Array.from(parent.children).filter((c) => c.tagName === el.tagName);
          if (siblings.length > 1) {
            sel += `:nth-of-type(${siblings.indexOf(el) + 1})`;
          }
          if (parent.id) sel = `#${parent.id} > ${sel}`;
        }
        return sel.slice(0, 140);
      }

      function isInsideClosedDetails(el: Element): boolean {
        let cur: Element | null = el;
        while (cur && cur !== document.documentElement) {
          const parent = cur.parentElement;
          if (parent && parent.tagName === 'DETAILS' && !parent.hasAttribute('open')) {
            let firstSummary: Element | null = null;
            for (let i = 0; i < parent.children.length; i++) {
              if (parent.children[i].tagName === 'SUMMARY') {
                firstSummary = parent.children[i];
                break;
              }
            }
            if (cur !== firstSummary) return true;
          }
          cur = parent;
        }
        return false;
      }

      function isInsideClosedModalOrDrawer(el: Element): boolean {
        if (isInsideClosedDetails(el)) return true;
        if (
          el.closest(
            '.modal-overlay:not(.active), .mobile-drawer-overlay:not(.active), .lightbox-modal:not(.active), .app-toast:not(.show), [role="dialog"][aria-hidden="true"], dialog:not([open])',
          )
        ) {
          return true;
        }
        const closedSidebar = el.closest('.app-sidebar:not(.mobile-open)');
        if (closedSidebar) {
          const sr = closedSidebar.getBoundingClientRect();
          if (sr.right <= 1) return true;
        }
        const closedDrawer = el.closest('.mobile-drawer');
        if (closedDrawer) {
          const overlay = closedDrawer.closest('.mobile-drawer-overlay');
          if (overlay && !overlay.classList.contains('active')) return true;
        }
        return false;
      }

      function isVisuallyHiddenSrOnly(el: HTMLElement, cs: CSSStyleDeclaration, r: DOMRect): boolean {
        if (el.classList.contains('sr-only') || el.classList.contains('visually-hidden')) return true;
        if (el.classList.contains('skip-link') && document.activeElement !== el) return true;
        if (r.width <= 2 && r.height <= 2 && (cs.clip === 'rect(0px, 0px, 0px, 0px)' || cs.clipPath === 'inset(50%)')) {
          return true;
        }
        return false;
      }

      function isEffectivelyVisible(el: HTMLElement): boolean {
        if (isInsideClosedModalOrDrawer(el)) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
        if (el.offsetParent === null && cs.position !== 'fixed') return false;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return false;
        if (isVisuallyHiddenSrOnly(el, cs, r)) return false;
        let p: HTMLElement | null = el.parentElement;
        while (p && p !== document.body && p !== document.documentElement) {
          const pcs = getComputedStyle(p);
          if (pcs.display === 'none' || pcs.visibility === 'hidden' || parseFloat(pcs.opacity) === 0) return false;
          p = p.parentElement;
        }
        if (cs.position !== 'fixed') {
          let cur: HTMLElement | null = el.parentElement;
          while (cur && cur !== document.body && cur !== document.documentElement) {
            const ccs = getComputedStyle(cur);
            const ox = ccs.overflowX;
            const oy = ccs.overflowY;
            if (
              ox === 'hidden' ||
              ox === 'clip' ||
              ox === 'auto' ||
              ox === 'scroll' ||
              oy === 'hidden' ||
              oy === 'clip' ||
              oy === 'auto' ||
              oy === 'scroll'
            ) {
              const cr = cur.getBoundingClientRect();
              const ix = Math.min(r.right, cr.right) - Math.max(r.left, cr.left);
              const iy = Math.min(r.bottom, cr.bottom) - Math.max(r.top, cr.top);
              if (ix <= 0 || iy <= 0) return false;
            }
            cur = cur.parentElement;
          }
        }
        return true;
      }

      function isInScrollableX(el: Element): boolean {
        let p: HTMLElement | null = el.parentElement;
        while (p && p !== document.body && p !== document.documentElement) {
          const ox = getComputedStyle(p).overflowX;
          if (ox === 'auto' || ox === 'scroll') return true;
          p = p.parentElement;
        }
        return false;
      }

      function isCenterOutsideScrollContainer(el: Element, cx: number, cy: number): boolean {
        let p: HTMLElement | null = el.parentElement;
        while (p && p !== document.body && p !== document.documentElement) {
          const pcs = getComputedStyle(p);
          if (pcs.overflowX === 'auto' || pcs.overflowX === 'scroll') {
            const pr = p.getBoundingClientRect();
            if (cx < pr.left + 1 || cx > pr.right - 1) return true;
          }
          if (pcs.overflowY === 'auto' || pcs.overflowY === 'scroll') {
            const pr = p.getBoundingClientRect();
            if (cy < pr.top + 1 || cy > pr.bottom - 1) return true;
          }
          p = p.parentElement;
        }
        return false;
      }

      function getFixedShellAncestor(el: Element): HTMLElement | null {
        const anc = el.closest(fixedShellSel);
        if (!anc) return null;
        const pos = getComputedStyle(anc).position;
        if (pos === 'fixed' || pos === 'sticky') return anc as HTMLElement;
        return null;
      }

      function isInsideFixedSubtree(el: Element): boolean {
        let cur: Element | null = el;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          if (getComputedStyle(cur).position === 'fixed') return true;
          cur = cur.parentElement;
        }
        return false;
      }

      function getEffectiveZIndex(el: Element | null): string {
        let cur: Element | null = el;
        while (cur && cur !== document.documentElement) {
          const z = getComputedStyle(cur).zIndex;
          if (z && z !== 'auto') return z;
          cur = cur.parentElement;
        }
        return 'auto';
      }

      // 1. HORIZONTAL OVERFLOW TRUTH (includes Chromium isMobile zoom-out check)
      const scrollWidth = de.scrollWidth;
      const bodyScrollWidth = document.body ? document.body.scrollWidth : scrollWidth;
      const zoomedOut = iw > viewportWidth + 1;
      const overflowPx =
        Math.round(
          Math.max(0, scrollWidth - viewportWidth, scrollWidth - iw, zoomedOut ? iw - viewportWidth : 0) * 10,
        ) / 10;

      const overflowOffenders: OverflowOffender[] = [];
      const seenOffender = new Set<string>();
      document
        .querySelectorAll(
          'body *:not(.ambient-mesh-canvas):not(.ambient-mesh-canvas *):not(.ambient-canvas):not(.ambient-canvas *):not(script):not(style)',
        )
        .forEach((node) => {
          const el = node as HTMLElement;
          if (!isEffectivelyVisible(el)) return;
          if (isInScrollableX(el)) return;
          const r = el.getBoundingClientRect();
          if (r.right > viewportWidth + 2 || r.left < -2) {
            const overRight = Math.max(0, r.right - viewportWidth);
            const overLeft = Math.max(0, -r.left);
            const overflowBy = Math.round(Math.max(overRight, overLeft) * 10) / 10;
            if (overflowBy <= 2) return;
            const sel = buildSelector(el);
            if (seenOffender.has(sel)) return;
            seenOffender.add(sel);
            overflowOffenders.push({
              selector: sel,
              left: Math.round(r.left * 10) / 10,
              right: Math.round(r.right * 10) / 10,
              width: Math.round(r.width * 10) / 10,
              overflowBy,
            });
          }
        });
      overflowOffenders.sort((a, b) => b.overflowBy - a.overflowBy);
      const hasOverflow = overflowPx > 0 || zoomedOut || overflowOffenders.length > 0;

      // 2. INTERACTIVE ELEMENTS COLLECT
      const interactiveSel = 'button, a[href], input, select, textarea, [role="button"], [role="tab"]';
      const overlayIntendedElements: string[] = [];
      document.querySelectorAll('[data-overlay-intended]').forEach((el) => {
        overlayIntendedElements.push(buildSelector(el));
      });

      interface InteractiveEntry {
        el: HTMLElement;
        sel: string;
        rect: DOMRect;
        pos: string;
        text: string;
        shell: HTMLElement | null;
        inFixed: boolean;
      }

      const interactiveList: InteractiveEntry[] = [];
      document.querySelectorAll(interactiveSel).forEach((node) => {
        const el = node as HTMLElement;
        if (!isEffectivelyVisible(el)) return;
        if (el.closest('[data-overlay-intended]')) return;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const rawText = (
          el.innerText ||
          el.getAttribute('aria-label') ||
          el.getAttribute('title') ||
          el.getAttribute('placeholder') ||
          ''
        )
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 40);
        interactiveList.push({
          el,
          sel: buildSelector(el),
          rect: r,
          pos: cs.position,
          text: rawText,
          shell: getFixedShellAncestor(el),
          inFixed: isInsideFixedSubtree(el),
        });
      });

      // 2a. PAIRWISE OVERLAP (> 4 px^2), excluding fixed shell vs normal flow at scrollY=0
      const overlapItems: OverlapDefect[] = [];
      for (let i = 0; i < interactiveList.length; i++) {
        const a = interactiveList[i];
        for (let j = i + 1; j < interactiveList.length; j++) {
          const b = interactiveList[j];
          if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
          const isShellVsFlow = (a.shell && !b.shell && !b.inFixed) || (b.shell && !a.shell && !a.inFixed);
          if (isShellVsFlow) continue;

          const ix = Math.max(0, Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left));
          const iy = Math.max(0, Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top));
          const area = ix * iy;
          if (area > 4) {
            const kind: OverlapDefect['kind'] =
              a.inFixed && b.inFixed
                ? 'fixed-vs-fixed'
                : a.inFixed || b.inFixed
                  ? 'floating-vs-flow'
                  : 'flow-vs-flow';
            overlapItems.push({
              selectorA: a.sel,
              selectorB: b.sel,
              areaPx2: Math.round(area),
              rectA: {
                x: Math.round(a.rect.left),
                y: Math.round(a.rect.top),
                w: Math.round(a.rect.width),
                h: Math.round(a.rect.height),
              },
              rectB: {
                x: Math.round(b.rect.left),
                y: Math.round(b.rect.top),
                w: Math.round(b.rect.width),
                h: Math.round(b.rect.height),
              },
              posA: a.pos,
              posB: b.pos,
              kind,
            });
          }
        }
      }

      // 3. OCCLUDED (elementFromPoint + visible obstructing toasts)
      const scrollEl = document.scrollingElement || de;
      const canScrollFurtherDown = scrollEl.scrollHeight - window.scrollY - ih > 2;

      const visibleToasts: Array<{ el: HTMLElement; rect: DOMRect; sel: string; zIndex: string; pos: string }> = [];
      document.querySelectorAll('.app-toast.show, .toast.show').forEach((node) => {
        const el = node as HTMLElement;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) <= 0.05) return;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return;
        visibleToasts.push({
          el,
          rect: r,
          sel: buildSelector(el),
          zIndex: getEffectiveZIndex(el),
          pos: cs.position,
        });
      });

      const occludedItems: OccludedDefect[] = [];
      const occludedTargets = new Set<string>();

      for (const item of interactiveList) {
        const cx = item.rect.left + item.rect.width / 2;
        const cy = item.rect.top + item.rect.height / 2;
        if (cx < 0 || cx > iw || cy < 0 || cy > ih) continue;
        if (isCenterOutsideScrollContainer(item.el, cx, cy)) continue;

        const blockingToast = visibleToasts.find(
          (t) =>
            t.el !== item.el &&
            !t.el.contains(item.el) &&
            !item.el.contains(t.el) &&
            cx >= t.rect.left &&
            cx <= t.rect.right &&
            cy >= t.rect.top &&
            cy <= t.rect.bottom,
        );
        if (blockingToast) {
          occludedTargets.add(item.sel);
          occludedItems.push({
            target: item.sel,
            targetRect: {
              x: Math.round(item.rect.left),
              y: Math.round(item.rect.top),
              w: Math.round(item.rect.width),
              h: Math.round(item.rect.height),
            },
            covering: blockingToast.sel,
            coveringZIndex: blockingToast.zIndex,
            coveringPosition: blockingToast.pos,
            point: { x: Math.round(cx), y: Math.round(cy) },
            reason: 'toast-overlay',
          });
          continue;
        }

        const px = Math.min(iw - 0.5, Math.max(0.5, cx));
        const py = Math.min(ih - 0.5, Math.max(0.5, cy));
        const hit = document.elementFromPoint(px, py);
        if (hit && hit !== item.el && !item.el.contains(hit)) {
          const hitIsFixedBottomBar = Boolean(hit.closest(fixedBottomSel));
          if (hitIsFixedBottomBar && canScrollFurtherDown && !item.shell && !item.inFixed) {
            continue;
          }
          occludedTargets.add(item.sel);
          occludedItems.push({
            target: item.sel,
            targetRect: {
              x: Math.round(item.rect.left),
              y: Math.round(item.rect.top),
              w: Math.round(item.rect.width),
              h: Math.round(item.rect.height),
            },
            covering: buildSelector(hit),
            coveringZIndex: getEffectiveZIndex(hit),
            coveringPosition: getComputedStyle(hit).position,
            point: { x: Math.round(cx), y: Math.round(cy) },
            reason: 'elementFromPoint',
          });
        }
      }

      // 3b. BOTTOM-OF-PAGE CLEARANCE CHECK (scroll to scrollHeight, verify last interactive elements clear fixed bottom bars)
      let bottomClearanceCount = 0;
      const visibleBottomBars: HTMLElement[] = [];
      document.querySelectorAll(fixedBottomSel).forEach((node) => {
        const el = node as HTMLElement;
        const cs = getComputedStyle(el);
        if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) {
          return;
        }
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.top < ih) {
          visibleBottomBars.push(el);
        }
      });

      if (visibleBottomBars.length > 0) {
        const savedScrollY = window.scrollY;
        const maxScrollY = Math.max(0, scrollEl.scrollHeight - ih);
        if (maxScrollY > 0) {
          window.scrollTo({ top: maxScrollY, behavior: 'instant' as ScrollBehavior });
        }

        const bottomFlowItems = interactiveList
          .filter((item) => !item.shell && !item.inFixed)
          .map((item) => ({ item, rect: item.el.getBoundingClientRect() }));

        for (const bar of visibleBottomBars) {
          const barRect = bar.getBoundingClientRect();
          const barSel = buildSelector(bar);
          const barZ = getEffectiveZIndex(bar);

          for (const { item, rect } of bottomFlowItems) {
            const ix = Math.max(0, Math.min(rect.right, barRect.right) - Math.max(rect.left, barRect.left));
            const iy = Math.max(0, Math.min(rect.bottom, barRect.bottom) - Math.max(rect.top, barRect.top));
            const area = ix * iy;
            if (area > 4) {
              bottomClearanceCount++;
              overlapItems.push({
                selectorA: item.sel,
                selectorB: `${barSel}[bottom-clearance]`,
                areaPx2: Math.round(area),
                rectA: {
                  x: Math.round(rect.left),
                  y: Math.round(rect.top),
                  w: Math.round(rect.width),
                  h: Math.round(rect.height),
                },
                rectB: {
                  x: Math.round(barRect.left),
                  y: Math.round(barRect.top),
                  w: Math.round(barRect.width),
                  h: Math.round(barRect.height),
                },
                posA: item.pos,
                posB: 'fixed',
                kind: 'bottom-clearance',
              });
              const cx = rect.left + rect.width / 2;
              const cy = rect.top + rect.height / 2;
              if (
                !occludedTargets.has(item.sel) &&
                cx >= barRect.left &&
                cx <= barRect.right &&
                cy >= barRect.top &&
                cy <= barRect.bottom
              ) {
                occludedTargets.add(item.sel);
                occludedItems.push({
                  target: item.sel,
                  targetRect: {
                    x: Math.round(rect.left),
                    y: Math.round(rect.top),
                    w: Math.round(rect.width),
                    h: Math.round(rect.height),
                  },
                  covering: `${barSel}[bottom-clearance]`,
                  coveringZIndex: barZ,
                  coveringPosition: 'fixed',
                  point: { x: Math.round(cx), y: Math.round(cy) },
                  reason: 'bottom-clearance',
                });
              }
            }
          }
        }

        if (maxScrollY > 0) {
          window.scrollTo({ top: savedScrollY, behavior: 'instant' as ScrollBehavior });
        }
      }

      overlapItems.sort((a, b) => b.areaPx2 - a.areaPx2);

      // 4. TOUCH TARGETS (<= 1024px)
      const touchApplicable = viewportWidth <= 1024;
      const smallTouchItems: SmallTouchDefect[] = [];
      const blindPrimaryUnder56: SmallTouchDefect[] = [];
      const tightSpacingSamples: AdjacentGapDefect[] = [];
      let tightSpacingCount = 0;

      if (touchApplicable) {
        for (const item of interactiveList) {
          const w = Math.round(item.rect.width * 10) / 10;
          const h = Math.round(item.rect.height * 10) / 10;
          if (w < 43.9 || h < 43.9) {
            smallTouchItems.push({
              selector: item.sel,
              width: w,
              height: h,
              text: item.text,
            });
          }
          if (slug === 'blind' && item.el.id && blindIdSet.has(item.el.id) && h < 55.9) {
            blindPrimaryUnder56.push({
              selector: item.sel,
              width: w,
              height: h,
              text: item.text,
            });
          }
        }
        smallTouchItems.sort((a, b) => Math.min(a.width, a.height) - Math.min(b.width, b.height));

        for (let i = 0; i < interactiveList.length; i++) {
          const a = interactiveList[i];
          for (let j = i + 1; j < interactiveList.length; j++) {
            const b = interactiveList[j];
            if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
            if ((a.shell && !b.shell && !b.inFixed) || (b.shell && !a.shell && !a.inFixed)) continue;
            const vOverlap = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
            const hOverlap = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
            if (vOverlap > 4 && hOverlap <= 0) {
              const hGap = Math.max(b.rect.left - a.rect.right, a.rect.left - b.rect.right);
              if (hGap >= 0 && hGap < 7.9) {
                tightSpacingCount++;
                if (tightSpacingSamples.length < 25) {
                  tightSpacingSamples.push({
                    selectorA: a.sel,
                    selectorB: b.sel,
                    gapPx: Math.round(hGap * 10) / 10,
                    axis: 'horizontal',
                  });
                }
              }
            } else if (hOverlap > 4 && vOverlap <= 0) {
              const vGap = Math.max(b.rect.top - a.rect.bottom, a.rect.top - b.rect.bottom);
              if (vGap >= 0 && vGap < 7.9) {
                tightSpacingCount++;
                if (tightSpacingSamples.length < 25) {
                  tightSpacingSamples.push({
                    selectorA: a.sel,
                    selectorB: b.sel,
                    gapPx: Math.round(vGap * 10) / 10,
                    axis: 'vertical',
                  });
                }
              }
            }
          }
        }
      }

      // 5. TYPOGRAPHY (<11.9px visible text, body <14px, live subtitles <18px on mobile)
      const smallFontItems: SmallFontDefect[] = [];
      const seenFont = new Set<string>();
      const skipTags = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'PATH', 'TITLE', 'OPTION']);

      document.querySelectorAll('body *').forEach((node) => {
        const el = node as HTMLElement;
        if (skipTags.has(el.tagName)) return;
        if (el.classList.contains('material-symbols-outlined')) return;
        if (!isEffectivelyVisible(el)) return;

        let directText = '';
        for (const child of Array.from(el.childNodes)) {
          if (child.nodeType === Node.TEXT_NODE && child.textContent) {
            directText += child.textContent;
          }
        }
        directText = directText.replace(/\s+/g, ' ').trim();
        if (!directText) return;

        const fsPx = parseFloat(getComputedStyle(el).fontSize);
        if (!Number.isFinite(fsPx)) return;
        if (fsPx < 11.9) {
          const sel = buildSelector(el);
          const key = `${sel}::${Math.round(fsPx * 10)}`;
          if (seenFont.has(key)) return;
          seenFont.add(key);
          smallFontItems.push({
            selector: sel,
            fontSizePx: Math.round(fsPx * 100) / 100,
            text: directText.slice(0, 45),
          });
        }
      });
      smallFontItems.sort((a, b) => a.fontSizePx - b.fontSizePx);

      const bodyFontSizePx = Math.round(parseFloat(getComputedStyle(document.body).fontSize) * 100) / 100;
      const subtitlesBelow18: SubtitleNote[] = [];
      if (viewportWidth <= 1024 && liveSubtitleSelectors.length > 0) {
        const seenSub = new Set<string>();
        document.querySelectorAll(liveSubtitleSelectors.join(', ')).forEach((node) => {
          const el = node as HTMLElement;
          if (!isEffectivelyVisible(el)) return;
          const fsPx = parseFloat(getComputedStyle(el).fontSize);
          if (Number.isFinite(fsPx) && fsPx < 17.9) {
            const sel = buildSelector(el);
            if (seenSub.has(sel)) return;
            seenSub.add(sel);
            const txt = (el.innerText || '').replace(/\s+/g, ' ').trim();
            subtitlesBelow18.push({
              selector: sel,
              fontSizePx: Math.round(fsPx * 100) / 100,
              text: txt.slice(0, 50),
            });
          }
        });
      }

      return {
        overflow: {
          hasOverflow,
          viewportWidth,
          scrollWidth,
          innerWidth: iw,
          zoomedOut,
          overflowPx,
          bodyScrollWidth,
          offenders: overflowOffenders.slice(0, 20),
        },
        overlap: {
          count: overlapItems.length,
          items: overlapItems.slice(0, 50),
          bottomClearanceCount,
          overlayIntendedElements,
        },
        occluded: {
          count: occludedItems.length,
          items: occludedItems.slice(0, 50),
        },
        smallTouch: {
          applicable: touchApplicable,
          count: smallTouchItems.length,
          items: smallTouchItems.slice(0, 80),
          blindPrimaryUnder56,
          tightSpacingCount,
          tightSpacingSamples,
        },
        smallFont: {
          count: smallFontItems.length,
          items: smallFontItems.slice(0, 80),
          bodyFontSizePx,
          bodyBelow14: bodyFontSizePx < 13.9,
          subtitlesBelow18,
        },
      };
    },
    {
      slug: pageSlug,
      viewportWidth: vpWidth,
      blindPrimaryIds: [...BLIND_PRIMARY_BUTTON_IDS],
      liveSubtitleSelectors: [...LIVE_SUBTITLE_SELECTORS],
      fixedShellSel: FIXED_SHELL_SELECTOR,
      fixedBottomSel: FIXED_BOTTOM_BAR_SELECTOR,
    },
  );
}

export async function comparePngBuffersInBrowser(
  page: Page,
  baselineBuf: Buffer,
  currentBuf: Buffer,
  channelThreshold = DESKTOP_CHANNEL_TOLERANCE,
  maskRects: VisualMaskRect[] = [],
): Promise<Omit<DesktopVisualDiff, 'baselinePath' | 'currentPath' | 'baselineFound'>> {
  const baselineB64 = baselineBuf.toString('base64');
  const currentB64 = currentBuf.toString('base64');

  return page.evaluate(
    async ({ baseB64, currB64, threshold, masks }) => {
      const decodePng = async (b64: string): Promise<ImageBitmap> => {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) {
          bytes[i] = bin.charCodeAt(i);
        }
        return createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      };

      const [bmpA, bmpB] = await Promise.all([decodePng(baseB64), decodePng(currB64)]);
      try {
        if (bmpA.width !== bmpB.width || bmpA.height !== bmpB.height) {
          const totalPixels = Math.max(bmpA.width * bmpA.height, bmpB.width * bmpB.height);
          return {
            dimensionMismatch: true,
            width: bmpB.width,
            height: bmpB.height,
            totalPixels,
            diffPixels: totalPixels,
            diffPixelRatio: 1,
            rawDiffPixels: totalPixels,
            rawDiffPixelRatio: 1,
            maskedRegions: masks,
            channelThreshold: threshold,
          };
        }

        const w = bmpA.width;
        const h = bmpA.height;
        const canvasA = document.createElement('canvas');
        canvasA.width = w;
        canvasA.height = h;
        const ctxA = canvasA.getContext('2d', { willReadFrequently: true });
        if (!ctxA) throw new Error('2D canvas context unavailable for baseline PNG');
        ctxA.drawImage(bmpA, 0, 0);

        const canvasB = document.createElement('canvas');
        canvasB.width = w;
        canvasB.height = h;
        const ctxB = canvasB.getContext('2d', { willReadFrequently: true });
        if (!ctxB) throw new Error('2D canvas context unavailable for current PNG');
        ctxB.drawImage(bmpB, 0, 0);

        const dataA = ctxA.getImageData(0, 0, w, h).data;
        const dataB = ctxB.getImageData(0, 0, w, h).data;
        const totalPixels = w * h;
        let rawDiffPixels = 0;
        let diffPixels = 0;

        for (let p = 0; p < totalPixels; p++) {
          const i = p * 4;
          if (
            Math.abs(dataA[i] - dataB[i]) > threshold ||
            Math.abs(dataA[i + 1] - dataB[i + 1]) > threshold ||
            Math.abs(dataA[i + 2] - dataB[i + 2]) > threshold ||
            Math.abs(dataA[i + 3] - dataB[i + 3]) > threshold
          ) {
            rawDiffPixels++;
            if (masks.length > 0) {
              const x = p % w;
              const y = (p - x) / w;
              let insideMask = false;
              for (let m = 0; m < masks.length; m++) {
                const r = masks[m];
                if (x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height) {
                  insideMask = true;
                  break;
                }
              }
              if (!insideMask) diffPixels++;
            } else {
              diffPixels++;
            }
          }
        }

        return {
          dimensionMismatch: false,
          width: w,
          height: h,
          totalPixels,
          diffPixels,
          diffPixelRatio: totalPixels > 0 ? Math.round((diffPixels / totalPixels) * 100000) / 100000 : 0,
          rawDiffPixels,
          rawDiffPixelRatio: totalPixels > 0 ? Math.round((rawDiffPixels / totalPixels) * 100000) / 100000 : 0,
          maskedRegions: masks,
          channelThreshold: threshold,
        };
      } finally {
        bmpA.close();
        bmpB.close();
      }
    },
    { baseB64: baselineB64, currB64: currentB64, threshold: channelThreshold, masks: maskRects },
  );
}

async function collectDynamicDesktopMaskRects(page: Page): Promise<VisualMaskRect[]> {
  return page.evaluate(() => {
    const rects: Array<{ label: string; x: number; y: number; width: number; height: number }> = [];
    const dpr = window.devicePixelRatio || 1;

    // 1. Live WebGL 3D avatar canvas (#heroAvatarCanvas) — continuous animation frame variance
    const heroCanvas = document.getElementById('heroAvatarCanvas');
    if (heroCanvas) {
      const cs = getComputedStyle(heroCanvas);
      const r = heroCanvas.getBoundingClientRect();
      if (cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0) {
        rects.push({
          label: '#heroAvatarCanvas',
          x: Math.max(0, Math.floor(r.left * dpr)),
          y: Math.max(0, Math.floor(r.top * dpr)),
          width: Math.ceil(r.width * dpr),
          height: Math.ceil(r.height * dpr),
        });
      }
    }

    // 2. Exact Phase 0 baseline boot toast region (#appToast at top-center on desktop 1280x800)
    const toastEl = document.getElementById('appToast');
    if (toastEl) {
      const toastRect = toastEl.getBoundingClientRect();
      const baseX = Math.round(416 * dpr);
      const baseY = Math.round(68 * dpr);
      const baseW = Math.round(452 * dpr);
      const baseH = Math.round(62 * dpr);
      let x0 = baseX;
      let y0 = baseY;
      let x1 = baseX + baseW;
      let y1 = baseY + baseH;
      if (toastEl.classList.contains('show') && toastRect.width > 0 && toastRect.height > 0) {
        x0 = Math.min(x0, Math.max(0, Math.floor(toastRect.left * dpr) - 4));
        y0 = Math.min(y0, Math.max(0, Math.floor(toastRect.top * dpr) - 4));
        x1 = Math.max(x1, Math.ceil(toastRect.right * dpr) + 4);
        y1 = Math.max(y1, Math.ceil(toastRect.bottom * dpr) + 4);
      }
      rects.push({
        label: '#appToast',
        x: x0,
        y: y0,
        width: x1 - x0,
        height: y1 - y0,
      });
    }

    return rects;
  });
}

export async function captureAndCompareDesktopBaseline(
  page: Page,
  pageSlug: string,
): Promise<{ screenshotPath: string; diff: DesktopVisualDiff }> {
  ensureAuditDirs();
  const baselinePath = path.join(DESKTOP_BASELINE_DIR, `${pageSlug}.png`);
  const currentPath = path.join(DESKTOP_CURRENT_DIR, `${pageSlug}.png`);
  const currentBuf = await page.screenshot({ path: currentPath, fullPage: false, animations: 'disabled' });

  if (process.env.UPDATE_DESKTOP_BASELINES === '1') {
    fs.writeFileSync(baselinePath, currentBuf);
  }

  if (!fs.existsSync(baselinePath)) {
    return {
      screenshotPath: currentPath,
      diff: {
        baselinePath,
        currentPath,
        baselineFound: false,
        dimensionMismatch: false,
        width: 0,
        height: 0,
        totalPixels: 0,
        diffPixels: 0,
        diffPixelRatio: 1,
        channelThreshold: DESKTOP_CHANNEL_TOLERANCE,
      },
    };
  }

  const baselineBuf = fs.readFileSync(baselinePath);
  const maskRects = await collectDynamicDesktopMaskRects(page);
  const cmp = await comparePngBuffersInBrowser(page, baselineBuf, currentBuf, DESKTOP_CHANNEL_TOLERANCE, maskRects);
  if (maskRects.length > 0 && cmp.rawDiffPixelRatio !== undefined && cmp.rawDiffPixelRatio !== cmp.diffPixelRatio) {
    const labels = maskRects.map((m) => `${m.label}(${m.x},${m.y},${m.width}x${m.height})`).join(', ');
    console.log(
      `[desktop-diff] ${pageSlug}: raw=${(cmp.rawDiffPixelRatio * 100).toFixed(2)}% -> layout=${(cmp.diffPixelRatio * 100).toFixed(2)}% | masked=[${labels}]`,
    );
  }
  return {
    screenshotPath: currentPath,
    diff: {
      baselinePath,
      currentPath,
      baselineFound: true,
      ...cmp,
    },
  };
}

export async function captureMobileScreenshot(page: Page, viewportId: string, pageSlug: string): Promise<string> {
  ensureAuditDirs();
  const dir = path.join(MOBILE_SHOTS_DIR, viewportId);
  fs.mkdirSync(dir, { recursive: true });
  const shotPath = path.join(dir, `${pageSlug}.png`);
  await page.screenshot({ path: shotPath, fullPage: false, animations: 'disabled' });
  return shotPath;
}

const RETRYABLE_RENAME_CODES = new Set(['EBUSY', 'EPERM', 'UNKNOWN']);

function sleepSyncMs(ms: number): void {
  if (ms <= 0) return;
  if (typeof SharedArrayBuffer === 'function' && typeof Atomics?.wait === 'function') {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    return;
  }
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // Fallback busy-wait when SharedArrayBuffer is unavailable
  }
}

export interface AtomicWriteOptions {
  maxRetries?: number;
  backoffMs?: number;
  writeFileSync?: typeof fs.writeFileSync;
  renameSync?: typeof fs.renameSync;
  rmSync?: typeof fs.rmSync;
}

export function atomicWriteFileSync(
  targetPath: string,
  content: string,
  options: AtomicWriteOptions = {},
): void {
  const maxRetries = options.maxRetries ?? 5;
  const backoffMs = options.backoffMs ?? 20;
  const writeFn = options.writeFileSync ?? fs.writeFileSync;
  const renameFn = options.renameSync ?? fs.renameSync;
  const rmFn = options.rmSync ?? fs.rmSync;
  const tmpPath = `${targetPath}.tmp.${process.pid}`;

  writeFn(tmpPath, content, 'utf8');

  try {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        renameFn(tmpPath, targetPath);
        return;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        const canRetry = Boolean(code && RETRYABLE_RENAME_CODES.has(code)) && attempt < maxRetries;
        if (!canRetry) {
          throw err;
        }
        sleepSyncMs(backoffMs);
      }
    }
  } catch (err) {
    try {
      rmFn(tmpPath, { force: true });
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

export function writeCellAndFlushReport(cell: AuditCellResult): void {
  ensureAuditDirs();
  const cellFile = path.join(CELLS_DIR, `${cell.pageSlug}__${cell.viewportId}.json`);
  fs.writeFileSync(cellFile, JSON.stringify(cell, null, 2), 'utf8');

  const allCells: AuditCellResult[] = [];
  for (const pg of PAGES) {
    for (const vp of VIEWPORTS) {
      const f = path.join(CELLS_DIR, `${pg.slug}__${vp.id}.json`);
      if (fs.existsSync(f)) {
        try {
          allCells.push(JSON.parse(fs.readFileSync(f, 'utf8')) as AuditCellResult);
        } catch {
          // ignore partial write
        }
      }
    }
  }

  const desktopCells = allCells.filter((r) => r.desktopDiff);
  const maxDesktopDiffRatio = desktopCells.reduce(
    (max, r) => Math.max(max, r.desktopDiff?.diffPixelRatio ?? 0),
    0,
  );

  const payload = {
    generatedAt: new Date().toISOString(),
    reportOnly: isReportOnlyMode(),
    totalCells: allCells.length,
    summary: {
      overflowCells: allCells.filter((r) => r.overflow.hasOverflow).length,
      zoomedOutCells: allCells.filter((r) => r.overflow.zoomedOut).length,
      overlapTotal: allCells.reduce((s, r) => s + r.overlap.count, 0),
      bottomClearanceTotal: allCells.reduce((s, r) => s + r.overlap.bottomClearanceCount, 0),
      occludedTotal: allCells.reduce((s, r) => s + r.occluded.count, 0),
      smallTouchTotal: allCells.reduce((s, r) => s + (r.width <= 1024 ? r.smallTouch.count : 0), 0),
      blindSmallPrimaryTotal: allCells.reduce((s, r) => s + r.smallTouch.blindPrimaryUnder56.length, 0),
      smallFontMobileTotal: allCells.reduce((s, r) => s + (r.width <= 1024 ? r.smallFont.count : 0), 0),
      subtitlesBelow18Total: allCells.reduce((s, r) => s + r.smallFont.subtitlesBelow18.length, 0),
      maxDesktopDiffRatio,
      desktopDiffExceeding1Pct: desktopCells.filter((r) => (r.desktopDiff?.diffPixelRatio ?? 1) > DESKTOP_DIFF_THRESHOLD).length,
      consoleErrorTotal: allCells.reduce((s, r) => s + r.consoleErrors.length, 0),
      pageErrorTotal: allCells.reduce((s, r) => s + r.pageErrors.length, 0),
    },
    cells: allCells,
  };
  atomicWriteFileSync(REPORT_JSON_PATH, JSON.stringify(payload, null, 2));
}

export function formatAuditSummaryLine(cell: AuditCellResult): string {
  const diffPart = cell.desktopDiff
    ? cell.desktopDiff.rawDiffPixelRatio !== undefined &&
      cell.desktopDiff.rawDiffPixelRatio !== cell.desktopDiff.diffPixelRatio
      ? ` | diff=${(cell.desktopDiff.diffPixelRatio * 100).toFixed(2)}%(raw=${(cell.desktopDiff.rawDiffPixelRatio * 100).toFixed(2)}%)`
      : ` | diff=${(cell.desktopDiff.diffPixelRatio * 100).toFixed(2)}%`
    : '';
  const blindPart =
    cell.pageSlug === 'blind' && cell.width <= 1024
      ? ` | blind<56=${cell.smallTouch.blindPrimaryUnder56.length}`
      : '';
  return (
    `AUDIT | ${cell.pageSlug.padEnd(12)} | ${cell.viewportId.padEnd(8)}` +
    ` | ovf=${cell.overflow.overflowPx}px(iw=${cell.overflow.innerWidth},off=${cell.overflow.offenders.length})` +
    ` | ovl=${cell.overlap.count}(bot=${cell.overlap.bottomClearanceCount})` +
    ` | occ=${cell.occluded.count}` +
    ` | touch<44=${cell.smallTouch.count}${blindPart}` +
    ` | font<12=${cell.smallFont.count}` +
    ` | sub<18=${cell.smallFont.subtitlesBelow18.length}` +
    `${diffPart}` +
    ` | pErr=${cell.pageErrors.length}`
  );
}
