/**
 * Dataset Store: Quản lý kho mẫu cử chỉ tách biệt theo từng Chế độ (Mode-isolated)
 * - Tách riêng dataset_pov và dataset_observer để tránh nhận nhầm và chéo nhãn.
 * - Tự động nạp bộ mẫu cơ sở (Baseline Dataset) chất lượng cao khi khởi động lần đầu.
 * - Hỗ trợ Tự động nhân bản dữ liệu (Data Augmentation 4x): Gốc, Nhanh (+25%), Chậm (-25%), Nhiễu rung.
 * - Tự động đánh chỉ mục phân cấp cụm cử chỉ (Hierarchical Clustering) theo hình dáng bàn tay.
 * - Lưu trữ LocalStorage và Xuất / Nhập JSON.
 */

import { getBaselineDataset } from './defaultDataset.js';
import { getSequenceCluster } from '../recognition/clusters/handShapeCluster.js';

export const CLEAN_VSL_TEMPLATES_URL = '/models/vsl_clean_templates.json';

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

export class DatasetStore {
  constructor(storageKey = 'dataset_pov') {
    this.storageKey = storageKey;
    this.mode = inferModeFromStorageKey(storageKey);
    this.samples = [];
    this.realVslTemplates = [];
    this.hasRealVslTemplates = false;
    this._realTemplatesPromise = null;
    this.load();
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
        const count = this.setRealVslTemplates(payload, targetMode);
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

    const baseId = `${label}_${Date.now()}`;
    const cluster = extra.cluster || getSequenceCluster(sequence);

    // 1. Mẫu gốc
    this.samples.push({
      id: `${baseId}_orig`,
      label,
      title,
      cluster,
      spokenVi: extra.spokenVi,
      spokenEn: extra.spokenEn,
      tag: 'original',
      isCustom: true,
      sequence: sequence.map(f => [...f])
    });

    // 2. Mẫu Nhanh (Time warp fast +25%)
    const fastSeq = this._timeWarp(sequence, 1.25);
    this.samples.push({
      id: `${baseId}_fast`,
      label,
      title,
      cluster,
      spokenVi: extra.spokenVi,
      spokenEn: extra.spokenEn,
      tag: 'fast',
      isCustom: true,
      sequence: fastSeq
    });

    // 3. Mẫu Chậm (Time warp slow -25%)
    const slowSeq = this._timeWarp(sequence, 0.75);
    this.samples.push({
      id: `${baseId}_slow`,
      label,
      title,
      cluster,
      spokenVi: extra.spokenVi,
      spokenEn: extra.spokenEn,
      tag: 'slow',
      isCustom: true,
      sequence: slowSeq
    });

    // 4. Mẫu Nhiễu rung nhẹ (Gaussian-like spatial jitter)
    const jitterSeq = sequence.map(frame => 
      frame.map(val => val + (Math.random() - 0.5) * 0.015)
    );
    this.samples.push({
      id: `${baseId}_jitter`,
      label,
      title,
      cluster,
      spokenVi: extra.spokenVi,
      spokenEn: extra.spokenEn,
      tag: 'jitter',
      isCustom: true,
      sequence: jitterSeq
    });

    // 5. Mẫu tỷ lệ lớn hơn (+10% spatial scale)
    const scaleUpSeq = sequence.map(frame => 
      frame.map(val => val * 1.08)
    );
    this.samples.push({
      id: `${baseId}_scale_up`,
      label,
      title,
      cluster,
      spokenVi: extra.spokenVi,
      spokenEn: extra.spokenEn,
      tag: 'scale_up',
      isCustom: true,
      sequence: scaleUpSeq
    });

    // 6. Mẫu tỷ lệ nhỏ hơn (-10% spatial scale)
    const scaleDownSeq = sequence.map(frame => 
      frame.map(val => val * 0.92)
    );
    this.samples.push({
      id: `${baseId}_scale_down`,
      label,
      title,
      cluster,
      spokenVi: extra.spokenVi,
      spokenEn: extra.spokenEn,
      tag: 'scale_down',
      isCustom: true,
      sequence: scaleDownSeq
    });

    this.save();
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
