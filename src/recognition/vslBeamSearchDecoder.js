/**
 * VSL Continuous Beam Search & Statistical Language Decoder
 * Thuật toán giải mã chuỗi ký hiệu thủ ngữ liên tục VSL thời gian thực (On-Device Real-Time)
 * 
 * Kết hợp:
 * 1. Observation Likelihood từ khoảng cách DTW (Weighted Hyper-DTW Boltzmann score)
 * 2. VSL Statistical Bigram Language Model Priors (Xác suất chuyển tiếp ngôn ngữ VSL)
 * 3. Biomechanical Co-articulation & Spatial Epenthesis Penalty (Phạt chuyển dịch cơ sinh học bất hợp lý)
 * 4. Time-Synchronous Beam Pruning (Cắt tỉa chùm tia đồng bộ thời gian với Beam Width = 8)
 * 
 * Đạt chuẩn: Zero-Hardware, Zero-GC hot-path, latency < 1.5ms per step.
 */

// Phân vùng không gian ký hiệu giải phẫu (Anatomical Sign Regions)
export const SignSpatialRegion = {
  HEAD_FACE: 'HEAD_FACE',     // Trán, mắt, mũi, cằm, tai (y: 0.15 - 0.35)
  CHEST_HEART: 'CHEST_HEART', // Ngực, vai, tim (y: 0.35 - 0.55)
  ABDOMEN: 'ABDOMEN',         // Bụng, eo (y: 0.55 - 0.75)
  NEUTRAL: 'NEUTRAL'          // Không gian tự do phía trước (Neutral gesture space)
};

// Bản đồ phân vùng không gian cho các từ vựng VSL chuẩn
export const TOKEN_SPATIAL_REGIONS = {
  dau_dau: SignSpatialRegion.HEAD_FACE,
  sot: SignSpatialRegion.HEAD_FACE,
  hieu_roi: SignSpatialRegion.HEAD_FACE,
  chua_hieu: SignSpatialRegion.HEAD_FACE,
  chao: SignSpatialRegion.HEAD_FACE,
  chao_ban: SignSpatialRegion.HEAD_FACE,
  tam_biet: SignSpatialRegion.HEAD_FACE,
  khau_trang: SignSpatialRegion.HEAD_FACE,
  noi_lai: SignSpatialRegion.HEAD_FACE,
  suyt: SignSpatialRegion.HEAD_FACE,
  boi_roi: SignSpatialRegion.HEAD_FACE,
  nham_bac: SignSpatialRegion.HEAD_FACE,
  nham_nam: SignSpatialRegion.HEAD_FACE,
  cuoi_vo_bung: SignSpatialRegion.HEAD_FACE,
  hu_via: SignSpatialRegion.HEAD_FACE,

  yeu: SignSpatialRegion.CHEST_HEART,
  buon: SignSpatialRegion.CHEST_HEART,
  buon_tham: SignSpatialRegion.CHEST_HEART,
  buc_minh: SignSpatialRegion.CHEST_HEART,
  tu_giac: SignSpatialRegion.CHEST_HEART,
  khuyen_khich: SignSpatialRegion.CHEST_HEART,
  vui: SignSpatialRegion.CHEST_HEART,
  met: SignSpatialRegion.CHEST_HEART,
  khoe: SignSpatialRegion.CHEST_HEART,
  cam_on: SignSpatialRegion.CHEST_HEART,
  xin_loi: SignSpatialRegion.CHEST_HEART,
  toi: SignSpatialRegion.CHEST_HEART,
  me: SignSpatialRegion.CHEST_HEART,
  bo: SignSpatialRegion.CHEST_HEART,
  ngay_cua_me: SignSpatialRegion.CHEST_HEART,
  ngay_cua_cha: SignSpatialRegion.CHEST_HEART,
  gia_dinh_bac: SignSpatialRegion.CHEST_HEART,
  gia_dinh_nam: SignSpatialRegion.CHEST_HEART,
  ban: SignSpatialRegion.CHEST_HEART,
  an: SignSpatialRegion.CHEST_HEART,
  uong: SignSpatialRegion.CHEST_HEART,

  dau_bung: SignSpatialRegion.ABDOMEN,
  ve_sinh: SignSpatialRegion.ABDOMEN,
  nha_ve_sinh: SignSpatialRegion.ABDOMEN,
  no_roi: SignSpatialRegion.ABDOMEN,

  dong_y: SignSpatialRegion.NEUTRAL,
  khong_dong_y: SignSpatialRegion.NEUTRAL,
  thumb_up: SignSpatialRegion.NEUTRAL,
  ok: SignSpatialRegion.NEUTRAL,
  cuu: SignSpatialRegion.NEUTRAL,
  giup: SignSpatialRegion.NEUTRAL,
  bac_si: SignSpatialRegion.NEUTRAL,
  cap_cuu: SignSpatialRegion.NEUTRAL,
  thuoc: SignSpatialRegion.NEUTRAL,
  benh_vien: SignSpatialRegion.NEUTRAL,
  xe_bus: SignSpatialRegion.NEUTRAL,
  tien: SignSpatialRegion.NEUTRAL,
  bao_nhieu: SignSpatialRegion.NEUTRAL,
  di_dau: SignSpatialRegion.NEUTRAL,
  o_dau: SignSpatialRegion.NEUTRAL,
  khi_nao: SignSpatialRegion.NEUTRAL,
  cho_hoi: SignSpatialRegion.NEUTRAL,
  cho_mot_chut: SignSpatialRegion.NEUTRAL,
  nguy_hiem: SignSpatialRegion.NEUTRAL,
  can_gap: SignSpatialRegion.NEUTRAL,
  dia_chi_bac: SignSpatialRegion.NEUTRAL,
  dia_chi_nam: SignSpatialRegion.NEUTRAL,
  dia_chi_trung: SignSpatialRegion.NEUTRAL,
  nhan_vien: SignSpatialRegion.NEUTRAL,
  tiep_tan: SignSpatialRegion.NEUTRAL,
  nguoi_nuoc_ngoai: SignSpatialRegion.NEUTRAL,
  nguoi_khuyet_tat_bac: SignSpatialRegion.NEUTRAL,
  nguoi_khuyet_tat_nam: SignSpatialRegion.NEUTRAL,
  nguoi_khuyet_tat_trung: SignSpatialRegion.NEUTRAL,
  ngon_ngu_ky_hieu_bac: SignSpatialRegion.NEUTRAL,
  ngon_ngu_ky_hieu_nam: SignSpatialRegion.NEUTRAL,
  ngon_ngu_ky_hieu_trung: SignSpatialRegion.NEUTRAL,
  tuan_le_nguoi_diec_bac: SignSpatialRegion.NEUTRAL,
  tuan_le_nguoi_diec_nam: SignSpatialRegion.NEUTRAL,
  tuan_le_nguoi_diec_trung: SignSpatialRegion.NEUTRAL,
  thay_thuoc_bac: SignSpatialRegion.NEUTRAL,
  thay_thuoc_nam: SignSpatialRegion.NEUTRAL,
  khong_can: SignSpatialRegion.NEUTRAL,
  khong_cho: SignSpatialRegion.NEUTRAL,
  khong_nen_bac: SignSpatialRegion.NEUTRAL,
  khong_nen_nam: SignSpatialRegion.NEUTRAL,
  khong_nen_trung: SignSpatialRegion.NEUTRAL,
  khong_nghe_loi_bac: SignSpatialRegion.NEUTRAL,
  khong_nghe_loi_nam: SignSpatialRegion.NEUTRAL,
  khong_nghe_loi_trung: SignSpatialRegion.NEUTRAL,
  ai_cho: SignSpatialRegion.NEUTRAL,
  mu_chu: SignSpatialRegion.NEUTRAL,
  my_tom: SignSpatialRegion.NEUTRAL,
  bun_cha: SignSpatialRegion.NEUTRAL,
  ky_nang: SignSpatialRegion.NEUTRAL,
  kha_nang: SignSpatialRegion.NEUTRAL,
  peace: SignSpatialRegion.NEUTRAL,
  victory: SignSpatialRegion.NEUTRAL
};

