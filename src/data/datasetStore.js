/**
 * Dataset Store: Quản lý kho mẫu cử chỉ tách biệt theo từng Chế độ (Mode-isolated)
 * - Tách riêng dataset_pov và dataset_observer để tránh nhận nhầm và chéo nhãn.
 * - Tự động nạp bộ mẫu cơ sở (Baseline Dataset) chất lượng cao khi khởi động lần đầu.
 * - Hỗ trợ Tự động nhân bản dữ liệu (Data Augmentation 4x): Gốc, Nhanh (+25%), Chậm (-25%), Nhiễu rung.
 * - Tự động đánh chỉ mục phân cấp cụm cử chỉ (Hierarchical Clustering) theo hình dáng bàn tay.
 * - Lưu trữ LocalStorage và Xuất / Nhập JSON.
 */

import { getBaselineDataset, lessonTemplateToSequence } from './defaultDataset.js';
import { SIGN_AVATAR_POSES } from './signLibrary.js';
import { VSL_LABEL_MAP } from './vslLabelMap.js';
import { getSequenceCluster } from '../recognition/clusters/handShapeCluster.js';
import { defaultEdgeDbClient } from './edgeDatabaseClient.js';

export const CLEAN_VSL_TEMPLATES_URL = '/models/vsl_clean_templates.json';
export const LESSON_TEMPLATES_URL = '/models/lesson_templates.json';

function inferModeFromStorageKey(storageKey = '') {
  return /observer/i.test(String(storageKey)) ? 'observer' : 'pov';
}

function isCorruptedLegacyVoyaPayload(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const meta = payload.metadata;
  if (meta && meta.total_classes === 161 && /DBA|Barycenter/i.test(String(meta.algorithm || ''))) {
    return true;
  }
  return false;
}

/**
 * Parse clean real VSL templates JSON payload.
 * Supports both `{ observer: [...], pov: [...] }` (vsl_clean_templates.json)
 * and flat `{ templates: [...] }` / array schemas.
 * Refuses corrupted legacy 161-class FaceMesh `real_vsl_templates.json`.
 */
export function parseCleanVslTemplatesPayload(payload, mode = 'observer') {
  if (!payload || isCorruptedLegacyVoyaPayload(payload)) {
    return [];
  }
  const normalizedMode = mode === 'observer' ? 'observer' : 'pov';
  let rawList = [];

  if (Array.isArray(payload)) {
    rawList = payload;
  } else if (Array.isArray(payload[normalizedMode])) {
    rawList = payload[normalizedMode];
  } else if (Array.isArray(payload.templates)) {
    rawList = payload.templates.filter((t) => {
      if (!t || typeof t !== 'object') return false;
      const view = String(t.camera_view || t.cameraView || t.featureLayout || '').toLowerCase();
      if (!view) return true;
      return normalizedMode === 'observer' ? view.includes('observer') : view.includes('pov');
    });
  } else {
    return [];
  }

  const featureLayout = normalizedMode === 'observer' ? 'observer' : 'pov';
  const out = [];
  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i];
    if (!item || typeof item !== 'object') continue;
    const seq = item.sequence || item.centroid;
    if (!Array.isArray(seq) || seq.length === 0 || !Array.isArray(seq[0]) || seq[0].length < 20) {
      continue;
    }
    const label = item.label || item.name || item.class_id;
    if (!label) continue;
    const title = item.label_vi || item.title || label;
    out.push({
      id: item.id || `real_vsl_${normalizedMode}_${label}_${i}`,
      label,
      title,
      spokenVi: item.spokenVi || item.label_vi || title,
      cameraView: normalizedMode,
      featureLayout,
      cluster: item.cluster || getSequenceCluster(seq),
      isBaseline: true,
      isRealVsl: true,
      isSynthetic: false,
      sequence: seq
    });
  }
  return out;
}

function resolveDisplayVi(poseKey) {
  if (SIGN_AVATAR_POSES[poseKey]?.name) return SIGN_AVATAR_POSES[poseKey].name;
  if (VSL_LABEL_MAP[poseKey]) return VSL_LABEL_MAP[poseKey];
  return poseKey.replace(/_/g, ' ');
}

/**
 * Parse Robot VSL lesson templates (`public/models/lesson_templates.json`)
 * thành các mẫu chuẩn 35x162 đồng bộ với bài giảng Robot VSL.
 */
