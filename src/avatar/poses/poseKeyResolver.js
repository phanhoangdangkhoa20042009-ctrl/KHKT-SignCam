/**
 * Chức năng duy nhất: Chuẩn hóa và ánh xạ từ khóa tiếng Việt (có dấu/không dấu), tiếng Anh hoặc mã ID sang mã tư thế VSL chuẩn (`poseKey`), suy luận nhãn biểu cảm khuôn mặt NMM và mở rộng chuỗi token sang đánh vần ngón tay (`letter_*`).
 * Đầu vào: Chuỗi từ khóa cử chỉ (`key`), mã tư thế (`poseKey`) hoặc mảng token câu nói (`tokens`).
 * Đầu ra: Hằng số `SUPPORTED_POSE_KEYS` và các hàm `resolvePoseKey`, `inferPoseNmmTag`, `expandSequenceTokens`.
 * Phụ thuộc: Không có phụ thuộc ngoài (thuần JS).
 */

/** Tập hợp 321 mã cử chỉ hợp lệ (key === slug) đồng bộ trực tiếp từ public/models/vsl_robot_motion_library.json (loại trừ 58 khóa alias bị ghi đè key !== slug) */
export const MOTION_LIBRARY_SIGN_KEYS = new Set([
  '1_ly_ca_phe_gia_bao_nhieu_tien', 'ai', 'an_vua', 'an_vung', 'anh_chi', 'anh_em', 'anh_ho', 'anh_re', 'anh_ruot', 'anh_trai', 'anh_vo',
  'ba', 'ba_bo', 'ba_duong_bo_duong', 'ba_lo', 'ba_me_bo_me', 'ban_an_com_roi_chua', 'ban_bao_nhieu_tuoi', 'ban_be_ban', 'ban_dang_lam_gi',
  'ban_di_dau_vay', 'ban_do_the_gioi', 'ban_gai_nguoi_yeu_gai', 'ban_hang', 'ban_khong', 'ban_than', 'ban_than_2', 'ban_trai_nguoi_yeu_trai',
  'bang_con', 'bang_keo', 'banh_bot_loc', 'banh_canh', 'banh_cuon', 'banh_duc', 'banh_gai', 'banh_giay', 'banh_gio', 'banh_mi', 'banh_pizza',
  'banh_sandwich', 'banh_trang', 'banh_trung_thu', 'bau_troi', 'bay_gio', 'bay_gio_ban_co_ban_khong', 'ben_duoi', 'ben_trai', 'ben_tren',
  'benh_nhan', 'benh_vien', 'biet_khong', 'bo_tot', 'bong', 'bong_ngo_bap_rang', 'bot_ngot', 'bua_com', 'bun_dau', 'bun_mam', 'bun_oc',
  'buoi_chieu', 'buoi_trua', 'buon_khong', 'but_bi', 'ca_kho', 'cac_ban', 'cac_ban_2_nguoi', 'cac_moi_quan_he', 'cam_on', 'can_khong',
  'cao_hay_thap', 'cau_vong', 'cham_soc_suc_khoe', 'chao_moi_nguoi', 'chao_moi_nguoi_gioi_thieu', 'chao_suon', 'chau_gai', 'chau_ngoai',
  'chau_noi', 'chau_trai', 'che_cho', 'chi_chong', 'chi_dau', 'chia_cat', 'chien', 'cho_soi', 'cho_xu', 'chon_lua', 'chung_toi',
  'chung_toi_2_nguoi', 'chung_toi_3_nguoi', 'chung_toi_4_nguoi', 'chung_toi_5_nguoi', 'chuot_nhat', 'chuyen_tro', 'chuyen_tro_tro_chuyen',
  'co', 'co_chuyen_gi_xay_ra', 'co_dinh', 'co_may_con_chim_dang_bay', 'com', 'com_hop', 'compa', 'con_ba_ba', 'con_bao', 'con_bo',
  'con_buom_buom', 'con_chim', 'con_chuot', 'con_coc', 'con_cong', 'con_cop_con_ho', 'con_cua', 'con_cuu', 'con_dau', 'con_de', 'con_de_2',
  'con_doi', 'con_ech', 'con_ga', 'con_gai', 'con_gau', 'con_heo', 'con_hoang', 'con_huou', 'con_khi', 'con_kien', 'con_meo', 'con_muc',
  'con_nai', 'con_ngong', 'con_nhim', 'con_nuoi', 'con_ong', 'con_ran', 'con_rua', 'con_soc', 'con_su_tu', 'con_tho', 'con_tran', 'con_trau',
  'con_vit', 'con_voi', 'con_vuon', 'cua_ai', 'cuoi_thang', 'dai_hay_ngan', 'dang_sau', 'dang_truoc', 'dang_truoc_phia_truoc',
  'dau_bung_corpus', 'dau_dau', 'dau_mat', 'dau_mat_do', 'dau_tai', 'dau_tay', 'de_con', 'de_me', 'dep_dep_de', 'dep_hay_xau', 'dep_khong',
  'dep_me_hon', 'dia_chi', 'dia_li', 'do_an', 'do_chuot_but_chi', 'doi', 'doi_2', 'doi_dien', 'dong_ho', 'dong_vat', 'dua_don', 'dung_khong',
  'duoc_khong', 'duong', 'ga_mai', 'ga_tay', 'ga_trong', 'gap_thuc_an', 'gay_chan', 'ghen_ti', 'gia_ca_phe_bao_nhieu_tien', 'gia_dinh',
  'gia_hay_tre', 'gian_cach_xa_hoi', 'giao_tiep', 'giay', 'giup_do', 'goi', 'hai_san', 'hap_dan', 'hieu_khong', 'hieu_thuoc', 'ho', 'ho_hang',
  'hoa_hoc', 'hoi', 'hom_qua', 'hop_but', 'huou_cao_co', 'keo', 'khau_khinh', 'khoe_khong_q', 'khoe_manh', 'khoi_benh', 'khong_cho',
  'khong_nen', 'khong_nghe_loi', 'khong_ngon', 'khong_quen', 'khu_vuc_cach_ly', 'ki_ten', 'lam_quen', 'lau', 'lau_2', 'lay_benh', 'lich_su',
  'lien_sau', 'lien_truoc', 'liet', 'long_lanh_mat', 'luoc', 'ma_hong', 'mam', 'mam_com', 'map_hay_om', 'mat_ngu', 'mat_troi', 'mat_troi_lan',
  'mau_gi', 'may_bao_nhieu', 'may_dam_may', 'may_tinh', 'may_tro_thinh', 'may_tuoi', 'met_moi_corpus', 'mi_thuat', 'mien', 'mo_coi',
  'moi_ngay', 'moi_quan_he', 'mua', 'mua_dong', 'mua_thu', 'mua_xuan', 'mum_mim', 'muoi', 'mut', 'my_tom', 'nam_ngoai', 'ngu_van',
  'nguoi_do_la_ai', 'nguoi_yeu', 'nha_ban_o_dau', 'nham', 'nhu_hinh_voi_bong', 'nong_khong', 'nuoc_mam', 'nuoc_tuong', 'nuong', 'o_dau_q',
  'o_ngoai', 'o_trong', 'o_trong_ben_trong', 'ong_noi', 'phai_khong', 'phut', 'ranh_khong', 'roi_hay_chua', 'ruc_ro', 'sau_rang', 'so_khong',
  'sot', 'suc_khoe', 'tai_nan_tai_nan_giao_thong', 'tai_sao', 'tai_sao_ban_cuoi', 'tam_biet', 'tap_lam_van', 'ten_ky_hieu_cua_toi_la', 'thang',
  'the_duc', 'the_he', 'them', 'them_nho_dai', 'thich', 'thich_khong', 'thich_thu', 'thoi_gian', 'thoi_quen', 'thu_2', 'thu_may',
  'thuong_thuong_yeu', 'thuong_xuyen', 'thuong_yeu', 'to_hay_nho', 'to_tien', 'toi', 'toi_yeu_ban', 'tram_y_te', 'tre_con_con_nit', 'tron',
  'tron_tria_mat', 'truoc', 'truyen_nhiem', 'tu_bo', 'tu_choi', 'tuong_ot', 'vi_tri', 'vit_quay', 'vo', 'vui_khong', 'vui_mung', 'xa_xa_xoi',
  'xao', 'xinh', 'xinh_xan', 'xoi', 'xoi_gac', 'y_te', 'yeu', 'yeu_2'
]);