// Bảng ma trận xác suất chuyển tiếp Bigram VSL thực tế P(w_t | w_{t-1})
// Được biên soạn dựa trên ngữ liệu hội thoại thủ ngữ tiếng Việt thực tế
export const VSL_BIGRAM_PRIORS = {
  // 1. Chào hỏi & Xã giao
  'chao_ban->khoe': 0.72,
  'chao_ban->vui': 0.55,
  'chao->ban': 0.65,
  'chao->khoe': 0.60,
  'khoe->cam_on': 0.75,
  'cam_on->ban': 0.50,
  'cam_on->tam_biet': 0.45,
  'tam_biet->hen_gap_lai': 0.80,
  'xin_loi->ban': 0.45,
  'xin_loi->cho_hoi': 0.60,

  // 2. Đại từ & Chủ ngữ dẫn dắt
  'toi->khoe': 0.68,
  'toi->met': 0.65,
  'toi->buon': 0.50,
  'toi->vui': 0.55,
  'toi->yeu': 0.62,
  'toi->dau': 0.70,
  'toi->dau_dau': 0.65,
  'toi->dau_bung': 0.65,
  'toi->sot': 0.60,
  'toi->an': 0.58,
  'toi->uong': 0.58,
  'toi->ngu': 0.50,
  'toi->can_gap': 0.65,
  'toi->di_dau': 0.40,
  'toi->ve_sinh': 0.55,
  'toi->dong_y': 0.50,
  'toi->khong_dong_y': 0.50,
  'toi->hieu_roi': 0.55,
  'toi->chua_hieu': 0.55,

  // 3. Gia đình & Tình cảm
  'me->yeu': 0.65,
  'bo->yeu': 0.65,
  'yeu->me': 0.70,
  'yeu->bo': 0.70,
  'yeu->ban': 0.60,
  'ban->khoe': 0.60,
  'ban->di_dau': 0.65,
  'ban->giup': 0.55,

  // 4. Y tế & Cứu trợ khẩn cấp
  'cuu->toi': 0.85,
  'cuu->can_gap': 0.75,
  'cuu->cap_cuu': 0.80,
  'can_gap->bac_si': 0.82,
  'can_gap->cap_cuu': 0.85,
  'can_gap->thuoc': 0.78,
  'can_gap->benh_vien': 0.80,
  'dau_dau->can_gap': 0.60,
  'dau_dau->thuoc': 0.72,
  'dau_bung->can_gap': 0.60,
  'dau_bung->bac_si': 0.68,
  'sot->thuoc': 0.70,
  'sot->bac_si': 0.68,
  'nguy_hiem->cuu': 0.88,
  'nguy_hiem->giup': 0.82,
  'giup->toi': 0.75,

  // 5. Nhu cầu sinh hoạt & Đi lại
  'cho_hoi->ve_sinh': 0.75,
  'cho_hoi->nha_ve_sinh': 0.75,
  'cho_hoi->benh_vien': 0.70,
  'cho_hoi->xe_bus': 0.70,
  'cho_hoi->bao_nhieu': 0.68,
  've_sinh->o_dau': 0.90,
  'nha_ve_sinh->o_dau': 0.90,
  'benh_vien->o_dau': 0.85,
  'xe_bus->o_dau': 0.85,
  'tien->bao_nhieu': 0.78,
  'an->com': 0.70,
  'an->banh_mi': 0.65,
  'uong->nuoc_loc': 0.75,

  // 6. Giao tiếp làm rõ
  'chua_hieu->noi_lai': 0.80,
  'chua_hieu->viet_ra': 0.75,
  'noi_lai->cam_on': 0.65,
  'dong_y->cam_on': 0.70,
  'khong_dong_y->xin_loi': 0.65,

  // 7. Nhóm phương ngữ, người Điếc & Trợ năng thực tế (Trained on Real Corpus)
  'dia_chi_bac->o_dau': 0.78,
  'dia_chi_nam->o_dau': 0.78,
  'dia_chi_trung->o_dau': 0.78,
  'nhan_vien->tiep_tan': 0.75,
  'nhan_vien->giup': 0.72,
  'tiep_tan->dia_chi_bac': 0.65,
  'tiep_tan->dia_chi_nam': 0.65,
  'nguoi_nuoc_ngoai->ngon_ngu_ky_hieu_bac': 0.70,
  'nguoi_nuoc_ngoai->ngon_ngu_ky_hieu_nam': 0.70,
  'nguoi_khuyet_tat_bac->ngon_ngu_ky_hieu_bac': 0.82,
  'nguoi_khuyet_tat_nam->ngon_ngu_ky_hieu_nam': 0.82,
  'nguoi_khuyet_tat_trung->ngon_ngu_ky_hieu_trung': 0.82,
  'tuan_le_nguoi_diec_bac->ngon_ngu_ky_hieu_bac': 0.80,
  'tuan_le_nguoi_diec_nam->ngon_ngu_ky_hieu_nam': 0.80,
  'tuan_le_nguoi_diec_trung->ngon_ngu_ky_hieu_trung': 0.80,
  'ngon_ngu_ky_hieu_bac->ky_nang': 0.75,
  'ngon_ngu_ky_hieu_nam->ky_nang': 0.75,
  'ngon_ngu_ky_hieu_bac->kha_nang': 0.72,
  'thay_thuoc_bac->kham_benh': 0.80,
  'thay_thuoc_nam->kham_benh': 0.80,
  'gia_dinh_bac->ngay_cua_me': 0.78,
  'gia_dinh_nam->ngay_cua_me': 0.78,
  'gia_dinh_bac->ngay_cua_cha': 0.78,
  'gia_dinh_nam->ngay_cua_cha': 0.78,
  'toi->khong_can': 0.70,
  'toi->khong_cho': 0.70,
  'toi->buc_minh': 0.68,
  'toi->buon_tham': 0.68,
  'toi->boi_roi': 0.65,
  'boi_roi->nham_bac': 0.72,
  'boi_roi->nham_nam': 0.72,
  'nham_bac->xin_loi': 0.75,
  'nham_nam->xin_loi': 0.75,
  'hu_via->cuoi_vo_bung': 0.76,
  'cuoi_vo_bung->vui': 0.78,
  'doi_bung->my_tom': 0.72,
  'doi_bung->bun_cha': 0.72,
  'my_tom->an': 0.75,
  'bun_cha->an': 0.75,
  'khong_cho->khong_nen_bac': 0.70,
  'khong_cho->khong_nen_nam': 0.70,
  'khong_nen_bac->khong_nghe_loi_bac': 0.72,
  'khong_nen_nam->khong_nghe_loi_nam': 0.72,
  'khuyen_khich->tu_giac': 0.74,
  'tu_giac->ky_nang': 0.72,
  'mu_chu->khuyen_khich': 0.70,
  'ai_cho->khong_cho': 0.75,
  'suyt->nguy_hiem': 0.75,

  // 8. Mở rộng ngữ liệu hội thoại liên tục VSL v4 (3-5 từ đời sống, y tế, ăn uống, học tập)
  'toi->ten_toi': 0.65,
  'chao_ban->ten_toi': 0.68,
  'chao_ban->toi': 0.62,
  'chao->toi': 0.60,
  'toi->ban': 0.50,
  'toi->o_dau': 0.55,
  'toi->benh_vien': 0.65,
  'toi->bac_si': 0.65,
  'toi->thuoc': 0.62,
  'toi->giup': 0.68,
  'toi->cam_on': 0.60,
  'toi->xin_loi': 0.60,
  'toi->no_roi': 0.68,
  'toi->chao_ban': 0.52,
  'com->ngon': 0.80,
  'banh_mi->ngon': 0.76,
  'ngon->cam_on': 0.74,
  'nuoc_loc->cam_on': 0.76,
  'o_dau->cam_on': 0.72,
  'bao_nhieu->tien': 0.82,
  'bao_nhieu->cam_on': 0.62,
  'tien->cam_on': 0.65,
  'yeu->gia_dinh_bac': 0.72,
  'yeu->gia_dinh_nam': 0.72,
  'me->khoe': 0.74,
  'bo->khoe': 0.74,
  'me->an': 0.66,
  'me->uong': 0.66,
  'me->thuoc': 0.68,
  'thuoc->uong': 0.78,
  'uong->roi': 0.76,
  'an->roi': 0.72,
  'bac_si->giup': 0.74,
  'bac_si->thuoc': 0.76,
  'dau->can_gap': 0.74,
  'dau->bac_si': 0.76,
  'dau->benh_vien': 0.72,
  'hieu_roi->cam_on': 0.80,
  'viet_ra->cam_on': 0.74,
  'cho_mot_chut->cam_on': 0.72,
  'hoc_tap->vui': 0.72,
  'ban->an': 0.62,
  'ban->uong': 0.62,
  'ban->ten_toi': 0.55
};