export function parseLessonTemplatesPayload(payload, mode = 'pov', existingLabels = new Set()) {
  if (!payload || typeof payload !== 'object' || !payload.templates || typeof payload.templates !== 'object') {
    return [];
  }
  const normalizedMode = mode === 'observer' ? 'observer' : 'pov';
  const featureLayout = normalizedMode === 'observer' ? 'observer' : 'pov';
  const out = [];

  for (const [key, entry] of Object.entries(payload.templates)) {
    if (!entry || typeof entry !== 'object') continue;
    const label = entry.poseKey || key;
    if (!label || existingLabels.has(label)) continue;
    const seq = lessonTemplateToSequence(entry, normalizedMode);
    if (!Array.isArray(seq) || seq.length === 0) continue;

    const title = resolveDisplayVi(label);
    out.push({
      id: `lesson_vsl_${normalizedMode}_${label}`,
      label,
      title,
      spokenVi: title,
      cameraView: normalizedMode,
      featureLayout,
      cluster: getSequenceCluster(seq),
      isBaseline: true,
      isRealVsl: true,
      isRobotLessonTemplate: true,
      isSynthetic: false,
      sequence: seq
    });
    existingLabels.add(label);
  }
  return out;
}

export class DatasetStore {
  constructor(storageKey = 'dataset_pov') {
    this.storageKey = storageKey;
    this.mode = inferModeFromStorageKey(storageKey);
    this.samples = [];
    this.realVslTemplates = [];
    this.hasRealVslTemplates = false;
    this._realTemplatesPromise = null;
    this._edgeClient = defaultEdgeDbClient;
    this.load();
  }

  attachEdgeClient(edgeClient) {
    if (edgeClient) {
      this._edgeClient = edgeClient;
    }
    return this;
  }

  setStorageKey(key) {
    this.storageKey = key;
    this.mode = inferModeFromStorageKey(key);
    this.realVslTemplates = [];
    this.hasRealVslTemplates = false;
    this._realTemplatesPromise = null;
    this.load();
  }

  hasRealTemplates() {
    return Boolean(this.hasRealVslTemplates && this.realVslTemplates.length > 0);
  }

  _mergeSamples(baseline, customSamples) {
    return [...this.realVslTemplates, ...baseline, ...customSamples];
  }