/** Tập hợp 117+ mã tư thế VSL procedural + 321 cử chỉ hợp lệ từ motion library (tự động hợp nhất) */
export const SUPPORTED_POSE_KEYS = new Set([
  'chao_ban', 'cam_on', 'xin_loi', 'tam_biet', 'khoe_khong', 'ten_gi', 'rat_vui', 'doi_bung', 'uong_nuoc', 'can_nuoc',
  'toi', 'muon', 'an', 'ban', 'hom_nay', 'ngay_mai', 'hom_qua', 'chien_thang', 'chu_y',
  'nha_ve_sinh', 've_sinh', 'nghi_ngoi', 'troi_nong', 'troi_lanh', 'giup_do', 'giup_toi', 'cuu_toi',
  'dau_met', 'uong_thuoc', 'di_benh_vien', 'kham_benh', 'yeu_thuong', 'dong_y', 'khong_dong_y', 'tuyet_voi',
  'co_len', 'binh_tinh', 'o_dau', 'bao_nhieu_tien', 'dung_lai', 'me_oi', 'bo_oi', 'di_dau', 'dau_bung',
  'bac_si', 'met_moi', 'ban_be', 'hen_gap_lai', 'cho_mot_chut',
  // Chủ đề 1 - 10 bổ sung đầy đủ
  'ho_ten', 'vui_ve', 'khiem_thinh', 'con_cai', 'anh_trai', 'chi_gai', 'em_ut', 'chu_bac', 'ong_ba',
  'anh_chi_em', 'gia_dinh', 'truong_hoc', 'thay_co', 'lop_hoc', 'bai_tap', 'thi_cu', 'but_viet',
  'thu_vien', 'hoc_tap', 'sach_vo', 'cong_nhan', 'cong_an', 'giao_vien', 'bo_doi', 'ky_su', 'nong_dan',
  'y_ta', 'tai_xe', 'an_sang', 'uong_tra', 'tam_rua', 'mac_quan_ao', 'nau_an', 'troi_mua', 'troi_nang',
  'gio_bao', 'sam_chop', 'mat_troi', 'mat_trang', 'may_troi', 'cau_vong', 'con_ca', 'con_ga', 'con_bo',
  'con_lon', 'con_ngua', 'con_chim', 'con_cho', 'con_meo', 'cay_xanh', 'bong_hoa', 'xe_may', 'xe_dap',
  'o_to', 'may_bay', 'tau_hoa', 'tram_xe_buyt', 'cho_mua_ban',
  // Bổ sung từ vựng corpus 33-video VSL thực tế
  'doi_dien', 'mua_dong', 'them', 'mua_xuan', 'mua_thu', 'nguoi_yeu', 'lam_quen', 'giao_tiep', 'hieu_khong', 'thich_khong',
  // Tự động hợp nhất toàn bộ 321 cử chỉ hợp lệ (key === slug) từ motion library
  ...MOTION_LIBRARY_SIGN_KEYS
]);