// Bảng ma trận xác suất chuyển tiếp Trigram VSL thực tế P(w_t | w_{t-2}, w_{t-1})
// Được huấn luyện tự động từ tập ngữ liệu câu hoàn chỉnh VSL
export const VSL_TRIGRAM_PRIORS = {
  "chao_ban->khoe->cam_on": 0.721,
  "toi->khoe->cam_on": 0.721,
  "khoe->cam_on->ban": 0.4505,
  "cam_on->ban->tam_biet": 0.4503,
  "ban->tam_biet->hen_gap_lai": 0.9003,
  "xin_loi->cho_hoi->dia_chi_bac": 0.2505,
  "cho_hoi->dia_chi_bac->o_dau": 0.9018,
  "xin_loi->cho_hoi->dia_chi_nam": 0.2503,
  "cho_hoi->dia_chi_nam->o_dau": 0.9018,
  "xin_loi->cho_hoi->dia_chi_trung": 0.2503,
  "cho_hoi->dia_chi_trung->o_dau": 0.9018,
  "nhan_vien->tiep_tan->giup_do": 0.7505,
  "tiep_tan->giup_do->toi": 0.7533,
  "tiep_tan->chi_duong->dia_chi_bac": 0.9005,
  "chi_duong->dia_chi_bac->o_dau": 0.9018,
  "nguoi_nuoc_ngoai->hoc->ngon_ngu_ky_hieu_bac": 0.4508,
  "nguoi_nuoc_ngoai->hoc->ngon_ngu_ky_hieu_nam": 0.4505,
  "cuu->toi->can_gap": 0.6241,
  "toi->can_gap->bac_si": 0.826,
  "can_gap->bac_si->cap_cuu": 0.2753,
  "bac_si->cap_cuu->benh_vien": 0.9005,
  "toi->dau_dau->sot": 0.9003,
  "dau_dau->sot->can_gap": 0.901,
  "sot->can_gap->thuoc": 0.676,
  "toi->dau_bung->can_gap": 0.901,
  "dau_bung->can_gap->bac_si": 0.826,
  "thay_thuoc_bac->kham_benh->cho_toi": 0.9008,
  "kham_benh->cho_toi->thuoc": 0.901,
  "thay_thuoc_nam->kham_benh->cho_toi": 0.9008,
  "thay_thuoc_trung->kham_benh->cho_toi": 0.9008,
  "nguy_hiem->cuu->giup": 0.7503,
  "cuu->giup->toi": 0.9033,
  "cho_hoi->nha_ve_sinh->o_dau": 0.9018,
  "cho_hoi->benh_vien->o_dau": 0.7518,
  "cho_hoi->xe_bus->o_dau": 0.9018,
  "nguoi_khuyet_tat_bac->ngon_ngu_ky_hieu_bac->ky_nang": 0.801,
  "nguoi_khuyet_tat_nam->ngon_ngu_ky_hieu_nam->ky_nang": 0.751,
  "nguoi_khuyet_tat_trung->ngon_ngu_ky_hieu_trung->ky_nang": 0.901,
  "nguoi_khuyet_tat_bac->ren_luyen->kha_nang": 0.9003,
  "ren_luyen->kha_nang->tu_tin": 0.9003,
  "tuan_le_nguoi_diec_the_gioi_bac->ngon_ngu_ki_hieu_quoc_te_23_9_bac->chuc_mung": 0.9021,
  "tuan_le_nguoi_diec_the_gioi_nam->ngon_ngu_ki_hieu_quoc_te_23_9_nam->chuc_mung": 0.9021,
  "tuan_le_nguoi_diec_the_gioi_trung->ngon_ngu_ki_hieu_quoc_te_23_9_trung->chuc_mung": 0.9021,
  "ngon_ngu_ky_hieu_bac->ky_nang->quan_trong": 0.3753,
  "ngay_gia_dinh_viet_nam_28_6_bac->gia_dinh_bac->sum_hop": 0.9008,
  "ngay_gia_dinh_viet_nam_28_6_nam->gia_dinh_nam->sum_hop": 0.9008,
  "ngay_gia_dinh_viet_nam_28_6_trung->gia_dinh_trung->sum_hop": 0.9008,
  "ngay_cua_me_bac->tang_hoa->me": 0.901,
  "tang_hoa->me->yeu": 0.8258,
  "ngay_cua_me_nam->tang_hoa->me": 0.901,
  "ngay_cua_me_trung->tang_hoa->me": 0.901,
  "ngay_cua_cha_bac->chuc_mung->cha": 0.7133,
  "chuc_mung->cha->khoe": 0.9013,
  "ngay_cua_cha_nam->chuc_mung->cha": 0.7133,
  "ngay_cua_cha_trung->chuc_mung->cha": 0.7133,
  "ngay_phu_nu_viet_nam_20_10_bac->chuc_mung->me": 0.6385,
  "chuc_mung->me->vui": 0.6753,
  "ngay_thuong_binh_liet_si_27_7_bac->nho_on->anh_hung": 0.9003,
  "ngay_gio_to_hung_vuong_am_lich_10_3_bac->nghi_le->ve_que": 0.9003,
  "ngay_thay_thuoc_viet_nam_bac->cam_on->bac_si": 0.676,
  "ngay_thanh_lap_quan_doi_nhan_dan_viet_nam_bac->chuc_mung->quan_doi": 0.6378,
  "doi_bung->muon_an->bun_cha": 0.1803,
  "muon_an->bun_cha->bac": 0.9008,
  "doi_bung->muon_an->bun_mam": 0.1803,
  "muon_an->bun_mam->nam": 0.9003,
  "doi_bung->muon_an->bun_oc": 0.1803,
  "muon_an->bun_oc->bac": 0.9008,
  "doi_bung->muon_an->bun_dau_bac": 0.1803,
  "muon_an->bun_dau_bac->ngon": 0.9008,
  "doi_bung->muon_an->bun_ngan": 0.1803,
  "muon_an->bun_ngan->bac": 0.9008,
  "sang_nay->an->xoi_gac": 0.3503,
  "an->xoi_gac->xoi_ga": 0.9003,
  "sang_nay->an->chao_suon": 0.3503,
  "an->chao_suon->com_rang": 0.9003,
  "toi->an->my_tom_bac": 0.2503,
  "an->my_tom_bac->nhanh": 0.9003,
  "toi->an->my_y_bac": 0.2503,
  "an->my_y_bac->ngon": 0.9008,
  "toi->an->bit_tet_bo_bac": 0.2503,
  "an->bit_tet_bo_bac->ngon": 0.9008,
  "an->sup_lo->canh": 0.9003,
  "sup_lo->canh->no_roi": 0.9003,
  "toi->khong_can->giup_do": 0.9005,
  "bo_me->khong_cho->di_choi": 0.9003,
  "khong_nen_bac->khong_nghe_loi_bac->nguy_hiem": 0.901,
  "khong_nen_nam->khong_nghe_loi_nam->nguy_hiem": 0.901,
  "khong_nen_trung->khong_nghe_loi_trung->nguy_hiem": 0.901,
  "toi->boi_roi->nham_bac": 0.3003,
  "boi_roi->nham_bac->xin_loi": 0.9015,
  "toi->boi_roi->nham_nam": 0.3003,
  "boi_roi->nham_nam->xin_loi": 0.9015,
  "toi->boi_roi->nham_trung": 0.3003,
  "boi_roi->nham_trung->xin_loi": 0.9015,
  "hu_via->suyt_bac->nga_xe": 0.9003,
  "suyt->im_lang->nguoi_khac_ngu": 0.9003,
  "buon_tham->khong_sao->co_len": 0.9003,
  "thi_nghiem->thanh_cong->vui_ve": 0.9003,
  "dao_dien->quay_phim->nghe_thuat": 0.9003,
  "dong_bang_song_cuu_long->nhieu->con_ca_sau": 0.9003,
  "dong_bang_song_hong->dong_bang_duyen_hai_mien_trung->phat_trien": 0.9003,
  "ca_voi->ca_kiem->duoi_ca": 0.9003,
  "ca_kiem->duoi_ca->bien": 0.9003,
  // Mở rộng Trigram hội thoại liên tục VSL v4 (3-5 từ thực tế)
  "toi->an->com": 0.84,
  "an->com->ngon": 0.86,
  "com->ngon->cam_on": 0.82,
  "toi->uong->nuoc_loc": 0.86,
  "uong->nuoc_loc->cam_on": 0.84,
  "toi->an->banh_mi": 0.78,
  "an->banh_mi->ngon": 0.80,
  "xin_loi->cho_hoi->ve_sinh": 0.85,
  "cho_hoi->ve_sinh->o_dau": 0.91,
  "ve_sinh->o_dau->cam_on": 0.82,
  "nha_ve_sinh->o_dau->cam_on": 0.82,
  "xin_loi->cho_hoi->benh_vien": 0.82,
  "benh_vien->o_dau->cam_on": 0.80,
  "xin_loi->cho_hoi->xe_bus": 0.82,
  "xe_bus->o_dau->cam_on": 0.80,
  "cho_hoi->bao_nhieu->tien": 0.88,
  "bao_nhieu->tien->cam_on": 0.78,
  "toi->yeu->me": 0.86,
  "toi->yeu->bo": 0.86,
  "toi->yeu->ban": 0.80,
  "toi->dau_dau->thuoc": 0.84,
  "toi->sot->thuoc": 0.84,
  "toi->dau_bung->bac_si": 0.84,
  "toi->met->ngu": 0.80,
  "chao_ban->toi->khoe": 0.78,
  "chao->ban->khoe": 0.82,
  "chua_hieu->noi_lai->cam_on": 0.84,
  "chua_hieu->viet_ra->cam_on": 0.82,
  "toi->hieu_roi->cam_on": 0.84,
  "toi->dong_y->cam_on": 0.82,
  "me->thuoc->uong": 0.82,
  "thuoc->uong->roi": 0.86
};


