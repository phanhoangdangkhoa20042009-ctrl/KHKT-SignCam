/**
 * Nhóm quy tắc câu hội thoại tiếng Việt mở rộng (Nhóm 4–7):
 * 4. Nhu cầu ăn uống & Sinh hoạt thiết yếu
 * 5. Đi lại, Hỏi đường & Phương tiện
 * 6. Cảm xúc, Gia đình & Tình cảm
 * 7. Học tập, Công việc & Kết nối
 */

export const GRAMMAR_RULES_EXTENDED = [
  // ================= 4. NHU CẦU ĂN UỐNG & SINH HOẠT THIẾT YẾU (18 mẫu) =================
  {
    tokens: ['an', 'uong'],
    output: 'Tôi vừa đói vừa khát, muốn tìm chỗ mua đồ ăn và thức uống.',
    urgency: 'medium'
  },
  {
    tokens: ['an', 'com'],
    output: 'Tôi đang cảm thấy đói bụng, muốn đi ăn cơm trưa hoặc tối.',
    urgency: 'medium'
  },
  {
    tokens: ['an'],
    output: 'Tôi đang cảm thấy đói bụng, muốn ăn cơm hoặc chút đồ ăn nhẹ.',
    urgency: 'medium'
  },
  {
    tokens: ['uong', 'nuoc_loc'],
    output: 'Tôi đang rất khát, xin vui lòng cho tôi xin một ly nước lọc mát.',
    urgency: 'medium'
  },
  {
    tokens: ['uong'],
    output: 'Tôi đang rất khát nước, làm ơn cho tôi xin một cốc nước uống với ạ.',
    urgency: 'medium'
  },
  {
    tokens: ['banh_mi'],
    output: 'Tôi muốn mua một ổ bánh mì để ăn lót dạ.',
    urgency: 'low'
  },
  {
    tokens: ['ve_sinh', 'o_dau'],
    output: 'Làm ơn cho tôi hỏi nhà vệ sinh ở hướng nào vậy ạ?',
    urgency: 'medium'
  },
  {
    tokens: ['ve_sinh'],
    output: 'Xin vui lòng chỉ giúp tôi lối đi đến nhà vệ sinh gần nhất ở đâu ạ?',
    urgency: 'medium'
  },
  {
    tokens: ['giup', 'toi'],
    output: 'Bạn có thể vui lòng bớt chút thời gian giúp tôi việc này được không?',
    urgency: 'medium'
  },
  {
    tokens: ['giup'],
    output: 'Làm ơn hãy giúp tôi một tay với ạ!',
    urgency: 'medium'
  },
  {
    tokens: ['ngu'],
    output: 'Tôi cảm thấy rất buồn ngủ và mỏi mắt, cần được nghỉ ngơi một chút.',
    urgency: 'low'
  },
  {
    tokens: ['ngon'],
    output: 'Món ăn này thật sự rất thơm ngon và vừa miệng, cảm ơn bạn!',
    urgency: 'low'
  },
  {
    tokens: ['no_roi'],
    output: 'Tôi đã ăn no nê rồi, không thể ăn thêm được nữa, cảm ơn bạn!',
    urgency: 'low'
  },
  {
    tokens: ['nong_qua'],
    output: 'Thời tiết hôm nay nóng nực quá, bật quạt hoặc điều hòa giúp tôi với.',
    urgency: 'low'
  },
  {
    tokens: ['lanh_qua'],
    output: 'Trời hôm nay lạnh buốt quá, cho tôi xin một cốc nước ấm hoặc áo ấm.',
    urgency: 'low'
  },
  {
    tokens: ['xin_nuoc_am'],
    output: 'Cổ họng tôi bị rát, làm ơn cho tôi xin một cốc nước ấm.',
    urgency: 'medium'
  },
  {
    tokens: ['mua_do'],
    output: 'Tôi muốn mua một ít đồ dùng cá nhân, ở đây có cửa hàng tiện lợi nào không?',
    urgency: 'low'
  },
  {
    tokens: ['thanh_toan'],
    output: 'Làm ơn tính tiền giúp tôi bàn này với ạ.',
    urgency: 'low'
  },

  // ================= 5. ĐI LẠI, HỎI ĐƯỜNG & PHƯƠNG TIỆN (15 mẫu) =================
  {
    tokens: ['di_dau'],
    output: 'Bạn đang chuẩn bị đi đâu thế, có thể cho tôi đi cùng được không?',
    urgency: 'low'
  },
  {
    tokens: ['o_dau'],
    output: 'Cho tôi hỏi địa điểm này nằm ở vị trí nào vậy ạ?',
    urgency: 'low'
  },
  {
    tokens: ['cho_hoi', 'duong'],
    output: 'Bác ơi cho cháu hỏi thăm đường đi về hướng này có đúng không ạ?',
    urgency: 'low'
  },
  {
    tokens: ['cho_hoi', 've_sinh'],
    output: 'Bác ơi cho tôi hỏi thăm lối đi vào nhà vệ sinh ở đâu vậy ạ?',
    urgency: 'medium'
  },
  {
    tokens: ['xe_bus'],
    output: 'Trạm dừng xe buýt gần nhất ở chỗ nào vậy ạ?',
    urgency: 'low'
  },
  {
    tokens: ['nha'],
    output: 'Bây giờ tôi muốn đón xe để trở về nhà.',
    urgency: 'low'
  },
  {
    tokens: ['lac_duong'],
    output: 'Tôi đang bị lạc đường và không tìm thấy lối ra, xin chỉ đường giúp tôi.',
    urgency: 'high'
  },
  {
    tokens: ['bao_nhieu', 'tien'],
    output: 'Món đồ này giá bao nhiêu tiền vậy ạ?',
    urgency: 'low'
  },
  {
    tokens: ['bao_nhieu'],
    output: 'Tổng cộng chi phí là bao nhiêu tiền vậy ạ?',
    urgency: 'low'
  },
  {
    tokens: ['khi_nao'],
    output: 'Khoảng khi nào thì chuyến xe tiếp theo sẽ khởi hành ạ?',
    urgency: 'low'
  },
  {
    tokens: ['re_trai'],
    output: 'Đi thẳng rồi rẽ sang bên tay trái phải không ạ?',
    urgency: 'low'
  },
  {
    tokens: ['re_phai'],
    output: 'Đi thêm một đoạn nữa rồi rẽ sang bên tay phải.',
    urgency: 'low'
  },
  {
    tokens: ['di_thang'],
    output: 'Cứ tiếp tục đi thẳng về phía trước theo hướng này.',
    urgency: 'low'
  },
  {
    tokens: ['taxi'],
    output: 'Làm ơn gọi giúp tôi một chiếc taxi hoặc xe ôm công nghệ với.',
    urgency: 'medium'
  },
  {
    tokens: ['xa_khong'],
    output: 'Từ đây đi bộ đến đó có xa lắm không ạ?',
    urgency: 'low'
  },
  {
    tokens: ['ve_xe'],
    output: 'Tôi muốn mua một vé xe để đi tuyến này.',
    urgency: 'low'
  },

  // ================= 6. CẢM XÚC, GIA ĐÌNH & TÌNH CẢM (15 mẫu) =================
  {
    tokens: ['iloveyou'],
    output: 'Tôi yêu quý và biết ơn mọi người rất nhiều!',
    urgency: 'low'
  },
  {
    tokens: ['yeu', 'me'],
    output: 'Mẹ ơi, con yêu thương mẹ nhiều lắm!',
    urgency: 'low'
  },
  {
    tokens: ['yeu', 'bo'],
    output: 'Bố ơi, con yêu quý bố rất nhiều!',
    urgency: 'low'
  },
  {
    tokens: ['yeu'],
    output: 'Tôi luôn dành trọn tình yêu thương cho bạn và gia đình!',
    urgency: 'low'
  },
  {
    tokens: ['vui', 'ban'],
    output: 'Hôm nay được gặp lại bạn tôi cảm thấy vô cùng hạnh phúc!',
    urgency: 'low'
  },
  {
    tokens: ['vui'],
    output: 'Hôm nay tâm trạng của tôi rất vui vẻ, phấn khởi và tràn ngập niềm vui!',
    urgency: 'low'
  },
  {
    tokens: ['buon'],
    output: 'Tôi đang có chuyện buồn phiền trong lòng, cảm thấy hơi cô đơn.',
    urgency: 'low'
  },
  {
    tokens: ['me'],
    output: 'Mẹ ơi, con ở đây này, mẹ qua đón con nhé!',
    urgency: 'low'
  },
  {
    tokens: ['bo'],
    output: 'Bố ơi, con có chuyện này muốn chia sẻ với bố.',
    urgency: 'low'
  },
  {
    tokens: ['ban'],
    output: 'Bạn ơi, tôi rất muốn được kết bạn và trò chuyện cùng bạn.',
    urgency: 'low'
  },
  {
    tokens: ['nho_nha'],
    output: 'Đi xa lâu ngày tôi cảm thấy rất nhớ nhà và người thân.',
    urgency: 'low'
  },
  {
    tokens: ['lo_lang'],
    output: 'Tôi cảm thấy khá bồn chồn và lo lắng về chuyện này.',
    urgency: 'low'
  },
  {
    tokens: ['tu_tin'],
    output: 'Chúng ta hãy cùng nhau cố gắng và luôn tự tin vào bản thân nhé!',
    urgency: 'low'
  },
  {
    tokens: ['tu_hao'],
    output: 'Tôi cảm thấy vô cùng tự hào về thành tích tuyệt vời của bạn!',
    urgency: 'low'
  },
  {
    tokens: ['chia_se'],
    output: 'Nếu bạn có tâm sự gì, hãy thoải mái chia sẻ cùng tôi nhé.',
    urgency: 'low'
  },

  // ================= 7. HỌC TẬP, CÔNG VIỆC & KẾT NỐI (12 mẫu) =================
  {
    tokens: ['hoc_tap'],
    output: 'Chúng mình cùng nhau ôn bài và học ngôn ngữ ký hiệu nhé!',
    urgency: 'low'
  },
  {
    tokens: ['bai_tap'],
    output: 'Bài tập hôm nay tương đối khó, bạn có thể hướng dẫn tôi được không?',
    urgency: 'low'
  },
  {
    tokens: ['thay_co'],
    output: 'Em xin kính chào thầy cô giáo ạ!',
    urgency: 'low'
  },
  {
    tokens: ['lop_hoc'],
    output: 'Bây giờ đã đến giờ vào lớp học rồi, chúng ta cùng vào thôi.',
    urgency: 'low'
  },
  {
    tokens: ['gio_tay'],
    output: 'Thưa thầy cô, em xin phép được phát biểu ý kiến ạ.',
    urgency: 'low'
  },
  {
    tokens: ['kiem_tra'],
    output: 'Chúc tất cả các bạn làm bài kiểm tra thật tự tin và đạt điểm cao!',
    urgency: 'low'
  },
  {
    tokens: ['cong_viec'],
    output: 'Công việc hôm nay đã được hoàn thành chỉn chu và đúng tiến độ.',
    urgency: 'low'
  },
  {
    tokens: ['hop_nhom'],
    output: 'Đã đến giờ họp nhóm thảo luận dự án nghiên cứu rồi nhé mọi người.',
    urgency: 'low'
  },
  {
    tokens: ['kinh_nghiem'],
    output: 'Đây là một bài học kinh nghiệm rất quý giá đối với bản thân tôi.',
    urgency: 'low'
  },
  {
    tokens: ['sang_tao'],
    output: 'Giải pháp này rất độc đáo và mang tính ứng dụng thực tiễn cao.',
    urgency: 'low'
  },
  {
    tokens: ['dong_doi'],
    output: 'Cảm ơn tinh thần đoàn kết tuyệt vời của toàn thể đồng đội chúng ta!',
    urgency: 'low'
  },
  {
    tokens: ['nghien_cuu'],
    output: 'Đề tài nghiên cứu khoa học kỹ thuật này mang ý nghĩa nhân văn sâu sắc.',
    urgency: 'low'
  }
];
