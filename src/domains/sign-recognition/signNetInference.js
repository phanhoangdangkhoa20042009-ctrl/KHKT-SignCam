/**
 * SignNetInference: Web Runtime ONNX Inference Engine cho KHKT SignCam
 * Mô hình nơ-ron 1D-CNN + Bi-LSTM (290K tham số, Lưỡng góc nhìn POV & Góc 3).
 * Nhận diện 161 lớp từ vựng VSL chuẩn hóa từ dữ liệu người Điếc VOYA_VSL.
 * Hỗ trợ WebGL / WASM on-device 60 FPS với phiên bản lượng tử hóa INT8.
 */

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
 * @returns {Float32Array} probabilities
 */
export function softmax(logits) {
  const n = logits.length;
  let maxVal = -Infinity;
  for (let i = 0; i < n; i++) {
    if (logits[i] > maxVal) maxVal = logits[i];
  }

  const exp = new Float32Array(n);
  let sum = 0.0;
  for (let i = 0; i < n; i++) {
    const val = Math.exp(logits[i] - maxVal);
    exp[i] = val;
    sum += val;
  }

  for (let i = 0; i < n; i++) {
    exp[i] /= sum;
  }
  return exp;
}

export class SignNetInference {
  constructor(options = {}) {
    this.sequenceLength = options.sequenceLength || 35;
    this.featureDim = options.featureDim || 162;
    this.numClasses = options.numClasses || 161;
    this.labels = options.labels || VSL_161_LABELS;

    this.session = null;
    this.ort = options.ort || (typeof window !== 'undefined' ? window.ort : null);
    const useSignNet2 = typeof localStorage !== 'undefined' && localStorage.getItem('signnet2_enabled') === 'true';
    this.modelPath = options.modelPath || (useSignNet2 ? '/models/signnet2_int8.onnx' : '/models/signnet_int8.onnx');
  }

  /**
   * Khởi tạo và nạp phiên làm việc ONNX Runtime
   */
  async loadModel(modelPath = this.modelPath, ortOverride = null) {
    const ort = ortOverride || this.ort;
    if (!ort || !ort.InferenceSession) {
      console.warn('[SignNetInference] ONNX Runtime chua san sang khi loadModel: SignNet chua chay, chi DTW/static tiep tuc, KHONG dich bang Mock/Fallback.');
      return false;
    }

    try {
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

  /**
   * Dự đoán nhãn VSL từ chuỗi cử chỉ (T frames x 162 chiều)
   * @param {Array<Array<number>>|Float32Array} sequence
   * @returns {Promise<{label: string, classIndex: number, confidence: number, margin: number, top3: Array<{label: string, prob: number}>}>}
   */
  async predict(sequence) {
    if (!sequence || sequence.length !== this.sequenceLength) {
      throw new Error(`Kích thước chuỗi đầu vào không hợp lệ: Cần đúng ${this.sequenceLength} frames (hiện tại: ${sequence ? sequence.length : 0})`);
    }

    // Định dạng phẳng 1 x 35 x 162
    const totalElements = this.sequenceLength * this.featureDim;
    const flatData = new Float32Array(totalElements);

    for (let t = 0; t < this.sequenceLength; t++) {
      const frame = sequence[t];
      if (!frame || frame.length !== this.featureDim) {
        throw new Error(`Frame ${t} không đủ ${this.featureDim} chiều đặc trưng.`);
      }
      for (let d = 0; d < this.featureDim; d++) {
        flatData[t * this.featureDim + d] = frame[d];
      }
    }

    let logits;

    if (this.session && this.session.run) {
      const tensor = this.ort && this.ort.Tensor
        ? new this.ort.Tensor('float32', flatData, [1, this.sequenceLength, this.featureDim])
        : { data: flatData, dims: [1, this.sequenceLength, this.featureDim], type: 'float32' };

      const inputName = (this.session.inputNames && this.session.inputNames[0]) || 'landmarks';
      const feeds = { [inputName]: tensor };
      const output = await this.session.run(feeds);
      const outTensor = output.fine_output || output.logits || Object.values(output)[0];
      logits = outTensor.data;
    } else {
      throw new Error('[SignNetInference] ONNX model chưa sẵn sàng — không dịch bằng Mock/Fallback. Hãy chờ loadModel() hoàn tất và kiểm tra trạng thái REAL trên UI.');
    }

    const probs = softmax(logits);

    // Tìm Top-1, Top-2, Top-3
    const indexed = Array.from(probs).map((prob, idx) => ({ prob, idx }));
    indexed.sort((a, b) => b.prob - a.prob);

    const top1 = indexed[0];
    const top2 = indexed[1] || { prob: 0, idx: -1 };
    const top3 = indexed.slice(0, 3).map(item => ({
      label: this.getLabel(item.idx),
      classIndex: item.idx,
      prob: Number(item.prob.toFixed(4)),
    }));

    const margin = Number((top1.prob - top2.prob).toFixed(4));

    return {
      label: this.getLabel(top1.idx),
      classIndex: top1.idx,
      confidence: Number(top1.prob.toFixed(4)),
      margin,
      top3,
    };
  }
}
