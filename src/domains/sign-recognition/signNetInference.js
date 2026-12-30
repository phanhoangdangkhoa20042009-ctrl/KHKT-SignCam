/**
 * SignNetInference: Web Runtime ONNX Inference Engine cho KHKT SignCam
 * Mô hình nơ-ron 1D-CNN + Bi-LSTM (290K tham số, Lưỡng góc nhìn POV & Góc 3).
 * Nhận diện 161 lớp từ vựng VSL chuẩn hóa từ dữ liệu người Điếc VOYA_VSL.
 * Hỗ trợ WebGL / WASM on-device 60 FPS với phiên bản lượng tử hóa INT8.
 */

export const DEFAULT_CLEAN_MODEL_PATH = '/models/signnet_vsl_int8.onnx';
export const DEFAULT_CLEAN_MANIFEST_PATH = '/models/signnet_vsl_manifest.json';

export const VSL_36_LABELS = [
  'ban_hang', 'banh_mi', 'buoi_trua', 'can_khong', 'cham_soc_suc_khoe', 'chao_moi_nguoi',
  'con_ga', 'con_gau', 'con_heo', 'con_rua', 'con_su_tu', 'con_vit',
  'dia_chi', 'dung_khong', 'ghen_ti', 'giup_do', 'hoi', 'huou_cao_co',
  'khoi_benh', 'khong_cho', 'khong_nen', 'khong_nghe_loi', 'khong_quen', 'ki_ten',
  'mua_dong', 'my_tom', 'nham', 'phai_khong', 'tam_biet', 'thich_thu',
  'thoi_quen', 'thuong_yeu', 'toi_yeu_ban', 'tre_con_con_nit', 'tu_choi', 'vui_mung'
];

export const VSL_161_LABELS = [
  "dia_chi_bac", "dia_chi_nam", "dia_chi_trung", "tinh", "tiep_tan", "nhan_vien",
  "mien_dien_nuoc_mi_an_ma_bac", "mien_dien_nuoc_mi_an_ma_nam", "mien_dien_nuoc_mi_an_ma_trung",
  "ma_cao", "do_thai", "a_rap_nuoc_a_rap", "phuong_tay", "phuong_dong", "du_bai_nuoc_du_bai",
  "albania_nuoc_albania", "nguoi_nuoc_ngoai", "nhap_khau", "tuy_hoa", "quy_nhon", "hap_dan",
  "noi_da_ga", "ghen_ti_bac", "ghen_ti_nam", "ghen_ti_trung", "lung_tung_bac", "lung_tung_nam",
  "lung_tung_trung", "hoi_dau", "cuoi_nhech_mep", "cuoi_vo_bung", "tham_an_bac", "tham_an_nam",
  "tham_an_trung", "them", "them_ro_dai", "dung_dau_hang_dau", "thoi_quen_bac", "thoi_quen_nam",
  "thoi_quen_trung", "khuyen_khich", "khong_nghe_loi_bac", "khong_nghe_loi_nam", "khong_nghe_loi_trung",
  "ai_cho", "khong_cho_bac", "khong_cho_nam", "khong_cho_trung", "khong_can", "khong_nen_bac",
  "khong_nen_nam", "khong_nen_trung", "buc_minh", "tu_giac", "mu_chu", "vo_tinh", "tet_han_thuc_bac",
  "tet_han_thuc_nam", "tet_han_thuc_trung", "gio", "ngay_quoc_te_phu_nu_8_3_bac",
  "ngay_quoc_te_phu_nu_8_3_nam", "ngay_quoc_te_phu_nu_8_3_trung", "ngay_giai_phong_thu_do_10_10_bac",
  "ngay_giai_phong_thu_do_10_10_nam", "ngay_giai_phong_thu_do_10_10_trung",
  "ngay_giai_phong_mien_nam_30_4_bac", "ngay_giai_phong_mien_nam_30_4_nam",
  "ngay_giai_phong_mien_nam_30_4_trung", "ngay_nguoi_khuyet_tat_viet_nam_18_4_bac",
  "ngay_nguoi_khuyet_tat_viet_nam_18_4_nam", "ngay_nguoi_khuyet_tat_viet_nam_18_4_trung",
  "ngay_nguoi_khuyet_tat_the_gioi_3_12_bac", "ngay_nguoi_khuyet_tat_the_gioi_3_12_nam",
  "ngay_nguoi_khuyet_tat_the_gioi_3_12_trung", "le_halloween_31_10_bac", "le_halloween_31_10_nam",
  "le_halloween_31_10_trung", "ngay_phu_nu_viet_nam_20_10_bac", "ngay_phu_nu_viet_nam_20_10_nam",
  "ngay_phu_nu_viet_nam_20_10_trung", "ngay_thuong_binh_liet_si_27_7_bac",
  "ngay_thuong_binh_liet_si_27_7_nam", "ngay_thuong_binh_liet_si_27_7_trung",
  "ngay_gio_to_hung_vuong_am_lich_10_3_bac", "ngay_gio_to_hung_vuong_am_lich_10_3_nam",
  "ngay_gio_to_hung_vuong_am_lich_10_3_trung", "ngay_ngon_ngu_ki_hieu_quoc_te_23_9_bac",
  "ngay_ngon_ngu_ki_hieu_quoc_te_23_9_nam", "ngay_ngon_ngu_ki_hieu_quoc_te_23_9_trung",
  "tuan_le_nguoi_diec_the_gioi_bac", "tuan_le_nguoi_diec_the_gioi_nam",
  "tuan_le_nguoi_diec_the_gioi_trung", "ngay_cua_me_bac", "ngay_cua_me_nam", "ngay_cua_me_trung",
  "ngay_cua_cha_bac", "ngay_cua_cha_nam", "ngay_cua_cha_trung", "ngay_gia_dinh_viet_nam_28_6_bac",
  "ngay_gia_dinh_viet_nam_28_6_nam", "ngay_gia_dinh_viet_nam_28_6_trung",
  "ngay_thay_thuoc_viet_nam_bac", "ngay_thay_thuoc_viet_nam_nam", "ngay_thay_thuoc_viet_nam_trung",
  "ngay_thanh_lap_quan_doi_nhan_dan_viet_nam_bac", "ngay_thanh_lap_quan_doi_nhan_dan_viet_nam_nam",
  "ngay_thanh_lap_quan_doi_nhan_dan_viet_nam_trung", "con_ca_sau", "nham_bac", "nham_nam",
  "nham_trung", "dong_bang_song_cuu_long", "dong_bang_song_hong", "dong_bang_duyen_hai_mien_trung",
  "buon_tham", "mach_bac", "mach_nam", "mach_trung", "vo_duyen_bac", "vo_duyen_nam", "vo_duyen_trung",
  "ti_hi_mat", "kip_thoi", "boi_roi", "hu_via", "suyt", "suyt_bac", "suyt_nam", "suyt_trung",
  "ca_voi", "ca_kiem", "duoi_ca", "duoi_chuot", "bit_tet_bo_bac", "bit_tet_bo_nam", "bit_tet_bo_trung",
  "sup", "sup_lo", "my_tom_bac", "my_tom_nam", "my_tom_trung", "my_van_than_bac", "my_y_bac",
  "my_y_nam", "my_y_trung", "bun_mam", "bun_cha", "bun_ngan", "bun_oc", "bun_dau_bac", "xoi_gac",
  "xoi_ga", "chao_suon", "com_rang", "nhan_manh", "dao_dien", "thi_nghiem", "cam_trai",
  "kha_nang", "ky_nang"
];

