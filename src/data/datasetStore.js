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

export class DatasetStore {
  constructor(storageKey = 'dataset_pov') {
    this.storageKey = storageKey;
    this.samples = [];
    this.load();
  }

  setStorageKey(key) {
    this.storageKey = key;
    this.load();
  }

  load() {
    try {
      const baseline = (getBaselineDataset(this.storageKey) || []).map(s => ({ ...s, isBaseline: true }));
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
      this.samples = [...baseline, ...customSamples];

      // Đảm bảo mọi mẫu đều có trường cluster
      for (const s of this.samples) {
        if (!s.cluster && s.sequence) {
          s.cluster = getSequenceCluster(s.sequence);
        }
      }
    } catch (e) {
      console.warn('Lỗi đọc dataset từ localStorage:', e);
      this.samples = (getBaselineDataset(this.storageKey) || []).map(s => ({ ...s, isBaseline: true }));
    }
    return this.samples;
  }

  resetToDefault() {
    this.samples = (getBaselineDataset(this.storageKey) || []).map(s => ({ ...s, isBaseline: true }));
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
