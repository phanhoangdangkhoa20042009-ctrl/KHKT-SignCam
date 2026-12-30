/**
 * EdgeDatabaseClient & SignCamLocalDB
 * - Lưu trữ bền vững cục bộ trên trình duyệt qua IndexedDB (vượt ngưỡng 5MB của localStorage,
 *   tự động fallback sang bộ nhớ RAM khi chạy môi trường Node/Vitest không có IndexedDB).
 * - Đồng bộ 2 chiều (REST /api/signs/sync, /api/lessons, /api/device/config, /api/sessions)
 *   với CSDL SQLite trên mạch Raspberry Pi 4 Model B (4GB) + Camera OV5647.
 * - Khóa bảo mật KHKT Local-Only: TUYỆT ĐỐI chỉ kết nối tới IP LAN cục bộ / signcam.local / localhost.
 */

import { isAllowedRpi4Host } from '../hardware/rpi4Controller.js';

const DB_NAME = 'SignCamEdgeDB';
const DB_VERSION = 1;
const STORES = ['sign_samples', 'lesson_catalog', 'device_config', 'sessions'];

/**
 * Chuẩn hóa địa chỉ HTTP cục bộ của Raspberry Pi 4B Edge Daemon, chặn mọi host ngoài mạng nội bộ.
 * @param {string} rawHostOrUrl - Ví dụ: '192.168.4.1', 'signcam.local:8080', 'http://192.168.4.1'
 * @returns {string} Chuỗi base URL không có dấu '/' cuối, ví dụ 'http://192.168.4.1'
 */
export function normalizeLocalEdgeHttpBase(rawHostOrUrl) {
  if (typeof rawHostOrUrl !== 'string' || !rawHostOrUrl.trim()) {
    throw new Error('Địa chỉ Edge Backend không được để trống.');
  }
  const trimmed = rawHostOrUrl.trim();
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)
    ? trimmed
    : `http://${trimmed}`;

  let parsed;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error(`Địa chỉ Edge Backend không hợp lệ: ${rawHostOrUrl}`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Giao thức không được hỗ trợ cho Edge Backend cục bộ: ${parsed.protocol}`);
  }
  if (parsed.username || parsed.password) {
    throw new Error('Không cho phép nhúng thông tin xác thực trong URL Edge Backend.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!isAllowedRpi4Host(hostname)) {
    throw new Error(
      `Chặn kết nối ngoài mạng cục bộ (KHKT Local-Only Policy): ${hostname}`
    );
  }

  const portPart = parsed.port ? `:${parsed.port}` : '';
  return `${parsed.protocol}//${hostname}${portPart}`;
}

export class SignCamLocalDB {
  constructor(options = {}) {
    this.dbName = options.dbName || DB_NAME;
    this.forceMemoryFallback = Boolean(options.forceMemoryFallback);
    this.idbFactory = options.idbFactory || (typeof indexedDB !== 'undefined' ? indexedDB : null);
    this._dbPromise = null;
    this._mem = {
      sign_samples: new Map(),
      lesson_catalog: new Map(),
      device_config: new Map(),
      sessions: [],
    };
  }

  get usesIndexedDb() {
    return Boolean(!this.forceMemoryFallback && this.idbFactory && typeof this.idbFactory.open === 'function');
  }

