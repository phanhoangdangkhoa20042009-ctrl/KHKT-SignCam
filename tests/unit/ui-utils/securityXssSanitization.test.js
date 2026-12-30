import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/ui/effects/confettiCelebration.js', () => ({
  fireCelebrationConfetti: vi.fn()
}));

import {
  escapeHtml,
  sanitizeHttpUrl,
  sanitizeYouTubeEmbedUrl,
  isAllowedLocalHardwareHost
} from '@/utils/securitySanitizer.js';
import { MobileControllerUI } from '@/ui/mobileControllerUI.js';
import { Rpi4EdgeController as ESP32Controller } from '@/hardware/rpi4Controller.js';
import { SettingsController } from '@/ui/controllers/SettingsController.js';
import { ConversationHudService } from '@/app/ui/conversationHudService.js';
import { VocabExplorer } from '@/ui/vocabExplorer.js';
import {
  TutorModeController,
  resolveLessonVideoInfo
} from '@/ui/controllers/TutorModeController.js';
import {
  SpeechTutorController,
  resolveSpeechVideoInfo
} from '@/ui/controllers/SpeechTutorController.js';
import { SpeechCurriculumManager } from '@/speechTutor/speechCurriculum.js';
import {
  TextToSpeechEngine,
  ESP32_BRIDGE_OPTIN_KEY
} from '@/audio/tts.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(String(k), String(v)),
    removeItem: (k) => map.delete(String(k)),
    clear: () => map.clear()
  };
}

function createFakeNode(tag = 'div', attrs = {}) {
  const listeners = new Map();
  const attributes = new Map();
  const children = [];
  const classes = new Set(attrs.classes || []);

  const node = {
    tagName: tag.toUpperCase(),
    id: attrs.id || '',
    className: attrs.className || '',
    type: attrs.type || '',
    value: attrs.value || '',
    href: '',
    src: '',
    title: '',
    hidden: false,
    disabled: false,
    dataset: { ...(attrs.dataset || {}) },
    style: { cssText: '' },
    children,
    _textContent: attrs.textContent || '',
    _innerHTML: '',
    classList: {
      add: (...cls) => cls.forEach(c => classes.add(c)),
      remove: (...cls) => cls.forEach(c => classes.delete(c)),
      toggle: (c, force) => {
        if (typeof force === 'boolean') {
          if (force) classes.add(c);
          else classes.delete(c);
          return force;
        }
        if (classes.has(c)) {
          classes.delete(c);
          return false;
        }
        classes.add(c);
        return true;
      },
      contains: (c) => classes.has(c)
    },
    get textContent() {
      if (children.length > 0) {
        return children.map(c => c.textContent).join('');
      }
      return this._textContent;
    },
    set textContent(v) {
      this._textContent = String(v ?? '');
      children.length = 0;
      this._innerHTML = '';
    },
    get innerHTML() {
      return this._innerHTML;
    },
    set innerHTML(v) {
      this._innerHTML = String(v ?? '');
      children.length = 0;
    },
    appendChild(child) {
      children.push(child);
      return child;
    },
    setAttribute(name, val) {
      attributes.set(name, String(val));
      if (name === 'id') this.id = String(val);
    },
    getAttribute(name) {
      return attributes.has(name) ? attributes.get(name) : null;
    },
    removeAttribute(name) {
      attributes.delete(name);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const fns = listeners.get(type);
      if (!fns) return;
      const idx = fns.indexOf(fn);
      if (idx !== -1) fns.splice(idx, 1);
    },
    dispatchEvent(type, evt = {}) {
      const fns = listeners.get(type) || [];
      fns.forEach(fn => fn({ target: node, ...evt }));
    },
    click() {
      if (typeof this.onclick === 'function') this.onclick();
      this.dispatchEvent('click');
    },
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    },
    querySelectorAll(sel) {
      const found = [];
      const walk = (n) => {
        for (const child of n.children || []) {
          if (child.tagName === '#TEXT') continue;
          const matchesId = sel.startsWith('#') && child.id === sel.slice(1);
          const matchesClass = sel.startsWith('.') && String(child.className).split(/\s+/).includes(sel.slice(1));
          const matchesTag = !sel.startsWith('#') && !sel.startsWith('.') && child.tagName === sel.toUpperCase();
          if (matchesId || matchesClass || matchesTag) found.push(child);
          walk(child);
        }
      };
      walk(this);
      return found;
    }
  };
  return node;
}

