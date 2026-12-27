/**
 * Giáo trình Học Ngôn ngữ Ký hiệu Việt Nam (VSL Interactive Curriculum)
 * Tích hợp đa phương tiện: Video YouTube thực tế, Robot Avatar 3D/2D,
 * hướng dẫn từng bước và tham số chấm điểm AI thời gian thực.
 */

export const DEFAULT_CURRICULUM = [
  // ================= CHỦ ĐỀ 1: CHÀO HỎI & XÃ GIAO =================
  {
    id: 'lesson_chao',
    title: 'Xin chào',
    signKey: 'chao_ban',
    category: 'Chào hỏi & Xã giao',
    level: 'Cơ bản',
    badge: 'Bài 1',
    description: 'Cử chỉ vẫy tay chào hỏi lịch sự trong giao tiếp hàng ngày của người khiếm thính Việt Nam.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Nâng bàn tay phải lên ngang tầm vai. Lòng bàn tay hướng ra phía trước, 5 ngón tay mở tự nhiên, vẫy nhẹ từ trái qua phải 2 nhịp.',
    steps: [
      { step: 1, text: 'Nâng tay phải ngang ngực, bàn tay xòe tự nhiên hướng về người đối diện.' },
      { step: 2, text: 'Vẫy nhẹ bàn tay sang phải với góc nghiêng khoảng 20 độ.' },
      { step: 3, text: 'Đưa tay trở lại vị trí ban đầu và lặp lại nhịp thứ hai nhẹ nhàng.' }
    ],
    tips: 'Cổ tay thả lỏng linh hoạt, kết hợp ánh mắt thân thiện và nụ cười nhẹ.',
    handShape: 'OPEN_PALM',
    targetRule: { type: 'OPEN_WAVE', minScore: 78 }
  },
  {
    id: 'lesson_cam_on',
    title: 'Cảm ơn',
    signKey: 'cam_on',
    category: 'Chào hỏi & Xã giao',
    level: 'Cơ bản',
    badge: 'Bài 2',
    description: 'Cử chỉ thể hiện lòng biết ơn chân thành, trang trọng.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Đặt các đầu ngón tay phải khép nhẹ chạm cằm, sau đó mở lòng bàn tay và đưa nhẹ ra phía trước.',
    steps: [
      { step: 1, text: 'Các ngón tay phải khép sát nhau, chạm nhẹ đầu ngón vào cằm.' },
      { step: 2, text: 'Đưa bàn tay chuyển động thẳng ra phía trước theo một đường vòng cung nhẹ.' },
      { step: 3, text: 'Dừng tay ở độ cao ngang ngực, lòng bàn tay hơi ngửa lên.' }
    ],
    tips: 'Đầu hơi cúi nhẹ về phía trước để biểu thị sự tôn trọng.',
    handShape: 'FLAT_PALM',
    targetRule: { type: 'CHIN_FORWARD', minScore: 80 }
  },
  {
    id: 'lesson_tam_biet',
    title: 'Tạm biệt',
    signKey: 'tam_biet',
    category: 'Chào hỏi & Xã giao',
    level: 'Cơ bản',
    badge: 'Bài 3',
    description: 'Ký hiệu chào tạm biệt khi kết thúc cuộc trò chuyện.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Giơ bàn tay ngang ngực, 4 ngón tay gập lên xuống nhịp nhàng như vẫy chào tạm biệt.',
    steps: [
      { step: 1, text: 'Giơ bàn tay phải lên ngang tầm cằm, lòng bàn tay hướng về người đối diện.' },
      { step: 2, text: 'Gập 4 ngón tay (trỏ, giữa, áp út, út) chạm nhẹ vào lòng bàn tay rồi mở ra.' },
      { step: 3, text: 'Lặp lại động tác gập mở 2 lần liên tục.' }
    ],
    tips: 'Không vung cả cánh tay, chỉ cử động khớp ngón tay và cổ tay.',
    handShape: 'WAVE_FINGERS',
    targetRule: { type: 'FINGER_FLAP', minScore: 75 }
  },

  // ================= CHỦ ĐỀ 2: NHU CẦU THIẾT YẾU =================
  {
    id: 'lesson_nuoc',
    title: 'Muốn uống nước',
    signKey: 'can_nuoc',
    category: 'Nhu cầu Thiết yếu',
    level: 'Thiết yếu',
    badge: 'Bài 4',
    description: 'Ký hiệu báo hiệu nhu cầu khát nước, muốn xin nước uống.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Bàn tay phải khum lại thành hình chữ C (giống như đang cầm cốc nước), đưa ngón cái lại gần môi 2 lần.',
    steps: [
      { step: 1, text: 'Uốn cong các ngón tay và ngón cái tạo hình chữ C như cầm một chiếc cốc.' },
      { step: 2, text: 'Đưa ngón tay cái chạm nhẹ hoặc gần sát vào môi dưới.' },
      { step: 3, text: 'Nghiêng nhẹ bàn tay như đang nhấp ngụm nước, lặp lại 2 lần.' }
    ],
    tips: 'Khẩu hình miệng mở nhẹ thành hình chữ O như phát âm "Nước".',
    handShape: 'CUP_HAND',
    targetRule: { type: 'C_SHAPE_MOUTH', minScore: 82 }
  },
  {
    id: 'lesson_giup_do',
    title: 'Cần giúp đỡ',
    signKey: 'giup_do',
    category: 'Nhu cầu Thiết yếu',
    level: 'Thiết yếu',
    badge: 'Bài 5',
    description: 'Ký hiệu xin sự trợ giúp hoặc ngỏ lời giúp đỡ người khác.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Bàn tay trái ngửa phẳng trước ngực. Bàn tay phải nắm lại thành nắm đấm đặt lên lòng bàn tay trái, sau đó cả hai tay cùng nâng lên.',
    steps: [
      { step: 1, text: 'Mở phẳng lòng bàn tay trái đặt ngang trước ngực, hướng lên trên.' },
      { step: 2, text: 'Nắm bàn tay phải với ngón cái giơ lên nhẹ, đặt đáy nắm đấm vào lòng bàn tay trái.' },
      { step: 3, text: 'Cả hai tay đồng thời nâng lên nhẹ nhàng khoảng 10 cm.' }
    ],
    tips: 'Động tác nâng tay thể hiện sự tương trợ, nâng đỡ lẫn nhau.',
    handShape: 'PALM_AND_FIST',
    targetRule: { type: 'LIFT_HELP', minScore: 80 }
  },

  // ================= CHỦ ĐỀ 3: BIỂU TƯỢNG QUỐC TẾ & CẢM XÚC =================
  {
    id: 'lesson_dong_y',
    title: 'Đồng ý (Like / Thumbs Up)',
    signKey: 'dong_y',
    category: 'Biểu tượng & Cảm xúc',
    level: 'Cơ bản',
    badge: 'Bài 6',
    description: 'Biểu thị sự đồng ý, tán thành, khen ngợi việc tốt.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Nắm chặt 4 ngón tay lại vào lòng bàn tay, giơ thẳng đứng ngón tay cái hướng lên trời.',
    steps: [
      { step: 1, text: 'Nắm gọn ngón trỏ, giữa, áp út và út vào lòng bàn tay.' },
      { step: 2, text: 'Dựng thẳng đứng ngón cái hướng lên trên, góc vuông góc với nắm đấm.' },
      { step: 3, text: 'Giữ bàn tay cố định trước ngực khoảng 1.5 giây.' }
    ],
    tips: 'Đảm bảo 4 ngón tay gập chặt, chỉ có ngón cái dựng thẳng.',
    handShape: 'THUMBS_UP',
    targetRule: { type: 'THUMB_UP', minScore: 88 }
  },
  {
    id: 'lesson_tuyet_voi',
    title: 'Tuyệt vời / OK',
    signKey: 'tuyet_voi',
    category: 'Biểu tượng & Cảm xúc',
    level: 'Cơ bản',
    badge: 'Bài 7',
    description: 'Ký hiệu biểu thị sự hài lòng, chính xác, hoàn hảo.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Chạm đầu ngón tay cái vào đầu ngón tay trỏ để tạo thành một vòng tròn. Ba ngón còn lại xòe thẳng lên.',
    steps: [
      { step: 1, text: 'Uốn cong ngón cái và ngón trỏ chạm vào nhau tạo thành hình tròn tròn trịa.' },
      { step: 2, text: 'Duỗi thẳng 3 ngón: giữa, áp út và út hướng thẳng lên trên.' },
      { step: 3, text: 'Hướng lòng bàn tay về phía camera hoặc người đối diện.' }
    ],
    tips: 'Hình tròn giữa ngón cái và ngón trỏ cần rõ ràng, 3 ngón tay xòe đều.',
    handShape: 'OK_SIGN',
    targetRule: { type: 'OK_CIRCLE', minScore: 85 }
  },
  {
    id: 'lesson_yeu_thuong',
    title: 'Tôi yêu bạn (I Love You)',
    signKey: 'yeu_thuong',
    category: 'Biểu tượng & Cảm xúc',
    level: 'Cơ bản',
    badge: 'Bài 8',
    description: 'Biểu tượng tình cảm gắn kết quốc tế: kết hợp chữ I, L, Y trong thủ ngữ.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Giơ bàn tay ra trước, xòe ngón cái, ngón trỏ và ngón út. Gập ngón giữa và ngón áp út vào lòng bàn tay.',
    steps: [
      { step: 1, text: 'Xòe ngón cái tạo thành chữ L với ngón trỏ.' },
      { step: 2, text: 'Giơ thẳng ngón út lên trên tạo thành chữ I.' },
      { step: 3, text: 'Gập ngón giữa và ngón áp út sát vào lòng bàn tay.' }
    ],
    tips: 'Ký hiệu ILY là sự kết hợp của chữ I (ngón út), L (ngón cái & trỏ), và Y (ngón cái & út).',
    handShape: 'ILY_SIGN',
    targetRule: { type: 'ILY_GESTURE', minScore: 86 }
  },
  {
    id: 'lesson_xin_loi',
    title: 'Xin lỗi',
    signKey: 'xin_loi',
    category: 'Chào hỏi & Xã giao',
    level: 'Cơ bản',
    badge: 'Bài 9',
    description: 'Ký hiệu xin lỗi lịch sự khi làm phiền hoặc mắc lỗi.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Nắm bàn tay phải xoay nhẹ hình vòng tròn trước ngực.',
    steps: [{ step: 1, text: 'Nắm nhẹ bàn tay phải trước ngực.' }, { step: 2, text: 'Xoay cổ tay theo vòng tròn nhỏ 2 lần.' }, { step: 3, text: 'Kết hợp cúi đầu nhẹ thể hiện thành ý.' }],
    tips: 'Giữ động tác chậm, rõ ràng, ánh mắt nhìn người đối diện.',
    handShape: 'FIST',
    targetRule: { type: 'OPEN_WAVE', minScore: 75 }
  },
  {
    id: 'lesson_khoe_khong',
    title: 'Bạn khỏe không?',
    signKey: 'khoe_khong',
    category: 'Chào hỏi & Xã giao',
    level: 'Cơ bản',
    badge: 'Bài 10',
    description: 'Hỏi thăm sức khỏe người đối diện trong giao tiếp hàng ngày.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Hai bàn tay nắm trước ngực rồi kéo nhẹ về phía mình.',
    steps: [{ step: 1, text: 'Hai tay nắm nhẹ đặt trước ngực.' }, { step: 2, text: 'Kéo hai tay về phía người mình.' }, { step: 3, text: 'Nhướng mày nhẹ để tạo ngữ điệu câu hỏi.' }],
    tips: 'Đây là câu hỏi, cần biểu cảm khuôn mặt đi kèm.',
    handShape: 'FIST',
    targetRule: { type: 'CHIN_FORWARD', minScore: 76 }
  },
  {
    id: 'lesson_doi_bung',
    title: 'Đói bụng / Muốn ăn',
    signKey: 'doi_bung',
    category: 'Nhu cầu Thiết yếu',
    level: 'Cơ bản',
    badge: 'Bài 11',
    description: 'Báo nhu cầu ăn uống khi đói.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Các đầu ngón tay chụm lại đưa vào gần miệng.',
    steps: [{ step: 1, text: 'Chụm các đầu ngón tay phải lại.' }, { step: 2, text: 'Đưa tay lên gần miệng 2 lần.' }, { step: 3, text: 'Giữ tay ở vị trí cuối 1 nhịp.' }],
    tips: 'Động tác đưa vào miệng phải rõ, không chạm môi quá mạnh.',
    handShape: 'PINCH',
    targetRule: { type: 'CHIN_FORWARD', minScore: 78 }
  },
  {
    id: 'lesson_ve_sinh',
    title: 'Đi vệ sinh',
    signKey: 've_sinh',
    category: 'Nhu cầu Thiết yếu',
    level: 'Cơ bản',
    badge: 'Bài 12',
    description: 'Hỏi nhà vệ sinh ở đâu, nhu cầu thiết yếu khi ra ngoài.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Nắm tay, ngón cái kẹp giữa ngón trỏ và ngón giữa, lắc nhẹ.',
    steps: [{ step: 1, text: 'Nắm tay phải, kẹp ngón cái giữa trỏ và giữa.' }, { step: 2, text: 'Lắc nhẹ tay sang hai bên 2 lần.' }, { step: 3, text: 'Hướng tay về phía trước để hỏi.' }],
    tips: 'Giữ tay ở tầm ngực để người đối diện dễ thấy.',
    handShape: 'FIST',
    targetRule: { type: 'FINGER_FLAP', minScore: 75 }
  },

  {
    id: 'lesson_giup_toi',
    title: 'Giúp tôi với',
    signKey: 'giup_toi',
    category: 'Cấp thiết',
    level: 'Cơ bản',
    badge: 'Bài 13',
    description: 'Kêu gọi giúp đỡ trong tình huống khó khăn.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Đặt bàn tay phải lên mu bàn tay trái rồi đưa cả hai tay ra phía trước.',
    steps: [{ step: 1, text: 'Đặt bàn tay phải lên mu bàn tay trái.' }, { step: 2, text: 'Đưa cả hai tay ra phía trước ngang ngực.' }, { step: 3, text: 'Lặp lại 2 lần, kết hợp vẻ mặt khẩn thiết.' }],
    tips: 'Ưu tiên làm rõ và lặp lại khi ở nơi đông người.',
    handShape: 'OPEN_PALM',
    targetRule: { type: 'OPEN_WAVE', minScore: 78 }
  },
  {
    id: 'lesson_cuu_toi',
    title: 'Cứu tôi với / Khẩn cấp',
    signKey: 'cuu_toi',
    category: 'Cấp thiết',
    level: 'Nâng cao',
    badge: 'Bài 14',
    description: 'Ký hiệu khẩn cấp, cần trợ giúp y tế ngay lập tức.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Giơ cả hai tay lên cao và vẫy mạnh liên tục để gây chú ý.',
    steps: [{ step: 1, text: 'Giơ cả hai tay lên cao quá đầu.' }, { step: 2, text: 'Vẫy mạnh sang hai bên liên tục.' }, { step: 3, text: 'Giữ động tác đến khi có người chú ý.' }],
    tips: 'Đây là tín hiệu ưu tiên cao, chỉ dùng khi thật sự khẩn cấp.',
    handShape: 'OPEN_PALM',
    targetRule: { type: 'OPEN_WAVE', minScore: 80 }
  },
  {
    id: 'lesson_bao_nhieu_tien',
    title: 'Bao nhiêu tiền?',
    signKey: 'bao_nhieu_tien',
    category: 'Mua sắm & Hỏi đường',
    level: 'Cơ bản',
    badge: 'Bài 15',
    description: 'Hỏi giá khi mua sắm ở chợ và cửa hàng.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Ngón cái miết nhẹ vào đầu ngón trỏ và ngón giữa như đếm tiền, rồi chỉ vào món đồ.',
    steps: [{ step: 1, text: 'Chụm ngón cái, trỏ và giữa lại với nhau.' }, { step: 2, text: 'Miết nhẹ các đầu ngón vào nhau 2 lần.' }, { step: 3, text: 'Chỉ tay về phía món đồ cần hỏi giá.' }],
    tips: 'Kết hợp chỉ vào món đồ để người bán hiểu ngay ý hỏi giá.',
    handShape: 'PINCH',
    targetRule: { type: 'OK_CIRCLE', minScore: 80 }
  },
  {
    id: 'lesson_di_dau',
    title: 'Đi đâu? / Ở đâu?',
    signKey: 'di_dau',
    category: 'Mua sắm & Hỏi đường',
    level: 'Nâng cao',
    badge: 'Bài 16',
    description: 'Hỏi đường, hỏi địa điểm khi di chuyển.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Ngón trỏ chỉ hướng đi, tay còn lại mở ngửa, nhướng mày tạo ngữ điệu câu hỏi.',
    steps: [{ step: 1, text: 'Giơ ngón trỏ tay phải chỉ về phía trước.' }, { step: 2, text: 'Tay trái mở ngửa như đang đặt câu hỏi.' }, { step: 3, text: 'Nhướng mày và giữ tư thế 1 nhịp.' }],
    tips: 'Hướng chỉ tay phải khớp với hướng thật cần hỏi.',
    handShape: 'POINT',
    targetRule: { type: 'OPEN_WAVE', minScore: 76 }
  },
  {
    id: 'lesson_dau_bung',
    title: 'Đau bụng',
    signKey: 'dau_bung',
    category: 'Y tế & Sức khỏe',
    level: 'Cơ bản',
    badge: 'Bài 17',
    description: 'Báo triệu chứng đau bụng khi cần khám bệnh.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Đặt bàn tay phải lên bụng và xoa nhẹ theo vòng tròn.',
    steps: [{ step: 1, text: 'Đặt bàn tay phải phẳng lên vùng bụng.' }, { step: 2, text: 'Xoa nhẹ theo vòng tròn 2 lần.' }, { step: 3, text: 'Kết hợp vẻ mặt nhăn nhẹ thể hiện đang đau.' }],
    tips: 'Biểu cảm khuôn mặt rất quan trọng để phân biệt với động tác xoa bụng bình thường.',
    handShape: 'OPEN_PALM',
    targetRule: { type: 'OPEN_WAVE', minScore: 78 }
  },
  {
    id: 'lesson_can_bac_si',
    title: 'Cần bác sĩ',
    signKey: 'bac_si',
    category: 'Y tế & Sức khỏe',
    level: 'Nâng cao',
    badge: 'Bài 18',
    description: 'Yêu cầu gặp bác sĩ khi tình trạng sức khỏe không ổn.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Chạm ngón tay vào cổ tay như bắt mạch, sau đó chỉ ra phía trước.',
    steps: [{ step: 1, text: 'Đặt hai ngón tay phải lên cổ tay trái như bắt mạch.' }, { step: 2, text: 'Giữ 1 nhịp rồi ngẩng đầu nhìn người đối diện.' }, { step: 3, text: 'Chỉ tay ra phía trước thể hiện cần gặp bác sĩ.' }],
    tips: 'Làm chậm và rõ, đây là ký hiệu chuyên biệt y tế.',
    handShape: 'FLAT_PALM',
    targetRule: { type: 'CHIN_FORWARD', minScore: 80 }
  },
  {
    id: 'lesson_uong_thuoc',
    title: 'Uống thuốc',
    signKey: 'uong_thuoc',
    category: 'Y tế & Sức khỏe',
    level: 'Cơ bản',
    badge: 'Bài 19',
    description: 'Báo đã uống thuốc hoặc cần uống thuốc.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Chụm ngón cái và ngón trỏ như cầm viên thuốc, đưa lên miệng rồi ngửa đầu nhẹ.',
    steps: [{ step: 1, text: 'Chụm ngón cái và ngón trỏ như cầm viên thuốc nhỏ.' }, { step: 2, text: 'Đưa tay lên gần miệng.' }, { step: 3, text: 'Ngửa đầu nhẹ như đang nuốt thuốc.' }],
    tips: 'Động tác đưa lên miệng và ngửa đầu phải liền mạch.',
    handShape: 'PINCH',
    targetRule: { type: 'OK_CIRCLE', minScore: 80 }
  },
  {
    id: 'lesson_met_moi',
    title: 'Mệt / Cần nghỉ ngơi',
    signKey: 'met_moi',
    category: 'Nhu cầu Thiết yếu',
    level: 'Cơ bản',
    badge: 'Bài 20',
    description: 'Báo mệt mỏi, cần nghỉ ngơi.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Hai bàn tay đặt lên ngực rồi hạ xuống chậm, vai thả lỏng.',
    steps: [{ step: 1, text: 'Đặt hai bàn tay lên ngực.' }, { step: 2, text: 'Hạ hai tay xuống chậm theo hơi thở ra.' }, { step: 3, text: 'Thả lỏng vai và cúi đầu nhẹ.' }],
    tips: 'Kết hợp thở ra rõ ràng để người đối diện hiểu trạng thái mệt.',
    handShape: 'OPEN_PALM',
    targetRule: { type: 'FINGER_FLAP', minScore: 75 }
  },


  {
    id: 'lesson_ba_me',
    title: 'Ba / Mẹ',
    signKey: 'me_oi',
    category: 'Gia đình & Xã hội',
    level: 'Cơ bản',
    badge: 'Bài 21',
    description: 'Gọi ba và mẹ trong giao tiếp gia đình hàng ngày.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Ngón cái tay phải chạm cằm để gọi Ba, chạm má để gọi Mẹ, kết hợp nhìn về phía người được gọi.',
    steps: [{ step: 1, text: 'Giơ tay phải lên ngang mặt, ngón cái tách riêng.' }, { step: 2, text: 'Chạm ngón cái vào cằm 2 lần để gọi Ba.' }, { step: 3, text: 'Chạm ngón cái vào má 2 lần để gọi Mẹ.' }],
    tips: 'Vị trí chạm cằm/má là điểm phân biệt Ba và Mẹ, cần làm rõ và chậm.',
    handShape: 'POINT',
    targetRule: { type: 'CHIN_FORWARD', minScore: 76 }
  },
  {
    id: 'lesson_ban_be',
    title: 'Bạn bè',
    signKey: 'ban_be',
    category: 'Gia đình & Xã hội',
    level: 'Cơ bản',
    badge: 'Bài 22',
    description: 'Giới thiệu và gọi bạn bè khi giao tiếp xã hội.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Hai ngón trỏ móc vào nhau và đổi chiều 2 lần trước ngực.',
    steps: [{ step: 1, text: 'Giơ hai ngón trỏ trước ngực, hướng vào nhau.' }, { step: 2, text: 'Móc hai ngón trỏ vào nhau 1 lần.' }, { step: 3, text: 'Đổi chiều và móc lại lần thứ hai.' }],
    tips: 'Giữ hai tay ngang ngực, động tác móc phải rõ để tránh nhầm với ký hiệu khác.',
    handShape: 'POINT',
    targetRule: { type: 'OPEN_WAVE', minScore: 75 }
  },
  {
    id: 'lesson_hen_gap_lai',
    title: 'Hẹn gặp lại',
    signKey: 'hen_gap_lai',
    category: 'Gia đình & Xã hội',
    level: 'Nâng cao',
    badge: 'Bài 23',
    description: 'Chào tạm biệt kèm lời hẹn gặp lại sau.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Vẫy tay tạm biệt rồi giơ ngón trỏ chỉ về phía trước như hẹn lần sau.',
    steps: [{ step: 1, text: 'Giơ tay phải ngang vai và vẫy nhẹ 2 lần.' }, { step: 2, text: 'Thu tay về ngang ngực.' }, { step: 3, text: 'Giơ ngón trỏ chỉ về phía trước, gật đầu nhẹ.' }],
    tips: 'Đây là ký hiệu ghép, cần tách rõ nhịp vẫy tay và nhịp chỉ tay hẹn gặp.',
    handShape: 'OPEN_PALM',
    targetRule: { type: 'FINGER_FLAP', minScore: 75 }
  },
  {
    id: 'lesson_cho_mot_chut',
    title: 'Chờ một chút',
    signKey: 'cho_mot_chut',
    category: 'Gia đình & Xã hội',
    level: 'Cơ bản',
    badge: 'Bài 24',
    description: 'Xin người đối diện chờ trong giây lát.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Giơ ngón trỏ tay phải lên, các ngón còn lại nắm lại, giữ yên 1 nhịp.',
    steps: [{ step: 1, text: 'Nắm tay phải, giơ riêng ngón trỏ lên.' }, { step: 2, text: 'Giữ tay ở tầm ngực, hướng về người đối diện.' }, { step: 3, text: 'Lắc nhẹ ngón trỏ 1 lần và giữ yên 1 nhịp.' }],
    tips: 'Kết hợp lòng bàn tay trái mở ngửa để tăng ý xin chờ lịch sự.',
    handShape: 'POINT',
    targetRule: { type: 'OPEN_WAVE', minScore: 77 }
  }
];