  _openDb() {
    if (!this.usesIndexedDb) return Promise.resolve(null);
    if (this._dbPromise) return this._dbPromise;

    this._dbPromise = new Promise((resolve, reject) => {
      const req = this.idbFactory.open(this.dbName, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('sign_samples')) {
          const store = db.createObjectStore('sign_samples', { keyPath: 'id' });
          store.createIndex('mode', 'cameraView', { unique: false });
          store.createIndex('updated_at_ms', 'updated_at_ms', { unique: false });
        }
        if (!db.objectStoreNames.contains('lesson_catalog')) {
          db.createObjectStore('lesson_catalog', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('device_config')) {
          db.createObjectStore('device_config', { keyPath: 'profile_id' });
        }
        if (!db.objectStoreNames.contains('sessions')) {
          db.createObjectStore('sessions', { keyPath: 'id', autoIncrement: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Không mở được IndexedDB SignCamEdgeDB'));
    });
    return this._dbPromise;
  }

  async _tx(storeName, mode, runner) {
    const db = await this._openDb();
    if (!db || !STORES.includes(storeName)) return null;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      let resultVal;
      try {
        const req = runner(store);
        if (req && 'onsuccess' in req) {
          req.onsuccess = () => {
            resultVal = req.result;
          };
        }
      } catch (err) {
        reject(err);
        return;
      }
      tx.oncomplete = () => resolve(resultVal);
      tx.onerror = () => reject(tx.error || new Error(`Lỗi giao dịch IndexedDB trên ${storeName}`));
    });
  }

  async putSignSample(sample) {
    if (!sample || !sample.id || !sample.label || !Array.isArray(sample.sequence)) {
      throw new Error('Mẫu ký hiệu lưu vào CSDL cục bộ thiếu id, label hoặc sequence.');
    }
    const normalized = {
      ...sample,
      cameraView: sample.cameraView === 'observer' ? 'observer' : 'pov',
      updated_at_ms: Number(sample.updated_at_ms || Date.now()),
    };
    if (!this.usesIndexedDb) {
      this._mem.sign_samples.set(normalized.id, normalized);
      return normalized;
    }
    await this._tx('sign_samples', 'readwrite', (store) => store.put(normalized));
    return normalized;
  }

  async putSignSamplesBulk(samples = []) {
    let saved = 0;
    for (const s of samples) {
      if (s && s.id && s.label && Array.isArray(s.sequence)) {
        await this.putSignSample(s);
        saved += 1;
      }
    }
    return saved;
  }

  async getSignSamples(mode = null) {
    let all;
    if (!this.usesIndexedDb) {
      all = Array.from(this._mem.sign_samples.values());
    } else {
      all = (await this._tx('sign_samples', 'readonly', (store) => store.getAll())) || [];
    }
    if (mode === 'pov' || mode === 'observer') {
      return all.filter((item) => (item.cameraView || 'pov') === mode);
    }
    return all;
  }

  async deleteSignSample(id) {
    if (!this.usesIndexedDb) {
      return this._mem.sign_samples.delete(id);
    }
    await this._tx('sign_samples', 'readwrite', (store) => store.delete(id));
    return true;
  }

  async putLessons(lessons = []) {
    if (!this.usesIndexedDb) {
      for (const l of lessons) {
        if (l && l.id) this._mem.lesson_catalog.set(l.id, { ...l });
      }
      return lessons.length;
    }
    const db = await this._openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('lesson_catalog', 'readwrite');
      const store = tx.objectStore('lesson_catalog');
      for (const l of lessons) {
        if (l && l.id) store.put({ ...l });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return lessons.length;
  }

  async getLessons() {
    if (!this.usesIndexedDb) {
      return Array.from(this._mem.lesson_catalog.values());
    }
    return (await this._tx('lesson_catalog', 'readonly', (store) => store.getAll())) || [];
  }

  async addSession(session = {}) {
    const entry = {
      created_at_ms: Date.now(),
      mode: session.mode === 'observer' ? 'observer' : 'pov',
      gloss_tokens: Array.isArray(session.gloss_tokens) ? session.gloss_tokens : [],
      sentence_vi: String(session.sentence_vi || ''),
      confidence: Number(session.confidence || 0),
    };
    if (!this.usesIndexedDb) {
      const id = this._mem.sessions.length + 1;
      this._mem.sessions.push({ id, ...entry });
      return id;
    }
    return this._tx('sessions', 'readwrite', (store) => store.add(entry));
  }

  async getSessions() {
    if (!this.usesIndexedDb) {
      return [...this._mem.sessions];
    }
    return (await this._tx('sessions', 'readonly', (store) => store.getAll())) || [];
  }

  async clearSessions() {
    if (!this.usesIndexedDb) {
      const count = this._mem.sessions.length;
      this._mem.sessions = [];
      return count;
    }
    await this._tx('sessions', 'readwrite', (store) => store.clear());
    return 0;
  }
}

export class EdgeDatabaseClient {
  constructor(options = {}) {
    this.localDb = options.localDb || new SignCamLocalDB();
    this.fetchImpl = options.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
  }

  _requireFetch() {
    if (typeof this.fetchImpl !== 'function') {
      throw new Error('Môi trường hiện tại không hỗ trợ fetch API.');
    }
    return this.fetchImpl;
  }

  async getHealth(host) {
    const base = normalizeLocalEdgeHttpBase(host);
    const res = await this._requireFetch()(`${base}/api/db/health`);
    if (!res.ok) throw new Error(`HTTP ${res.status} từ ${base}/api/db/health`);
    return res.json();
  }

  async getHardwareHealth(host, { timeoutMs = 3000 } = {}) {
    const base = normalizeLocalEdgeHttpBase(host);
    const init = {};
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' && timeoutMs > 0) {
      init.signal = AbortSignal.timeout(timeoutMs);
    }
    const res = await this._requireFetch()(`${base}/api/health/hardware`, init);
    if (!res.ok) throw new Error(`HTTP ${res.status} từ ${base}/api/health/hardware`);
    return res.json();
  }

  async getDeviceConfig(host) {
    const base = normalizeLocalEdgeHttpBase(host);
    const res = await this._requireFetch()(`${base}/api/device/config`);
    if (!res.ok) throw new Error(`HTTP ${res.status} khi đọc cấu hình RPi4B`);
    return res.json();
  }

  async updateDeviceConfig(host, patch) {
    const base = normalizeLocalEdgeHttpBase(host);
    const res = await this._requireFetch()(`${base}/api/device/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch || {}),
    });
    const data = await res.json();
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || `HTTP ${res.status} khi cập nhật cấu hình RPi4B`);
    }
    return data;
  }

  async syncSignSamples(host, { mode = 'pov', localSamples = [], sinceMs = 0 } = {}) {
    const base = normalizeLocalEdgeHttpBase(host);
    const normMode = mode === 'observer' ? 'observer' : 'pov';
    const idbSamples = await this.localDb.getSignSamples(normMode);

    const byId = new Map();
    for (const s of [...idbSamples, ...localSamples]) {
      if (!s || !s.id || !s.label || !Array.isArray(s.sequence)) continue;
      const prev = byId.get(s.id);
      const ts = Number(s.updated_at_ms || 0);
      if (!prev || ts >= Number(prev.updated_at_ms || 0)) {
        byId.set(s.id, {
          ...s,
          cameraView: normMode,
          isCustom: true,
          updated_at_ms: ts || Date.now(),
        });
      }
    }

    const payloadSamples = Array.from(byId.values());
    const res = await this._requireFetch()(`${base}/api/signs/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: normMode,
        since_ms: Number(sinceMs || 0),
        samples: payloadSamples,
      }),
    });