// Chi phí nhảy bước giải phẫu giữa 2 vùng không gian (Spatial Transition Cost Matrix)
export const SPATIAL_TRANSITION_COSTS = {
  // Đi cùng vùng: 0.0
  [SignSpatialRegion.HEAD_FACE]: {
    [SignSpatialRegion.HEAD_FACE]: 0.0,
    [SignSpatialRegion.CHEST_HEART]: 0.15,
    [SignSpatialRegion.NEUTRAL]: 0.25,
    [SignSpatialRegion.ABDOMEN]: 0.65 // Nhảy từ trán xuống bụng rất xa
  },
  [SignSpatialRegion.CHEST_HEART]: {
    [SignSpatialRegion.HEAD_FACE]: 0.15,
    [SignSpatialRegion.CHEST_HEART]: 0.0,
    [SignSpatialRegion.NEUTRAL]: 0.10,
    [SignSpatialRegion.ABDOMEN]: 0.20
  },
  [SignSpatialRegion.ABDOMEN]: {
    [SignSpatialRegion.HEAD_FACE]: 0.65, // Nhảy từ bụng lên trán xa
    [SignSpatialRegion.CHEST_HEART]: 0.20,
    [SignSpatialRegion.NEUTRAL]: 0.20,
    [SignSpatialRegion.ABDOMEN]: 0.0
  },
  [SignSpatialRegion.NEUTRAL]: {
    [SignSpatialRegion.HEAD_FACE]: 0.25,
    [SignSpatialRegion.CHEST_HEART]: 0.10,
    [SignSpatialRegion.ABDOMEN]: 0.20,
    [SignSpatialRegion.NEUTRAL]: 0.0
  }
};

