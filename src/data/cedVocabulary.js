/**
 * CED VSL Vocabulary: Bộ từ điển Ký hiệu Thủ ngữ Việt Nam chuẩn CED
 * Kế thừa và chuẩn hóa từ dự án VieSign-Web (Trung tâm Nghiên cứu Giáo dục Người Điếc CED & EU)
 * Đặc biệt tập trung vào giao tiếp Y tế - Bệnh viện, Khám bệnh, Cấp cứu và Đời sống thường nhật.
 * 100% Thuần Việt - Không lai tạp tiếng Anh hay ký âm quốc tế.
 */

export const CED_VSL_VOCABULARY = [
  // 1. CHUYÊN ĐỀ Y TẾ & BỆNH VIỆN
  {
    id: 'ced_kham_benh',
    token: 'kham_benh',
    vi: 'Khám bệnh',
    category: 'Y tế & Bệnh viện',
    catIcon: 'medical_services',
    desc: 'Bàn tay phải mở phẳng đặt lên ngực trái, gật đầu nhẹ thể hiện việc kiểm tra sức khỏe tổng quát.',
    instruction: 'Đặt bàn tay phải ngang trước ngực trái, sau đó lật nhẹ bàn tay hướng ra ngoài.',
    urgency: 'high',
    tags: ['bác sĩ', 'bệnh viện', 'kiểm tra']
  },
  {
    id: 'ced_uong_thuoc',
    token: 'thuoc',
    vi: 'Uống thuốc',
    category: 'Y tế & Bệnh viện',
    catIcon: 'medication',
    desc: 'Ngón cái và ngón trỏ chụm lại đưa vào gần miệng, mô phỏng động tác uống viên thuốc.',
    instruction: 'Chụm ngón cái và ngón trỏ như cầm viên thuốc nhỏ, đưa từ từ lên ngang môi.',
    urgency: 'high',
    tags: ['thuốc', 'điều trị', 'toa thuốc']
  },
  {
    id: 'ced_dau_nguc',
    token: 'dau_nguc',
    vi: 'Đau tức ngực',
    category: 'Cấp cứu khẩn cấp',
    catIcon: 'emergency',
    desc: 'Tay phải nắm nhẹ áp vào giữa lồng ngực, nét mặt thể hiện cảm giác đau nhói khó thở.',
    instruction: 'Nắm bàn tay phải, đặt lên giữa xương ức và hơi ấn nhẹ thể hiện vị trí đau.',
    urgency: 'critical',
    tags: ['khẩn cấp', 'tim mạch', 'cứu giúp']
  },
  {
    id: 'ced_kho_tho',
    token: 'kho_tho',
    vi: 'Khó thở',
    category: 'Cấp cứu khẩn cấp',
    catIcon: 'air',
    desc: 'Hai tay đặt lên ngực, hít thở dồn dập mô phỏng trạng thái thiếu oxy cấp bách.',
    instruction: 'Đưa cả hai bàn tay mở rộng đặt lên hai bên ngực, nâng hạ ngực nhịp nhàng.',
    urgency: 'critical',
    tags: ['oxy', 'hô hấp', 'cấp cứu']
  },
  {
    id: 'ced_chup_xquang',
    token: 'xquang',
    vi: 'Chụp X-quang',
    category: 'Y tế & Bệnh viện',
    catIcon: 'radiology',
    desc: 'Hai bàn tay mở rộng tạo thành khung hình vuông trước ngực mô phỏng tấm phim chụp X-quang.',
    instruction: 'Giơ hai ngón trỏ và ngón cái của hai bàn tay đối diện tạo thành hình chữ nhật.',
    urgency: 'medium',
    tags: ['chẩn đoán', 'phim', 'xét nghiệm']
  },
  {
    id: 'ced_tiem_thuoc',
    token: 'tiem',
    vi: 'Tiêm thuốc',
    category: 'Y tế & Bệnh viện',
    catIcon: 'vaccines',
    desc: 'Ngón trỏ và ngón giữa tay phải kẹp lại như ống tiêm, ấn nhẹ vào bắp tay trái.',
    instruction: 'Tạo hình ống tiêm bằng tay phải và chạm mũi ngón tay vào cơ bắp tay trái.',
    urgency: 'high',
    tags: ['chích ngừa', 'vaccine', 'y tá']
  },

  // 2. GIAO TIẾP XÃ HỘI & GIA ĐÌNH CHUẨN CED
  {
    id: 'ced_lang_nghe',
    token: 'lang_nghe',
    vi: 'Lắng nghe & Thấu hiểu',
    category: 'Giao tiếp cộng đồng',
    catIcon: 'hearing',
    desc: 'Bàn tay phải khum nhẹ đặt sau vành tai, mắt nhìn chăm chú đối phương.',
    instruction: 'Đưa lòng bàn tay phải khum cong ra sau vành tai phải, đầu hơi nghiêng về trước.',
    urgency: 'low',
    tags: ['thính giác', 'chia sẻ', 'đồng cảm']
  },
  {
    id: 'ced_gia_dinh',
    token: 'gia_dinh',
    vi: 'Gia đình yêu thương',
    category: 'Gia đình & Cảm xúc',
    catIcon: 'diversity_1',
    desc: 'Hai bàn tay chụm lại hình mái nhà rồi mở vòng ra trước ngực ôm ấp sum vầy.',
    instruction: 'Hai đầu ngón tay chạm nhau tạo hình tam giác mái ấm, sau đó vòng tay ôm vào lòng.',
    urgency: 'low',
    tags: ['tổ ấm', 'người thân', 'yêu thương']
  },
  {
    id: 'ced_khao_khat_hoc',
    token: 'hoc_hoi',
    vi: 'Học tập kiến thức',
    category: 'Giáo dục & Học đường',
    catIcon: 'school',
    desc: 'Bàn tay trái mở ngửa như cuốn sách, bàn tay phải mô phỏng động tác gặt hái tri thức đưa vào trán.',
    instruction: 'Tay trái mở phẳng, 5 ngón tay phải chụm lại chạm lòng bàn tay trái rồi đưa lên trán.',
    urgency: 'low',
    tags: ['trường học', 'sách vở', 'tri thức']
  },
  {
    id: 'ced_nguoi_thong_dich',
    token: 'thong_dich',
    vi: 'Người phiên dịch thủ ngữ',
    category: 'Giáo dục & Học đường',
    catIcon: 'translate',
    desc: 'Hai ngón tay trỏ và cái của hai bàn tay móc vào nhau xoay nhẹ mô phỏng nhịp cầu kết nối ngôn ngữ.',
    instruction: 'Hai ngón tay cái và trỏ tạo vòng tròn liên kết, xoay chuyển nhẹ nhàng trước ngực.',
    urgency: 'medium',
    tags: ['thông dịch viên', 'kết nối', 'cầu nối']
  }
];