    const data = await res.json();
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || `HTTP ${res.status} khi đồng bộ mẫu VSL với RPi4B`);
    }

    const serverSamples = Array.isArray(data.server_samples) ? data.server_samples : [];
    await this.localDb.putSignSamplesBulk(serverSamples);

    return {
      ok: true,
      accepted: Number(data.accepted || 0),
      skippedOlder: Number(data.skipped_older || 0),
      serverSamples,
      syncedAtMs: Number(data.synced_at_ms || Date.now()),
    };
  }

  async syncLessons(host, lessons = []) {
    const base = normalizeLocalEdgeHttpBase(host);
    if (Array.isArray(lessons) && lessons.length > 0) {
      await this.localDb.putLessons(lessons);
      await this._requireFetch()(`${base}/api/lessons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lessons }),
      });
    }
    const res = await this._requireFetch()(`${base}/api/lessons`);
    if (!res.ok) throw new Error(`HTTP ${res.status} khi đồng bộ bài giảng từ RPi4B`);
    const data = await res.json();
    if (Array.isArray(data.lessons)) {
      await this.localDb.putLessons(data.lessons);
    }
    return data;
  }

  async clearAllSessions(host = null) {
    await this.localDb.clearSessions();
    if (host) {
      const base = normalizeLocalEdgeHttpBase(host);
      await this._requireFetch()(`${base}/api/sessions`, { method: 'DELETE' });
    }
    return { ok: true };
  }
}

export const defaultEdgeDbClient = new EdgeDatabaseClient();
