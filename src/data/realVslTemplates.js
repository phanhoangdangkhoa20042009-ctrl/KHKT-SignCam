/**
 * Real VSL Templates: Lazy Loader cho bộ mẫu trọng tâm (Centroid Templates)
 * được huấn luyện từ tập dữ liệu thực tế VOYA_VSL (Kateht/VOYA_VSL - Hugging Face).
 * Thuật toán huấn luyện: Sakoe-Chiba DTW Barycenter Averaging (DBA).
 * Quy mô: 161 lớp từ vựng toàn diện (35 timesteps x 162 chiều).
 *
 * Payload 17.2 MB được tách ra `public/models/real_vsl_templates.json` để
 * không đóng gói vào startup JS bundle của Vite.
 */

export const REAL_VSL_METADATA = Object.freeze({
  dataset_source: 'HuggingFace Kateht/VOYA_VSL (Real Deaf Signers)',
  sequence_length: 35,
  feature_dim: 162,
  total_classes: 161,
  total_train_sequences: 1932,
  algorithm: 'Sakoe-Chiba DTW Barycenter Averaging (DBA)'
});

const TEMPLATES_PUBLIC_URL = '/models/real_vsl_templates.json';

let _cachedTemplates = null;
let _loadPromise = null;

async function readTemplatesFromNodeFs() {
  const fsModuleId = 'node:' + 'fs/promises';
  const pathModuleId = 'node:' + 'path';
  const [{ readFile }, { resolve }] = await Promise.all([
    import(/* @vite-ignore */ fsModuleId),
    import(/* @vite-ignore */ pathModuleId)
  ]);
  const filePath = resolve(process.cwd(), 'public', 'models', 'real_vsl_templates.json');
  const raw = await readFile(filePath, 'utf8');
  return JSON.parse(raw);
}

/**
 * Tải lười (lazy-load) toàn bộ 161 template trọng tâm VOYA_VSL.
 * - Trên trình duyệt: fetch('/models/real_vsl_templates.json')
 * - Trên Node/Vitest: đọc trực tiếp từ public/models/real_vsl_templates.json
 * @param {{ url?: string }} [options]
 * @returns {Promise<Record<string, any>>}
 */
export async function loadRealVslTemplates(options = {}) {
  if (_cachedTemplates) return _cachedTemplates;
  if (_loadPromise) return _loadPromise;

  const url = options.url || TEMPLATES_PUBLIC_URL;
  _loadPromise = (async () => {
    try {
      const isNodeRuntime = typeof process !== 'undefined' && Boolean(process.versions?.node);
      let payload;
      if (isNodeRuntime) {
        payload = await readTemplatesFromNodeFs();
      } else {
        if (typeof fetch !== 'function') {
          throw new Error('fetch is not available to load real VSL templates');
        }
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`Failed to load ${url}: HTTP ${res.status}`);
        }
        payload = await res.json();
      }
      const templates = payload && payload.templates ? payload.templates : payload;
      _cachedTemplates = templates || {};
      return _cachedTemplates;
    } catch (err) {
      _loadPromise = null;
      throw err;
    }
  })();

  return _loadPromise;
}

/**
 * Trả về danh sách 161 mẫu chuẩn hóa dùng cho DTW classifier & kiểm thử.
 * @returns {Promise<Array<Object>>}
 */
export async function getRealVslDataset() {
  const templates = await loadRealVslTemplates();
  const result = [];
  for (const [name, t] of Object.entries(templates)) {
    result.push({
      id: 'real_vsl_' + name,
      label: name,
      title: t.label_vi,
      spokenVi: t.label_vi,
      spokenEn: name,
      dialect: t.dialect,
      threshold: t.threshold,
      intraMean: t.intra_mean,
      intraStd: t.intra_std,
      isRealData: true,
      sequence: t.centroid
    });
  }
  return result;
}

export function clearRealVslTemplatesCache() {
  _cachedTemplates = null;
  _loadPromise = null;
}
