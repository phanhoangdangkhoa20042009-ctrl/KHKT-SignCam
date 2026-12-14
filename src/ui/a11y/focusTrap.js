/**
 * Chức năng duy nhất: Cung cấp bộ bẫy tiêu điểm bàn phím chuẩn WCAG 2.2 (Tab / Shift+Tab / Escape / khôi phục focus) cho hộp thoại modal và ngăn kéo di động.
 * Đầu vào: Phần tử container DOM, tùy chọn `onEscape`, `initialFocusSelector`, `returnFocusTo` hoặc danh sách `modalIds`.
 * Đầu ra: `createFocusTrap` và `initModalFocusTraps`.
 * Phụ thuộc: Không phụ thuộc thư viện ngoài (zero-dependency DOM API).
 */

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

export const DEFAULT_MODAL_IDS = [
  'editLinkModal',
  'iotModal',
  'settingsModal',
  'studioModal',
  'customChipModal'
];

function isElementVisible(el, stopAt) {
  if (!el || el.hidden || el.getAttribute?.('aria-hidden') === 'true') return false;
  if (el.hasAttribute?.('disabled')) return false;
  let cur = el;
  while (cur && cur !== stopAt) {
    if (cur.hidden || cur.getAttribute?.('aria-hidden') === 'true') return false;
    if (cur.style?.display === 'none' || cur.style?.visibility === 'hidden') return false;
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      try {
        const cs = window.getComputedStyle(cur);
        if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      } catch {
        // Bỏ qua trong môi trường giả lập không hỗ trợ getComputedStyle đầy đủ
      }
    }
    cur = cur.parentElement;
  }
  return true;
}

export function createFocusTrap(container, options = {}) {
  const { onEscape, initialFocusSelector, returnFocusTo } = options;
  let active = false;
  let previouslyFocused = null;
  let addedTabIndex = false;

  const getFocusables = () => {
    if (!container || typeof container.querySelectorAll !== 'function') return [];
    const nodes = Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
    return nodes.filter((el) => {
      if (typeof el.tabIndex === 'number' && el.tabIndex < 0) return false;
      return isElementVisible(el, container);
    });
  };

  const handleKeydown = (e) => {
    if (!active) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (typeof onEscape === 'function') onEscape(e);
      return;
    }
    if (e.key !== 'Tab') return;

    const focusables = getFocusables();
    if (focusables.length === 0) {
      e.preventDefault();
      container?.focus?.();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const current = typeof document !== 'undefined' ? document.activeElement : null;
    const isInside = Boolean(current && container.contains?.(current));

    if (e.shiftKey) {
      if (!isInside || current === first) {
        e.preventDefault();
        last.focus?.();
      }
    } else if (!isInside || current === last) {
      e.preventDefault();
      first.focus?.();
    }
  };

  const activate = () => {
    if (!container || active || typeof document === 'undefined') return;
    active = true;

    const currentActive = document.activeElement;
    const explicitReturn = typeof returnFocusTo === 'function' ? returnFocusTo() : returnFocusTo;
    previouslyFocused = explicitReturn || (currentActive && currentActive !== document.body ? currentActive : null);

    document.addEventListener('keydown', handleKeydown, true);

    let target = null;
    if (initialFocusSelector && typeof container.querySelector === 'function') {
      const candidate = container.querySelector(initialFocusSelector);
      if (candidate && isElementVisible(candidate, container)) {
        target = candidate;
      }
    }
    if (!target) {
      const focusables = getFocusables();
      target = focusables[0] || null;
    }
    if (target) {
      target.focus?.();
    } else {
      if (!container.hasAttribute?.('tabindex')) {
        container.setAttribute?.('tabindex', '-1');
        addedTabIndex = true;
      }
      container.focus?.();
    }
  };

  const deactivate = () => {
    if (!active) return;
    active = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('keydown', handleKeydown, true);
    }
    if (addedTabIndex && container) {
      container.removeAttribute?.('tabindex');
      addedTabIndex = false;
    }
    const targetToRestore = previouslyFocused;
    previouslyFocused = null;
    if (targetToRestore && targetToRestore.isConnected !== false && typeof targetToRestore.focus === 'function') {
      targetToRestore.focus();
    }
  };

  const isActive = () => active;

  return { activate, deactivate, isActive };
}

function isModalVisible(modalEl) {
  if (!modalEl || modalEl.hidden) return false;
  if (modalEl.style?.display === 'none') return false;
  if (modalEl.classList?.contains('modal-overlay')) {
    return modalEl.classList.contains('active');
  }
  return modalEl.classList?.contains('active') || Boolean(modalEl.style?.display && modalEl.style.display !== 'none');
}

export function initModalFocusTraps(modalIds = DEFAULT_MODAL_IDS) {
  if (typeof document === 'undefined') {
    return { disconnect() {}, getTrap: () => null };
  }

  const traps = new Map();
  const observers = [];

  for (const id of modalIds) {
    const modalEl = document.getElementById(id);
    if (!modalEl) continue;

    const triggerClose = () => {
      const closeBtn = modalEl.querySelector?.('[id^="btnClose"], .btn-close, [data-modal-close]');
      if (closeBtn && typeof closeBtn.click === 'function') {
        closeBtn.click();
      } else {
        modalEl.classList?.remove('active');
      }
    };

    const trap = createFocusTrap(modalEl, { onEscape: triggerClose });
    traps.set(id, trap);

    const syncState = () => {
      if (isModalVisible(modalEl)) {
        trap.activate();
      } else {
        trap.deactivate();
      }
    };

    syncState();

    if (typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(syncState);
      observer.observe(modalEl, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
      observers.push(observer);
    }
  }

  return {
    disconnect() {
      observers.forEach((obs) => obs.disconnect());
      traps.forEach((trap) => trap.deactivate());
      traps.clear();
    },
    getTrap(id) {
      return traps.get(id) || null;
    }
  };
}
