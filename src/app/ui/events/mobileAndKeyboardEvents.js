/**
 * Chức năng duy nhất: Gắn sự kiện bàn phím ảo mobile, phản chiếu trạng thái mobile,
 * chuyển chế độ/tab màn hình nhỏ, thu gọn nhóm `<details>` và phím tắt bàn phím toàn cục.
 * Đầu vào: Instance `app` (SignCamApp) hoặc `binder` (`GlobalEventBinder`).
 * Đầu ra: Các hàm kiểm tra phần tử nhập liệu/tương tác và các hàm gắn listener mobile/bàn phím.
 * Phụ thuộc: `src/config/modes.js` và API DOM/Window/MutationObserver chuẩn của trình duyệt.
 */

import { UserModes } from '../../../config/modes.js';

export function isShortcutBlockedElement(el) {
  if (!el || el.nodeType !== 1) return false;
  if (el.isContentEditable || el.closest?.('[contenteditable="true"]')) return true;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function isEditableElement(el) {
  if (!el || el.nodeType !== 1) return false;
  if (el.isContentEditable || el.closest?.('[contenteditable="true"]')) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const nonTextTypes = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit']);
    const type = (el.getAttribute?.('type') || 'text').toLowerCase();
    return !nonTextTypes.has(type);
  }
  return false;
}

export function isInteractiveElement(el) {
  if (!el || el.nodeType !== 1) return false;
  const tag = el.tagName;
  if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return true;
  return Boolean(el.closest?.('button, a, summary, [role="button"], [role="link"]'));
}

export function bindVirtualKeyboardHandling(binder) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__signcamVisualViewportBound) return;
  window.__signcamVisualViewportBound = true;

  const root = document.documentElement;
  const vv = window.visualViewport;
  let fallbackTimer = null;

  const updateViewportState = () => {
    if (!vv) return;
    const vvh = Math.max(0, Math.round(vv.height || window.innerHeight || 0));
    const kbHeight = Math.max(0, Math.round((window.innerHeight || 0) - (vv.height || 0) - (vv.offsetTop || 0)));
    const editableFocused = binder._isEditableElement(document.activeElement);
    const kbOpen = kbHeight > 140 && editableFocused;

    if (vvh > 0) root.style.setProperty('--vvh', `${vvh}px`);
    root.style.setProperty('--kb-offset', `${kbOpen ? kbHeight : 0}px`);
    document.body?.classList.toggle('kb-open', kbOpen);
  };

  if (vv) {
    updateViewportState();
    vv.addEventListener('resize', updateViewportState);
    document.addEventListener('focusin', updateViewportState);
    document.addEventListener('focusout', () => {
      window.setTimeout(updateViewportState, 120);
    });
  } else {
    const isCoarsePointer = () => Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
    document.addEventListener('focusin', (e) => {
      if (!isCoarsePointer() || !binder._isEditableElement(e.target)) return;
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      fallbackTimer = window.setTimeout(() => {
        document.body?.classList.toggle('kb-open', binder._isEditableElement(document.activeElement));
      }, 120);
    });
    document.addEventListener('focusout', () => {
      if (!isCoarsePointer()) return;
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      fallbackTimer = window.setTimeout(() => {
        if (!binder._isEditableElement(document.activeElement)) {
          document.body?.classList.remove('kb-open');
        }
      }, 120);
    });
  }

  document.addEventListener('focusin', (e) => {
    const target = e.target;
    if (!binder._isEditableElement(target)) return;
    window.setTimeout(() => {
      if (document.activeElement !== target) return;
      try {
        target.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      } catch {
        try { target.scrollIntoView?.(); } catch {}
      }
    }, 150);
  });
}

export function bindMobileStatusMirror(app) {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  const pairs = [
    [app.dom.fpsMeter, document.getElementById('sidebarMobileFps')],
    [app.dom.batteryMeter, document.getElementById('sidebarMobileBattery')]
  ];
  pairs.forEach(([source, target]) => {
    if (!source || !target) return;
    const sync = () => {
      if (target.textContent !== source.textContent) {
        target.textContent = source.textContent;
      }
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(source, { childList: true, characterData: true, subtree: true });
  });
}

export function bindMobileTranslateModeSwitch(app) {
  if (typeof document === 'undefined') return;
  const container = document.getElementById('mobileTranslateModeSwitch');
  if (!container) return;
  const btns = Array.from(container.querySelectorAll('[data-translate-mode]'));
  if (btns.length === 0) return;

  const syncActive = (modeId) => {
    const targetMode = modeId || app.currentMode || UserModes.POV_SPEAK;
    btns.forEach((btn) => {
      const isActive = btn.dataset.translateMode === targetMode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
  };

  btns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.translateMode;
      if (!mode) return;
      syncActive(mode);
      if (typeof app._navigateToMode === 'function') {
        app._navigateToMode(mode);
      }
    });
  });

  syncActive(app.currentMode);

  if (typeof MutationObserver !== 'undefined') {
    const navTranslate = document.getElementById('navHubTranslate');
    const navObserver = document.getElementById('navHubObserver');
    const syncFromNav = () => {
      if (navObserver?.classList.contains('active')) {
        syncActive(UserModes.OBSERVER);
      } else if (navTranslate?.classList.contains('active')) {
        syncActive(UserModes.POV_SPEAK);
      }
    };
    [navTranslate, navObserver].forEach((navEl) => {
      if (!navEl) return;
      const obs = new MutationObserver(syncFromNav);
      obs.observe(navEl, { attributes: true, attributeFilter: ['class', 'aria-current'] });
    });
  }
}