export const OBJECT_FINDER_LESSONS = [
  {
    id: 'lesson_tim_chai_nuoc',
    title: 'Tìm chai nước',
    signKey: 'bottle',
    category: 'Tìm đồ cục bộ',
    level: 'Cơ bản',
    badge: 'Bài 25',
    description: 'Ký hiệu tìm kiếm chai nước trong khung hình camera.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Ký hiệu chai nước: bàn tay khum thành hình chữ C đỡ chai, tìm trong khung hình.',
    steps: [
      { step: 1, text: 'Ký hiệu chai nước bằng tay.' },
      { step: 2, text: 'Hướng camera quét xung quanh để tìm chai nước.' },
      { step: 3, text: 'Khi thấy, báo vị trí và khoảng cách.' }
    ],
    tips: 'Sử dụng chế độ tìm đồ cục bộ để quét và nhận diện chai nước.',
    handShape: 'CUP_HAND',
    targetRule: { type: 'OBJECT_FIND', minScore: 80 }
  },
  {
    id: 'lesson_tim_dien_thoai',
    title: 'Tìm điện thoại',
    signKey: 'phone',
    category: 'Tìm đồ cục bộ',
    level: 'Cơ bản',
    badge: 'Bài 26',
    description: 'Ký hiệu tìm kiếm điện thoại trong khung hình camera.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Ký hiệu điện thoại: ngón tay tạo hình gọi điện, tìm trong khung hình.',
    steps: [
      { step: 1, text: 'Ký hiệu điện thoại bằng tay.' },
      { step: 2, text: 'Hướng camera quét xung quanh để tìm điện thoại.' },
      { step: 3, text: 'Khi thấy, báo vị trí và khoảng cách.' }
    ],
    tips: 'Sử dụng chế độ tìm đồ cục bộ để quét và nhận diện điện thoại.',
    handShape: 'Y',
    targetRule: { type: 'OBJECT_FIND', minScore: 80 }
  },
  {
    id: 'lesson_tim_sach',
    title: 'Tìm sách',
    signKey: 'book',
    category: 'Tìm đồ cục bộ',
    level: 'Cơ bản',
    badge: 'Bài 27',
    description: 'Ký hiệu tìm kiếm sách trong khung hình camera.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Ký hiệu sách: bàn tay mở như cuốn sách, tìm trong khung hình.',
    steps: [
      { step: 1, text: 'Ký hiệu sách bằng tay.' },
      { step: 2, text: 'Hướng camera quét xung quanh để tìm sách.' },
      { step: 3, text: 'Khi thấy, báo vị trí và khoảng cách.' }
    ],
    tips: 'Sử dụng chế độ tìm đồ cục bộ để quét và nhận diện sách.',
    handShape: 'OPEN_PALM',
    targetRule: { type: 'OBJECT_FIND', minScore: 80 }
  },
  {
    id: 'lesson_tim_but',
    title: 'Tìm bút',
    signKey: 'pen',
    category: 'Tìm đồ cục bộ',
    level: 'Cơ bản',
    badge: 'Bài 28',
    description: 'Ký hiệu tìm kiếm bút trong khung hình camera.',
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://ced.org.vn/giao-trinh-thu-ngu-vsl',
    instruction: 'Ký hiệu bút: ngón tay cầm bút như đang viết, tìm trong khung hình.',
    steps: [
      { step: 1, text: 'Ký hiệu bút bằng tay.' },
      { step: 2, text: 'Hướng camera quét xung quanh để tìm bút.' },
      { step: 3, text: 'Khi thấy, báo vị trí và khoảng cách.' }
    ],
    tips: 'Sử dụng chế độ tìm đồ cục bộ để quét và nhận diện bút.',
    handShape: 'POINTING',
    targetRule: { type: 'OBJECT_FIND', minScore: 80 }
  },

];