/**
 * Đăng ký động bổ sung mọi khóa cử chỉ hợp lệ (key === slug) từ JSON motion library khi nạp runtime.
 * Loại trừ các khóa alias bị ghi đè (key !== slug).
 * @param {{ signs?: Record<string, { slug?: string }> } | null | undefined} motionLib
 * @returns {number} Số khóa mới được đăng ký thêm
 */
export function registerMotionLibraryPoseKeys(motionLib) {
  if (!motionLib || typeof motionLib !== 'object' || !motionLib.signs || typeof motionLib.signs !== 'object') {
    return 0;
  }
  let added = 0;
  for (const [key, clip] of Object.entries(motionLib.signs)) {
    if (!key || !clip || typeof clip !== 'object') continue;
    // Bỏ qua các khóa alias hỏng (key !== slug)
    if (clip.slug && clip.slug !== key) continue;
    const normKey = String(key).toLowerCase().trim();
    if (!normKey) continue;
    if (!MOTION_LIBRARY_SIGN_KEYS.has(normKey)) {
      MOTION_LIBRARY_SIGN_KEYS.add(normKey);
    }
    if (!SUPPORTED_POSE_KEYS.has(normKey)) {
      SUPPORTED_POSE_KEYS.add(normKey);
      added += 1;
    }
  }
  return added;
}