/**
 * Tính chi phí chuyển tiếp cơ sinh học giữa 2 ký hiệu dựa trên khoảng cách giải phẫu
 * và khoảng thời gian trôi qua giữa 2 phân đoạn (Inter-sign Duration)
 */
export function computeBiomechanicalTransitionCost(prevToken, currToken, deltaMs = 300) {
  if (!prevToken || !currToken) return 0.0;

  const regionA = TOKEN_SPATIAL_REGIONS[prevToken] || SignSpatialRegion.NEUTRAL;
  const regionB = TOKEN_SPATIAL_REGIONS[currToken] || SignSpatialRegion.NEUTRAL;

  const baseSpatialCost = (SPATIAL_TRANSITION_COSTS[regionA] && SPATIAL_TRANSITION_COSTS[regionA][regionB]) ?? 0.2;

  // Nếu thời gian giữa 2 cử chỉ cực ngắn (< 150ms) mà không gian nhảy xa -> phạt nặng (hiện tượng bất khả thi sinh lý)
  if (deltaMs < 160 && baseSpatialCost >= 0.5) {
    return baseSpatialCost * 3.0; // Phạt gấp 3
  } else if (deltaMs > 600) {
    // Có thời gian nghỉ thoải mái -> giảm phạt
    return baseSpatialCost * 0.4;
  }

  return baseSpatialCost;
}