const STORAGE_KEY = 'signcam_custom_curriculum_links';

const DEAD_CURRICULUM_YOUTUBE_IDS = [
  '5m3lX_T6Bbg',
  'tgbNymZ7vqY',
  'dQw4w9WgXcQ',
  '5a4G7163c4Y',
  'a7Gsz802Vq4',
  'dKeqqR32_Yk',
  '4p11yDffzC0',
  'Bohemian'
];

/**
 * Quản lý dữ liệu giáo trình và liên kết video bài học
 */
export class SignCurriculumManager {
  static getCurriculum() {
    let customLinks = {};
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        customLinks = JSON.parse(saved);
        // Tự động dọn dẹp các link placeholder/đã hỏng (bao gồm 5m3lX_T6Bbg, Muppets, Rickroll)
        for (const k in customLinks) {
          const u = customLinks[k]?.youtubeUrl || '';
          if (DEAD_CURRICULUM_YOUTUBE_IDS.some(dead => u.includes(dead))) {
            delete customLinks[k];
          }
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(customLinks));
      }
    } catch (e) {
      console.warn('Lỗi đọc custom curriculum links:', e);
    }

    return DEFAULT_CURRICULUM.map(lesson => {
      const customYt = customLinks[lesson.id]?.youtubeUrl || '';
      const ytUrl = customYt || lesson.youtubeUrl || '';
      return {
        ...lesson,
        youtubeUrl: ytUrl,
        youtubeWatchUrl: customYt ? customYt : (lesson.youtubeWatchUrl || ''),
        videoStatus: ytUrl ? 'KHOP_NOI_DUNG' : (lesson.videoStatus || 'CHUA_CO_VIDEO'),
        courseUrl: customLinks[lesson.id]?.courseUrl || lesson.courseUrl
      };
    });
  }

  static getLessonById(id) {
    const list = this.getCurriculum();
    return list.find(item => item.id === id) || list[0];
  }

  static saveCustomLinks(lessonId, youtubeUrl, courseUrl) {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const customLinks = saved ? JSON.parse(saved) : {};
      customLinks[lessonId] = {
        youtubeUrl: youtubeUrl || '',
        courseUrl: courseUrl || ''
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(customLinks));
      return true;
    } catch (e) {
      console.error('Lỗi lưu custom link bài học:', e);
      return false;
    }
  }

  static resetCustomLinks() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
  }
}