/**
 * Bảng ánh xạ chính xác (exact token alias) cho toàn bộ GRAMMAR_RULES, VSL_LEXICON và từ khóa ngắn/tiếng Anh.
 * Mọi giá trị đích đều nằm trong SUPPORTED_POSE_KEYS để đảm bảo 100% độ phủ cử chỉ, 0 va chạm nghĩa.
 */
const TOKEN_ALIAS_MAP = {
  // Chào hỏi, xã giao & tiếng Anh cơ bản
  chao: 'chao_ban',
  hello: 'chao_ban',
  hi: 'chao_ban',
  nhieu: 'them',
  chuc_mung: 'rat_vui',
  noi_lai: 'giao_tiep',
  viet_ra: 'but_viet',
  hieu_roi: 'dong_y',
  chua_hieu: 'hieu_khong',
  call_me: 'giao_tiep',
  peace: 'chien_thang',
  victory: 'chien_thang',
  pointing_up: 'chu_y',

  // Đồng ý / Phủ định / Phản hồi nhanh
  ok: 'tuyet_voi',
  yes: 'dong_y',
  no: 'khong_dong_y',
  like: 'dong_y',
  thumb_up: 'dong_y',
  dislike: 'khong_dong_y',
  co: 'dong_y',
  khong: 'khong_dong_y',
  chua: 'khong_dong_y',
  chinh_xac: 'dong_y',
  suy_nghi: 'hieu_khong',
  tuy_ban: 'ban',
  khong_sao: 'binh_tinh',
  chac_chan: 'dong_y',
  khong_chac: 'hieu_khong',
  hay_lam: 'tuyet_voi',

  // Y tế & Khẩn cấp SOS
  cuu: 'cuu_toi',
  cap_cuu: 'cuu_toi',
  sos: 'cuu_toi',
  nguy_hiem: 'cuu_toi',
  nga: 'cuu_toi',
  kho_tho: 'cuu_toi',
  giup: 'giup_do',
  dau: 'dau_met',
  dau_dau: 'dau_met',
  sot: 'dau_met',
  chong_mat: 'dau_met',
  met: 'dau_met',
  thuoc: 'uong_thuoc',
  benh_vien: 'di_benh_vien',
  khau_trang: 'kham_benh',
  ngu: 'nghi_ngoi',
  khoe: 'khoe_khong',

  // Ăn uống & Nhu cầu sinh hoạt
  an_com: 'an',
  com_trang: 'an',
  uong: 'uong_nuoc',
  nuoc_loc: 'can_nuoc',
  xin_nuoc_am: 'can_nuoc',
  ca_phe: 'uong_tra',
  bun_bo: 'do_an',
  pho: 'do_an',
  thit: 'do_an',
  ngon: 'tuyet_voi',
  no_roi: 'dong_y',
  nong_qua: 'troi_nong',
  lanh_qua: 'troi_lanh',
  mua_do: 'cho_mua_ban',
  mua_sam: 'cho_mua_ban',
  thanh_toan: 'bao_nhieu_tien',

  // Di chuyển, Định hướng & Hỏi đường
  di: 'di_dau',
  ben_phai: 'di_dau',
  cho_hoi: 'o_dau',
  lac_duong: 'o_dau',
  xa_khong: 'o_dau',
  re_trai: 'ben_trai',
  re_phai: 'di_dau',
  di_thang: 'di_dau',
  xe_bus: 'tram_xe_buyt',
  ve_xe: 'tram_xe_buyt',
  taxi: 'o_to',
  nha: 'gia_dinh',
  song: 'gia_dinh',
  que: 'gia_dinh',
  ao: 'mac_quan_ao',
  mau: 'cau_vong',
  lop: 'lop_hoc',
  bao_nhieu: 'bao_nhieu_tien',
  tien: 'bao_nhieu_tien',
  khi_nao: 'cho_mot_chut',
  noi: 'giao_tiep',
  cham: 'cho_mot_chut',
  tim: 'chon_lua',
  ranh: 'thoi_gian',
  quen: 'nham',
  mang: 'dua_don',
  choi: 'vui_ve',
  tham: 'chuyen_tro',
  chuc: 'vui_mung',
  som: 'thoi_gian',
  muon_tre: 'thoi_gian',
  mon_toan: 'hoc_tap',
  nhom: 'cac_ban',
  ngon_ngu_ky_hieu: 'giao_tiep',
  mua_he: 'troi_nang',
  nguoi: 'ban_be_ban',
  dung_phu_dinh: 'khong_dong_y',

  // Gia đình & Cảm xúc
  minh: 'toi',
  iloveyou: 'yeu_thuong',
  ily: 'yeu_thuong',
  yeu: 'yeu_thuong',
  me: 'me_oi',
  bo: 'bo_oi',
  vui: 'vui_ve',
  buon: 'met_moi',
  nho_nha: 'gia_dinh',
  lo_lang: 'binh_tinh',
  tu_tin: 'co_len',
  tu_hao: 'tuyet_voi',
  chia_se: 'giup_do',

  // Học tập & Công việc
  hoc: 'hoc_tap',
  lam: 'bai_tap',
  biet: 'hieu_khong',
  hieu: 'hieu_khong',
  thich: 'thich_khong',
  gio_tay: 'chu_y',
  kiem_tra: 'thi_cu',
  cong_viec: 'cong_nhan',
  hop_nhom: 'giao_tiep',
  kinh_nghiem: 'hoc_tap',
  sang_tao: 'tuyet_voi',
  dong_doi: 'ban_be',
  nghien_cuu: 'hoc_tap',

  // Đồ vật gia dụng & Tìm đồ cục bộ -> Cử chỉ VSL tương ứng
  bottle: 'uong_nuoc',
  cup: 'uong_nuoc',
  phone: 'giao_tiep',
  chair: 'nghi_ngoi',
  table: 'lop_hoc',
  backpack: 'ba_lo',
  bag: 'ba_lo',
  toothbrush: 'tam_rua',
  toothpaste: 'tam_rua',
  towel: 'tam_rua',
  soap: 'tam_rua',
  tissue: 've_sinh',
  sunglasses: 'dau_mat',
  watch: 'dong_ho',
  hat: 'mac_quan_ao',
  coat: 'mac_quan_ao',
  belt: 'mac_quan_ao',
  shoe: 'giay',
  book: 'sach_vo',
  notebook: 'sach_vo',
  pen: 'but_bi',
  pencil: 'do_chuot_but_chi',
  key: 'o_trong',
  headphone: 'may_tro_thinh',
  charger: 'may_tinh',
  cable: 'may_tinh',
  mirror: 'luoc',
  ring: 'xinh_xan',
  necklace: 'xinh_xan',
  earring: 'xinh_xan',
  plate: 'mam_com',
  bowl: 'bua_com',
  spoon: 'an_sang',
  fork: 'gap_thuc_an',
  knife: 'nau_an',
  chopsticks: 'gap_thuc_an'
};