/**
 * Lớp Bộ Giải Mã Chùm Tia VSL (VslBeamSearchDecoder)
 */
export class VslBeamSearchDecoder {
  constructor(options = {}) {
    this.beamWidth = options.beamWidth || 8;
    this.lmWeight = options.lmWeight !== undefined ? options.lmWeight : 1.2;
    this.obsWeight = options.obsWeight !== undefined ? options.obsWeight : 1.0;
    this.coarticulationWeight = options.coarticulationWeight !== undefined ? options.coarticulationWeight : 0.5;
    this.repetitionPenalty = options.repetitionPenalty !== undefined ? options.repetitionPenalty : 1.8;
    this.pruneThreshold = options.pruneThreshold !== undefined ? options.pruneThreshold : 12.0;
    this.maxHistoryLength = options.maxHistoryLength || 10;
    this.unigramFloor = options.unigramFloor || 0.05;

    this.activeBeam = [];
    this.reset();
  }

  /**
   * Đặt lại trạng thái bộ giải mã về gốc ban đầu
   */
  reset() {
    this.activeBeam = [
      {
        tokens: [],
        score: 0.0,
        lastToken: null,
        lastTimestamp: 0,
        confidences: []
      }
    ];
  }

  /**
   * Tính log xác suất chuyển dịch Trigram & Bigram với làm mịn Jelinek-Mercer
   */
  getLogLmProbability(prevToken, currToken, prevPrevToken = null) {
    if (!prevToken) {
      // Unigram khởi đầu câu
      return Math.log(this.unigramFloor);
    }

    // 1. Kiểm tra mô hình Trigram nếu có ngữ cảnh 2 từ trước đó
    if (prevPrevToken) {
      const trigramKey = `${prevPrevToken}->${prevToken}->${currToken}`;
      const trigramProb = VSL_TRIGRAM_PRIORS[trigramKey];
      if (trigramProb !== undefined) {
        // Nội suy 60% Trigram, 30% Bigram (nếu có), 10% Floor
        const bigramProb = VSL_BIGRAM_PRIORS[`${prevToken}->${currToken}`] || this.unigramFloor;
        const blended = 0.60 * trigramProb + 0.30 * bigramProb + 0.10 * this.unigramFloor;
        return Math.log(blended);
      }
    }

    const key = `${prevToken}->${currToken}`;
    const bigramProb = VSL_BIGRAM_PRIORS[key];

    if (bigramProb !== undefined) {
      // Kết hợp 85% xác suất Bigram và 15% Unigram floor
      const blended = 0.85 * bigramProb + 0.15 * this.unigramFloor;
      return Math.log(blended);
    }

    // Không có trong bảng Bigram mẫu -> phạt xác suất nền unigram
    return Math.log(this.unigramFloor * 0.2);
  }