function createFakeTextNode(text) {
  return {
    tagName: '#TEXT',
    textContent: String(text ?? ''),
    children: []
  };
}

function collectAllTags(root) {
  const tags = [];
  const walk = (n) => {
    for (const c of n.children || []) {
      if (c.tagName && c.tagName !== '#TEXT') {
        tags.push(c.tagName);
      }
      walk(c);
    }
  };
  walk(root);
  return tags;
}

describe('Phase 1 Security — securitySanitizer.js helpers', () => {
  it('escapeHtml neutralizes HTML tags and attribute breakouts', () => {
    const payload = '"><img src=x onerror=alert(1)>&\'test\'';
    const escaped = escapeHtml(payload);
    expect(escaped).toBe('&quot;&gt;&lt;img src=x onerror=alert(1)&gt;&amp;&#39;test&#39;');
    expect(escaped).not.toContain('<img');
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
  });

  it('sanitizeHttpUrl allows http/https and rejects javascript:, data:, vbscript:, control chars', () => {
    expect(sanitizeHttpUrl('https://ced.org.vn/course')).toBe('https://ced.org.vn/course');
    expect(sanitizeHttpUrl('http://127.0.0.1:5000/status')).toBe('http://127.0.0.1:5000/status');

    expect(sanitizeHttpUrl('javascript:alert(1)')).toBe('#');
    expect(sanitizeHttpUrl('JaVaScRiPt:alert(1)')).toBe('#');
    expect(sanitizeHttpUrl('  javascript:alert(1)  ', '')).toBe('');
    expect(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe('#');
    expect(sanitizeHttpUrl('vbscript:msgbox(1)')).toBe('#');
    expect(sanitizeHttpUrl('file:///etc/passwd')).toBe('#');
    expect(sanitizeHttpUrl('java\tscript:alert(1)')).toBe('#');
    expect(sanitizeHttpUrl('https://example.com/\nfoo')).toBe('#');
    expect(sanitizeHttpUrl('/relative/path')).toBe('#');
    expect(sanitizeHttpUrl('//evil.example/path')).toBe('#');
    expect(sanitizeHttpUrl('')).toBe('#');
    expect(sanitizeHttpUrl(null)).toBe('#');
  });

  it('sanitizeYouTubeEmbedUrl strictly allows only HTTPS www.youtube.com/embed and www.youtube-nocookie.com/embed', () => {
    const validNocookie = 'https://www.youtube-nocookie.com/embed/RBnMJKW9PnQ?enablejsapi=1&rel=0';
    const validYoutube = 'https://www.youtube.com/embed/RBnMJKW9PnQ?autoplay=0';
    expect(sanitizeYouTubeEmbedUrl(validNocookie)).toBe(validNocookie);
    expect(sanitizeYouTubeEmbedUrl(validYoutube)).toBe(validYoutube);

    // Reject HTTP, non-YouTube origins, lookalike domains, path traversal, javascript:
    expect(sanitizeYouTubeEmbedUrl('http://www.youtube.com/embed/RBnMJKW9PnQ')).toBe('');
    expect(sanitizeYouTubeEmbedUrl('https://evil.example/embed/RBnMJKW9PnQ')).toBe('');
    expect(sanitizeYouTubeEmbedUrl('https://www.youtube.com.evil.com/embed/RBnMJKW9PnQ')).toBe('');
    expect(sanitizeYouTubeEmbedUrl('https://www.youtube.com/embed/../../evil')).toBe('');
    expect(sanitizeYouTubeEmbedUrl('https://www.youtube.com/watch?v=RBnMJKW9PnQ')).toBe('');
    expect(sanitizeYouTubeEmbedUrl('https://user:pass@www.youtube.com/embed/RBnMJKW9PnQ')).toBe('');
    expect(sanitizeYouTubeEmbedUrl('https://www.youtube.com:8443/embed/RBnMJKW9PnQ')).toBe('');
    expect(sanitizeYouTubeEmbedUrl('javascript:alert(1)')).toBe('');
  });

  it('isAllowedLocalHardwareHost allows loopback, RFC1918, and *.local with optional port, and rejects public hosts', () => {
    // Allowed
    expect(isAllowedLocalHardwareHost('localhost')).toBe(true);
    expect(isAllowedLocalHardwareHost('localhost:5000')).toBe(true);
    expect(isAllowedLocalHardwareHost('127.0.0.1')).toBe(true);
    expect(isAllowedLocalHardwareHost('127.0.0.1:5000')).toBe(true);
    expect(isAllowedLocalHardwareHost('::1')).toBe(true);
    expect(isAllowedLocalHardwareHost('[::1]')).toBe(true);
    expect(isAllowedLocalHardwareHost('[::1]:5000')).toBe(true);
    expect(isAllowedLocalHardwareHost('10.0.0.5')).toBe(true);
    expect(isAllowedLocalHardwareHost('10.255.255.1:81')).toBe(true);
    expect(isAllowedLocalHardwareHost('172.16.0.1')).toBe(true);
    expect(isAllowedLocalHardwareHost('172.31.255.254:5000')).toBe(true);
    expect(isAllowedLocalHardwareHost('192.168.4.1')).toBe(true);
    expect(isAllowedLocalHardwareHost('192.168.1.42:8080')).toBe(true);
    expect(isAllowedLocalHardwareHost('signcam.local')).toBe(true);
    expect(isAllowedLocalHardwareHost('esp32-hat.local:5000')).toBe(true);

    // Rejected: public IPs, public domains, AWS metadata, authority injection, bad ports
    expect(isAllowedLocalHardwareHost('8.8.8.8')).toBe(false);
    expect(isAllowedLocalHardwareHost('1.1.1.1:5000')).toBe(false);
    expect(isAllowedLocalHardwareHost('172.15.0.1')).toBe(false);
    expect(isAllowedLocalHardwareHost('172.32.0.1')).toBe(false);
    expect(isAllowedLocalHardwareHost('192.167.1.1')).toBe(false);
    expect(isAllowedLocalHardwareHost('169.254.169.254')).toBe(false);
    expect(isAllowedLocalHardwareHost('0.0.0.0')).toBe(false);
    expect(isAllowedLocalHardwareHost('evil.example')).toBe(false);
    expect(isAllowedLocalHardwareHost('localhost.evil.example')).toBe(false);
    expect(isAllowedLocalHardwareHost('signcam.local.evil.com')).toBe(false);
    expect(isAllowedLocalHardwareHost('127.0.0.1@evil.example')).toBe(false);
    expect(isAllowedLocalHardwareHost('192.168.1.1/steal')).toBe(false);
    expect(isAllowedLocalHardwareHost('192.168.1.1?x=1')).toBe(false);
    expect(isAllowedLocalHardwareHost('192.168.1.1#frag')).toBe(false);
    expect(isAllowedLocalHardwareHost('192.168.1.1:0')).toBe(false);
    expect(isAllowedLocalHardwareHost('192.168.1.1:70000')).toBe(false);
    expect(isAllowedLocalHardwareHost('192.168.01.1')).toBe(false);
    expect(isAllowedLocalHardwareHost('')).toBe(false);
    expect(isAllowedLocalHardwareHost(null)).toBe(false);
  });
});

describe('Phase 1 Security — C-03 & C-04 DOM XSS protections', () => {
  let origDocument;
  let origWindow;
  let origLocalStorage;
  let origNavigator;

  beforeEach(() => {
    origDocument = globalThis.document;
    origWindow = globalThis.window;
    origLocalStorage = globalThis.localStorage;
    origNavigator = globalThis.navigator;
    globalThis.localStorage = createMemoryStorage();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.document = origDocument;
    globalThis.window = origWindow;
    globalThis.localStorage = origLocalStorage;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      writable: true,
      value: origNavigator
    });
  });

  it('C-03: MobileControllerUI renders scan results and WS telemetry via safe DOM nodes without XSS', async () => {
    const xssPayload = '"><img src=x onerror=window.__xss=1>';
    const byId = new Map();
    const register = (id, tag = 'div') => {
      const n = createFakeNode(tag, { id });
      byId.set(id, n);
      return n;
    };

    const container = createFakeNode('div', { id: 'mc-container' });
    const scanBtn = register('mc-scan-btn', 'button');
    register('mc-connect-btn', 'button');
    register('mc-ip-input', 'input');
    const scanResults = register('mc-scan-results', 'div');
    register('mc-quality-slider', 'input');
    register('mc-quality-val', 'span');
    register('mc-led-on', 'button');
    register('mc-led-off', 'button');
    register('mc-reboot', 'button');
    register('mc-disconnect-btn', 'button');
    const statusEl = register('mc-device-status', 'div');

    globalThis.document = {
      getElementById: (id) => byId.get(id) || null,
      querySelectorAll: () => [],
      createElement: (tag) => createFakeNode(tag),
      createTextNode: (text) => createFakeTextNode(text)
    };

    vi.spyOn(ESP32Controller, 'scanNetwork').mockResolvedValue([
      { ip: '192.168.4.1', name: xssPayload }
    ]);

    const ui = new MobileControllerUI(container);
    await scanBtn.onclick();

    // Scan results must NOT use innerHTML or create <img> tags
    expect(scanResults.innerHTML).toBe('');
    expect(collectAllTags(scanResults)).toEqual(['BUTTON']);
    expect(scanResults.children[0].dataset.ip).toBe('192.168.4.1');
    expect(scanResults.children[0].textContent).toContain(xssPayload);

    // WS telemetry must reject XSS strings and build safe DOM nodes
    ui._updateDeviceStatus({
      temp: xssPayload,
      heap: 65536,
      rssi: '<script>alert(1)</script>',
      uptime: '"><img src=x onerror=1>',
      cam_ok: true
    });

    expect(statusEl.innerHTML).toBe('');
    expect(collectAllTags(statusEl)).not.toContain('IMG');
    expect(collectAllTags(statusEl)).not.toContain('SCRIPT');
    expect(statusEl.textContent).toContain('--°C');
    expect(statusEl.textContent).toContain('64 KB');
    expect(statusEl.textContent).toContain('-- dBm');
    expect(statusEl.textContent).toContain('--s');

    ui.destroy();
  });

  it('C-03: SettingsController BLE device list renders device.name via textContent without XSS', async () => {
    const xssName = '"><img src=x onerror=window.__xss=1>';
    const btnBtScan = createFakeNode('button', { id: 'btnBluetoothScan' });
    const listEl = createFakeNode('div', { id: 'bluetoothDeviceList' });

    globalThis.window = {
      addEventListener: vi.fn(),
      location: { protocol: 'https:', hostname: 'suachuadanhda-bnh.web.app' }
    };
    globalThis.document = {
      head: createFakeNode('head'),
      getElementById: (id) => {
        if (id === 'btnBluetoothScan') return btnBtScan;
        if (id === 'bluetoothDeviceList') return listEl;
        return null;
      },
      createElement: (tag) => createFakeNode(tag),
      createTextNode: (text) => createFakeTextNode(text)
    };
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      writable: true,
      value: {
        bluetooth: {
          requestDevice: vi.fn().mockResolvedValue({ name: xssName, id: 'ble-1' })
        }
      }
    });

    const app = {
      dom: { btnBluetoothScan: btnBtScan },
      showToast: vi.fn()
    };
    const ctrl = new SettingsController(app);
    ctrl.initWorkspace();

    btnBtScan.dispatchEvent('click');
    await Promise.resolve();
    await Promise.resolve();

    expect(listEl.innerHTML).toBe('');
    expect(collectAllTags(listEl)).not.toContain('IMG');
    expect(listEl.textContent).toContain(xssName);
  });

  it('C-04: ConversationHudService.renderQuickChips renders custom chips safely without innerHTML XSS', () => {
    const xssChip = '"><img src=x onerror=1>';
    globalThis.localStorage.setItem(
      'signcam_custom_chips',
      JSON.stringify([{ id: 'custom_1', vi: xssChip, en: xssChip }])
    );

    globalThis.document = {
      createElement: (tag) => createFakeNode(tag),
      createTextNode: (text) => createFakeTextNode(text),
      getElementById: () => null
    };

    const quickChipsRow = createFakeNode('div', { id: 'quickChipsRow' });
    const app = {
      dom: { quickChipsRow },
      tts: { speak: vi.fn() },
      deviceHub: { sendSpeakerCommand: vi.fn() },
      currentMode: 'translate'
    };

    const hud = new ConversationHudService(app);
    hud.renderQuickChips();

    expect(quickChipsRow.innerHTML).toBe('');
    expect(collectAllTags(quickChipsRow)).not.toContain('IMG');

    const customBtn = quickChipsRow.children.find(b => b.dataset.id === 'custom_1');
    expect(customBtn).toBeDefined();
    expect(customBtn.textContent).toBe(xssChip);
    expect(customBtn.dataset.vi).toBe(xssChip);

    const addBtn = quickChipsRow.children.find(b => b.id === 'btnAddCustomChip');
    expect(addBtn).toBeDefined();
  });

  it('C-04: VocabExplorer renders searchQuery empty state via textContent without XSS', () => {
    const xssQuery = '<img src=x onerror=alert(1)>';
    const grid = createFakeNode('div', { id: 'vocabCardsGrid' });
    const container = createFakeNode('div', { id: 'vocabExplorerContainer' });
    container.appendChild(grid);

    globalThis.document = {
      getElementById: (id) => (id === 'vocabExplorerContainer' ? container : null),
      createElement: (tag) => createFakeNode(tag),
      createTextNode: (text) => createFakeTextNode(text)
    };

    const explorer = new VocabExplorer('vocabExplorerContainer');
    explorer.searchQuery = xssQuery;
    explorer._renderCards();

    expect(grid.innerHTML).toBe('');
    expect(collectAllTags(grid)).not.toContain('IMG');
    expect(grid.textContent).toContain(xssQuery);
  });
});