/** Kiểm tra khớp trọn vẹn cụm từ theo ranh giới khoảng trắng (tránh va chạm chuỗi con như nguy_hiem -> ngu) */
function hasPhrase(spacedText, phrase) {
  if (!spacedText || !phrase) return false;
  return ` ${spacedText} `.includes(` ${phrase} `);
}

const QUESTION_POSE_KEYS = new Set([
  'khoe_khong', 'ten_gi', 'o_dau', 'bao_nhieu_tien', 'di_dau', 'hieu_khong', 'thich_khong',
  'ai', 'ban_an_com_roi_chua', 'ban_bao_nhieu_tuoi', 'ban_dang_lam_gi', 'ban_di_dau_vay',
  'ban_khong', 'bay_gio_ban_co_ban_khong', 'biet_khong', 'buon_khong', 'can_khong',
  'cao_hay_thap', 'co_chuyen_gi_xay_ra', 'co_may_con_chim_dang_bay', 'cua_ai', 'dai_hay_ngan',
  'dep_hay_xau', 'dep_khong', 'dung_khong', 'duoc_khong', 'gia_hay_tre', 'khoe_khong_q',
  'map_hay_om', 'mau_gi', 'may_bao_nhieu', 'may_tuoi', 'nguoi_do_la_ai', 'nha_ban_o_dau',
  'nong_khong', 'o_dau_q', 'phai_khong', 'ranh_khong', 'roi_hay_chua', 'so_khong', 'tai_sao',
  'tai_sao_ban_cuoi', 'thu_may', 'to_hay_nho', 'vui_khong',
  '1_ly_ca_phe_gia_bao_nhieu_tien', 'gia_ca_phe_bao_nhieu_tien'
]);

