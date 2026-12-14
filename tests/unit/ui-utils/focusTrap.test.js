import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createFocusTrap, initModalFocusTraps } from '../../../src/ui/a11y/focusTrap.js';

function createFakeDom() {
  const listeners = new Map();
  const byId = new Map();

  const doc = {
    body: null,
    activeElement: null,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(event) {
      const set = listeners.get(event.type);
      if (set) {
        for (const fn of Array.from(set)) fn(event);
      }
    },
    getElementById(id) {
      return byId.get(id) || null;
    }
  };

  function makeElement(tag, { id = '', classes = [], attrs = {}, display = '' } = {}) {
    const classSet = new Set(classes);
    const attrMap = new Map(Object.entries(attrs));
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      id,
      hidden: false,
      isConnected: true,
      parentElement: null,
      style: { display, visibility: '' },
      children,
      tabIndex: 0,
      classList: {
        add(c) { classSet.add(c); },
        remove(c) { classSet.delete(c); },
        contains(c) { return classSet.has(c); }
      },
      getAttribute(k) { return attrMap.has(k) ? attrMap.get(k) : null; },
      setAttribute(k, v) { attrMap.set(k, String(v)); },
      removeAttribute(k) { attrMap.delete(k); },
      hasAttribute(k) { return attrMap.has(k); },
      focus: vi.fn(() => { doc.activeElement = el; }),
      click: vi.fn(),
      appendChild(child) {
        child.parentElement = el;
        children.push(child);
        return child;
      },
      contains(target) {
        if (!target) return false;
        let cur = target;
        while (cur) {
          if (cur === el) return true;
          cur = cur.parentElement;
        }
        return false;
      },
      querySelectorAll() {
        const result = [];
        const walk = (node) => {
          for (const ch of node.children) {
            if (['BUTTON', 'INPUT', 'A', 'SELECT', 'TEXTAREA', 'SUMMARY'].includes(ch.tagName) || ch.hasAttribute('tabindex')) {
              result.push(ch);
            }
            walk(ch);
          }
        };
        walk(el);
        return result;
      },
      querySelector(sel) {
        if (sel.startsWith('#')) {
          const targetId = sel.slice(1);
          const all = [];
          const walk = (node) => {
            for (const ch of node.children) {
              all.push(ch);
              walk(ch);
            }
          };
          walk(el);
          return all.find((n) => n.id === targetId) || null;
        }
        if (sel.includes('[id^="btnClose"]')) {
          return el.querySelectorAll().find((n) => n.id.startsWith('btnClose')) || null;
        }
        return null;
      }
    };
    if (id) byId.set(id, el);
    return el;
  }

  doc.body = makeElement('body');
  doc.activeElement = doc.body;

  return { doc, makeElement };
}

function dispatchKey(doc, key, { shiftKey = false } = {}) {
  const event = {
    type: 'keydown',
    key,
    shiftKey,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    }
  };
  doc.dispatchEvent(event);
  return event;
}