describe('Phase 1 Security — C-04 & RT-FE-01 Tutor/Speech URL, iframe.src, postMessage & Curriculum Guard', () => {
  let origDocument;
  let origWindow;
  let origLocalStorage;

  beforeEach(() => {
    origDocument = globalThis.document;
    origWindow = globalThis.window;
    origLocalStorage = globalThis.localStorage;
    globalThis.localStorage = createMemoryStorage();
    globalThis.document = {
      createElement: (tag) => createFakeNode(tag),
      getElementById: () => null
    };
    globalThis.window = {
      location: { origin: 'https://suachuadanhda-bnh.web.app', protocol: 'https:' },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.document = origDocument;
    globalThis.window = origWindow;
    globalThis.localStorage = origLocalStorage;
  });

  it('RT-FE-01: resolveLessonVideoInfo and resolveSpeechVideoInfo reject arbitrary non-YouTube iframe URLs and javascript: videoUrl', () => {
    const evilLesson = {
      id: 'evil_1',
      youtubeUrl: 'https://evil.example/phish',
      videoUrl: 'javascript:alert(1)',
      isCustomVideo: true
    };
    const vslInfo = resolveLessonVideoInfo(evilLesson);
    expect(vslInfo.hasVideo).toBe(false);
    expect(vslInfo.embedUrl).toBe('');
    expect(vslInfo.directUrl).toBe('');

    const speechInfo = resolveSpeechVideoInfo(evilLesson);
    expect(speechInfo.hasVideo).toBe(false);
    expect(speechInfo.embedUrl).toBe('');
    expect(speechInfo.directUrl).toBe('');

    // Even with a valid YouTube ID, javascript: in videoUrl must NOT leak to directUrl
    const mixedLesson = {
      id: 'mixed_1',
      youtubeUrl: 'https://www.youtube.com/watch?v=RBnMJKW9PnQ',
      videoUrl: 'javascript:alert(1)//youtube.com/watch?v=RBnMJKW9PnQ',
      isCustomVideo: true
    };
    const mixedVsl = resolveLessonVideoInfo(mixedLesson);
    expect(mixedVsl.hasVideo).toBe(true);
    expect(mixedVsl.directUrl).toBe('https://www.youtube.com/watch?v=RBnMJKW9PnQ');
    expect(mixedVsl.directUrl.startsWith('https://')).toBe(true);
  });

  it('C-04 & RT-FE-01: TutorModeController blocks javascript: links, rejects non-YouTube embeds, and never uses postMessage("*")', () => {
    const postMessageSpy = vi.fn();
    const iframe = createFakeNode('iframe', { id: 'lessonYoutubeIframe' });
    iframe.contentWindow = { postMessage: postMessageSpy };
    const linkExternalCourse = createFakeNode('a', { id: 'linkExternalCourse' });
    const linkDirectYoutube = createFakeNode('a', { id: 'linkDirectYoutube' });
    const inputYoutubeLink = createFakeNode('input', { id: 'inputYoutubeLink' });
    const inputCourseLink = createFakeNode('input', { id: 'inputCourseLink' });

    const app = {
      dom: {
        lessonYoutubeIframe: iframe,
        linkExternalCourse,
        linkDirectYoutube,
        inputYoutubeLink,
        inputCourseLink,
        editLinkModal: createFakeNode('div')
      },
      showToast: vi.fn()
    };

    const ctrl = new TutorModeController(app);
    const lesson = ctrl.getAllLessons()[0];
    ctrl.activeLesson = lesson;

    // Reject javascript: courseUrl on save
    inputYoutubeLink.value = '';
    inputCourseLink.value = 'javascript:alert(1)';
    expect(ctrl.saveEditLessonLink()).toBe(false);

    // Reject non-YouTube URL on save
    inputYoutubeLink.value = 'https://evil.example/iframe-hijack';
    inputCourseLink.value = 'https://ced.org.vn';
    expect(ctrl.saveEditLessonLink()).toBe(false);

    // Loading a tampered lesson with javascript: courseUrl and evil embedUrl falls back safely
    ctrl.loadTutorLesson({
      ...lesson,
      youtubeUrl: 'https://evil.example/hijack',
      videoUrl: 'javascript:alert(1)',
      courseUrl: 'javascript:alert(2)',
      isCustomVideo: true
    });
    expect(iframe.src).toBe('');
    expect(linkExternalCourse.href).toBe('#');
    expect(linkDirectYoutube.href).toBe('#');

    // Valid YouTube embed uses strict targetOrigin (never '*')
    ctrl.loadTutorLesson({
      ...lesson,
      youtubeUrl: 'https://www.youtube.com/watch?v=RBnMJKW9PnQ',
      courseUrl: 'https://ced.org.vn/learn',
      isCustomVideo: true
    });
    expect(iframe.src).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/RBnMJKW9PnQ/);
    expect(linkExternalCourse.href).toBe('https://ced.org.vn/learn');

    iframe.dispatchEvent('load');
    expect(postMessageSpy).toHaveBeenCalledTimes(1);
    expect(postMessageSpy.mock.calls[0][1]).toBe('https://www.youtube-nocookie.com');
    expect(postMessageSpy.mock.calls[0][1]).not.toBe('*');

    ctrl.dispose();
  });

  it('C-04 & RT-FE-01: SpeechTutorController blocks javascript: links, rejects non-YouTube embeds, and never uses postMessage("*")', () => {
    const postMessageSpy = vi.fn();
    const iframe = createFakeNode('iframe', { id: 'speechYoutubeIframe' });
    iframe.contentWindow = { postMessage: postMessageSpy };
    const speechLinkExternalCourse = createFakeNode('a', { id: 'speechLinkExternalCourse' });
    const speechLinkDirectYoutube = createFakeNode('a', { id: 'speechLinkDirectYoutube' });
    const inputYoutubeLink = createFakeNode('input', { id: 'inputYoutubeLink' });
    const inputCourseLink = createFakeNode('input', { id: 'inputCourseLink' });

    const app = {
      dom: {
        speechYoutubeIframe: iframe,
        speechLinkExternalCourse,
        speechLinkDirectYoutube,
        inputYoutubeLink,
        inputCourseLink,
        editLinkModal: createFakeNode('div')
      },
      showToast: vi.fn()
    };

    const ctrl = new SpeechTutorController(app);
    const lesson = SpeechCurriculumManager.getLessons()[0];
    ctrl.activeSpeechLesson = lesson;

    // Reject javascript: courseUrl on save
    inputYoutubeLink.value = '';
    inputCourseLink.value = 'javascript:alert(1)';
    expect(ctrl.saveEditModal()).toBe(false);

    // Reject non-YouTube URL on save
    inputYoutubeLink.value = 'https://evil.example/embed';
    inputCourseLink.value = 'https://luyentu.com';
    expect(ctrl.saveEditModal()).toBe(false);

    // Tampered lesson with javascript: links cannot inject href or iframe.src
    ctrl.loadLesson({
      ...lesson,
      youtubeUrl: 'https://evil.example/hijack',
      videoUrl: 'javascript:alert(1)',
      courseUrl: 'javascript:alert(2)',
      isCustomVideo: true
    });
    expect(iframe.src).toBe('');
    expect(speechLinkExternalCourse.href).toBe('#');
    expect(speechLinkDirectYoutube.href).toBe('#');

    // Valid YouTube embed uses strict targetOrigin (never '*')
    ctrl.loadLesson({
      ...lesson,
      youtubeUrl: 'https://www.youtube.com/watch?v=K_PtYuP3MHc',
      courseUrl: 'https://luyentu.com/a',
      isCustomVideo: true
    });
    expect(iframe.src).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/K_PtYuP3MHc/);
    expect(speechLinkExternalCourse.href).toBe('https://luyentu.com/a');

    iframe.dispatchEvent('load');
    expect(postMessageSpy).toHaveBeenCalledTimes(1);
    expect(postMessageSpy.mock.calls[0][1]).toBe('https://www.youtube-nocookie.com');
    expect(postMessageSpy.mock.calls[0][1]).not.toBe('*');

    ctrl.dispose();
  });

  it('RT-FE-01: SpeechCurriculumManager guards against arbitrary property override (...found) and javascript: URLs', () => {
    const original = SpeechCurriculumManager.getLessonById('phoneme_a');
    globalThis.localStorage.setItem(
      'signcam_speech_lessons',
      JSON.stringify({
        phoneme_a: {
          title: 'HACKED TITLE',
          xpReward: 999999,
          youtubeUrl: 'javascript:alert(1)',
          videoUrl: 'javascript:alert(2)',
          courseUrl: 'javascript:alert(3)'
        }
      })
    );

    const loaded = SpeechCurriculumManager.getLessonById('phoneme_a');
    expect(loaded.title).toBe(original.title);
    expect(loaded.xpReward).toBe(original.xpReward);
    expect(loaded.youtubeUrl).toBe(original.youtubeUrl);
    expect(loaded.videoUrl).toBe(original.videoUrl);
    expect(loaded.courseUrl).toBe(original.courseUrl);
  });
});