const NEGATION_POSE_KEYS = new Set([
  'khong_dong_y', 'khong', 'chua', 'dung_phu_dinh',
  'khong_cho', 'khong_nen', 'khong_nghe_loi', 'khong_ngon', 'khong_quen', 'tu_choi', 'tu_bo'
]);

const AFFIRMATION_POSE_KEYS = new Set([
  'dong_y', 'cam_on', 'tuyet_voi', 'co_len', 'yeu_thuong', 'rat_vui', 'vui_mung', 'khoe_manh'
]);

/**
 * Suy luận nhãn biểu cảm khuôn mặt phi thủ công NMM từ mã tư thế VSL.
 * @param {string | null} poseKey
 * @returns {'question' | 'negation' | 'affirmation' | 'neutral'}
 */
export function inferPoseNmmTag(poseKey) {
  if (!poseKey) return 'neutral';
  if (QUESTION_POSE_KEYS.has(poseKey)) return 'question';
  if (NEGATION_POSE_KEYS.has(poseKey)) return 'negation';
  if (AFFIRMATION_POSE_KEYS.has(poseKey)) return 'affirmation';
  return 'neutral';
}

/**
 * Ánh xạ từ khóa tiếng Việt / English / ID sang chuẩn Pose Key của VSL (Hỗ trợ chuẩn cả có dấu & không dấu).
 * @param {string | null | undefined} key
 * @returns {string | null}
 */
