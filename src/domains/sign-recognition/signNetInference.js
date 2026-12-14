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

    // Preallocated scratch buffers (zero per-inference Float32Array allocation)
    this._flatBuf = new Float32Array(this.sequenceLength * this.featureDim);
    this._expBuf = new Float32Array(Math.max(1, this.numClasses || VSL_36_LABELS.length));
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

    this.manifest = manifest;
    this._labelSource = 'manifest';

    const totalElements = this.sequenceLength * this.featureDim;
    if (!this._flatBuf || this._flatBuf.length !== totalElements) {
      this._flatBuf = new Float32Array(totalElements);
    }
    if (!this._expBuf || this._expBuf.length !== this.numClasses) {
      this._expBuf = new Float32Array(Math.max(1, this.numClasses));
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

  getLabelVi(label) {
    if (!label) return '';
    return (this.labelsVi && this.labelsVi[label]) || label;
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

    if (this.session && this.session.run) {
      const tensor = this.ort && this.ort.Tensor
        ? new this.ort.Tensor('float32', flatData, [1, this.sequenceLength, featDim])
        : { data: flatData, dims: [1, this.sequenceLength, featDim], type: 'float32' };

      const inputName = this.inputName || (this.session.inputNames && this.session.inputNames[0]) || 'landmarks';
      const feeds = { [inputName]: tensor };
      const output = await this.session.run(feeds);
      const outTensor = (this.outputName && output[this.outputName]) || output.fine_output || output.logits || Object.values(output)[0];
      logits = outTensor.data;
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
    const probs = softmax(logits, this._expBuf);

    // Tìm Top-K (mặc định k = 5) trong O(N * k) một lượt duyệt không sort toàn mảng
    const len = probs.length;
    const requestedK = Number.isInteger(options?.topK)
      ? options.topK
      : (Number.isInteger(options?.k) ? options.k : 5);
    const k = Math.max(1, Math.min(len, requestedK));
    const topIndices = new Int32Array(k);
    const topProbs = new Float64Array(k);
    topIndices.fill(-1);
    topProbs.fill(-Infinity);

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

    return {
      label: this.getLabel(idx1),
      classIndex: idx1,
      confidence: Number(top1Prob.toFixed(4)),
      margin,
      top3,
      topK,
      topCandidates: topK
    };
  }
}
