/**
 * Sign Library for Articulated Kinematic Robot Avatar
 * Cung c?p d? li?u tu th? khung xuong chi ti?t t?ng ngón tay (Hand & Finger Articulation)
 * ph?c v? vi?c mô ph?ng chu?n xác ngôn ng? ký hi?u cho ngu?i câm di?c.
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
    description: 'V?y tay ph?i chào h?i thân thi?n',
    frames: [
      { lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.32, y: -0.22, shape: HandShapes.WAVE, angle: -0.25, palmFacing: 'camera' }, duration: 380, hint: 'Nâng tay ph?i ngang vai, xòe 5 ngón' },
      { lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.45, y: -0.28, shape: HandShapes.WAVE, angle: 0.28, palmFacing: 'camera' }, duration: 380, hint: 'V?y nh? sang ph?i' },
      { lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.32, y: -0.22, shape: HandShapes.WAVE, angle: -0.25, palmFacing: 'camera' }, duration: 380, hint: 'V?y tr? l?i nh?p 2' }
    ]
  },
  'cam_on': {
    name: 'C?m on',
    description: 'Ch?m nh? c?m r?i dua tay m? ra phía tru?c',
    frames: [
      { lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.04, y: -0.42, shape: HandShapes.FLAT, angle: -0.15, palmFacing: 'inward' }, duration: 450, hint: 'Ð?u ngón tay ch?m nh? c?m' },
      { lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.16, y: -0.15, shape: HandShapes.PALM_UP, angle: 0.25, palmFacing: 'upward' }, duration: 400, hint: 'Ðua th?ng tay ra tru?c' },
      { lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.28, y: 0.05, shape: HandShapes.PALM_UP, angle: 0.45, palmFacing: 'upward' }, duration: 450, hint: 'M? lòng bàn tay ng?a th? hi?n lòng bi?t on' }
    ]
  },
  'tam_biet': {
    name: 'T?m bi?t',
    description: 'V?y các kh?p ngón tay chào t?m bi?t',
    frames: [
      { lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.35, y: -0.25, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' }, duration: 350, hint: 'Gio tay m? th?ng' },
      { lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.35, y: -0.22, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 350, hint: 'G?p các ngón tay l?i' },
      { lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.35, y: -0.25, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' }, duration: 350, hint: 'Xòe ngón tay tr? l?i' }
    ]
  },
  'dong_y': {
    name: 'Ð?ng ý / Like',
    description: 'Gio ngón cái th?ng d?ng tán thành',
    frames: [
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.22, y: -0.05, shape: HandShapes.THUMB_UP, angle: 0, palmFacing: 'camera' }, duration: 400, hint: 'N?m 4 ngón, d?ng ngón cái' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.THUMB_UP, angle: 0.1, palmFacing: 'camera' }, duration: 400, hint: 'Nh?n nh? ngón cái v? tru?c' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.22, y: -0.05, shape: HandShapes.THUMB_UP, angle: 0, palmFacing: 'camera' }, duration: 400, hint: 'Gi? tu th? kh?ng d?nh' }
    ]
  },
  'tuyet_voi': {
    name: 'Tuy?t v?i / OK',
    description: 'Ngón cái ch?m ngón tr? thành vòng tròn, 3 ngón xòe',
    frames: [
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.24, y: -0.18, shape: HandShapes.OK, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ngón cái ch?m ngón tr? thành hình tròn' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.28, y: -0.22, shape: HandShapes.OK, angle: 0.08, palmFacing: 'camera' }, duration: 500, hint: 'Nh?n nh? v? tru?c bi?u th? OK' }
    ]
  },
  'yeu_thuong': {
    name: 'Tôi yêu b?n (I Love You)',
    description: 'Xòe ngón cái, ngón tr? và ngón út',
    frames: [
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.22, y: -0.20, shape: HandShapes.ILY, angle: -0.05, palmFacing: 'camera' }, duration: 550, hint: 'Xòe ngón cái, tr?, út; g?p gi?a và áp út' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.26, y: -0.24, shape: HandShapes.ILY, angle: 0.12, palmFacing: 'camera' }, duration: 550, hint: 'Hoi l?c nh? bi?u th? tình yêu thuong' }
    ]
  },
  'can_nuoc': {
    name: 'Mu?n u?ng nu?c',
    description: 'Bàn tay hình ch? C dua l?i g?n mi?ng',
    frames: [
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: -0.32, shape: HandShapes.CUP, angle: -0.15, palmFacing: 'inward' }, duration: 400, hint: 'Khum tay hình ch? C c?m c?c' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: -0.42, shape: HandShapes.CUP, angle: 0.25, palmFacing: 'inward' }, duration: 450, hint: 'Nghiêng tay nh?p c?c vào mi?ng' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: -0.32, shape: HandShapes.CUP, angle: -0.15, palmFacing: 'inward' }, duration: 400, hint: 'H? tay l?p l?i nh?p 2' }
    ]
  },
  'giup_do': {
    name: 'C?n giúp d?',
    description: 'Tay ph?i n?m d?t lên tay trái ng?a r?i nâng lên',
    frames: [
      { lHand: { x: -0.02, y: 0.08, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.0, y: -0.02, shape: HandShapes.THUMB_UP, angle: 0, palmFacing: 'camera' }, duration: 480, hint: 'Tay trái ng?a ph?ng, tay ph?i n?m d?t lên' },
      { lHand: { x: -0.02, y: -0.12, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.0, y: -0.22, shape: HandShapes.THUMB_UP, angle: 0, palmFacing: 'camera' }, duration: 480, hint: 'C? hai tay cùng nâng nh? lên' }
    ]
  },
  'cuu_toi': {
    name: 'C?u tôi v?i (SOS)',
    description: 'Vung tay n?m kh?n c?p báo hi?u nguy hi?m',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.45, shape: HandShapes.OPEN, angle: 0.2, palmFacing: 'camera' }, duration: 320, hint: 'Gio cao tay xòe 5 ngón' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.22, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 320, hint: 'N?m ch?t tay h? xu?ng ng?c' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.45, shape: HandShapes.OPEN, angle: 0.2, palmFacing: 'camera' }, duration: 320, hint: 'Vung lên báo hi?u c?p c?u' }
    ]
  },
  'xin_loi': {
    name: 'Xin l?i',
    description: 'Bàn tay n?m xoa nh? tru?c ng?c t? lòng h?i ti?c',
    frames: [
      { lHand: { x: -0.28, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: -0.05, shape: HandShapes.FIST, angle: -0.1, palmFacing: 'inward' }, duration: 400, hint: 'N?m tay ph?i d?t tru?c ng?c' },
      { lHand: { x: -0.28, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: -0.05, y: 0.02, shape: HandShapes.FIST, angle: 0.1, palmFacing: 'inward' }, duration: 400, hint: 'Xoa nh? theo chi?u kim d?ng h?' },
      { lHand: { x: -0.28, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: -0.05, shape: HandShapes.FIST, angle: -0.1, palmFacing: 'inward' }, duration: 400, hint: 'L?p l?i vòng xoa t? s? chân thành' }
    ]
  },
  'khoe_khong': {
    name: 'B?n kh?e không?',
    description: 'Ch? tay v? phía tru?c r?i ng?a hai bàn tay h?i tham',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.2, y: -0.1, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 420, hint: 'Ch? tay v? phía ngu?i d?i di?n ("B?n")' },
      { lHand: { x: -0.25, y: 0.0, shape: HandShapes.PALM_UP, angle: -0.2, palmFacing: 'upward' }, rHand: { x: 0.25, y: 0.0, shape: HandShapes.PALM_UP, angle: 0.2, palmFacing: 'upward' }, duration: 450, hint: 'Ng?a hai bàn tay nâng nh? ("Kh?e không?")' },
      { lHand: { x: -0.28, y: 0.05, shape: HandShapes.PALM_UP, angle: -0.1, palmFacing: 'upward' }, rHand: { x: 0.28, y: 0.05, shape: HandShapes.PALM_UP, angle: 0.1, palmFacing: 'upward' }, duration: 420, hint: 'Gi? nét m?t thân thi?n ch? câu tr? l?i' }
    ]
  },
  'ten_gi': {
    name: 'B?n tên gì?',
    description: 'Hai ngón tay tr? ch?m gõ vào nhau h?i tên',
    frames: [
      { lHand: { x: -0.15, y: -0.1, shape: HandShapes.POINTING, angle: 0.3, palmFacing: 'camera' }, rHand: { x: 0.15, y: -0.1, shape: HandShapes.POINTING, angle: -0.3, palmFacing: 'camera' }, duration: 400, hint: 'Ðua 2 ngón tr? v? tru?c m?t' },
      { lHand: { x: -0.02, y: -0.12, shape: HandShapes.POINTING, angle: 0.1, palmFacing: 'camera' }, rHand: { x: 0.02, y: -0.12, shape: HandShapes.POINTING, angle: -0.1, palmFacing: 'camera' }, duration: 380, hint: 'Ch?m nh? 2 d?u ngón tr? vào nhau' },
      { lHand: { x: -0.15, y: -0.1, shape: HandShapes.POINTING, angle: 0.3, palmFacing: 'camera' }, rHand: { x: 0.15, y: -0.1, shape: HandShapes.POINTING, angle: -0.3, palmFacing: 'camera' }, duration: 400, hint: 'Tách ra và gõ l?i nh?p 2' }
    ]
  },
  'rat_vui': {
    name: 'R?t vui du?c g?p',
    description: 'Hai tay m? ng?a hu?ng v? nhau nhu dón m?ng',
    frames: [
      { lHand: { x: -0.25, y: 0.1, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.25, y: 0.1, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, duration: 400, hint: 'Hai tay ng?a t? nhiên ngang ng?c' },
      { lHand: { x: -0.15, y: -0.15, shape: HandShapes.OPEN, angle: 0.2, palmFacing: 'camera' }, rHand: { x: 0.15, y: -0.15, shape: HandShapes.OPEN, angle: -0.2, palmFacing: 'camera' }, duration: 450, hint: 'Nâng lên và m? r?ng dón chào n?ng ?m' }
    ]
  },
  'doi_bung': {
    name: 'Ðói b?ng / Mu?n an',
    description: 'Bàn tay ch?m dua vào mi?ng ho?c xoa nh? vùng b?ng',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.18, y: -0.1, shape: HandShapes.CUP, angle: 0, palmFacing: 'inward' }, duration: 400, hint: 'Ch?m các d?u ngón tay ph?i' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.04, y: -0.38, shape: HandShapes.CUP, angle: -0.2, palmFacing: 'inward' }, duration: 420, hint: 'Ðua d?u ngón tay ch?m nh? khóe mi?ng' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: -0.2, shape: HandShapes.CUP, angle: 0, palmFacing: 'inward' }, duration: 380, hint: 'Nh?p nháy nh?p an th?c an' }
    ]
  },
  'uong_nuoc': {
    name: 'Mu?n u?ng nu?c',
    description: 'Bàn tay hình ch? C dua l?i g?n mi?ng',
    frames: [
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: -0.32, shape: HandShapes.CUP, angle: -0.15, palmFacing: 'inward' }, duration: 400, hint: 'Khum tay hình ch? C c?m c?c' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: -0.42, shape: HandShapes.CUP, angle: 0.25, palmFacing: 'inward' }, duration: 450, hint: 'Nghiêng tay nh?p c?c vào mi?ng' }
    ]
  },
  've_sinh': {
    name: 'Ði v? sinh (WC)',
    description: 'Bàn tay l?c nh? bi?u th? c?n di v? sinh',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: -0.2, palmFacing: 'camera' }, duration: 350, hint: 'Gio tay làm ký hi?u W' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.28, y: -0.18, shape: HandShapes.PEACE, angle: 0.2, palmFacing: 'camera' }, duration: 350, hint: 'L?c nh? c? tay qua l?i' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: -0.2, palmFacing: 'camera' }, duration: 350, hint: 'L?p l?i nh?p l?c WC' }
    ]
  },
  'nghi_ngoi': {
    name: 'Mu?n ngh? ngoi / Ði ng?',
    description: 'Hai bàn tay ch?p nghiêng áp sát m?t bên má',
    frames: [
      { lHand: { x: 0.12, y: -0.3, shape: HandShapes.FLAT, angle: 0.35, palmFacing: 'inward' }, rHand: { x: 0.18, y: -0.28, shape: HandShapes.FLAT, angle: 0.35, palmFacing: 'inward' }, duration: 500, hint: 'Hai bàn tay khép ph?ng dua lên má ph?i' },
      { lHand: { x: 0.16, y: -0.26, shape: HandShapes.FLAT, angle: 0.45, palmFacing: 'inward' }, rHand: { x: 0.22, y: -0.24, shape: HandShapes.FLAT, angle: 0.45, palmFacing: 'inward' }, duration: 550, hint: 'Nghiêng d?u g?i lên tay th? hi?n ng?' }
    ]
  },
  'troi_nong': {
    name: 'Tr?i nóng quá',
    description: 'Bàn tay m? qu?t qua qu?t l?i tru?c m?t',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.28, shape: HandShapes.OPEN, angle: -0.2, palmFacing: 'inward' }, duration: 350, hint: 'Bàn tay m? qu?t gió vào m?t' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.26, y: -0.28, shape: HandShapes.OPEN, angle: 0.25, palmFacing: 'inward' }, duration: 350, hint: 'Qu?t ra ngoài xua tan cái nóng' }
    ]
  },
  'troi_lanh': {
    name: 'Tr?i l?nh quá',
    description: 'Hai tay b?t chéo ôm l?y vai và rung nh?',
    frames: [
      { lHand: { x: 0.18, y: -0.05, shape: HandShapes.FIST, angle: 0.4, palmFacing: 'inward' }, rHand: { x: -0.18, y: -0.05, shape: HandShapes.FIST, angle: -0.4, palmFacing: 'inward' }, duration: 400, hint: 'Hai tay b?t chéo ôm l?y hai b? vai' },
      { lHand: { x: 0.16, y: -0.08, shape: HandShapes.FIST, angle: 0.42, palmFacing: 'inward' }, rHand: { x: -0.16, y: -0.08, shape: HandShapes.FIST, angle: -0.42, palmFacing: 'inward' }, duration: 380, hint: 'Co ro rung nh? th? hi?n tr?i rét bu?t' }
    ]
  },
  'dau_met': {
    name: 'B? dau / M?t m?i',
    description: 'Bàn tay ph?i ch?m lên trán, m?t tay ôm ng?c',
    frames: [
      { lHand: { x: -0.1, y: 0.05, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, rHand: { x: 0.08, y: -0.42, shape: HandShapes.FLAT, angle: -0.15, palmFacing: 'inward' }, duration: 450, hint: 'Bàn tay ph?i ch?m nh? lên trán' },
      { lHand: { x: -0.1, y: 0.05, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, rHand: { x: 0.04, y: -0.45, shape: HandShapes.FLAT, angle: -0.05, palmFacing: 'inward' }, duration: 500, hint: 'M?t bi?u c?m m?t m?i, c?n du?c cham sóc' }
    ]
  },
  'uong_thuoc': {
    name: 'C?n u?ng thu?c',
    description: 'Ngón cái và tr? c?m viên thu?c dua vào mi?ng ng?a d?u',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.18, y: -0.15, shape: HandShapes.OK, angle: 0, palmFacing: 'inward' }, duration: 400, hint: 'Ngón cái & tr? c?m viên thu?c' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: -0.38, shape: HandShapes.OK, angle: 0.2, palmFacing: 'inward' }, duration: 450, hint: 'Ðua thu?c vào mi?ng u?ng' }
    ]
  },
  'di_benh_vien': {
    name: 'Ði b?nh vi?n',
    description: 'Ngón tr? v? hình d?u th?p y t? trên b?p tay',
    frames: [
      { lHand: { x: -0.2, y: 0.05, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, rHand: { x: -0.2, y: -0.15, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 420, hint: 'Ngón tr? d?t lên b?p tay trái' },
      { lHand: { x: -0.2, y: 0.05, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, rHand: { x: -0.2, y: 0.0, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 420, hint: 'Kéo m?t v?t d?c và v?t ngang t?o ch? th?p d?' }
    ]
  },
  'o_dau': {
    name: '? dâu?',
    description: 'Hai bàn tay ng?a m? sang hai bên, m?t tìm ki?m',
    frames: [
      { lHand: { x: -0.18, y: 0.0, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.18, y: 0.0, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, duration: 420, hint: 'Hai bàn tay ng?a tru?c ng?c' },
      { lHand: { x: -0.32, y: 0.05, shape: HandShapes.PALM_UP, angle: -0.25, palmFacing: 'upward' }, rHand: { x: 0.32, y: 0.05, shape: HandShapes.PALM_UP, angle: 0.25, palmFacing: 'upward' }, duration: 450, hint: 'M? r?ng sang hai bên h?i v? trí' }
    ]
  },
  'bao_nhieu_tien': {
    name: 'Bao nhiêu ti?n?',
    description: 'Ngón cái xoa lên d?u ngón tr? d?m ti?n',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.2, y: -0.1, shape: HandShapes.OK, angle: 0, palmFacing: 'camera' }, duration: 380, hint: 'Ngón cái ch?m d?u ngón tr?' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.22, y: -0.12, shape: HandShapes.OK, angle: 0.15, palmFacing: 'camera' }, duration: 380, hint: 'Xoa d?u ngón cái ra vào bi?u th? d?m ti?n' }
    ]
  },
  'dung_lai': {
    name: 'D?ng l?i / Stop',
    description: 'Bàn tay m? th?ng d?ng ch?n l?i kiên quy?t',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.18, y: -0.15, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' }, duration: 450, hint: 'Ð?y th?ng bàn tay m? v? phía tru?c' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.22, y: -0.18, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' }, duration: 450, hint: 'Gi? bàn tay d?ng bi?u th? hi?u l?nh d?ng' }
    ]
  },
  'co_len': {
    name: 'C? lên!',
    description: 'Hai tay n?m d?m h? d?t khoát c? vu tinh th?n',
    frames: [
      { lHand: { x: -0.2, y: -0.25, shape: HandShapes.FIST, angle: 0.2, palmFacing: 'camera' }, rHand: { x: 0.2, y: -0.25, shape: HandShapes.FIST, angle: -0.2, palmFacing: 'camera' }, duration: 380, hint: 'Hai tay n?m gio cao ngang ng?c' },
      { lHand: { x: -0.2, y: -0.05, shape: HandShapes.FIST, angle: 0.2, palmFacing: 'camera' }, rHand: { x: 0.2, y: -0.05, shape: HandShapes.FIST, angle: -0.2, palmFacing: 'camera' }, duration: 380, hint: 'Kéo m?nh xu?ng d?t khoát ("C? lên!")' }
    ]
  },
  'binh_tinh': {
    name: 'Bình tinh',
    description: 'Hai bàn tay úp h? t? t? t? ng?c xu?ng b?ng',
    frames: [
      { lHand: { x: -0.2, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'downward' }, rHand: { x: 0.2, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'downward' }, duration: 480, hint: 'Hai lòng bàn tay úp ngang ng?c' },
      { lHand: { x: -0.2, y: 0.1, shape: HandShapes.FLAT, angle: 0, palmFacing: 'downward' }, rHand: { x: 0.2, y: 0.1, shape: HandShapes.FLAT, angle: 0, palmFacing: 'downward' }, duration: 520, hint: 'T? t? ?n nh? xu?ng d? làm d?u tinh th?n' }
    ]
  },
  'giup_toi': {
    name: 'Giúp tôi v?i',
    description: 'Bàn tay ph?i d?t lên mu bàn tay trái r?i dua c? hai tay ra phía tru?c',
    frames: [
      { lHand: { x: -0.18, y: 0.1, shape: HandShapes.FLAT, angle: 0, palmFacing: 'upward' }, rHand: { x: -0.1, y: 0.02, shape: HandShapes.FLAT, angle: 0, palmFacing: 'downward' }, duration: 420, hint: 'Ð?t bàn tay ph?i lên mu bàn tay trái' },
      { lHand: { x: -0.2, y: -0.05, shape: HandShapes.FLAT, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.02, y: -0.12, shape: HandShapes.FLAT, angle: 0.15, palmFacing: 'downward' }, duration: 450, hint: 'Ðua c? hai tay ra phía tru?c ngang ng?c, l?p l?i 2 l?n' }
    ]
  },
  'di_dau': {
    name: 'Ði dâu? / ? dâu?',
    description: 'Ngón tr? ch? hu?ng, tay trái m? ng?a d?t câu h?i',
    frames: [
      { lHand: { x: -0.25, y: 0.1, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.25, y: -0.25, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 420, hint: 'Gio ngón tr? tay ph?i ch? v? phía tru?c' },
      { lHand: { x: -0.32, y: 0.05, shape: HandShapes.PALM_UP, angle: -0.25, palmFacing: 'upward' }, rHand: { x: 0.32, y: -0.28, shape: HandShapes.POINTING, angle: 0.15, palmFacing: 'camera' }, duration: 450, hint: 'Tay trái m? ng?a, nhu?ng mày gi? 1 nh?p' }
    ]
  },
  'dau_bung': {
    name: 'Ðau b?ng',
    description: 'Bàn tay ph?i d?t lên b?ng xoa nh? theo vòng tròn',
    frames: [
      { lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: 0.2, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, duration: 450, hint: 'Ð?t bàn tay ph?i ph?ng lên vùng b?ng' },
      { lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: 0.22, shape: HandShapes.FLAT, angle: 0.25, palmFacing: 'inward' }, duration: 450, hint: 'Xoa nh? theo vòng tròn 2 l?n' }
    ]
  },
  'bac_si': {
    name: 'C?n bác si',
    description: 'Ch?m ngón tay vào c? tay b?t m?ch r?i ch? v? phía tru?c',
    frames: [
      { lHand: { x: -0.15, y: 0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'upward' }, rHand: { x: -0.05, y: 0.1, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 450, hint: 'Ð?t hai ngón tay ph?i lên c? tay trái nhu b?t m?ch' },
      { lHand: { x: -0.2, y: 0.3, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.3, y: -0.2, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 420, hint: 'Gi? 1 nh?p r?i ch? tay ra phía tru?c' }
    ]
  },
  'met_moi': {
    name: 'M?t / C?n ngh? ngoi',
    description: 'Hai bàn tay d?t lên ng?c r?i h? xu?ng ch?m',
    frames: [
      { lHand: { x: -0.2, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, rHand: { x: 0.2, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, duration: 480, hint: 'Ð?t hai bàn tay lên ng?c' },
      { lHand: { x: -0.2, y: 0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, rHand: { x: 0.2, y: 0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, duration: 520, hint: 'H? hai tay xu?ng ch?m, th? l?ng vai cúi d?u nh?' }
    ]
  },
  'me_oi': {
    name: 'Ba / M?',
    description: 'Ngón cái tay ph?i ch?m c?m g?i Ba, ch?m má g?i M?',
    frames: [
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: -0.42, shape: HandShapes.FLAT, angle: -0.15, palmFacing: 'inward' }, duration: 450, hint: 'Ngón cái ch?m c?m 2 l?n d? g?i Ba' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: -0.35, shape: HandShapes.FLAT, angle: 0.15, palmFacing: 'camera' }, duration: 450, hint: 'Ngón cái ch?m má 2 l?n d? g?i M?' }
    ]
  },
  'ban_be': {
    name: 'B?n bè',
    description: 'Hai ngón tr? móc vào nhau d?i chi?u 2 l?n tru?c ng?c',
    frames: [
      { lHand: { x: -0.18, y: 0, shape: HandShapes.POINTING, angle: 0.25, palmFacing: 'camera' }, rHand: { x: 0.18, y: 0, shape: HandShapes.POINTING, angle: -0.25, palmFacing: 'camera' }, duration: 420, hint: 'Gio hai ngón tr? tru?c ng?c hu?ng vào nhau' },
      { lHand: { x: -0.12, y: 0.05, shape: HandShapes.POINTING, angle: -0.25, palmFacing: 'camera' }, rHand: { x: 0.12, y: 0.05, shape: HandShapes.POINTING, angle: 0.25, palmFacing: 'camera' }, duration: 450, hint: 'Móc hai ngón tr? vào nhau r?i d?i chi?u' }
    ]
  },
  'hen_gap_lai': {
    name: 'H?n g?p l?i',
    description: 'V?y tay t?m bi?t r?i gio ngón tr? ch? v? phía tru?c nhu h?n l?n sau',
    frames: [
      { lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.35, y: -0.25, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' }, duration: 380, hint: 'Gio tay ph?i ngang vai v?y nh? 2 l?n' },
      { lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.3, y: -0.2, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 450, hint: 'Gio ngón tr? ch? v? phía tru?c, g?t d?u nh?' }
    ]
  },
  'cho_mot_chut': {
    name: 'Ch? m?t chút',
    description: 'Gio ngón tr? tay ph?i lên, các ngón còn l?i n?m l?i, gi? yên 1 nh?p',
    frames: [
      { lHand: { x: -0.2, y: 0.1, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.25, y: -0.1, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 450, hint: 'N?m tay ph?i, gio riêng ngón tr? lên' },
      { lHand: { x: -0.2, y: 0.1, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.25, y: -0.08, shape: HandShapes.POINTING, angle: 0.15, palmFacing: 'camera' }, duration: 450, hint: 'L?c nh? ngón tr? 1 l?n và gi? yên 1 nh?p' }
    ]
  },
  'letter_a': { name: 'Ch? A', description: 'N?m tay, ngón cái d?t bên c?nh', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'N?m tay, ngón cái u?n ra d?t c?nh ngón tr?' } ] },
  'letter_b': { name: 'Ch? B', description: 'Bàn tay m?, ngón cái u?n vào lòng bàn tay', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Bàn tay m? ph?ng, ngón cái u?n vào lòng bàn tay' } ] },
  'letter_c': { name: 'Ch? C', description: 'Bàn tay cong hình ch? C', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.CUP, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Khum tay hình ch? C' } ] },
  'letter_d': { name: 'Ch? D', description: 'Ngón tr? d?ng th?ng, các ngón còn l?i n?m, ngón cái ch?m ngón gi?a', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ngón tr? d?ng, ngón cái ch?m ngón gi?a' } ] },
  'letter_e': { name: 'Ch? E', description: 'Các ngón u?n cong, ngón cái ch?m d?u ngón tr?', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.CUP, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'U?n các ngón, ngón cái ch?m d?u ngón tr?' } ] },
  'letter_f': { name: 'Ch? F', description: 'Ngón cái ch?m d?u ngón tr? t?o hình O, 3 ngón còn l?i d?ng', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.OK, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ngón cái ch?m ngón tr?, 3 ngón còn l?i d?ng' } ] },
  'letter_g': { name: 'Ch? G', description: 'Ngón cái và ngón tr? t?o hình L, các ngón còn l?i n?m', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.POINTING, angle: -0.3, palmFacing: 'camera' }, duration: 500, hint: 'Ngón cái và tr? t?o ch? L' } ] },
  'letter_h': { name: 'Ch? H', description: 'Ngón tr? và ngón gi?a d?ng song song, các ngón còn l?i n?m', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Hai ngón tr?, gi?a d?ng song song' } ] },
  'letter_i': { name: 'Ch? I', description: 'Ngón út d?ng th?ng, các ngón còn l?i n?m', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0.3, palmFacing: 'camera' }, duration: 500, hint: 'Ch? d?ng ngón út' } ] },
  'letter_j': { name: 'Ch? J', description: 'Ngón út d?ng, v? hình J trong không gian', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0.3, palmFacing: 'camera' }, duration: 600, hint: 'Ngón út v? ch? J' } ] },
  'letter_k': { name: 'Ch? K', description: 'Ngón tr? và gi?a d?ng, ngón cái ch?m gi?a hai ngón', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ngón cái ch?m gi?a ngón tr? và gi?a' } ] },
  'letter_l': { name: 'Ch? L', description: 'Ngón cái và ngón tr? t?o hình L', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.POINTING, angle: -0.5, palmFacing: 'camera' }, duration: 500, hint: 'Ngón cái và tr? t?o ch? L' } ] },
  'letter_m': { name: 'Ch? M', description: 'Ba ngón (tr?, gi?a, áp út) u?n ngón cái ch?m', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ba ngón u?n, ngón cái ch?m' } ] },
  'letter_n': { name: 'Ch? N', description: 'Hai ngón (tr?, gi?a) u?n ngón cái ch?m', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Hai ngón u?n, ngón cái ch?m' } ] },
  'letter_o': { name: 'Ch? O', description: 'T?t c? ngón u?n thành hình tròn O', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.OK, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'U?n các ngón thành hình tròn O' } ] },
  'letter_p': { name: 'Ch? P', description: 'Tuong t? K nhung ngón tr?, gi?a cong xu?ng', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0.5, palmFacing: 'camera' }, duration: 500, hint: 'Ngón tr?, gi?a cong xu?ng' } ] },
  'letter_q': { name: 'Ch? Q', description: 'Ngón tr?, gi?a cong xu?ng, ngón cái ch?m', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0.5, palmFacing: 'camera' }, duration: 500, hint: 'Ngón tr?, gi?a cong, ngón cái ch?m' } ] },
  'letter_r': { name: 'Ch? R', description: 'Ngón tr? và gi?a u?n chéo nhau', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0.3, palmFacing: 'camera' }, duration: 500, hint: 'Hai ngón u?n chéo' } ] },
  'letter_s': { name: 'Ch? S', description: 'N?m tay ch?t', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'N?m tay ch?t' } ] },
  'letter_t': { name: 'Ch? T', description: 'Ngón cái k?p gi?a ngón tr? và gi?a', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ngón cái k?p gi?a hai ngón' } ] },
  'letter_u': { name: 'Ch? U', description: 'Ngón tr? và gi?a d?ng sát nhau', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Hai ngón d?ng sát nhau' } ] },
  'letter_v': { name: 'Ch? V', description: 'Ngón tr? và gi?a d?ng ch? V', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Hai ngón d?ng ch? V' } ] },
  'letter_w': { name: 'Ch? W', description: 'Ba ngón (tr?, gi?a, áp út) d?ng', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ba ngón d?ng' } ] },
  'letter_x': { name: 'Ch? X', description: 'Ngón tr? u?n cong nhu móc', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.POINTING, angle: 0.5, palmFacing: 'camera' }, duration: 500, hint: 'Ngón tr? u?n nhu móc' } ] },
  'letter_y': { name: 'Ch? Y', description: 'Ngón cái và ngón út d?ng', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.ILY, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ngón cái và út d?ng (ký hi?u ILY)' } ] },
  'letter_z': { name: 'Ch? Z', description: 'Ngón tr? v? ch? Z trong không gian', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 600, hint: 'Ngón tr? v? ch? Z' } ] },
  'doi_dien': { name: 'Doi dien', description: 'Hai ban tay huong doi dien nhau truoc nguc', frames: [ { lHand: { x: -0.22, y: 0.12, shape: HandShapes.FLAT, angle: 0.15 }, rHand: { x: 0.22, y: 0.12, shape: HandShapes.FLAT, angle: -0.15, palmFacing: 'inward' }, duration: 420, hint: 'Dua hai ban tay doi dien nhau' }, { lHand: { x: -0.18, y: 0.10, shape: HandShapes.FLAT, angle: 0.10 }, rHand: { x: 0.18, y: 0.10, shape: HandShapes.FLAT, angle: -0.10, palmFacing: 'inward' }, duration: 420, hint: 'Giu nhip doi dien' } ] },
  'mua_dong': { name: 'Mua dong', description: 'Hai tay khep nhe rung cam giac lanh mua dong', frames: [ { lHand: { x: -0.20, y: 0.18, shape: HandShapes.FIST, angle: 0.1 }, rHand: { x: 0.20, y: 0.18, shape: HandShapes.FIST, angle: -0.1, palmFacing: 'inward' }, duration: 360, hint: 'Khep hai tay truoc nguc' }, { lHand: { x: -0.24, y: 0.16, shape: HandShapes.FIST, angle: -0.1 }, rHand: { x: 0.24, y: 0.16, shape: HandShapes.FIST, angle: 0.1, palmFacing: 'inward' }, duration: 360, hint: 'Rung nhe bieu thi lanh' } ] },
  'them': { name: 'Them', description: 'Tay khum vuot nhe tu cam xuong nguc', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: -0.18, shape: HandShapes.CUP, angle: 0, palmFacing: 'inward' }, duration: 400, hint: 'Dua tay khum gan cam' }, { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.14, y: 0.05, shape: HandShapes.CUP, angle: 0.12, palmFacing: 'inward' }, duration: 400, hint: 'Vuot nhe xuong nguc' } ] },
  'mua_xuan': { name: 'Mua xuan', description: 'Hai tay no hoa bieu thi mua xuan', frames: [ { lHand: { x: -0.20, y: 0.10, shape: HandShapes.CUP, angle: 0 }, rHand: { x: 0.20, y: 0.10, shape: HandShapes.CUP, angle: 0, palmFacing: 'camera' }, duration: 400, hint: 'Khum tay chuan bi' }, { lHand: { x: -0.26, y: -0.05, shape: HandShapes.OPEN, angle: -0.15 }, rHand: { x: 0.26, y: -0.05, shape: HandShapes.OPEN, angle: 0.15, palmFacing: 'camera' }, duration: 420, hint: 'Xoe tay no hoa' } ] },
  'mua_thu': { name: 'Mua thu', description: 'Tay luon nhe nhu la roi mua thu', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.26, y: -0.20, shape: HandShapes.OPEN, angle: -0.2, palmFacing: 'camera' }, duration: 400, hint: 'Dua tay ngang vai' }, { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.22, y: 0.08, shape: HandShapes.OPEN, angle: 0.2, palmFacing: 'camera' }, duration: 420, hint: 'Luon nhe xuong duoi' } ] },
  'nguoi_yeu': { name: 'Nguoi yeu', description: 'Hai tay ap nhe truoc nguc tinh cam', frames: [ { lHand: { x: -0.18, y: 0.08, shape: HandShapes.FLAT, angle: 0.2 }, rHand: { x: 0.18, y: 0.08, shape: HandShapes.FLAT, angle: -0.2, palmFacing: 'inward' }, duration: 420, hint: 'Hai tay ap truoc nguc' }, { lHand: { x: -0.14, y: 0.06, shape: HandShapes.FLAT, angle: 0.15 }, rHand: { x: 0.14, y: 0.06, shape: HandShapes.FLAT, angle: -0.15, palmFacing: 'inward' }, duration: 420, hint: 'Giu nhip ap am' } ] },
  'lam_quen': { name: 'Lam quen', description: 'Hai tay dua len chao lam quen', frames: [ { lHand: { x: -0.24, y: 0.10, shape: HandShapes.OPEN, angle: 0 }, rHand: { x: 0.24, y: 0.10, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' }, duration: 400, hint: 'Mo hai tay than thien' }, { lHand: { x: -0.18, y: 0.04, shape: HandShapes.OPEN, angle: 0.12 }, rHand: { x: 0.18, y: 0.04, shape: HandShapes.OPEN, angle: -0.12, palmFacing: 'camera' }, duration: 400, hint: 'Ket noi lam quen' } ] },
  'giao_tiep': { name: 'Giao tiep', description: 'Hai tay luon qua lai bieu thi giao tiep', frames: [ { lHand: { x: -0.22, y: 0.04, shape: HandShapes.OPEN, angle: -0.15 }, rHand: { x: 0.22, y: 0.04, shape: HandShapes.OPEN, angle: 0.15, palmFacing: 'inward' }, duration: 380, hint: 'Hai tay luan phien' }, { lHand: { x: -0.18, y: 0.06, shape: HandShapes.OPEN, angle: 0.15 }, rHand: { x: 0.18, y: 0.06, shape: HandShapes.OPEN, angle: -0.15, palmFacing: 'inward' }, duration: 380, hint: 'Chuyen dong doi dap' } ] },
  'hieu_khong': { name: 'Hieu khong', description: 'Ngon tro dua gan thai duong hoi xac nhan', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.20, y: -0.25, shape: HandShapes.POINTING, angle: -0.1, palmFacing: 'camera' }, duration: 400, hint: 'Dua ngon tro gan thai duong' }, { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.24, y: -0.22, shape: HandShapes.POINTING, angle: 0.1, palmFacing: 'camera' }, duration: 400, hint: 'Nhuon may hoi xac nhan' } ] },
  'thich_khong': { name: 'Thich khong', description: 'Tay cham nhe nguc keo ra hoi thich khong', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: 0.02, shape: HandShapes.CUP, angle: 0, palmFacing: 'inward' }, duration: 400, hint: 'Cham nhe truoc nguc' }, { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.24, y: 0.02, shape: HandShapes.OK, angle: 0.1, palmFacing: 'camera' }, duration: 400, hint: 'Keo ra va nhuon may hoi' } ] }
};