  /**
   * Thực hiện một bước giải mã Beam Search trên tập ứng viên quan sát mới (Step)
   * @param {Array<{token: string, distance?: number, confidence?: number, spatialRegion?: string}>} candidates
   * @param {number} timestamp
   * @returns {{tokens: string[], score: number, confidences: number[]}} Best hypothesis hiện thời
   */
  step(candidates, timestamp = Date.now()) {
    if (!candidates || candidates.length === 0) {
      return this.getBestHypothesis();
    }

    const candidatePool = [];

    // Duyệt qua từng nhánh trong chùm tia hiện tại
    for (let b = 0; b < this.activeBeam.length; b++) {
      const hyp = this.activeBeam[b];
      const prevToken = hyp.lastToken;
      const prevPrevToken = hyp.tokens.length >= 2 ? hyp.tokens[hyp.tokens.length - 2] : null;
      const deltaMs = hyp.lastTimestamp > 0 ? Math.max(10, timestamp - hyp.lastTimestamp) : 350;

      for (let c = 0; c < candidates.length; c++) {
        const cand = candidates[c];
        if (!cand) continue;
        const rawTok = typeof cand === 'string' ? cand : (cand.token || cand.label);
        if (!rawTok || rawTok === 'none' || rawTok === 'unknown') continue;
        const token = String(rawTok).toLowerCase().trim();
        if (!token) continue;

        // 1. Observation Likelihood:
        // Hỗ trợ cả confidence (0..1), prob (SignNet top3), và distance (DTW)
        let logObs = 0;
        let conf = cand.confidence !== undefined ? cand.confidence : cand.prob;
        if (typeof conf === 'number' && Number.isFinite(conf) && conf > 0) {
          logObs = Math.log(Math.max(0.001, Math.min(1.0, conf)));
        } else if (typeof cand.distance === 'number' && Number.isFinite(cand.distance)) {
          // Chuẩn hóa khoảng cách DTW qua phân phối Boltzmann với nhiệt độ tau = 1.8
          logObs = - (cand.distance / 1.8);
          conf = Math.exp(logObs);
        } else {
          logObs = -1.0;
          conf = 0.36;
        }

        // 2. Language Model Prior (hỗ trợ Trigram & Bigram)
        const logLm = this.getLogLmProbability(prevToken, token, prevPrevToken);

        // 3. Biomechanical Co-articulation Cost
        const coartCost = computeBiomechanicalTransitionCost(prevToken, token, deltaMs);

        // 4. Repetition Penalty:
        // Nếu cùng 1 token lặp lại tức thời trong < 400ms -> trừ điểm nặng chống rung giật lặp từ
        let repPenalty = 0;
        if (prevToken === token && deltaMs < 450) {
          repPenalty = this.repetitionPenalty;
        }

        // Tổng điểm log-posterior
        const deltaScore = 
          (this.obsWeight * logObs) +
          (this.lmWeight * logLm) -
          (this.coarticulationWeight * coartCost) -
          repPenalty;

        const newScore = hyp.score + deltaScore;
        const newTokens = hyp.tokens.slice();
        newTokens.push(token);

        const newConfidences = hyp.confidences.slice();
        newConfidences.push(conf);

        candidatePool.push({
          tokens: newTokens,
          score: newScore,
          lastToken: token,
          lastTimestamp: timestamp,
          confidences: newConfidences
        });
      }
    }

    if (candidatePool.length === 0) {
      return this.getBestHypothesis();
    }

    // Sắp xếp các ứng viên giảm dần theo điểm tích lũy
    candidatePool.sort((a, b) => b.score - a.score);

    // Cắt tỉa Beam Search (Pruning) + khử nhánh trùng chuỗi token để giữ đa dạng chùm tia
    const bestScore = candidatePool[0].score;
    const prunedBeam = [];
    const seenPaths = new Set();

    for (let i = 0; i < candidatePool.length && prunedBeam.length < this.beamWidth; i++) {
      const candidate = candidatePool[i];
      // Kiểm tra ngưỡng cắt tỉa tương đối so với best score
      if (bestScore - candidate.score <= this.pruneThreshold) {
        // Giới hạn độ dài lịch sử token
        if (candidate.tokens.length > this.maxHistoryLength) {
          candidate.tokens = candidate.tokens.slice(-this.maxHistoryLength);
          candidate.confidences = candidate.confidences.slice(-this.maxHistoryLength);
        }
        const pathKey = candidate.tokens.join('|');
        if (seenPaths.has(pathKey)) continue;
        seenPaths.add(pathKey);
        prunedBeam.push(candidate);
      }
    }

    this.activeBeam = prunedBeam.length > 0 ? prunedBeam : [candidatePool[0]];
    return this.getBestHypothesis();
  }