describe('Phase 1 Security — RT-FE-02 & M-02 (tts.js hardware host guard & AudioContext cleanup)', () => {
  let origWindow;
  let origDocument;
  let origFetch;
  let origLocalStorage;

  beforeEach(() => {
    origWindow = globalThis.window;
    origDocument = globalThis.document;
    origFetch = globalThis.fetch;
    origLocalStorage = globalThis.localStorage;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.window = origWindow;
    globalThis.document = origDocument;
    globalThis.fetch = origFetch;
    globalThis.localStorage = origLocalStorage;
  });

  it('RT-FE-02: rejects public IPs and external domains in signcam_hardware_host and blocks all HTTP TTS/PCM exfiltration', async () => {
    const fetchSpy = vi.fn(() => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) }));
    globalThis.fetch = fetchSpy;
    globalThis.document = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
    globalThis.window = {
      location: { protocol: 'http:', hostname: 'localhost' },
      speechSynthesis: null
    };

    for (const badHost of ['8.8.8.8', 'evil.example', '127.0.0.1@evil.example', '169.254.169.254']) {
      globalThis.localStorage = createMemoryStorage({
        [ESP32_BRIDGE_OPTIN_KEY]: 'true',
        signcam_hardware_host: badHost
      });
      const tts = new TextToSpeechEngine();
      expect(tts._resolveHardwareBridgeHost()).toBeNull();
      const streamed = await tts._streamPcmToEsp32('Xin chào');
      expect(streamed).toBe(false);
      tts.setVolume(0.7);
    }

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('M-02: closes AudioContext in finally even when decodeAudioData rejects', async () => {
    const closeSpy = vi.fn(() => Promise.resolve());
    class FailingDecodeAudioContext {
      decodeAudioData() {
        return Promise.reject(new Error('corrupt mp3'));
      }
      close() {
        return closeSpy();
      }
    }

    globalThis.localStorage = createMemoryStorage({
      [ESP32_BRIDGE_OPTIN_KEY]: 'true',
      signcam_hardware_host: '192.168.1.50'
    });
    globalThis.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(16))
      })
    );
    globalThis.document = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
    globalThis.window = {
      location: { protocol: 'http:', hostname: 'localhost' },
      speechSynthesis: null,
      AudioContext: FailingDecodeAudioContext
    };

    const tts = new TextToSpeechEngine();
    const result = await tts._streamPcmToEsp32('Xin chào');
    expect(result).toBe(false);
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });
});