export function resolvePoseKey(key) {
  if (!key) return null;
  const raw = String(key).toLowerCase().trim();
  if (!raw) return null;

  // Khớp trực tiếp mã tư thế chuẩn (bao gồm uong_nuoc, giup_toi và toàn bộ 118+ pose)
  if (SUPPORTED_POSE_KEYS.has(raw)) return raw;

  // 0. Bảng chữ cái ngón tay Fingerspelling 3D (chỉ khớp 1 ký tự đơn sau letter_/chu_, không cướp chu_bac/chu_y)
  const letterMatch = raw.match(/^(?:letter_|chu_)([a-z0-9])$/);
  if (letterMatch) {
    return `letter_${letterMatch[1]}`;
  }

  const clean = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  const cleanSpaced = clean
    .replace(/[.,?!;:()[\]{}"'_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleanSpaced) return null;

  const rawSpaced = raw
    .replace(/[.,?!;:()[\]{}"'_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Tương thích ngược: cụm từ có dấu cách "uống nước" -> 'can_nuoc', trong khi token 'uong_nuoc' đã khớp trực tiếp ở trên
  if (cleanSpaced === 'uong nuoc') return 'can_nuoc';
  // Tương thích ngược: cụm từ có dấu cách "tôi yêu bạn" -> 'yeu_thuong', trong khi token 'toi_yeu_ban' đã khớp trực tiếp ở trên
  if (cleanSpaced === 'toi yeu ban') return 'yeu_thuong';

  // Khớp chính xác theo mã chuẩn & bảng alias không va chạm trước khi fuzzy theo ranh giới từ
  const exactKey = cleanSpaced.replace(/ /g, '_');
  if (SUPPORTED_POSE_KEYS.has(exactKey)) return exactKey;
  if (TOKEN_ALIAS_MAP[exactKey]) return TOKEN_ALIAS_MAP[exactKey];

  // 1. Chào hỏi & Xã giao (khớp theo ranh giới từ/cụm từ hoàn chỉnh)
  if (hasPhrase(cleanSpaced, 'chao') || hasPhrase(cleanSpaced, 'hello') || hasPhrase(cleanSpaced, 'hi')) return 'chao_ban';
  if (hasPhrase(cleanSpaced, 'cam on') || hasPhrase(cleanSpaced, 'thank') || hasPhrase(cleanSpaced, 'thanks')) return 'cam_on';
  if (hasPhrase(cleanSpaced, 'xin loi') || hasPhrase(cleanSpaced, 'sorry')) return 'xin_loi';
  if (hasPhrase(cleanSpaced, 'tam biet') || hasPhrase(cleanSpaced, 'bye') || hasPhrase(cleanSpaced, 'goodbye') || hasPhrase(cleanSpaced, 'hen gap')) return 'tam_biet';
  if (hasPhrase(cleanSpaced, 'khoe') || hasPhrase(cleanSpaced, 'how are you')) return 'khoe_khong';
  if (hasPhrase(cleanSpaced, 'ten') || hasPhrase(cleanSpaced, 'name')) return 'ten_gi';
  if (hasPhrase(cleanSpaced, 'rat vui') || hasPhrase(cleanSpaced, 'chuc mung') || hasPhrase(cleanSpaced, 'nice to meet')) return 'rat_vui';

  // 2. Nhu cầu Sinh hoạt
  if (hasPhrase(cleanSpaced, 'doi bung') || hasPhrase(cleanSpaced, 'an com') || hasPhrase(cleanSpaced, 'muon an')) return 'doi_bung';
  if (hasPhrase(cleanSpaced, 'uong thuoc')) return 'uong_thuoc';
  if (hasPhrase(cleanSpaced, 'uong nuoc') || hasPhrase(cleanSpaced, 'nuoc') || hasPhrase(cleanSpaced, 'can nuoc') || hasPhrase(cleanSpaced, 'water') || hasPhrase(cleanSpaced, 'drink')) return 'can_nuoc';
  if (hasPhrase(cleanSpaced, 've sinh') || hasPhrase(cleanSpaced, 'wc') || hasPhrase(cleanSpaced, 'toilet') || hasPhrase(cleanSpaced, 'nha ve sinh')) return 'nha_ve_sinh';
  if (hasPhrase(cleanSpaced, 'nghi ngoi') || hasPhrase(cleanSpaced, 'di ngu') || hasPhrase(cleanSpaced, 'ngu') || hasPhrase(cleanSpaced, 'sleep')) return 'nghi_ngoi';
  if (hasPhrase(cleanSpaced, 'troi nong') || hasPhrase(cleanSpaced, 'nong') || hasPhrase(cleanSpaced, 'hot')) return 'troi_nong';
  if (hasPhrase(cleanSpaced, 'troi lanh') || hasPhrase(cleanSpaced, 'lanh') || hasPhrase(cleanSpaced, 'cold')) return 'troi_lanh';

  // 3. Y tế & Khẩn cấp SOS
  if (hasPhrase(cleanSpaced, 'giup do') || hasPhrase(cleanSpaced, 'giup') || hasPhrase(cleanSpaced, 'help')) return 'giup_do';
  if (hasPhrase(cleanSpaced, 'cuu toi') || hasPhrase(cleanSpaced, 'cuu') || hasPhrase(cleanSpaced, 'sos') || hasPhrase(cleanSpaced, 'nguy hiem')) return 'cuu_toi';
  if (hasPhrase(cleanSpaced, 'thuoc') || hasPhrase(cleanSpaced, 'medicine')) return 'uong_thuoc';
  if (hasPhrase(cleanSpaced, 'benh vien') || hasPhrase(cleanSpaced, 'hospital')) return 'di_benh_vien';
  if (hasPhrase(cleanSpaced, 'kham benh') || hasPhrase(cleanSpaced, 'kham') || hasPhrase(cleanSpaced, 'bac si')) return 'kham_benh';

  // 4. Cảm xúc & Ý kiến (kiểm tra 'khong dong y' trước 'dong y', dùng cleanSpaced thay vì k)
  if (hasPhrase(cleanSpaced, 'yeu') || hasPhrase(cleanSpaced, 'love') || hasPhrase(cleanSpaced, 'ily')) return 'yeu_thuong';
  if (hasPhrase(cleanSpaced, 'khong dong y') || hasPhrase(cleanSpaced, 'dislike') || cleanSpaced === 'no') return 'khong_dong_y';
  if (hasPhrase(cleanSpaced, 'dong y') || hasPhrase(cleanSpaced, 'like') || hasPhrase(cleanSpaced, 'thumb up') || cleanSpaced === 'yes') return 'dong_y';
  if (hasPhrase(cleanSpaced, 'tuyet voi') || cleanSpaced === 'ok' || hasPhrase(cleanSpaced, 'great')) return 'tuyet_voi';
  if (hasPhrase(cleanSpaced, 'co len') || hasPhrase(cleanSpaced, 'fighting')) return 'co_len';
  if (hasPhrase(cleanSpaced, 'binh tinh') || hasPhrase(cleanSpaced, 'calm')) return 'binh_tinh';

  // 5. Hỏi đáp & Định hướng (Kiểm tra chữ "đâu" trước "đau" tránh nhầm lẫn)
  if (hasPhrase(cleanSpaced, 'di dau')) return 'di_dau';
  if (hasPhrase(cleanSpaced, 'o dau') || hasPhrase(cleanSpaced, 'where')) return 'o_dau';
  if (hasPhrase(cleanSpaced, 'bao nhieu tien') || hasPhrase(cleanSpaced, 'tien') || hasPhrase(cleanSpaced, 'price') || hasPhrase(cleanSpaced, 'cost')) return 'bao_nhieu_tien';
  if (hasPhrase(cleanSpaced, 'dung lai') || hasPhrase(cleanSpaced, 'dung') || hasPhrase(cleanSpaced, 'stop')) return 'dung_lai';
  // Y tế tiếp tục: Bị đau mệt mỏi
  if (hasPhrase(cleanSpaced, 'dau met') || hasPhrase(cleanSpaced, 'met') || hasPhrase(rawSpaced, 'đau') || hasPhrase(cleanSpaced, 'sick')) return 'dau_met';
  if (hasPhrase(cleanSpaced, 'me oi') || hasPhrase(cleanSpaced, 'me') || hasPhrase(cleanSpaced, 'mother')) return 'me_oi';
  if (hasPhrase(cleanSpaced, 'bo oi') || hasPhrase(cleanSpaced, 'ba oi') || hasPhrase(cleanSpaced, 'bo') || hasPhrase(cleanSpaced, 'father')) return 'bo_oi';
  if (hasPhrase(cleanSpaced, 'di')) return 'di_dau';

  return null;
}

/**
 * Mở rộng danh sách token câu nói: giữ nguyên các pose đã có, tách từ lạ sang đánh vần ngón tay (`letter_*`).
 * @param {string[]} tokens
 * @param {(tok: string) => string | null} [resolveFn]
 * @returns {string[]}
 */
export function expandSequenceTokens(tokens, resolveFn = resolvePoseKey) {
  const expanded = [];
  for (const rawTok of tokens) {
    const resolved = resolveFn(rawTok);
    if (resolved) {
      expanded.push(resolved);
    } else {
      const cleanChars = String(rawTok || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9]/g, '');
      for (const ch of cleanChars) {
        expanded.push(`letter_${ch}`);
      }
    }
  }
  return expanded;
}