describe('createFocusTrap & initModalFocusTraps (WCAG 2.2)', () => {
  let origDocument;
  let origMutationObserver;
  let dom;

  beforeEach(() => {
    origDocument = globalThis.document;
    origMutationObserver = globalThis.MutationObserver;
    dom = createFakeDom();
    globalThis.document = dom.doc;
  });

  afterEach(() => {
    globalThis.document = origDocument;
    globalThis.MutationObserver = origMutationObserver;
  });

  it('traps Tab wrap-around from last to first and Shift+Tab from first to last', () => {
    const triggerBtn = dom.makeElement('button', { id: 'triggerBtn' });
    const container = dom.makeElement('div', { id: 'dialog' });
    const firstBtn = dom.makeElement('button', { id: 'firstBtn' });
    const middleInput = dom.makeElement('input', { id: 'middleInput' });
    const lastBtn = dom.makeElement('button', { id: 'lastBtn' });
    container.appendChild(firstBtn);
    container.appendChild(middleInput);
    container.appendChild(lastBtn);

    triggerBtn.focus();
    const trap = createFocusTrap(container);
    trap.activate();

    expect(trap.isActive()).toBe(true);
    expect(dom.doc.activeElement).toBe(firstBtn);

    // Shift+Tab on first wraps to last
    const shiftTabEvent = dispatchKey(dom.doc, 'Tab', { shiftKey: true });
    expect(shiftTabEvent.defaultPrevented).toBe(true);
    expect(dom.doc.activeElement).toBe(lastBtn);

    // Tab on last wraps to first
    const tabEvent = dispatchKey(dom.doc, 'Tab');
    expect(tabEvent.defaultPrevented).toBe(true);
    expect(dom.doc.activeElement).toBe(firstBtn);

    // Tab on middle does not intercept
    middleInput.focus();
    const midTabEvent = dispatchKey(dom.doc, 'Tab');
    expect(midTabEvent.defaultPrevented).toBe(false);

    trap.deactivate();
  });

  it('calls onEscape callback on Escape key and restores focus on deactivate', () => {
    const triggerBtn = dom.makeElement('button', { id: 'btnMobileMenuToggle' });
    const container = dom.makeElement('aside', { id: 'appSidebar' });
    const closeBtn = dom.makeElement('button', { id: 'btnCloseSidebarMobile' });
    const navBtn = dom.makeElement('button', { id: 'navItem1' });
    container.appendChild(closeBtn);
    container.appendChild(navBtn);

    triggerBtn.focus();
    const onEscape = vi.fn(() => trap.deactivate());
    const trap = createFocusTrap(container, {
      onEscape,
      initialFocusSelector: '#btnCloseSidebarMobile'
    });

    trap.activate();
    expect(dom.doc.activeElement).toBe(closeBtn);

    const escEvent = dispatchKey(dom.doc, 'Escape');
    expect(escEvent.defaultPrevented).toBe(true);
    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(trap.isActive()).toBe(false);
    expect(dom.doc.activeElement).toBe(triggerBtn);
  });

  it('skips hidden elements and focuses container with tabindex="-1" when empty', () => {
    const triggerBtn = dom.makeElement('button', { id: 'openBtn' });
    const container = dom.makeElement('div', { id: 'emptyDialog' });
    const hiddenWrapper = dom.makeElement('div', { display: 'none' });
    const hiddenBtn = dom.makeElement('button', { id: 'hiddenBtn' });
    hiddenWrapper.appendChild(hiddenBtn);
    container.appendChild(hiddenWrapper);

    triggerBtn.focus();
    const trap = createFocusTrap(container);
    trap.activate();

    expect(container.getAttribute('tabindex')).toBe('-1');
    expect(dom.doc.activeElement).toBe(container);

    trap.deactivate();
    expect(container.hasAttribute('tabindex')).toBe(false);
    expect(dom.doc.activeElement).toBe(triggerBtn);
  });

  it('initModalFocusTraps activates on modal active class, triggers close on Escape, and restores focus', () => {
    const observers = [];
    globalThis.MutationObserver = class {
      constructor(cb) {
        this.cb = cb;
        observers.push(this);
      }
      observe(el) { this.el = el; }
      disconnect() {}
      trigger() { this.cb(); }
    };

    const openBtn = dom.makeElement('button', { id: 'btnOpenSettings' });
    const modal = dom.makeElement('div', { id: 'settingsModal', classes: ['modal-overlay'] });
    const closeBtn = dom.makeElement('button', { id: 'btnCloseSettings' });
    closeBtn.click = vi.fn(() => {
      modal.classList.remove('active');
      observers.forEach((o) => o.trigger());
    });
    modal.appendChild(closeBtn);

    const controller = initModalFocusTraps(['settingsModal']);
    const trap = controller.getTrap('settingsModal');
    expect(trap.isActive()).toBe(false);

    openBtn.focus();
    modal.classList.add('active');
    observers.forEach((o) => o.trigger());

    expect(trap.isActive()).toBe(true);
    expect(dom.doc.activeElement).toBe(closeBtn);

    dispatchKey(dom.doc, 'Escape');
    expect(closeBtn.click).toHaveBeenCalledTimes(1);
    expect(trap.isActive()).toBe(false);
    expect(dom.doc.activeElement).toBe(openBtn);

    controller.disconnect();
  });
});