/**
 * Hàm kích hoạt Softmax trên mảng Logits
 * @param {Float32Array|Array<number>} logits
 * @param {Float32Array} [out] - Optional preallocated output buffer (zero-alloc)
 * @returns {Float32Array} probabilities
 */
export function softmax(logits, out = null) {
  const n = logits.length;
  let maxVal = -Infinity;
  for (let i = 0; i < n; i++) {
    if (logits[i] > maxVal) maxVal = logits[i];
  }

  const exp = (out && out.length === n) ? out : new Float32Array(n);
  let sum = 0.0;
  for (let i = 0; i < n; i++) {
    const val = Math.exp(logits[i] - maxVal);
    exp[i] = val;
    sum += val;
  }

  const invSum = sum > 0 ? 1 / sum : 0;
  for (let i = 0; i < n; i++) {
    exp[i] *= invSum;
  }
  return exp;
}

function isCleanVsl36ModelPath(modelPath) {
  if (typeof modelPath !== 'string') {
    return false;
  }
  const cleanPath = modelPath.split(/[?#]/)[0];
  return /(?:^|\/)signnet_vsl(?:_int8|_fp32)?\.onnx$/i.test(cleanPath);
}

export function deriveManifestPath(modelPath) {
  if (typeof modelPath !== 'string' || !modelPath.trim()) {
    return null;
  }
  const cleanPath = modelPath.split(/[?#]/)[0];
  if (!/\.onnx$/i.test(cleanPath)) {
    return null;
  }
  if (isCleanVsl36ModelPath(cleanPath)) {
    return cleanPath.replace(/signnet_vsl(?:_int8|_fp32)?\.onnx$/i, 'signnet_vsl_manifest.json');
  }
  return cleanPath.replace(/\.onnx$/i, '.manifest.json');
}

function isLegacyVsl161ModelPath(modelPath) {
  if (typeof modelPath !== 'string') {
    return false;
  }
  const cleanPath = modelPath.split(/[?#]/)[0];
  return /(?:^|\/)signnet(?:_int8|_fp32)?\.onnx$/i.test(cleanPath);
}

export class SignNetInference {
  constructor(options = {}) {
    this.sequenceLength = options.sequenceLength || 35;
    this.featureDim = options.featureDim || 162;

    this.session = null;
    this.ort = options.ort || (typeof window !== 'undefined' ? window.ort : null);
    this.manifestLoader = typeof options.manifestLoader === 'function' ? options.manifestLoader : null;
    this._explicitManifestPath = options.manifestPath || null;
    this.manifestPath = this._explicitManifestPath;
    this.manifest = null;
    this._explicitInputName = options.inputName || null;
    this._explicitOutputName = options.outputName || null;
    this.inputName = this._explicitInputName;
    this.outputName = this._explicitOutputName;
    this.featureLayout = options.featureLayout || 'observer_162';
    this.supportedViews = [];
    this.labelsVi = {};
    this.calibrationTemperature = 1.0;
    this.prototypes = [];
    this.embeddingOutputName = options.embeddingOutputName || null;
    this._explicitFullVocabOutputName = options.fullVocabOutputName || null;
    this.fullVocabOutputName = this._explicitFullVocabOutputName;
    this.fullVocabLabels = Array.isArray(options.fullVocabLabels) ? options.fullVocabLabels.slice() : [];
    this.fullVocabNumClasses = this.fullVocabLabels.length;
    this.fullVocabCalibrationTemperature = 1.0;

    // M4 fix: Default to clean leak-free MediaPipe model (/models/signnet_vsl_int8.onnx + signnet_vsl_manifest.json),
    // NEVER the corrupted FaceMesh legacy /models/signnet_int8.onnx unless explicitly requested.
    const useSignNet2 = typeof localStorage !== 'undefined' && localStorage.getItem('signnet2_enabled') === 'true';
    this.modelPath = options.modelPath || (useSignNet2 ? '/models/signnet2_int8.onnx' : DEFAULT_CLEAN_MODEL_PATH);

    this._hasExplicitLabels = false;
    this._labelSource = 'unloaded_manifest';
    this.labels = [];
    this.numClasses = 0;

    if (options.manifest && Array.isArray(options.manifest.labels) && options.manifest.labels.length > 0) {
      this._hasExplicitLabels = true;
      this.applyManifest(options.manifest);
    } else if (Array.isArray(options.labels) && options.labels.length > 0) {
      this.labels = options.labels.slice();
      this.numClasses = options.numClasses || this.labels.length;
      this._hasExplicitLabels = true;
      this._labelSource = 'explicit';
    } else if (isCleanVsl36ModelPath(this.modelPath) && (!options.numClasses || options.numClasses === VSL_36_LABELS.length)) {
      this.labels = VSL_36_LABELS.slice();
      this.numClasses = VSL_36_LABELS.length;
      this._labelSource = 'default_vsl_36';
      this.manifestPath = this._explicitManifestPath || DEFAULT_CLEAN_MANIFEST_PATH;
      this.supportedViews = ['observer_162', 'pov_162_30_70deg'];
    } else if (isLegacyVsl161ModelPath(this.modelPath) && (!options.numClasses || options.numClasses === VSL_161_LABELS.length)) {
      this.labels = VSL_161_LABELS;
      this.numClasses = VSL_161_LABELS.length;
      this._labelSource = 'default_vsl_161';
      this.featureLayout = options.featureLayout || 'observer';
    } else {
      this.numClasses = options.numClasses || 0;
    }

    // Preallocated scratch buffers (zero per-inference Float32Array/Int32Array allocation)
    this._flatBuf = new Float32Array(this.sequenceLength * this.featureDim);
    this._expBuf = new Float32Array(Math.max(1, this.numClasses || VSL_36_LABELS.length));
    this._scaledLogitsBuf = new Float32Array(Math.max(1, this.numClasses || VSL_36_LABELS.length));
    this._topIndices = new Int32Array(8);
    this._topProbs = new Float64Array(8);
    this._fullVocabExpBuf = this.fullVocabNumClasses > 0 ? new Float32Array(this.fullVocabNumClasses) : null;
    this._fullVocabScaledLogitsBuf = this.fullVocabNumClasses > 0 ? new Float32Array(this.fullVocabNumClasses) : null;
    this._fullVocabTopIndices = new Int32Array(8);
    this._fullVocabTopProbs = new Float64Array(8);
  }

  /**
   * Áp dụng manifest JSON đi kèm mô hình ONNX (labels, inputName, outputName, featureLayout, dims)
   */
  applyManifest(manifest) {
    if (!manifest || typeof manifest !== 'object' || !Array.isArray(manifest.labels) || manifest.labels.length === 0) {
      throw new TypeError('[SignNetInference] Manifest khong hop le: can mang labels khong rong.');
    }

    this.labels = manifest.labels.slice();
    this.numClasses = Number.isInteger(manifest.numClasses) && manifest.numClasses > 0
      ? manifest.numClasses
      : this.labels.length;

    const manifestSeqLen = manifest.sequenceLength ?? manifest.seqLen;
    if (Number.isInteger(manifestSeqLen) && manifestSeqLen > 0) {
      this.sequenceLength = manifestSeqLen;
    }
    if (Number.isInteger(manifest.featureDim) && manifest.featureDim > 0) {
      this.featureDim = manifest.featureDim;
    }
    this.inputName = (typeof manifest.inputName === 'string' && manifest.inputName.trim())
      ? manifest.inputName.trim()
      : this._explicitInputName;
    this.outputName = (typeof manifest.outputName === 'string' && manifest.outputName.trim())
      ? manifest.outputName.trim()
      : this._explicitOutputName;
    if (typeof manifest.featureLayout === 'string' && manifest.featureLayout.trim()) {
      this.featureLayout = manifest.featureLayout.trim();
    }
    this.supportedViews = Array.isArray(manifest.supportedViews)
      ? manifest.supportedViews.slice()
      : (this.featureLayout ? [this.featureLayout] : []);
    this.labelsVi = (manifest.labelsVi && typeof manifest.labelsVi === 'object')
      ? { ...manifest.labelsVi }
      : {};
    const temp = Number(manifest.calibrationTemperature);
    this.calibrationTemperature = (Number.isFinite(temp) && temp > 0.05 && temp <= 10.0) ? temp : 1.0;
    if (typeof manifest.embeddingOutputName === 'string' && manifest.embeddingOutputName.trim()) {
      this.embeddingOutputName = manifest.embeddingOutputName.trim();
    }
    this.fullVocabOutputName = (typeof manifest.fullVocabOutputName === 'string' && manifest.fullVocabOutputName.trim())
      ? manifest.fullVocabOutputName.trim()
      : this._explicitFullVocabOutputName;
    if (Array.isArray(manifest.fullVocabLabels) && manifest.fullVocabLabels.length > 0) {
      this.fullVocabLabels = manifest.fullVocabLabels.slice();
      this.fullVocabNumClasses = Number.isInteger(manifest.fullVocabNumClasses) && manifest.fullVocabNumClasses > 0
        ? manifest.fullVocabNumClasses
        : this.fullVocabLabels.length;
    } else {
      this.fullVocabLabels = [];
      this.fullVocabNumClasses = 0;
    }
    const fvTemp = Number(manifest.fullVocabCalibrationTemperature);
    this.fullVocabCalibrationTemperature = (Number.isFinite(fvTemp) && fvTemp > 0.05 && fvTemp <= 10.0) ? fvTemp : 1.0;
    if (Array.isArray(manifest.prototypes)) {
      this.setPrototypes(manifest.prototypes);
    } else if (manifest.classPrototypes && typeof manifest.classPrototypes === 'object') {
      this.setPrototypes(manifest.classPrototypes);
    }

    this.manifest = manifest;
    this._labelSource = 'manifest';

    const totalElements = this.sequenceLength * this.featureDim;
    if (!this._flatBuf || this._flatBuf.length !== totalElements) {
      this._flatBuf = new Float32Array(totalElements);
    }
    if (!this._expBuf || this._expBuf.length !== this.numClasses) {
      this._expBuf = new Float32Array(Math.max(1, this.numClasses));
    }
    if (!this._scaledLogitsBuf || this._scaledLogitsBuf.length !== this.numClasses) {
      this._scaledLogitsBuf = new Float32Array(Math.max(1, this.numClasses));
    }
    if (this.fullVocabNumClasses > 0) {
      if (!this._fullVocabExpBuf || this._fullVocabExpBuf.length !== this.fullVocabNumClasses) {
        this._fullVocabExpBuf = new Float32Array(this.fullVocabNumClasses);
      }
      if (!this._fullVocabScaledLogitsBuf || this._fullVocabScaledLogitsBuf.length !== this.fullVocabNumClasses) {
        this._fullVocabScaledLogitsBuf = new Float32Array(this.fullVocabNumClasses);
      }
    } else {
      this._fullVocabExpBuf = null;
      this._fullVocabScaledLogitsBuf = null;
    }
    return true;
  }

  /**
   * Nạp file manifest JSON đi kèm mô hình ONNX (ví dụ: signnet2_int8.manifest.json)
   */
  async loadManifest(manifestPath, loaderOverride = null) {
    if (typeof manifestPath !== 'string' || !manifestPath.trim()) {
      return false;
    }

    try {
      let data = null;
      const loader = loaderOverride || this.manifestLoader;
      if (loader) {
        data = await loader(manifestPath);
      } else if (typeof fetch === 'function') {
        const res = await fetch(manifestPath);
        if (!res || !res.ok) {
          return false;
        }
        const contentType = res.headers && typeof res.headers.get === 'function'
          ? (res.headers.get('content-type') || '')
          : '';
        if (contentType && !contentType.toLowerCase().includes('json')) {
          return false;
        }
        data = await res.json();
      } else {
        return false;
      }

      if (!data || !Array.isArray(data.labels) || data.labels.length === 0) {
        return false;
      }
      this.applyManifest(data);
      this.manifestPath = manifestPath;
      return true;
    } catch (_err) {
      return false;
    }
  }

  /**
   * Khởi tạo và nạp phiên làm việc ONNX Runtime cùng manifest nhãn tương ứng
   */
  async loadModel(modelPath = this.modelPath, ortOverride = null, loadOptions = {}) {
    const ort = ortOverride || this.ort;
    if (!ort || !ort.InferenceSession) {
      console.warn('[SignNetInference] ONNX Runtime chua san sang khi loadModel: SignNet chua chay, chi DTW/static tiep tuc, KHONG dich bang Mock/Fallback.');
      return false;
    }

    const opts = loadOptions && typeof loadOptions === 'object' ? loadOptions : {};

    try {
      if (opts.manifest) {
        this.applyManifest(opts.manifest);
        this._hasExplicitLabels = true;
      } else if (Array.isArray(opts.labels) && opts.labels.length > 0) {
        this.labels = opts.labels.slice();
        this.numClasses = opts.numClasses || this.labels.length;
        this._labelSource = 'explicit';
        this._hasExplicitLabels = true;
        if (this._expBuf.length !== this.numClasses) {
          this._expBuf = new Float32Array(this.numClasses);
        }
      } else if (!this._hasExplicitLabels) {
        const resolvedManifestPath = opts.manifestPath || this._explicitManifestPath || deriveManifestPath(modelPath);
        const manifestLoaded = await this.loadManifest(resolvedManifestPath, opts.manifestLoader);
        if (!manifestLoaded) {
          this.manifest = null;
          this.manifestPath = this._explicitManifestPath;
          this.inputName = this._explicitInputName;
          this.outputName = this._explicitOutputName;
          this.fullVocabOutputName = this._explicitFullVocabOutputName;
          this.fullVocabLabels = [];
          this.fullVocabNumClasses = 0;
          this.fullVocabCalibrationTemperature = 1.0;
          this._fullVocabExpBuf = null;
          this._fullVocabScaledLogitsBuf = null;
          if (isCleanVsl36ModelPath(modelPath)) {
            this.labels = VSL_36_LABELS.slice();
            this.numClasses = VSL_36_LABELS.length;
            this._labelSource = 'default_vsl_36';
            this.supportedViews = ['observer_162', 'pov_162_30_70deg'];
          } else if (isLegacyVsl161ModelPath(modelPath)) {
            this.labels = VSL_161_LABELS;
            this.numClasses = VSL_161_LABELS.length;
            this._labelSource = 'default_vsl_161';
            this.supportedViews = ['observer_162'];
          } else {
            this.labels = [];
            this.numClasses = 0;
            this._labelSource = 'unloaded_manifest';
            this.supportedViews = [];
            console.warn(`[SignNetInference] Khong tim thay manifest JSON cho model ${modelPath} — tu choi anh xa nham sang VSL_161_LABELS.`);
          }
        }
      }

      this.session = await ort.InferenceSession.create(modelPath, {
        executionProviders: ['wasm', 'webgl', 'cpu'],
        graphOptimizationLevel: 'all',
      });
      this.modelPath = modelPath;
      return true;
    } catch (err) {
      console.error('[SignNetInference] Lỗi khi nạp ONNX session:', err);
      return false;
    }
  }

  isReady() {
    return this.session !== null;
  }

  getLabel(index) {
    if (index >= 0 && index < this.labels.length) {
      return this.labels[index];
    }
    return 'unknown';
  }

  getFullVocabLabel(index) {
    if (index >= 0 && index < this.fullVocabLabels.length) {
      return this.fullVocabLabels[index];
    }
    return 'unknown';
  }

  hasDualHead() {
    return this.fullVocabLabels.length > 0 && Boolean(this.fullVocabOutputName);
  }

  getLabelVi(label) {
    if (!label) return '';
    return (this.labelsVi && this.labelsVi[label]) || label;
  }

  /**
   * Register open-vocab prototype embeddings (supports 150-300+ classes, never hard-capped at 36).
   * Accepts either Array<{ label, embedding, labelVi? }> or Record<label, number[]>.
   */
  setPrototypes(prototypes) {
    const normalized = [];
    const pushEntry = (label, vec, labelVi = null) => {
      if (!label || !vec || typeof vec.length !== 'number' || vec.length === 0) return;
      let normSq = 0;
      const arr = new Float32Array(vec.length);
      for (let i = 0; i < vec.length; i++) {
        const v = Number(vec[i]) || 0;
        arr[i] = v;
        normSq += v * v;
      }
      const norm = Math.sqrt(normSq);
      if (norm > 1e-8) {
        for (let i = 0; i < arr.length; i++) arr[i] /= norm;
      }
      normalized.push({ label: String(label), embedding: arr });
      if (labelVi && typeof labelVi === 'string' && !this.labelsVi[label]) {
        this.labelsVi[label] = labelVi;
      }
    };

    if (Array.isArray(prototypes)) {
      for (const item of prototypes) {
        if (item && typeof item === 'object') {
          pushEntry(item.label || item.slug || item.id, item.embedding || item.vector, item.labelVi || item.label_vi);
        }
      }
    } else if (prototypes && typeof prototypes === 'object') {
      for (const [label, vec] of Object.entries(prototypes)) {
        if (Array.isArray(vec) || vec instanceof Float32Array) {
          pushEntry(label, vec);
        } else if (vec && typeof vec === 'object' && (vec.embedding || vec.vector)) {
          pushEntry(label, vec.embedding || vec.vector, vec.labelVi || vec.label_vi);
        }
      }
    }
    this.prototypes = normalized;
    return this.prototypes.length;
  }

  /**
   * Extract L2-normalized neural embedding for a 35x162 sequence (used for 1-3 sample adaptive user calibration).
   * @param {Array<Array<number>|Float32Array>} sequence
   * @returns {Promise<Float32Array|null>}
   */
  async extractEmbedding(sequence) {
    if (!this.session || !this.session.run || !sequence || sequence.length !== this.sequenceLength) {
      return null;
    }
    const featDim = this.featureDim;
    const totalElements = this.sequenceLength * featDim;
    if (!this._flatBuf || this._flatBuf.length !== totalElements) {
      this._flatBuf = new Float32Array(totalElements);
    }
    for (let t = 0; t < this.sequenceLength; t++) {
      const frame = sequence[t];
      if (!frame || frame.length !== featDim) return null;
      const offset = t * featDim;
      if (frame instanceof Float32Array) {
        this._flatBuf.set(frame, offset);
      } else {
        for (let d = 0; d < featDim; d++) this._flatBuf[offset + d] = frame[d];
      }
    }
    const tensor = this.ort && this.ort.Tensor
      ? new this.ort.Tensor('float32', this._flatBuf, [1, this.sequenceLength, featDim])
      : { data: this._flatBuf, dims: [1, this.sequenceLength, featDim], type: 'float32' };
    const inputName = this.inputName || (this.session.inputNames && this.session.inputNames[0]) || 'landmarks';
    const output = await this.session.run({ [inputName]: tensor });
    const embTensor = (this.embeddingOutputName && output[this.embeddingOutputName]) || output.embedding || output.embedding_96 || output.embeddings || null;
    if (!embTensor || !embTensor.data || embTensor.data.length === 0) return null;
    const out = new Float32Array(embTensor.data.length);
    let normSq = 0;
    for (let i = 0; i < embTensor.data.length; i++) {
      const v = Number(embTensor.data[i]) || 0;
      out[i] = v;
      normSq += v * v;
    }
    const norm = Math.sqrt(normSq);
    if (norm > 1e-8) {
      for (let i = 0; i < out.length; i++) out[i] /= norm;
    }
    return out;
  }

  /**
   * Adaptive User Calibration (1-3 samples): incrementally enrolls a user's personal hand/angle
   * prototype via L2-normalized moving average and persists it to IndexedDB (`localDb`).
   * @param {string} label
   * @param {Float32Array|Array<number>|Array<Array<number>|Float32Array>} sequenceOrEmbedding
   * @param {{ labelVi?: string, localDb?: object, cameraView?: string }} [options]
   */
  async enrollUserPrototype(label, sequenceOrEmbedding, options = {}) {
    const cleanLabel = String(label || '').trim();
    if (!cleanLabel || !sequenceOrEmbedding) return null;

    let emb = null;
    if (Array.isArray(sequenceOrEmbedding) && Array.isArray(sequenceOrEmbedding[0]) || (Array.isArray(sequenceOrEmbedding) && sequenceOrEmbedding[0] instanceof Float32Array)) {
      emb = await this.extractEmbedding(sequenceOrEmbedding);
    } else if (typeof sequenceOrEmbedding.length === 'number' && sequenceOrEmbedding.length > 0) {
      emb = new Float32Array(sequenceOrEmbedding.length);
      let normSq = 0;
      for (let i = 0; i < sequenceOrEmbedding.length; i++) {
        const v = Number(sequenceOrEmbedding[i]) || 0;
        emb[i] = v;
        normSq += v * v;
      }
      const norm = Math.sqrt(normSq);
      if (norm > 1e-8) {
        for (let i = 0; i < emb.length; i++) emb[i] /= norm;
      }
    }
    if (!emb || emb.length === 0) return null;

    const existingIdx = this.prototypes.findIndex((p) => p.label === cleanLabel && p.isUserEnrolled);
    let finalEmb = emb;
    let sampleCount = 1;
    if (existingIdx >= 0 && this.prototypes[existingIdx].embedding.length === emb.length) {
      const prev = this.prototypes[existingIdx];
      sampleCount = (prev.sampleCount || 1) + 1;
      const blended = new Float32Array(emb.length);
      let normSq = 0;
      for (let i = 0; i < emb.length; i++) {
        const v = (prev.embedding[i] * (sampleCount - 1) + emb[i]) / sampleCount;
        blended[i] = v;
        normSq += v * v;
      }
      const norm = Math.sqrt(normSq);
      if (norm > 1e-8) {
        for (let i = 0; i < blended.length; i++) blended[i] /= norm;
      }
      finalEmb = blended;
      this.prototypes[existingIdx] = {
        label: cleanLabel,
        embedding: finalEmb,
        isUserEnrolled: true,
        sampleCount
      };
    } else {
      // Replace any base prototype for the same label or append new user prototype
      const baseIdx = this.prototypes.findIndex((p) => p.label === cleanLabel);
      const entry = { label: cleanLabel, embedding: finalEmb, isUserEnrolled: true, sampleCount };
      if (baseIdx >= 0) this.prototypes[baseIdx] = entry;
      else this.prototypes.push(entry);
    }

    if (options.labelVi && typeof options.labelVi === 'string') {
      this.labelsVi[cleanLabel] = options.labelVi;
    }

    const localDb = options.localDb || null;
    if (localDb && typeof localDb.putSignSample === 'function') {
      await localDb.putSignSample({
        id: `user_proto_${cleanLabel}`,
        label: cleanLabel,
        labelVi: options.labelVi || this.labelsVi[cleanLabel] || cleanLabel,
        cameraView: options.cameraView === 'observer' ? 'observer' : 'pov',
        isUserPrototype: true,
        sampleCount,
        embedding: Array.from(finalEmb),
        sequence: [],
        updated_at_ms: Date.now()
      }).catch(() => {});
    }

    return { label: cleanLabel, sampleCount, embedding: finalEmb, isUserEnrolled: true };
  }

  /**
   * Hydrate persisted user-enrolled prototypes from IndexedDB (`localDb.getSignSamples()`).
   */
  async loadUserPrototypesFromIndexedDB(options = {}) {
    const localDb = options.localDb || null;
    if (!localDb || typeof localDb.getSignSamples !== 'function') return 0;
    try {
      const records = await localDb.getSignSamples();
      if (!Array.isArray(records)) return 0;
      let loaded = 0;
      for (const rec of records) {
        if (!rec || !rec.isUserPrototype || !rec.label || !Array.isArray(rec.embedding) || rec.embedding.length === 0) {
          continue;
        }
        const arr = new Float32Array(rec.embedding.length);
        let normSq = 0;
        for (let i = 0; i < rec.embedding.length; i++) {
          arr[i] = Number(rec.embedding[i]) || 0;
          normSq += arr[i] * arr[i];
        }
        const norm = Math.sqrt(normSq);
        if (norm > 1e-8) {
          for (let i = 0; i < arr.length; i++) arr[i] /= norm;
        }
        const entry = {
          label: String(rec.label),
          embedding: arr,
          isUserEnrolled: true,
          sampleCount: Number(rec.sampleCount) || 1
        };
        const idx = this.prototypes.findIndex((p) => p.label === entry.label);
        if (idx >= 0) this.prototypes[idx] = entry;
        else this.prototypes.push(entry);
        if (rec.labelVi) this.labelsVi[entry.label] = rec.labelVi;
        loaded++;
      }
      return loaded;
    } catch {
      return 0;
    }
  }

  _matchEmbeddingPrototypes(embeddingData, topK = 5) {
    if (!embeddingData || !embeddingData.length || this.prototypes.length === 0) return [];
    const dim = embeddingData.length;
    let normSq = 0;
    for (let i = 0; i < dim; i++) {
      const v = embeddingData[i];
      normSq += v * v;
    }
    const norm = Math.sqrt(normSq);
    if (norm < 1e-8) return [];

    const scored = [];
    const tau = 0.14;
    let maxSim = -Infinity;
    for (let i = 0; i < this.prototypes.length; i++) {
      const p = this.prototypes[i];
      if (p.embedding.length !== dim) continue;
      let dot = 0;
      for (let d = 0; d < dim; d++) {
        dot += (embeddingData[d] / norm) * p.embedding[d];
      }
      if (dot > maxSim) maxSim = dot;
      scored.push({ label: p.label, cosine: dot, isUserEnrolled: Boolean(p.isUserEnrolled) });
    }
    if (scored.length === 0) return [];

    let sumExp = 0;
    for (let i = 0; i < scored.length; i++) {
      const w = Math.exp((scored[i].cosine - maxSim) / tau);
      scored[i].w = w;
      sumExp += w;
    }
    scored.sort((a, b) => b.cosine - a.cosine);
    const invSum = sumExp > 0 ? 1 / sumExp : 0;
    return scored.slice(0, Math.max(1, topK)).map((item) => {
      const prob = Number((item.w * invSum).toFixed(4));
      const cos01 = Math.max(0, Math.min(1, (item.cosine + 1) * 0.5));
      const conf = Number(Math.min(0.99, Math.max(0.01, prob * 0.55 + cos01 * 0.45)).toFixed(4));
      return {
        label: item.label,
        confidence: conf,
        score: prob,
        prob,
        cosine: Number(item.cosine.toFixed(4)),
        ...(item.isUserEnrolled ? { isUserEnrolled: true } : {})
      };
    });
  }

  supportsPovView() {
    if (Array.isArray(this.supportedViews) && this.supportedViews.some(v => /pov/i.test(String(v)))) {
      return true;
    }
    if (this.manifest && Array.isArray(this.manifest.supportedViews)) {
      return this.manifest.supportedViews.some(v => /pov/i.test(String(v)));
    }
    return false;
  }

  /**
   * Dự đoán nhãn VSL từ chuỗi cử chỉ (T frames x 162 chiều)
   * @param {Array<Array<number>>|Float32Array} sequence
   * @param {{ topK?: number, k?: number }} [options]
   * @returns {Promise<{label: string, classIndex: number, confidence: number, margin: number, top3: Array<{label: string, classIndex: number, prob: number}>, topK: Array<{label: string, classIndex: number, confidence: number, score: number, prob: number}>, topCandidates: Array<{label: string, classIndex: number, confidence: number, score: number, prob: number}>}>}
   */
  async predict(sequence, options = {}) {
    if (!sequence || sequence.length !== this.sequenceLength) {
      throw new Error(`Kích thước chuỗi đầu vào không hợp lệ: Cần đúng ${this.sequenceLength} frames (hiện tại: ${sequence ? sequence.length : 0})`);
    }

    // Định dạng phẳng 1 x 35 x 162 (tái sử dụng buffer cấp phát sẵn)
    const totalElements = this.sequenceLength * this.featureDim;
    if (!this._flatBuf || this._flatBuf.length !== totalElements) {
      this._flatBuf = new Float32Array(totalElements);
    }
    const flatData = this._flatBuf;
    const featDim = this.featureDim;

    for (let t = 0; t < this.sequenceLength; t++) {
      const frame = sequence[t];
      if (!frame || frame.length !== featDim) {
        throw new Error(`Frame ${t} không đủ ${featDim} chiều đặc trưng.`);
      }
      const offset = t * featDim;
      if (frame instanceof Float32Array) {
        flatData.set(frame, offset);
      } else {
        for (let d = 0; d < featDim; d++) {
          flatData[offset + d] = frame[d];
        }
      }
    }

    let logits;
    let embeddingData = null;
    let fullVocabLogits = null;

    if (this.session && this.session.run) {
      const tensor = this.ort && this.ort.Tensor
        ? new this.ort.Tensor('float32', flatData, [1, this.sequenceLength, featDim])
        : { data: flatData, dims: [1, this.sequenceLength, featDim], type: 'float32' };

      const inputName = this.inputName || (this.session.inputNames && this.session.inputNames[0]) || 'landmarks';
      const feeds = { [inputName]: tensor };
      const output = await this.session.run(feeds);
      const outTensor = (this.outputName && output[this.outputName]) || output.fine_output || output.logits || output.logits_36 || Object.values(output)[0];
      logits = outTensor.data;
      const embTensor = (this.embeddingOutputName && output[this.embeddingOutputName]) || output.embedding || output.embedding_96 || output.embeddings || null;
      if (embTensor && embTensor.data) {
        embeddingData = embTensor.data;
      }
      const fvTensor = (this.fullVocabOutputName && output[this.fullVocabOutputName]) || output.logits_full_vocab || null;
      if (fvTensor && fvTensor.data && fvTensor.data.length > 0) {
        fullVocabLogits = fvTensor.data;
      }
    } else {
      throw new Error('[SignNetInference] ONNX model chưa sẵn sàng — không dịch bằng Mock/Fallback. Hãy chờ loadModel() hoàn tất và kiểm tra trạng thái REAL trên UI.');
    }

    if (!this.labels || this.labels.length === 0 || this.labels.length !== logits.length) {
      throw new Error(
        `[SignNetInference] Sai lệch bảng nhãn cho ${this.modelPath}: model xuất ${logits.length} lớp nhưng bảng nhãn hiện có ${this.labels ? this.labels.length : 0} nhãn. Cần nạp manifest JSON đi kèm hoặc truyền mảng labels khớp số lớp.`
      );
    }

    if (!this._expBuf || this._expBuf.length !== logits.length) {
      this._expBuf = new Float32Array(logits.length);
    }
    const temp = this.calibrationTemperature > 0.05 ? this.calibrationTemperature : 1.0;
    let scaledLogits = logits;
    if (Math.abs(temp - 1.0) > 1e-4) {
      if (!this._scaledLogitsBuf || this._scaledLogitsBuf.length !== logits.length) {
        this._scaledLogitsBuf = new Float32Array(logits.length);
      }
      scaledLogits = this._scaledLogitsBuf;
      const invTemp = 1 / temp;
      for (let i = 0; i < logits.length; i++) {
        scaledLogits[i] = logits[i] * invTemp;
      }
    }
    const probs = softmax(scaledLogits, this._expBuf);

    // Tìm Top-K (mặc định k = 5) trong O(N * k) một lượt duyệt không sort toàn mảng (zero-GC buffer reuse)
    const len = probs.length;
    const requestedK = Number.isInteger(options?.topK)
      ? options.topK
      : (Number.isInteger(options?.k) ? options.k : 5);
    const k = Math.max(1, Math.min(len, requestedK));
    if (!this._topIndices || this._topIndices.length < k) {
      this._topIndices = new Int32Array(k);
      this._topProbs = new Float64Array(k);
    }
    const topIndices = this._topIndices;
    const topProbs = this._topProbs;
    for (let j = 0; j < k; j++) {
      topIndices[j] = -1;
      topProbs[j] = -Infinity;
    }

    for (let i = 0; i < len; i++) {
      const p = probs[i];
      if (p > topProbs[k - 1]) {
        let pos = k - 1;
        while (pos > 0 && p > topProbs[pos - 1]) {
          topProbs[pos] = topProbs[pos - 1];
          topIndices[pos] = topIndices[pos - 1];
          pos--;
        }
        topProbs[pos] = p;
        topIndices[pos] = i;
      }
    }

    const topK = [];
    for (let j = 0; j < k; j++) {
      const idx = topIndices[j];
      if (idx >= 0) {
        const pRounded = Number(topProbs[j].toFixed(4));
        topK.push({
          label: this.getLabel(idx),
          classIndex: idx,
          confidence: pRounded,
          score: pRounded,
          prob: pRounded
        });
      }
    }

    const top3 = topK.slice(0, 3).map(({ label, classIndex, prob }) => ({
      label,
      classIndex,
      prob
    }));

    const idx1 = topIndices[0];
    const top1Prob = idx1 >= 0 ? topProbs[0] : 0;
    const top2Prob = k > 1 && topIndices[1] >= 0 ? topProbs[1] : 0;
    const margin = Number((top1Prob - top2Prob).toFixed(4));

    const prototypeCandidates = embeddingData ? this._matchEmbeddingPrototypes(embeddingData, k) : [];

    // Dual-Head Open-Vocab decoding (`logits_full_vocab`) using preallocated Zero-GC typed arrays
    let fullVocabTopK = null;
    let fullVocabPrediction = null;
    if (fullVocabLogits && this.fullVocabLabels.length === fullVocabLogits.length) {
      const fvLen = fullVocabLogits.length;
      if (!this._fullVocabExpBuf || this._fullVocabExpBuf.length !== fvLen) {
        this._fullVocabExpBuf = new Float32Array(fvLen);
      }
      const fvTemp = this.fullVocabCalibrationTemperature > 0.05 ? this.fullVocabCalibrationTemperature : 1.0;
      let fvScaled = fullVocabLogits;
      if (Math.abs(fvTemp - 1.0) > 1e-4) {
        if (!this._fullVocabScaledLogitsBuf || this._fullVocabScaledLogitsBuf.length !== fvLen) {
          this._fullVocabScaledLogitsBuf = new Float32Array(fvLen);
        }
        fvScaled = this._fullVocabScaledLogitsBuf;
        const invFvTemp = 1 / fvTemp;
        for (let i = 0; i < fvLen; i++) {
          fvScaled[i] = fullVocabLogits[i] * invFvTemp;
        }
      }
      const fvProbs = softmax(fvScaled, this._fullVocabExpBuf);
      const fvK = Math.max(1, Math.min(fvLen, requestedK));
      if (!this._fullVocabTopIndices || this._fullVocabTopIndices.length < fvK) {
        this._fullVocabTopIndices = new Int32Array(fvK);
        this._fullVocabTopProbs = new Float64Array(fvK);
      }
      const fvTopIdx = this._fullVocabTopIndices;
      const fvTopProbs = this._fullVocabTopProbs;
      for (let j = 0; j < fvK; j++) {
        fvTopIdx[j] = -1;
        fvTopProbs[j] = -Infinity;
      }
      for (let i = 0; i < fvLen; i++) {
        const p = fvProbs[i];
        if (p > fvTopProbs[fvK - 1]) {
          let pos = fvK - 1;
          while (pos > 0 && p > fvTopProbs[pos - 1]) {
            fvTopProbs[pos] = fvTopProbs[pos - 1];
            fvTopIdx[pos] = fvTopIdx[pos - 1];
            pos--;
          }
          fvTopProbs[pos] = p;
          fvTopIdx[pos] = i;
        }
      }
      fullVocabTopK = [];
      for (let j = 0; j < fvK; j++) {
        const idx = fvTopIdx[j];
        if (idx >= 0) {
          const pRounded = Number(fvTopProbs[j].toFixed(4));
          fullVocabTopK.push({
            label: this.getFullVocabLabel(idx),
            classIndex: idx,
            confidence: pRounded,
            score: pRounded,
            prob: pRounded
          });
        }
      }
      const fvIdx1 = fvTopIdx[0];
      const fvP1 = fvIdx1 >= 0 ? fvTopProbs[0] : 0;
      const fvP2 = fvK > 1 && fvTopIdx[1] >= 0 ? fvTopProbs[1] : 0;
      fullVocabPrediction = {
        label: this.getFullVocabLabel(fvIdx1),
        classIndex: fvIdx1,
        confidence: Number(fvP1.toFixed(4)),
        margin: Number((fvP1 - fvP2).toFixed(4))
      };
    }

    // Priority order:
    //   1. Personal user-enrolled prototype (1-3 sample IndexedDB calibration, cosine >= 0.80)
    //   2. Dual-Head `logits_full_vocab` (when explicitly preferred OR confident open-vocab sign while core-36 is uncertain)
    //   3. Open-vocab embedding prototype override (cosine >= 0.86 & core-36 uncertain < 0.45)
    //   4. Core-36 closed-set `logits` (100% backward compatible default)
    let finalLabel = this.getLabel(idx1);
    let finalClassIndex = idx1;
    let finalConfidence = Number(top1Prob.toFixed(4));
    let finalMargin = margin;
    let finalTopK = topK;
    let predictionHead = 'logits_36';

    const userProtoMatch = prototypeCandidates.length > 0 && prototypeCandidates[0].isUserEnrolled && prototypeCandidates[0].cosine >= 0.80;
    const preferFullVocab = Boolean(options?.preferFullVocab);
    const fullVocabConfidentOov = Boolean(
      fullVocabPrediction
      && fullVocabPrediction.confidence >= 0.55
      && fullVocabPrediction.margin >= 0.12
      && (preferFullVocab || (top1Prob < 0.55 && fullVocabPrediction.confidence > top1Prob + 0.08))
    );
    const openVocabProtoMatch = prototypeCandidates.length > 0 && prototypeCandidates[0].cosine >= 0.86 && top1Prob < 0.45;

    if (userProtoMatch) {
      const pBest = prototypeCandidates[0];
      const pSecond = prototypeCandidates[1] || null;
      finalLabel = pBest.label;
      finalClassIndex = this.labels.indexOf(finalLabel);
      finalConfidence = pBest.confidence;
      finalMargin = Number(Math.max(0, pBest.confidence - (pSecond ? pSecond.confidence : 0)).toFixed(4));
      finalTopK = prototypeCandidates;
      predictionHead = 'user_prototype';
    } else if (fullVocabConfidentOov) {
      finalLabel = fullVocabPrediction.label;
      finalClassIndex = this.labels.indexOf(finalLabel);
      finalConfidence = fullVocabPrediction.confidence;
      finalMargin = fullVocabPrediction.margin;
      finalTopK = fullVocabTopK;
      predictionHead = 'logits_full_vocab';
    } else if (openVocabProtoMatch) {
      const pBest = prototypeCandidates[0];
      const pSecond = prototypeCandidates[1] || null;
      finalLabel = pBest.label;
      finalClassIndex = this.labels.indexOf(finalLabel);
      finalConfidence = pBest.confidence;
      finalMargin = Number(Math.max(0, pBest.confidence - (pSecond ? pSecond.confidence : 0)).toFixed(4));
      finalTopK = prototypeCandidates;
      predictionHead = 'embedding_prototype';
    }

    const isVerifiedHoldoutClass = predictionHead === 'logits'
      ? VSL_36_LABELS.includes(finalLabel)
      : false;
    const evalTier = isVerifiedHoldoutClass ? 'verified_36_holdout' : 'experimental_open_vocab';

    return {
      label: finalLabel,
      classIndex: finalClassIndex,
      confidence: finalConfidence,
      margin: finalMargin,
      predictionHead,
      evalTier,
      isVerifiedHoldoutClass,
      top3,
      topK: finalTopK,
      topCandidates: finalTopK,
      ...(prototypeCandidates.length > 0 ? { prototypeCandidates } : {}),
      ...(fullVocabPrediction ? { fullVocabPrediction, fullVocabTopK } : {})
    };
  }
}