  load() {
    try {
      const baseline = (getBaselineDataset(this.storageKey) || []).map(s => ({
        ...s,
        isBaseline: true,
        isSynthetic: true,
        isRealVsl: false
      }));
      let customSamples = [];
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(this.storageKey) : null;
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            customSamples = parsed.filter(s => s && (s.isCustom || !s.isBaseline));
          }
        } catch (pe) {
          console.warn('Lỗi phân tích cú pháp dataset:', pe);
        }
      }
      this.samples = this._mergeSamples(baseline, customSamples);

      // Đảm bảo mọi mẫu đều có trường cluster
      for (const s of this.samples) {
        if (!s.cluster && s.sequence) {
          s.cluster = getSequenceCluster(s.sequence);
        }
      }
    } catch (e) {
      console.warn('Lỗi đọc dataset từ localStorage:', e);
      const baseline = (getBaselineDataset(this.storageKey) || []).map(s => ({
        ...s,
        isBaseline: true,
        isSynthetic: true,
        isRealVsl: false
      }));
      this.samples = this._mergeSamples(baseline, []);
    }
    return this.samples;
  }

  setRealVslTemplates(templates, mode = this.mode) {
    const normalizedMode = mode === 'observer' ? 'observer' : 'pov';
    const parsed = Array.isArray(templates)
      ? parseCleanVslTemplatesPayload(templates, normalizedMode)
      : parseCleanVslTemplatesPayload(templates, normalizedMode);
    this.realVslTemplates = parsed;
    this.hasRealVslTemplates = parsed.length > 0;

    const syntheticAndCustom = this.samples.filter(s => !s?.isRealVsl);
    this.samples = [...this.realVslTemplates, ...syntheticAndCustom];
    return parsed.length;
  }

  /**
   * Lazy-load clean MediaPipe real VSL templates from `/models/vsl_clean_templates.json`.
   * NEVER loads corrupted FaceMesh `/models/real_vsl_templates.json`.
   */
  async loadRealVslTemplates(mode = this.mode, options = {}) {
    const targetMode = mode === 'observer' || mode === 'pov' ? mode : this.mode;
    const url = options.url || CLEAN_VSL_TEMPLATES_URL;
    if (/real_vsl_templates\.json/i.test(String(url))) {
      console.warn('[DatasetStore] Refusing to load corrupted legacy real_vsl_templates.json.');
      return { loaded: false, count: 0, mode: targetMode };
    }

    if (options.payload) {
      const count = this.setRealVslTemplates(options.payload, targetMode);
      return { loaded: count > 0, count, mode: targetMode };
    }

    if (!options.force && this.hasRealVslTemplates && this.mode === targetMode) {
      return { loaded: true, count: this.realVslTemplates.length, mode: targetMode };
    }

    if (this._realTemplatesPromise && !options.force) {
      return this._realTemplatesPromise;
    }

    this._realTemplatesPromise = (async () => {
      try {
        let payload = null;
        if (typeof options.loader === 'function') {
          payload = await options.loader(url, targetMode);
        } else if (typeof fetch === 'function') {
          const res = await fetch(url);
          if (!res || !res.ok) {
            return { loaded: false, count: 0, mode: targetMode };
          }
          payload = await res.json();
        } else {
          return { loaded: false, count: 0, mode: targetMode };
        }
        let count = this.setRealVslTemplates(payload, targetMode);
        // Bổ sung thêm các bài giảng Robot VSL từ `/models/lesson_templates.json` cho các nhãn chưa có trong clean templates
        if (!options.url && typeof fetch === 'function') {
          try {
            const lessonRes = await fetch(LESSON_TEMPLATES_URL);
            if (lessonRes && lessonRes.ok) {
              const lessonPayload = await lessonRes.json();
              const existingLabels = new Set(this.realVslTemplates.map(t => t.label));
              const extraLessons = parseLessonTemplatesPayload(lessonPayload, targetMode, existingLabels);
              if (extraLessons.length > 0) {
                this.realVslTemplates = [...this.realVslTemplates, ...extraLessons];
                this.hasRealVslTemplates = this.realVslTemplates.length > 0;
                const syntheticAndCustom = this.samples.filter(s => !s?.isRealVsl);
                this.samples = [...this.realVslTemplates, ...syntheticAndCustom];
                count = this.realVslTemplates.length;
              }
            }
          } catch (lessonErr) {
            console.warn('[DatasetStore] Optional lesson_templates sync skipped:', lessonErr);
          }
        }
        return { loaded: count > 0, count, mode: targetMode };
      } catch (err) {
        console.warn('[DatasetStore] Failed to lazy-load clean VSL templates:', err);
        return { loaded: false, count: 0, mode: targetMode };
      } finally {
        this._realTemplatesPromise = null;
      }
    })();

    return this._realTemplatesPromise;
  }

  resetToDefault() {
    const baseline = (getBaselineDataset(this.storageKey) || []).map(s => ({
      ...s,
      isBaseline: true,
      isSynthetic: true,
      isRealVsl: false
    }));
    this.samples = this._mergeSamples(baseline, []);
    this.save();
    return this.samples;
  }

  /**
   * Hydrate persisted custom user samples from IndexedDB (`_edgeClient.localDb.getSignSamples(this.mode)`)
   * so adaptive 1-3 sample user calibration survives browser reloads even beyond localStorage 5MB limits.
   * @returns {Promise<number>} Number of hydrated custom samples merged into `this.samples`
   */
  async hydrateFromIndexedDB() {
    if (!this._edgeClient?.localDb || typeof this._edgeClient.localDb.getSignSamples !== 'function') {
      return 0;
    }
    try {
      const persisted = await this._edgeClient.localDb.getSignSamples(this.mode);
      if (!Array.isArray(persisted) || persisted.length === 0) return 0;
      const existingIds = new Set(this.samples.map((s) => s?.id).filter(Boolean));
      let added = 0;
      for (const item of persisted) {
        if (!item || !item.id || !item.label || item.isUserPrototype) continue;
        if (!Array.isArray(item.sequence) || item.sequence.length === 0) continue;
        if (existingIds.has(item.id)) continue;
        this.samples.push({
          ...item,
          cluster: item.cluster || getSequenceCluster(item.sequence),
          isCustom: true,
          isBaseline: false,
        });
        existingIds.add(item.id);
        added += 1;
      }
      return added;
    } catch {
      return 0;
    }
  }

  save() {
    try {
      if (typeof localStorage !== 'undefined') {
        const customOnly = this.samples.filter(s => s && (s.isCustom || !s.isBaseline));
        localStorage.setItem(this.storageKey, JSON.stringify(customOnly));
      }
    } catch (e) {
      console.warn('Lỗi lưu dataset vào localStorage:', e);
    }
  }

  getSamples() {
    return this.samples;
  }

  getSampleCounts() {
    const counts = {};
    for (const s of this.samples) {
      counts[s.label] = (counts[s.label] || 0) + 1;
    }
    return counts;
  }

  addSampleWithAugmentation(label, title, sequence, extra = {}) {
    if (!sequence || sequence.length === 0) return;

    const nowMs = Date.now();
    const baseId = `${label}_${nowMs}`;
    const cluster = extra.cluster || getSequenceCluster(sequence);
    const commonMeta = {
      label,
      title,
      cluster,
      cameraView: this.mode,
      featureLayout: this.mode,
      spokenVi: extra.spokenVi,
      spokenEn: extra.spokenEn,
      isCustom: true,
      updated_at_ms: nowMs,
    };

    const newBatch = [
      { id: `${baseId}_orig`, ...commonMeta, tag: 'original', sequence: sequence.map(f => [...f]) },
      { id: `${baseId}_fast`, ...commonMeta, tag: 'fast', sequence: this._timeWarp(sequence, 1.25) },
      { id: `${baseId}_slow`, ...commonMeta, tag: 'slow', sequence: this._timeWarp(sequence, 0.75) },
      {
        id: `${baseId}_jitter`,
        ...commonMeta,
        tag: 'jitter',
        sequence: sequence.map(frame => frame.map(val => val + (Math.random() - 0.5) * 0.015)),
      },
      {
        id: `${baseId}_scale_up`,
        ...commonMeta,
        tag: 'scale_up',
        sequence: sequence.map(frame => frame.map(val => val * 1.08)),
      },
      {
        id: `${baseId}_scale_down`,
        ...commonMeta,
        tag: 'scale_down',
        sequence: sequence.map(frame => frame.map(val => val * 0.92)),
      },
    ];

    this.samples.push(...newBatch);
    this.save();
    if (this._edgeClient?.localDb) {
      void this._edgeClient.localDb.putSignSamplesBulk(newBatch).catch(() => {});
    }
  }

  /**
   * Đồng bộ 2 chiều kho mẫu tùy chỉnh (custom VSL samples) giữa trình duyệt (IndexedDB + DatasetStore)
   * và CSDL SQLite trên mạch Raspberry Pi 4 Model B + Camera OV5647.
   */
  async syncWithEdgeBackend(host = '192.168.4.1', options = {}) {
    if (!this._edgeClient) {
      throw new Error('DatasetStore chưa được gắn EdgeDatabaseClient.');
    }
    const customLocal = this.samples.filter(s => s && (s.isCustom || !s.isBaseline));
    const report = await this._edgeClient.syncSignSamples(host, {
      mode: this.mode,
      localSamples: customLocal,
      sinceMs: options.sinceMs || 0,
    });

    const nonCustom = this.samples.filter(s => s && s.isBaseline && !s.isCustom);
    const mergedCustomMap = new Map();
    for (const s of customLocal) {
      if (s?.id) mergedCustomMap.set(s.id, s);
    }
    for (const srv of report.serverSamples) {
      if (!srv?.id || !Array.isArray(srv.sequence)) continue;
      mergedCustomMap.set(srv.id, {
        ...srv,
        cluster: srv.cluster || getSequenceCluster(srv.sequence),
        isCustom: true,
        isBaseline: false,
      });
    }
    this.samples = [...nonCustom, ...Array.from(mergedCustomMap.values())];
    this.save();
    return report;
  }

  _timeWarp(seq, speedFactor) {
    const origLen = seq.length;
    const res = [];
    for (let i = 0; i < origLen; i++) {
      const origIndex = Math.min(origLen - 1, Math.floor(Math.pow(i / (origLen - 1), speedFactor) * (origLen - 1)));
      res.push([...seq[origIndex]]);
    }
    return res;
  }

  deleteSample(id) {
    this.samples = this.samples.filter(s => s.id !== id);
    this.save();
  }

  clearAll() {
    this.samples = [];
    this.save();
  }

  exportJson() {
    return JSON.stringify(this.samples, null, 2);
  }

  importJson(jsonStr) {
    try {
      const data = JSON.parse(jsonStr);
      if (Array.isArray(data)) {
        this.samples = data;
        this.save();
        return true;
      }
    } catch (e) {
      console.warn('Lỗi import dataset:', e);
    }
    return false;
  }
}