export function bindMobileDualPaneTabs(app) {
  if (typeof document === 'undefined') return;

  // 1. Learn (<420px): "Mẫu" <-> "Thực hành"
  const tutorTabsRoot = document.getElementById('mobileTutorModeTabs');
  if (tutorTabsRoot) {
    const tutorTabBtns = Array.from(tutorTabsRoot.querySelectorAll('[data-tutor-tab]'));
    tutorTabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tutorTab;
        tutorTabBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        const ws = app.dom.workspaceTutor || document.getElementById('workspaceTutor');
        if (ws) {
          const isPractice = tab === 'practice';
          ws.classList.toggle('tutor-tab-practice', isPractice);
          if (!isPractice && typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => {
              app.tutorAvatarRenderer?.resize?.();
            });
          }
        }
      });
    });
  }

  // 2. Speech Tutor (<420px): "Mẫu" <-> "Thực hành"
  const speechTabsRoot = document.getElementById('mobileSpeechModeTabs');
  if (speechTabsRoot) {
    const speechTabBtns = Array.from(speechTabsRoot.querySelectorAll('[data-speech-tab]'));
    speechTabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.speechTab;
        speechTabBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        const ws = app.dom.workspaceSpeechTutor || document.getElementById('workspaceSpeechTutor');
        if (ws) {
          const isPractice = tab === 'practice';
          ws.classList.toggle('speech-tab-practice', isPractice);
          if (!isPractice && typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => {
              app.speechCtrl?.resizeMouth3d?.();
            });
          }
        }
      });
    });
  }

  // 3. Blind environment profile buttons: sync aria-pressed cleanly
  const envBtns = Array.from(document.querySelectorAll('.blind-env-group button[data-env]'));
  if (envBtns.length > 0) {
    envBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        envBtns.forEach((b) => {
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
        });
      });
    });
  }
}

export function bindMobileCollapseGroups() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const applyState = (isMobileViewport) => {
    document.querySelectorAll('details.mobile-collapse-group').forEach((detailsEl) => {
      if (isMobileViewport) {
        detailsEl.removeAttribute('open');
      } else {
        detailsEl.setAttribute('open', '');
      }
    });
  };

  const mql = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 768px)') : null;
  if (mql) {
    applyState(Boolean(mql.matches));
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', (e) => applyState(Boolean(e.matches)));
    } else if (typeof mql.addListener === 'function') {
      mql.addListener((e) => applyState(Boolean(e.matches)));
    }
  } else {
    applyState(window.innerWidth <= 768);
  }
}

export function bindKeyboardShortcuts(binder) {
  const app = binder.app;
  // Phím tắt bàn phím Spacebar cho Khiếm thị
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space' && app.currentMode === UserModes.BLIND) {
      if (
        binder._isShortcutBlockedElement(e.target) ||
        binder._isShortcutBlockedElement(document.activeElement) ||
        binder._isInteractiveElement(e.target) ||
        binder._isInteractiveElement(document.activeElement)
      ) {
        return;
      }
      e.preventDefault();
      if (app.mobilityAssistant && app.mobilityAssistant.avoidanceSystem) {
        // Phase 3: không đọc radarObstacles mô phỏng qua Spacebar.
        if (app.mobilityAssistant.isSimulated) {
          app.mobilityAssistant.readEnvironmentSummary();
          app.showToast('🔊 Đang ở chế độ mô phỏng — chưa có dữ liệu camera thật');
          return;
        }
        const blips = app.mobilityAssistant.radarObstacles || [];
        if (blips.length === 0 || app.mobilityAssistant.nearestDistance == null) {
          app.showToast('Chưa thấy vật cản — chưa có dữ liệu thật');
          return;
        }
        const evalRes = {
          blips,
          recommendedAction: `Vật cản gần nhất cách ${app.mobilityAssistant.nearestDistance} mét.`
        };
        if (typeof app.mobilityAssistant.announceSpaceSummary === 'function') {
          app.mobilityAssistant.announceSpaceSummary();
        } else {
          app.mobilityAssistant.avoidanceSystem.announceCurrentEnvironment(evalRes);
        }
        app.showToast('🔊 Đang đọc to chướng ngại vật xung quanh');
      }
    }
  });

  // Phím tắt chung (Space, F, 1..6) — chặn hoàn toàn khi đang nhập liệu
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (binder._isShortcutBlockedElement(e.target) || binder._isShortcutBlockedElement(document.activeElement)) {
      return;
    }
    if (
      e.code === 'Space' &&
      app.currentMode !== UserModes.LEARN &&
      app.currentMode !== UserModes.BLIND &&
      !binder._isInteractiveElement(e.target) &&
      !binder._isInteractiveElement(document.activeElement)
    ) {
      e.preventDefault();
      app.dom.btnSpeakCurrent?.click();
    } else if (e.key === 'f' || e.key === 'F') {
      app.dom.btnFlipCamera?.click();
    } else if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
      const modeKeys = [
        UserModes.POV_SPEAK,
        UserModes.POV_AVATAR,
        UserModes.OBSERVER,
        UserModes.LEARN,
        UserModes.BLIND,
        UserModes.HEARING
      ];
      app._navigateToMode(modeKeys[parseInt(e.key, 10) - 1]);
    }
  });
}