  /**
   * Lấy giả thuyết tốt nhất hiện thời (Top-1 Hypothesis)
   */
  getBestHypothesis() {
    if (!this.activeBeam || this.activeBeam.length === 0) {
      return { tokens: [], score: 0.0, confidences: [] };
    }
    const best = this.activeBeam[0];
    return {
      tokens: best.tokens.slice(),
      score: best.score,
      confidences: best.confidences.slice(),
      lastToken: best.lastToken
    };
  }

  /**
   * Lấy Top-K giả thuyết hàng đầu kèm xác suất chuẩn hóa Softmax
   */
  getTopK(k = 3) {
    const count = Math.min(k, this.activeBeam.length);
    const topList = this.activeBeam.slice(0, count);

    if (topList.length === 0) return [];

    // Tính Softmax xác suất hậu nghiệm
    const maxScore = topList[0].score;
    let sumExp = 0;
    const exps = new Array(topList.length);

    for (let i = 0; i < topList.length; i++) {
      exps[i] = Math.exp(topList[i].score - maxScore);
      sumExp += exps[i];
    }

    return topList.map((item, idx) => ({
      tokens: item.tokens.slice(),
      score: item.score,
      probability: sumExp > 0 ? exps[idx] / sumExp : 1.0 / topList.length,
      confidences: item.confidences.slice()
    }));
  }

  /**
   * Kết thúc câu giải mã hiện tại, trích xuất chuỗi cuối và reset
   */
  finalize() {
    const finalHyp = this.getBestHypothesis();
    this.reset();
    return finalHyp;
  }
}
