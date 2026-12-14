/**
 * Sign Library for Articulated Kinematic Robot Avatar
 * Cung cấp dữ liệu tư thế khung xương chi tiết từng ngón tay (Hand & Finger Articulation)
 * phục vụ việc mô phỏng chuẩn xác ngôn ngữ ký hiệu cho người câm điếc.
 */

export const HandShapes = {
  REST: 'REST',
  OPEN: 'OPEN',
  FIST: 'FIST',
  THUMB_UP: 'THUMB_UP',
  POINTING: 'POINTING',
  OK: 'OK',
  PEACE: 'PEACE',
  ILY: 'ILY',
  CUP: 'CUP',
  FLAT: 'FLAT',
  WAVE: 'WAVE',
  PALM_UP: 'PALM_UP'
};

export const SIGN_AVATAR_POSES = {
  'chao_ban': {
    name: 'Xin chào',
    description: 'Vẫy tay phải chào hỏi thân thiện',
    frames: [
      {
        lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.32, y: -0.22, shape: HandShapes.WAVE, angle: -0.25, palmFacing: 'camera' },
        duration: 380,
        hint: 'Nâng tay phải ngang vai, xòe 5 ngón'
      },
      {
        lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.45, y: -0.28, shape: HandShapes.WAVE, angle: 0.28, palmFacing: 'camera' },
        duration: 380,
        hint: 'Vẫy nhẹ sang phải'
      },
      {
        lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.32, y: -0.22, shape: HandShapes.WAVE, angle: -0.25, palmFacing: 'camera' },
        duration: 380,
        hint: 'Vẫy trở lại nhịp 2'
      }
    ]
  },

  'cam_on': {
    name: 'Cảm ơn',
    description: 'Chạm nhẹ cằm rồi đưa tay mở ra phía trước',
    frames: [
      {
        lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.04, y: -0.42, shape: HandShapes.FLAT, angle: -0.15, palmFacing: 'inward' },
        duration: 450,
        hint: 'Đầu ngón tay chạm nhẹ cằm'
      },
      {
        lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.16, y: -0.15, shape: HandShapes.PALM_UP, angle: 0.25, palmFacing: 'upward' },
        duration: 400,
        hint: 'Đưa thẳng tay ra trước'
      },
      {
        lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.28, y: 0.05, shape: HandShapes.PALM_UP, angle: 0.45, palmFacing: 'upward' },
        duration: 450,
        hint: 'Mở lòng bàn tay ngửa thể hiện lòng biết ơn'
      }
    ]
  },

  'tam_biet': {
    name: 'Tạm biệt',
    description: 'Vẫy các khớp ngón tay chào tạm biệt',
    frames: [
      {
        lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.35, y: -0.25, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' },
        duration: 350,
        hint: 'Giơ tay mở thẳng'
      },
      {
        lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.35, y: -0.22, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' },
        duration: 350,
        hint: 'Gập các ngón tay lại'
      },
      {
        lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.35, y: -0.25, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' },
        duration: 350,
        hint: 'Xòe ngón tay trở lại'
      }
    ]
  },

  'dong_y': {
    name: 'Đồng ý / Like',
    description: 'Giơ ngón cái thẳng đứng tán thành',
    frames: [
      {
        lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.22, y: -0.05, shape: HandShapes.THUMB_UP, angle: 0, palmFacing: 'camera' },
        duration: 400,
        hint: 'Nắm 4 ngón, dựng ngón cái'
      },
      {
        lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.25, y: -0.15, shape: HandShapes.THUMB_UP, angle: 0.1, palmFacing: 'camera' },
        duration: 400,
        hint: 'Nhấn nhẹ ngón cái về trước'
      },
      {
        lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.22, y: -0.05, shape: HandShapes.THUMB_UP, angle: 0, palmFacing: 'camera' },
        duration: 400,
        hint: 'Giữ tư thế khẳng định'
      }
    ]
  },

  'tuyet_voi': {
    name: 'Tuyệt vời / OK',
    description: 'Ngón cái chạm ngón trỏ thành vòng tròn, 3 ngón xòe',
    frames: [
      {
        lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.24, y: -0.18, shape: HandShapes.OK, angle: 0, palmFacing: 'camera' },
        duration: 500,
        hint: 'Ngón cái chạm ngón trỏ thành hình tròn'
      },
      {
        lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.28, y: -0.22, shape: HandShapes.OK, angle: 0.08, palmFacing: 'camera' },
        duration: 500,
        hint: 'Nhấn nhẹ về trước biểu thị OK'
      }
    ]
  },

  'yeu_thuong': {
    name: 'Tôi yêu bạn (I Love You)',
    description: 'Xòe ngón cái, ngón trỏ và ngón út',
    frames: [
      {
        lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.22, y: -0.20, shape: HandShapes.ILY, angle: -0.05, palmFacing: 'camera' },
        duration: 550,
        hint: 'Xòe ngón cái, trỏ, út; gập giữa và áp út'
      },
      {
        lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.26, y: -0.24, shape: HandShapes.ILY, angle: 0.12, palmFacing: 'camera' },
        duration: 550,
        hint: 'Hơi lắc nhẹ biểu thị tình yêu thương'
      }
    ]
  },

  'can_nuoc': {
    name: 'Muốn uống nước',
    description: 'Bàn tay hình chữ C đưa lại gần miệng',
    frames: [
      {
        lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.12, y: -0.32, shape: HandShapes.CUP, angle: -0.15, palmFacing: 'inward' },
        duration: 400,
        hint: 'Khum tay hình chữ C cầm cốc'
      },
      {
        lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.05, y: -0.42, shape: HandShapes.CUP, angle: 0.25, palmFacing: 'inward' },
        duration: 450,
        hint: 'Nghiêng tay nhấp cốc vào miệng'
      },
      {
        lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.12, y: -0.32, shape: HandShapes.CUP, angle: -0.15, palmFacing: 'inward' },
        duration: 400,
        hint: 'Hạ tay lặp lại nhịp 2'
      }
    ]
  },

  'giup_do': {
    name: 'Cần giúp đỡ',
    description: 'Tay phải nắm đặt lên tay trái ngửa rồi nâng lên',
    frames: [
      {
        lHand: { x: -0.02, y: 0.08, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' },
        rHand: { x: 0.0, y: -0.02, shape: HandShapes.THUMB_UP, angle: 0, palmFacing: 'camera' },
        duration: 480,
        hint: 'Tay trái ngửa phẳng, tay phải nắm đặt lên'
      },
      {
        lHand: { x: -0.02, y: -0.12, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' },
        rHand: { x: 0.0, y: -0.22, shape: HandShapes.THUMB_UP, angle: 0, palmFacing: 'camera' },
        duration: 480,
        hint: 'Cả hai tay cùng nâng nhẹ lên'
      }
    ]
  },

  'cuu_toi': {
    name: 'Cứu tôi với (SOS)',
    description: 'Vung tay nắm khẩn cấp báo hiệu nguy hiểm',
    frames: [
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.25, y: -0.45, shape: HandShapes.OPEN, angle: 0.2, palmFacing: 'camera' },
        duration: 320,
        hint: 'Giơ cao tay xòe 5 ngón'
      },
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.22, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' },
        duration: 320,
        hint: 'Nắm chặt tay hạ xuống ngực'
      },
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.25, y: -0.45, shape: HandShapes.OPEN, angle: 0.2, palmFacing: 'camera' },
        duration: 320,
        hint: 'Vung lên báo hiệu cấp cứu'
      }
    ]
  },

  // 1. XÃ GIAO & LỄ TIẾT
  'xin_loi': {
    name: 'Xin lỗi',
    description: 'Bàn tay nắm xoa nhẹ trước ngực tỏ lòng hối tiếc',
    frames: [
      {
        lHand: { x: -0.28, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.05, y: -0.05, shape: HandShapes.FIST, angle: -0.1, palmFacing: 'inward' },
        duration: 400,
        hint: 'Nắm tay phải đặt trước ngực'
      },
      {
        lHand: { x: -0.28, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: -0.05, y: 0.02, shape: HandShapes.FIST, angle: 0.1, palmFacing: 'inward' },
        duration: 400,
        hint: 'Xoa nhẹ theo chiều kim đồng hồ'
      },
      {
        lHand: { x: -0.28, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.05, y: -0.05, shape: HandShapes.FIST, angle: -0.1, palmFacing: 'inward' },
        duration: 400,
        hint: 'Lặp lại vòng xoa tỏ sự chân thành'
      }
    ]
  },

  'khoe_khong': {
    name: 'Bạn khỏe không?',
    description: 'Chỉ tay về phía trước rồi ngửa hai bàn tay hỏi thăm',
    frames: [
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.2, y: -0.1, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' },
        duration: 420,
        hint: 'Chỉ tay về phía người đối diện ("Bạn")'
      },
      {
        lHand: { x: -0.25, y: 0.0, shape: HandShapes.PALM_UP, angle: -0.2, palmFacing: 'upward' },
        rHand: { x: 0.25, y: 0.0, shape: HandShapes.PALM_UP, angle: 0.2, palmFacing: 'upward' },
        duration: 450,
        hint: 'Ngửa hai bàn tay nâng nhẹ ("Khỏe không?")'
      },
      {
        lHand: { x: -0.28, y: 0.05, shape: HandShapes.PALM_UP, angle: -0.1, palmFacing: 'upward' },
        rHand: { x: 0.28, y: 0.05, shape: HandShapes.PALM_UP, angle: 0.1, palmFacing: 'upward' },
        duration: 420,
        hint: 'Giữ nét mặt thân thiện chờ câu trả lời'
      }
    ]
  },

  'ten_gi': {
    name: 'Bạn tên gì?',
    description: 'Hai ngón tay trỏ chạm gõ vào nhau hỏi tên',
    frames: [
      {
        lHand: { x: -0.15, y: -0.1, shape: HandShapes.POINTING, angle: 0.3, palmFacing: 'camera' },
        rHand: { x: 0.15, y: -0.1, shape: HandShapes.POINTING, angle: -0.3, palmFacing: 'camera' },
        duration: 400,
        hint: 'Đưa 2 ngón trỏ về trước mặt'
      },
      {
        lHand: { x: -0.02, y: -0.12, shape: HandShapes.POINTING, angle: 0.1, palmFacing: 'camera' },
        rHand: { x: 0.02, y: -0.12, shape: HandShapes.POINTING, angle: -0.1, palmFacing: 'camera' },
        duration: 380,
        hint: 'Chạm nhẹ 2 đầu ngón trỏ vào nhau'
      },
      {
        lHand: { x: -0.15, y: -0.1, shape: HandShapes.POINTING, angle: 0.3, palmFacing: 'camera' },
        rHand: { x: 0.15, y: -0.1, shape: HandShapes.POINTING, angle: -0.3, palmFacing: 'camera' },
        duration: 400,
        hint: 'Tách ra và gõ lại nhịp 2'
      }
    ]
  },

  'rat_vui': {
    name: 'Rất vui được gặp',
    description: 'Hai tay mở ngửa hướng về nhau như đón mừng',
    frames: [
      {
        lHand: { x: -0.25, y: 0.1, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' },
        rHand: { x: 0.25, y: 0.1, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' },
        duration: 400,
        hint: 'Hai tay ngửa tự nhiên ngang ngực'
      },
      {
        lHand: { x: -0.15, y: -0.15, shape: HandShapes.OPEN, angle: 0.2, palmFacing: 'camera' },
        rHand: { x: 0.15, y: -0.15, shape: HandShapes.OPEN, angle: -0.2, palmFacing: 'camera' },
        duration: 450,
        hint: 'Nâng lên và mở rộng đón chào nồng ấm'
      }
    ]
  },

  // 2. NHU CẦU SINH HOẠT HÀNG NGÀY
  'doi_bung': {
    name: 'Đói bụng / Muốn ăn',
    description: 'Bàn tay chụm đưa vào miệng hoặc xoa nhẹ vùng bụng',
    frames: [
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.18, y: -0.1, shape: HandShapes.CUP, angle: 0, palmFacing: 'inward' },
        duration: 400,
        hint: 'Chụm các đầu ngón tay phải'
      },
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.04, y: -0.38, shape: HandShapes.CUP, angle: -0.2, palmFacing: 'inward' },
        duration: 420,
        hint: 'Đưa đầu ngón tay chạm nhẹ khóe miệng'
      },
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.12, y: -0.2, shape: HandShapes.CUP, angle: 0, palmFacing: 'inward' },
        duration: 380,
        hint: 'Nhấp nháy nhịp ăn thức ăn'
      }
    ]
  },

  'uong_nuoc': {
    name: 'Muốn uống nước',
    description: 'Bàn tay hình chữ C đưa lại gần miệng',
    frames: [
      {
        lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.12, y: -0.32, shape: HandShapes.CUP, angle: -0.15, palmFacing: 'inward' },
        duration: 400,
        hint: 'Khum tay hình chữ C cầm cốc'
      },
      {
        lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.05, y: -0.42, shape: HandShapes.CUP, angle: 0.25, palmFacing: 'inward' },
        duration: 450,
        hint: 'Nghiêng tay nhấp cốc vào miệng'
      }
    ]
  },

  've_sinh': {
    name: 'Đi vệ sinh (WC)',
    description: 'Bàn tay lắc nhẹ biểu thị cần đi vệ sinh',
    frames: [
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: -0.2, palmFacing: 'camera' },
        duration: 350,
        hint: 'Giơ tay làm ký hiệu W'
      },
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.28, y: -0.18, shape: HandShapes.PEACE, angle: 0.2, palmFacing: 'camera' },
        duration: 350,
        hint: 'Lắc nhẹ cổ tay qua lại'
      },
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: -0.2, palmFacing: 'camera' },
        duration: 350,
        hint: 'Lặp lại nhịp lắc WC'
      }
    ]
  },

  'nghi_ngoi': {
    name: 'Muốn nghỉ ngơi / Đi ngủ',
    description: 'Hai bàn tay chắp nghiêng áp sát một bên má',
    frames: [
      {
        lHand: { x: 0.12, y: -0.3, shape: HandShapes.FLAT, angle: 0.35, palmFacing: 'inward' },
        rHand: { x: 0.18, y: -0.28, shape: HandShapes.FLAT, angle: 0.35, palmFacing: 'inward' },
        duration: 500,
        hint: 'Hai bàn tay khép phẳng đưa lên má phải'
      },
      {
        lHand: { x: 0.16, y: -0.26, shape: HandShapes.FLAT, angle: 0.45, palmFacing: 'inward' },
        rHand: { x: 0.22, y: -0.24, shape: HandShapes.FLAT, angle: 0.45, palmFacing: 'inward' },
        duration: 550,
        hint: 'Nghiêng đầu gối lên tay thể hiện ngủ'
      }
    ]
  },

  'troi_nong': {
    name: 'Trời nóng quá',
    description: 'Bàn tay mở quạt qua quạt lại trước mặt',
    frames: [
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.1, y: -0.28, shape: HandShapes.OPEN, angle: -0.2, palmFacing: 'inward' },
        duration: 350,
        hint: 'Bàn tay mở quạt gió vào mặt'
      },
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.26, y: -0.28, shape: HandShapes.OPEN, angle: 0.25, palmFacing: 'inward' },
        duration: 350,
        hint: 'Quạt ra ngoài xua tan cái nóng'
      }
    ]
  },

  'troi_lanh': {
    name: 'Trời lạnh quá',
    description: 'Hai tay bắt chéo ôm lấy vai và rung nhẹ',
    frames: [
      {
        lHand: { x: 0.18, y: -0.05, shape: HandShapes.FIST, angle: 0.4, palmFacing: 'inward' },
        rHand: { x: -0.18, y: -0.05, shape: HandShapes.FIST, angle: -0.4, palmFacing: 'inward' },
        duration: 400,
        hint: 'Hai tay bắt chéo ôm lấy hai bả vai'
      },
      {
        lHand: { x: 0.16, y: -0.08, shape: HandShapes.FIST, angle: 0.42, palmFacing: 'inward' },
        rHand: { x: -0.16, y: -0.08, shape: HandShapes.FIST, angle: -0.42, palmFacing: 'inward' },
        duration: 380,
        hint: 'Co ro rung nhẹ thể hiện trời rét buốt'
      }
    ]
  },

  // 3. Y TẾ & KHẨN CẤP
  'dau_met': {
    name: 'Bị đau / Mệt mỏi',
    description: 'Bàn tay phải chạm lên trán, một tay ôm ngực',
    frames: [
      {
        lHand: { x: -0.1, y: 0.05, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' },
        rHand: { x: 0.08, y: -0.42, shape: HandShapes.FLAT, angle: -0.15, palmFacing: 'inward' },
        duration: 450,
        hint: 'Bàn tay phải chạm nhẹ lên trán'
      },
      {
        lHand: { x: -0.1, y: 0.05, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' },
        rHand: { x: 0.04, y: -0.45, shape: HandShapes.FLAT, angle: -0.05, palmFacing: 'inward' },
        duration: 500,
        hint: 'Mặt biểu cảm mệt mỏi, cần được chăm sóc'
      }
    ]
  },

  'uong_thuoc': {
    name: 'Cần uống thuốc',
    description: 'Ngón cái và trỏ cầm viên thuốc đưa vào miệng ngửa đầu',
    frames: [
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.18, y: -0.15, shape: HandShapes.OK, angle: 0, palmFacing: 'inward' },
        duration: 400,
        hint: 'Ngón cái & trỏ cầm viên thuốc'
      },
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.05, y: -0.38, shape: HandShapes.OK, angle: 0.2, palmFacing: 'inward' },
        duration: 450,
        hint: 'Đưa thuốc vào miệng uống'
      }
    ]
  },

  'di_benh_vien': {
    name: 'Đi bệnh viện',
    description: 'Ngón trỏ vẽ hình dấu thập y tế trên bắp tay',
    frames: [
      {
        lHand: { x: -0.2, y: 0.05, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' },
        rHand: { x: -0.2, y: -0.15, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' },
        duration: 420,
        hint: 'Ngón trỏ đặt lên bắp tay trái'
      },
      {
        lHand: { x: -0.2, y: 0.05, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' },
        rHand: { x: -0.2, y: 0.0, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' },
        duration: 420,
        hint: 'Kéo một vệt dọc và vệt ngang tạo chữ thập đỏ'
      }
    ]
  },

  // 4. CHỈ ĐƯỜNG & HỎI ĐÁP
  'o_dau': {
    name: 'Ở đâu?',
    description: 'Hai bàn tay ngửa mở sang hai bên, mặt tìm kiếm',
    frames: [
      {
        lHand: { x: -0.18, y: 0.0, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' },
        rHand: { x: 0.18, y: 0.0, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' },
        duration: 420,
        hint: 'Hai bàn tay ngửa trước ngực'
      },
      {
        lHand: { x: -0.32, y: 0.05, shape: HandShapes.PALM_UP, angle: -0.25, palmFacing: 'upward' },
        rHand: { x: 0.32, y: 0.05, shape: HandShapes.PALM_UP, angle: 0.25, palmFacing: 'upward' },
        duration: 450,
        hint: 'Mở rộng sang hai bên hỏi vị trí'
      }
    ]
  },

  'bao_nhieu_tien': {
    name: 'Bao nhiêu tiền?',
    description: 'Ngón cái xoa lên đầu ngón trỏ đếm tiền',
    frames: [
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.2, y: -0.1, shape: HandShapes.OK, angle: 0, palmFacing: 'camera' },
        duration: 380,
        hint: 'Ngón cái chạm đầu ngón trỏ'
      },
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.22, y: -0.12, shape: HandShapes.OK, angle: 0.15, palmFacing: 'camera' },
        duration: 380,
        hint: 'Xoa đầu ngón cái ra vào biểu thị đếm tiền'
      }
    ]
  },

  'dung_lai': {
    name: 'Dừng lại / Stop',
    description: 'Bàn tay mở thẳng đứng chặn lại kiên quyết',
    frames: [
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.18, y: -0.15, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' },
        duration: 450,
        hint: 'Đẩy thẳng bàn tay mở về phía trước'
      },
      {
        lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.22, y: -0.18, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' },
        duration: 450,
        hint: 'Giữ bàn tay đứng biểu thị hiệu lệnh dừng'
      }
    ]
  },

  'co_len': {
    name: 'Cố lên!',
    description: 'Hai tay nắm đấm hạ dứt khoát cổ vũ tinh thần',
    frames: [
      {
        lHand: { x: -0.2, y: -0.25, shape: HandShapes.FIST, angle: 0.2, palmFacing: 'camera' },
        rHand: { x: 0.2, y: -0.25, shape: HandShapes.FIST, angle: -0.2, palmFacing: 'camera' },
        duration: 380,
        hint: 'Hai tay nắm giơ cao ngang ngực'
      },
      {
        lHand: { x: -0.2, y: -0.05, shape: HandShapes.FIST, angle: 0.2, palmFacing: 'camera' },
        rHand: { x: 0.2, y: -0.05, shape: HandShapes.FIST, angle: -0.2, palmFacing: 'camera' },
        duration: 380,
        hint: 'Kéo mạnh xuống dứt khoát ("Cố lên!")'
      }
    ]
  },

  'binh_tinh': {
    name: 'Bình tĩnh',
    description: 'Hai bàn tay úp hạ từ từ từ ngực xuống bụng',
    frames: [
      {
        lHand: { x: -0.2, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'downward' },
        rHand: { x: 0.2, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'downward' },
        duration: 480,
        hint: 'Hai lòng bàn tay úp ngang ngực'
      },
      {
        lHand: { x: -0.2, y: 0.1, shape: HandShapes.FLAT, angle: 0, palmFacing: 'downward' },
        rHand: { x: 0.2, y: 0.1, shape: HandShapes.FLAT, angle: 0, palmFacing: 'downward' },
        duration: 520,
        hint: 'Từ từ ấn nhẹ xuống để làm dịu tinh thần'
      }
    ]
  },

  'giup_toi': {
    name: 'Giúp tôi với',
    description: 'Bàn tay phải đặt lên mu bàn tay trái rồi đưa cả hai tay ra phía trước',
    frames: [
      {
        lHand: { x: -0.18, y: 0.1, shape: HandShapes.FLAT, angle: 0, palmFacing: 'upward' },
        rHand: { x: -0.1, y: 0.02, shape: HandShapes.FLAT, angle: 0, palmFacing: 'downward' },
        duration: 420,
        hint: 'Đặt bàn tay phải lên mu bàn tay trái'
      },
      {
        lHand: { x: -0.2, y: -0.05, shape: HandShapes.FLAT, angle: 0, palmFacing: 'upward' },
        rHand: { x: 0.02, y: -0.12, shape: HandShapes.FLAT, angle: 0.15, palmFacing: 'downward' },
        duration: 450,
        hint: 'Đưa cả hai tay ra phía trước ngang ngực, lặp lại 2 lần'
      }
    ]
  },

  'di_dau': {
    name: 'Đi đâu? / Ở đâu?',
    description: 'Ngón trỏ chỉ hướng, tay trái mở ngửa đặt câu hỏi',
    frames: [
      {
        lHand: { x: -0.25, y: 0.1, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' },
        rHand: { x: 0.25, y: -0.25, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' },
        duration: 420,
        hint: 'Giơ ngón trỏ tay phải chỉ về phía trước'
      },
      {
        lHand: { x: -0.32, y: 0.05, shape: HandShapes.PALM_UP, angle: -0.25, palmFacing: 'upward' },
        rHand: { x: 0.32, y: -0.28, shape: HandShapes.POINTING, angle: 0.15, palmFacing: 'camera' },
        duration: 450,
        hint: 'Tay trái mở ngửa, nhướng mày giữ 1 nhịp'
      }
    ]
  },

  'dau_bung': {
    name: 'Đau bụng',
    description: 'Bàn tay phải đặt lên bụng xoa nhẹ theo vòng tròn',
    frames: [
      {
        lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.05, y: 0.2, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' },
        duration: 450,
        hint: 'Đặt bàn tay phải phẳng lên vùng bụng'
      },
      {
        lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.12, y: 0.22, shape: HandShapes.FLAT, angle: 0.25, palmFacing: 'inward' },
        duration: 450,
        hint: 'Xoa nhẹ theo vòng tròn 2 lần'
      }
    ]
  },

  'bac_si': {
    name: 'Cần bác sĩ',
    description: 'Chạm ngón tay vào cổ tay bắt mạch rồi chỉ về phía trước',
    frames: [
      {
        lHand: { x: -0.15, y: 0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'upward' },
        rHand: { x: -0.05, y: 0.1, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' },
        duration: 450,
        hint: 'Đặt hai ngón tay phải lên cổ tay trái như bắt mạch'
      },
      {
        lHand: { x: -0.2, y: 0.3, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.3, y: -0.2, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' },
        duration: 420,
        hint: 'Giữ 1 nhịp rồi chỉ tay ra phía trước'
      }
    ]
  },

  'met_moi': {
    name: 'Mệt / Cần nghỉ ngơi',
    description: 'Hai bàn tay đặt lên ngực rồi hạ xuống chậm',
    frames: [
      {
        lHand: { x: -0.2, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' },
        rHand: { x: 0.2, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' },
        duration: 480,
        hint: 'Đặt hai bàn tay lên ngực'
      },
      {
        lHand: { x: -0.2, y: 0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' },
        rHand: { x: 0.2, y: 0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' },
        duration: 520,
        hint: 'Hạ hai tay xuống chậm, thả lỏng vai cúi đầu nhẹ'
      }
    ]
  },

  'me_oi': {
    name: 'Ba / Mẹ',
    description: 'Ngón cái tay phải chạm cằm gọi Ba, chạm má gọi Mẹ',
    frames: [
      {
        lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.05, y: -0.42, shape: HandShapes.FLAT, angle: -0.15, palmFacing: 'inward' },
        duration: 450,
        hint: 'Ngón cái chạm cằm 2 lần để gọi Ba'
      },
      {
        lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.12, y: -0.35, shape: HandShapes.FLAT, angle: 0.15, palmFacing: 'camera' },
        duration: 450,
        hint: 'Ngón cái chạm má 2 lần để gọi Mẹ'
      }
    ]
  },

  'ban_be': {
    name: 'Bạn bè',
    description: 'Hai ngón trỏ móc vào nhau đổi chiều 2 lần trước ngực',
    frames: [
      {
        lHand: { x: -0.18, y: 0, shape: HandShapes.POINTING, angle: 0.25, palmFacing: 'camera' },
        rHand: { x: 0.18, y: 0, shape: HandShapes.POINTING, angle: -0.25, palmFacing: 'camera' },
        duration: 420,
        hint: 'Giơ hai ngón trỏ trước ngực hướng vào nhau'
      },
      {
        lHand: { x: -0.12, y: 0.05, shape: HandShapes.POINTING, angle: -0.25, palmFacing: 'camera' },
        rHand: { x: 0.12, y: 0.05, shape: HandShapes.POINTING, angle: 0.25, palmFacing: 'camera' },
        duration: 450,
        hint: 'Móc hai ngón trỏ vào nhau rồi đổi chiều'
      }
    ]
  },

  'hen_gap_lai': {
    name: 'Hẹn gặp lại',
    description: 'Vẫy tay tạm biệt rồi giơ ngón trỏ chỉ về phía trước như hẹn lần sau',
    frames: [
      {
        lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.35, y: -0.25, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' },
        duration: 380,
        hint: 'Giơ tay phải ngang vai vẫy nhẹ 2 lần'
      },
      {
        lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 },
        rHand: { x: 0.3, y: -0.2, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' },
        duration: 450,
        hint: 'Giơ ngón trỏ chỉ về phía trước, gật đầu nhẹ'
      }
    ]
  },

  'cho_mot_chut': {
    name: 'Chờ một chút',
    description: 'Giơ ngón trỏ tay phải lên, các ngón còn lại nắm lại, giữ yên 1 nhịp',
    frames: [
      {
        lHand: { x: -0.2, y: 0.1, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' },
        rHand: { x: 0.25, y: -0.1, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' },
        duration: 450,
        hint: 'Nắm tay phải, giơ riêng ngón trỏ lên'
      },
      {
        lHand: { x: -0.2, y: 0.1, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' },
        rHand: { x: 0.25, y: -0.08, shape: HandShapes.POINTING, angle: 0.15, palmFacing: 'camera' },
        duration: 450,
        hint: 'Lắc nhẹ ngón trỏ 1 lần và giữ yên 1 nhịp'
      }
    ]
  }
,
  'letter_a': { name: 'Chữ A', description: 'Nắm tay, ngón cái đặt bên cạnh', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.FIST", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Nắm tay, ngón cái uốn ra đặt cạnh ngón trỏ'
      
    ]
  },
  'letter_b': { name: 'Chữ B', description: 'Bàn tay mở, ngón cái uốn vào lòng bàn tay', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.FLAT", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Bàn tay mở phẳng, ngón cái uốn vào lòng bàn tay'
      
    ]
  ] },
  'letter_c': { name: 'Chữ C', description: 'Bàn tay cong hình chữ C', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.CUP", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Khum tay hình chữ C'
      
    ]
  ] },
  'letter_d': { name: 'Chữ D', description: 'Ngón trỏ dựng thẳng, các ngón còn lại nắm, ngón cái chạm ngón giữa', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.POINTING", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Ngón trỏ dựng, ngón cái chạm ngón giữa'
      
    ]
  ] },
  'letter_e': { name: 'Chữ E', description: 'Các ngón uốn cong, ngón cái chạm đầu ngón trỏ', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.CUP", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Uốn các ngón, ngón cái chạm đầu ngón trỏ'
      
    ]
  ] },
  'letter_f': { name: 'Chữ F', description: 'Ngón cái chạm đầu ngón trỏ tạo hình O, 3 ngón còn lại dựng', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.OK", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Ngón cái chạm ngón trỏ, 3 ngón còn lại dựng'
      
    ]
  ] },
  'letter_g': { name: 'Chữ G', description: 'Ngón cái và ngón trỏ tạo hình L, các ngón còn lại nắm', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.POINTING", "angle": -0.3, "palmFacing": "camera"},
        duration: 500,
        hint: 'Ngón cái và trỏ tạo chữ L'
      
    ]
  ] },
  'letter_h': { name: 'Chữ H', description: 'Ngón trỏ và ngón giữa dựng song song, các ngón còn lại nắm', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.PEACE", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Hai ngón trỏ, giữa dựng song song'
      
    ]
  ] },
  'letter_i': { name: 'Chữ I', description: 'Ngón út dựng thẳng, các ngón còn lại nắm', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.FIST", "angle": 0.3, "palmFacing": "camera"},
        duration: 500,
        hint: 'Chỉ dựng ngón út'
      
    ]
  ] },
  'letter_j': { name: 'Chữ J', description: 'Ngón út dựng, vẽ hình J trong không gian', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.FIST", "angle": 0.3, "palmFacing": "camera"},
        duration: 600,
        hint: 'Ngón út vẽ chữ J'
      
    ]
  ] },
  'letter_k': { name: 'Chữ K', description: 'Ngón trỏ và giữa dựng, ngón cái chạm giữa hai ngón', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.PEACE", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Ngón cái chạm giữa ngón trỏ và giữa'
      
    ]
  ] },
  'letter_l': { name: 'Chữ L', description: 'Ngón cái và ngón trỏ tạo hình L', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.POINTING", "angle": -0.5, "palmFacing": "camera"},
        duration: 500,
        hint: 'Ngón cái và trỏ tạo chữ L'
      
    ]
  ] },
  'letter_m': { name: 'Chữ M', description: 'Ba ngón (trỏ, giữa, áp út) uốn ngón cái chạm', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.FIST", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Ba ngón uốn, ngón cái chạm'
      
    ]
  ] },
  'letter_n': { name: 'Chữ N', description: 'Hai ngón (trỏ, giữa) uốn ngón cái chạm', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.FIST", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Hai ngón uốn, ngón cái chạm'
      
    ]
  ] },
  'letter_o': { name: 'Chữ O', description: 'Tất cả ngón uốn thành hình tròn O', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.OK", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Uốn các ngón thành hình tròn O'
      
    ]
  ] },
  'letter_p': { name: 'Chữ P', description: 'Tương tự K nhưng ngón trỏ, giữa cong xuống', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.PEACE", "angle": 0.5, "palmFacing": "camera"},
        duration: 500,
        hint: 'Ngón trỏ, giữa cong xuống'
      
    ]
  ] },
  'letter_q': { name: 'Chữ Q', description: 'Ngón trỏ, giữa cong xuống, ngón cái chạm', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.PEACE", "angle": 0.5, "palmFacing": "camera"},
        duration: 500,
        hint: 'Ngón trỏ, giữa cong, ngón cái chạm'
      
    ]
  ] },
  'letter_r': { name: 'Chữ R', description: 'Ngón trỏ và giữa uốn chéo nhau', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.PEACE", "angle": 0.3, "palmFacing": "camera"},
        duration: 500,
        hint: 'Hai ngón uốn chéo'
      
    ]
  ] },
  'letter_s': { name: 'Chữ S', description: 'Nắm tay chặt', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.FIST", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Nắm tay chặt'
      
    ]
  ] },
  'letter_t': { name: 'Chữ T', description: 'Ngón cái kẹp giữa ngón trỏ và giữa', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.FIST", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Ngón cái kẹp giữa hai ngón'
      
    ]
  ] },
  'letter_u': { name: 'Chữ U', description: 'Ngón trỏ và giữa dựng sát nhau', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.PEACE", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Hai ngón dựng sát nhau'
      
    ]
  ] },
  'letter_v': { name: 'Chữ V', description: 'Ngón trỏ và giữa dựng chữ V', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.PEACE", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Hai ngón dựng chữ V'
      
    ]
  ] },
  'letter_w': { name: 'Chữ W', description: 'Ba ngón (trỏ, giữa, áp út) dựng', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.PEACE", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Ba ngón dựng'
      
    ]
  ] },
  'letter_x': { name: 'Chữ X', description: 'Ngón trỏ uốn cong như móc', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.POINTING", "angle": 0.5, "palmFacing": "camera"},
        duration: 500,
        hint: 'Ngón trỏ uốn như móc'
      
    ]
  ] },
  'letter_y': { name: 'Chữ Y', description: 'Ngón cái và ngón út dựng', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.ILY", "angle": 0, "palmFacing": "camera"},
        duration: 500,
        hint: 'Ngón cái và út dựng (ký hiệu ILY)'
      
    ]
  ] },
  'letter_z': { name: 'Chữ Z', description: 'Ngón trỏ vẽ chữ Z trong không gian', frames: [
      {
        lHand: {"x": -0.3, "y": 0.45, "shape": "HandShapes.REST", "angle": 0},
        rHand: {"x": 0.25, "y": -0.15, "shape": "HandShapes.POINTING", "angle": 0, "palmFacing": "camera"},
        duration: 600,
        hint: 'Ngón trỏ vẽ chữ Z'
      
    ]
  ] },
};};

