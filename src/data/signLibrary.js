/**
 * Sign Library for Articulated Kinematic Robot Avatar
 * Cung c?p d? li?u tu th? khung xuong chi ti?t t?ng ng�n tay (Hand & Finger Articulation)
 * ph?c v? vi?c m� ph?ng chu?n x�c ng�n ng? k� hi?u cho ngu?i c�m di?c.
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
    name: 'Xin ch�o',
    description: 'V?y tay ph?i ch�o h?i th�n thi?n',
    frames: [
      { lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.32, y: -0.22, shape: HandShapes.WAVE, angle: -0.25, palmFacing: 'camera' }, duration: 380, hint: 'N�ng tay ph?i ngang vai, x�e 5 ng�n' },
      { lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.45, y: -0.28, shape: HandShapes.WAVE, angle: 0.28, palmFacing: 'camera' }, duration: 380, hint: 'V?y nh? sang ph?i' },
      { lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.32, y: -0.22, shape: HandShapes.WAVE, angle: -0.25, palmFacing: 'camera' }, duration: 380, hint: 'V?y tr? l?i nh?p 2' }
    ]
  },
  'cam_on': {
    name: 'C?m on',
    description: 'Ch?m nh? c?m r?i dua tay m? ra ph�a tru?c',
    frames: [
      { lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.04, y: -0.42, shape: HandShapes.FLAT, angle: -0.15, palmFacing: 'inward' }, duration: 450, hint: '�?u ng�n tay ch?m nh? c?m' },
      { lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.16, y: -0.15, shape: HandShapes.PALM_UP, angle: 0.25, palmFacing: 'upward' }, duration: 400, hint: '�ua th?ng tay ra tru?c' },
      { lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.28, y: 0.05, shape: HandShapes.PALM_UP, angle: 0.45, palmFacing: 'upward' }, duration: 450, hint: 'M? l�ng b�n tay ng?a th? hi?n l�ng bi?t on' }
    ]
  },
  'tam_biet': {
    name: 'T?m bi?t',
    description: 'V?y c�c kh?p ng�n tay ch�o t?m bi?t',
    frames: [
      { lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.35, y: -0.25, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' }, duration: 350, hint: 'Gio tay m? th?ng' },
      { lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.35, y: -0.22, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 350, hint: 'G?p c�c ng�n tay l?i' },
      { lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.35, y: -0.25, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' }, duration: 350, hint: 'X�e ng�n tay tr? l?i' }
    ]
  },
  'dong_y': {
    name: '�?ng � / Like',
    description: 'Gio ng�n c�i th?ng d?ng t�n th�nh',
    frames: [
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.22, y: -0.05, shape: HandShapes.THUMB_UP, angle: 0, palmFacing: 'camera' }, duration: 400, hint: 'N?m 4 ng�n, d?ng ng�n c�i' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.THUMB_UP, angle: 0.1, palmFacing: 'camera' }, duration: 400, hint: 'Nh?n nh? ng�n c�i v? tru?c' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.22, y: -0.05, shape: HandShapes.THUMB_UP, angle: 0, palmFacing: 'camera' }, duration: 400, hint: 'Gi? tu th? kh?ng d?nh' }
    ]
  },
  'tuyet_voi': {
    name: 'Tuy?t v?i / OK',
    description: 'Ng�n c�i ch?m ng�n tr? th�nh v�ng tr�n, 3 ng�n x�e',
    frames: [
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.24, y: -0.18, shape: HandShapes.OK, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ng�n c�i ch?m ng�n tr? th�nh h�nh tr�n' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.28, y: -0.22, shape: HandShapes.OK, angle: 0.08, palmFacing: 'camera' }, duration: 500, hint: 'Nh?n nh? v? tru?c bi?u th? OK' }
    ]
  },
  'yeu_thuong': {
    name: 'T�i y�u b?n (I Love You)',
    description: 'X�e ng�n c�i, ng�n tr? v� ng�n �t',
    frames: [
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.22, y: -0.20, shape: HandShapes.ILY, angle: -0.05, palmFacing: 'camera' }, duration: 550, hint: 'X�e ng�n c�i, tr?, �t; g?p gi?a v� �p �t' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.26, y: -0.24, shape: HandShapes.ILY, angle: 0.12, palmFacing: 'camera' }, duration: 550, hint: 'Hoi l?c nh? bi?u th? t�nh y�u thuong' }
    ]
  },
  'can_nuoc': {
    name: 'Mu?n u?ng nu?c',
    description: 'B�n tay h�nh ch? C dua l?i g?n mi?ng',
    frames: [
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: -0.32, shape: HandShapes.CUP, angle: -0.15, palmFacing: 'inward' }, duration: 400, hint: 'Khum tay h�nh ch? C c?m c?c' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: -0.42, shape: HandShapes.CUP, angle: 0.25, palmFacing: 'inward' }, duration: 450, hint: 'Nghi�ng tay nh?p c?c v�o mi?ng' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: -0.32, shape: HandShapes.CUP, angle: -0.15, palmFacing: 'inward' }, duration: 400, hint: 'H? tay l?p l?i nh?p 2' }
    ]
  },
  'giup_do': {
    name: 'C?n gi�p d?',
    description: 'Tay ph?i n?m d?t l�n tay tr�i ng?a r?i n�ng l�n',
    frames: [
      { lHand: { x: -0.02, y: 0.08, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.0, y: -0.02, shape: HandShapes.THUMB_UP, angle: 0, palmFacing: 'camera' }, duration: 480, hint: 'Tay tr�i ng?a ph?ng, tay ph?i n?m d?t l�n' },
      { lHand: { x: -0.02, y: -0.12, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.0, y: -0.22, shape: HandShapes.THUMB_UP, angle: 0, palmFacing: 'camera' }, duration: 480, hint: 'C? hai tay c�ng n�ng nh? l�n' }
    ]
  },
  'cuu_toi': {
    name: 'C?u t�i v?i (SOS)',
    description: 'Vung tay n?m kh?n c?p b�o hi?u nguy hi?m',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.45, shape: HandShapes.OPEN, angle: 0.2, palmFacing: 'camera' }, duration: 320, hint: 'Gio cao tay x�e 5 ng�n' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.22, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 320, hint: 'N?m ch?t tay h? xu?ng ng?c' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.45, shape: HandShapes.OPEN, angle: 0.2, palmFacing: 'camera' }, duration: 320, hint: 'Vung l�n b�o hi?u c?p c?u' }
    ]
  },
  'xin_loi': {
    name: 'Xin l?i',
    description: 'B�n tay n?m xoa nh? tru?c ng?c t? l�ng h?i ti?c',
    frames: [
      { lHand: { x: -0.28, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: -0.05, shape: HandShapes.FIST, angle: -0.1, palmFacing: 'inward' }, duration: 400, hint: 'N?m tay ph?i d?t tru?c ng?c' },
      { lHand: { x: -0.28, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: -0.05, y: 0.02, shape: HandShapes.FIST, angle: 0.1, palmFacing: 'inward' }, duration: 400, hint: 'Xoa nh? theo chi?u kim d?ng h?' },
      { lHand: { x: -0.28, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: -0.05, shape: HandShapes.FIST, angle: -0.1, palmFacing: 'inward' }, duration: 400, hint: 'L?p l?i v�ng xoa t? s? ch�n th�nh' }
    ]
  },
  'khoe_khong': {
    name: 'B?n kh?e kh�ng?',
    description: 'Ch? tay v? ph�a tru?c r?i ng?a hai b�n tay h?i tham',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.2, y: -0.1, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 420, hint: 'Ch? tay v? ph�a ngu?i d?i di?n ("B?n")' },
      { lHand: { x: -0.25, y: 0.0, shape: HandShapes.PALM_UP, angle: -0.2, palmFacing: 'upward' }, rHand: { x: 0.25, y: 0.0, shape: HandShapes.PALM_UP, angle: 0.2, palmFacing: 'upward' }, duration: 450, hint: 'Ng?a hai b�n tay n�ng nh? ("Kh?e kh�ng?")' },
      { lHand: { x: -0.28, y: 0.05, shape: HandShapes.PALM_UP, angle: -0.1, palmFacing: 'upward' }, rHand: { x: 0.28, y: 0.05, shape: HandShapes.PALM_UP, angle: 0.1, palmFacing: 'upward' }, duration: 420, hint: 'Gi? n�t m?t th�n thi?n ch? c�u tr? l?i' }
    ]
  },
  'ten_gi': {
    name: 'B?n t�n g�?',
    description: 'Hai ng�n tay tr? ch?m g� v�o nhau h?i t�n',
    frames: [
      { lHand: { x: -0.15, y: -0.1, shape: HandShapes.POINTING, angle: 0.3, palmFacing: 'camera' }, rHand: { x: 0.15, y: -0.1, shape: HandShapes.POINTING, angle: -0.3, palmFacing: 'camera' }, duration: 400, hint: '�ua 2 ng�n tr? v? tru?c m?t' },
      { lHand: { x: -0.02, y: -0.12, shape: HandShapes.POINTING, angle: 0.1, palmFacing: 'camera' }, rHand: { x: 0.02, y: -0.12, shape: HandShapes.POINTING, angle: -0.1, palmFacing: 'camera' }, duration: 380, hint: 'Ch?m nh? 2 d?u ng�n tr? v�o nhau' },
      { lHand: { x: -0.15, y: -0.1, shape: HandShapes.POINTING, angle: 0.3, palmFacing: 'camera' }, rHand: { x: 0.15, y: -0.1, shape: HandShapes.POINTING, angle: -0.3, palmFacing: 'camera' }, duration: 400, hint: 'T�ch ra v� g� l?i nh?p 2' }
    ]
  },
  'rat_vui': {
    name: 'R?t vui du?c g?p',
    description: 'Hai tay m? ng?a hu?ng v? nhau nhu d�n m?ng',
    frames: [
      { lHand: { x: -0.25, y: 0.1, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.25, y: 0.1, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, duration: 400, hint: 'Hai tay ng?a t? nhi�n ngang ng?c' },
      { lHand: { x: -0.15, y: -0.15, shape: HandShapes.OPEN, angle: 0.2, palmFacing: 'camera' }, rHand: { x: 0.15, y: -0.15, shape: HandShapes.OPEN, angle: -0.2, palmFacing: 'camera' }, duration: 450, hint: 'N�ng l�n v� m? r?ng d�n ch�o n?ng ?m' }
    ]
  },
  'doi_bung': {
    name: '��i b?ng / Mu?n an',
    description: 'B�n tay ch?m dua v�o mi?ng ho?c xoa nh? v�ng b?ng',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.18, y: -0.1, shape: HandShapes.CUP, angle: 0, palmFacing: 'inward' }, duration: 400, hint: 'Ch?m c�c d?u ng�n tay ph?i' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.04, y: -0.38, shape: HandShapes.CUP, angle: -0.2, palmFacing: 'inward' }, duration: 420, hint: '�ua d?u ng�n tay ch?m nh? kh�e mi?ng' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: -0.2, shape: HandShapes.CUP, angle: 0, palmFacing: 'inward' }, duration: 380, hint: 'Nh?p nh�y nh?p an th?c an' }
    ]
  },
  'uong_nuoc': {
    name: 'Mu?n u?ng nu?c',
    description: 'B�n tay h�nh ch? C dua l?i g?n mi?ng',
    frames: [
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: -0.32, shape: HandShapes.CUP, angle: -0.15, palmFacing: 'inward' }, duration: 400, hint: 'Khum tay h�nh ch? C c?m c?c' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: -0.42, shape: HandShapes.CUP, angle: 0.25, palmFacing: 'inward' }, duration: 450, hint: 'Nghi�ng tay nh?p c?c v�o mi?ng' }
    ]
  },
  've_sinh': {
    name: '�i v? sinh (WC)',
    description: 'B�n tay l?c nh? bi?u th? c?n di v? sinh',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: -0.2, palmFacing: 'camera' }, duration: 350, hint: 'Gio tay l�m k� hi?u W' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.28, y: -0.18, shape: HandShapes.PEACE, angle: 0.2, palmFacing: 'camera' }, duration: 350, hint: 'L?c nh? c? tay qua l?i' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: -0.2, palmFacing: 'camera' }, duration: 350, hint: 'L?p l?i nh?p l?c WC' }
    ]
  },
  'nghi_ngoi': {
    name: 'Mu?n ngh? ngoi / �i ng?',
    description: 'Hai b�n tay ch?p nghi�ng �p s�t m?t b�n m�',
    frames: [
      { lHand: { x: 0.12, y: -0.3, shape: HandShapes.FLAT, angle: 0.35, palmFacing: 'inward' }, rHand: { x: 0.18, y: -0.28, shape: HandShapes.FLAT, angle: 0.35, palmFacing: 'inward' }, duration: 500, hint: 'Hai b�n tay kh�p ph?ng dua l�n m� ph?i' },
      { lHand: { x: 0.16, y: -0.26, shape: HandShapes.FLAT, angle: 0.45, palmFacing: 'inward' }, rHand: { x: 0.22, y: -0.24, shape: HandShapes.FLAT, angle: 0.45, palmFacing: 'inward' }, duration: 550, hint: 'Nghi�ng d?u g?i l�n tay th? hi?n ng?' }
    ]
  },
  'troi_nong': {
    name: 'Tr?i n�ng qu�',
    description: 'B�n tay m? qu?t qua qu?t l?i tru?c m?t',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.28, shape: HandShapes.OPEN, angle: -0.2, palmFacing: 'inward' }, duration: 350, hint: 'B�n tay m? qu?t gi� v�o m?t' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.26, y: -0.28, shape: HandShapes.OPEN, angle: 0.25, palmFacing: 'inward' }, duration: 350, hint: 'Qu?t ra ngo�i xua tan c�i n�ng' }
    ]
  },
  'troi_lanh': {
    name: 'Tr?i l?nh qu�',
    description: 'Hai tay b?t ch�o �m l?y vai v� rung nh?',
    frames: [
      { lHand: { x: 0.18, y: -0.05, shape: HandShapes.FIST, angle: 0.4, palmFacing: 'inward' }, rHand: { x: -0.18, y: -0.05, shape: HandShapes.FIST, angle: -0.4, palmFacing: 'inward' }, duration: 400, hint: 'Hai tay b?t ch�o �m l?y hai b? vai' },
      { lHand: { x: 0.16, y: -0.08, shape: HandShapes.FIST, angle: 0.42, palmFacing: 'inward' }, rHand: { x: -0.16, y: -0.08, shape: HandShapes.FIST, angle: -0.42, palmFacing: 'inward' }, duration: 380, hint: 'Co ro rung nh? th? hi?n tr?i r�t bu?t' }
    ]
  },
  'dau_met': {
    name: 'B? dau / M?t m?i',
    description: 'B�n tay ph?i ch?m l�n tr�n, m?t tay �m ng?c',
    frames: [
      { lHand: { x: -0.1, y: 0.05, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, rHand: { x: 0.08, y: -0.42, shape: HandShapes.FLAT, angle: -0.15, palmFacing: 'inward' }, duration: 450, hint: 'B�n tay ph?i ch?m nh? l�n tr�n' },
      { lHand: { x: -0.1, y: 0.05, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, rHand: { x: 0.04, y: -0.45, shape: HandShapes.FLAT, angle: -0.05, palmFacing: 'inward' }, duration: 500, hint: 'M?t bi?u c?m m?t m?i, c?n du?c cham s�c' }
    ]
  },
  'uong_thuoc': {
    name: 'C?n u?ng thu?c',
    description: 'Ng�n c�i v� tr? c?m vi�n thu?c dua v�o mi?ng ng?a d?u',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.18, y: -0.15, shape: HandShapes.OK, angle: 0, palmFacing: 'inward' }, duration: 400, hint: 'Ng�n c�i & tr? c?m vi�n thu?c' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: -0.38, shape: HandShapes.OK, angle: 0.2, palmFacing: 'inward' }, duration: 450, hint: '�ua thu?c v�o mi?ng u?ng' }
    ]
  },
  'di_benh_vien': {
    name: '�i b?nh vi?n',
    description: 'Ng�n tr? v? h�nh d?u th?p y t? tr�n b?p tay',
    frames: [
      { lHand: { x: -0.2, y: 0.05, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, rHand: { x: -0.2, y: -0.15, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 420, hint: 'Ng�n tr? d?t l�n b?p tay tr�i' },
      { lHand: { x: -0.2, y: 0.05, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, rHand: { x: -0.2, y: 0.0, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 420, hint: 'K�o m?t v?t d?c v� v?t ngang t?o ch? th?p d?' }
    ]
  },
  'o_dau': {
    name: '? d�u?',
    description: 'Hai b�n tay ng?a m? sang hai b�n, m?t t�m ki?m',
    frames: [
      { lHand: { x: -0.18, y: 0.0, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.18, y: 0.0, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, duration: 420, hint: 'Hai b�n tay ng?a tru?c ng?c' },
      { lHand: { x: -0.32, y: 0.05, shape: HandShapes.PALM_UP, angle: -0.25, palmFacing: 'upward' }, rHand: { x: 0.32, y: 0.05, shape: HandShapes.PALM_UP, angle: 0.25, palmFacing: 'upward' }, duration: 450, hint: 'M? r?ng sang hai b�n h?i v? tr�' }
    ]
  },
  'bao_nhieu_tien': {
    name: 'Bao nhi�u ti?n?',
    description: 'Ng�n c�i xoa l�n d?u ng�n tr? d?m ti?n',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.2, y: -0.1, shape: HandShapes.OK, angle: 0, palmFacing: 'camera' }, duration: 380, hint: 'Ng�n c�i ch?m d?u ng�n tr?' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.22, y: -0.12, shape: HandShapes.OK, angle: 0.15, palmFacing: 'camera' }, duration: 380, hint: 'Xoa d?u ng�n c�i ra v�o bi?u th? d?m ti?n' }
    ]
  },
  'dung_lai': {
    name: 'D?ng l?i / Stop',
    description: 'B�n tay m? th?ng d?ng ch?n l?i ki�n quy?t',
    frames: [
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.18, y: -0.15, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' }, duration: 450, hint: '�?y th?ng b�n tay m? v? ph�a tru?c' },
      { lHand: { x: -0.25, y: 0.4, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.22, y: -0.18, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' }, duration: 450, hint: 'Gi? b�n tay d?ng bi?u th? hi?u l?nh d?ng' }
    ]
  },
  'co_len': {
    name: 'C? l�n!',
    description: 'Hai tay n?m d?m h? d?t kho�t c? vu tinh th?n',
    frames: [
      { lHand: { x: -0.2, y: -0.25, shape: HandShapes.FIST, angle: 0.2, palmFacing: 'camera' }, rHand: { x: 0.2, y: -0.25, shape: HandShapes.FIST, angle: -0.2, palmFacing: 'camera' }, duration: 380, hint: 'Hai tay n?m gio cao ngang ng?c' },
      { lHand: { x: -0.2, y: -0.05, shape: HandShapes.FIST, angle: 0.2, palmFacing: 'camera' }, rHand: { x: 0.2, y: -0.05, shape: HandShapes.FIST, angle: -0.2, palmFacing: 'camera' }, duration: 380, hint: 'K�o m?nh xu?ng d?t kho�t ("C? l�n!")' }
    ]
  },
  'binh_tinh': {
    name: 'B�nh tinh',
    description: 'Hai b�n tay �p h? t? t? t? ng?c xu?ng b?ng',
    frames: [
      { lHand: { x: -0.2, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'downward' }, rHand: { x: 0.2, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'downward' }, duration: 480, hint: 'Hai l�ng b�n tay �p ngang ng?c' },
      { lHand: { x: -0.2, y: 0.1, shape: HandShapes.FLAT, angle: 0, palmFacing: 'downward' }, rHand: { x: 0.2, y: 0.1, shape: HandShapes.FLAT, angle: 0, palmFacing: 'downward' }, duration: 520, hint: 'T? t? ?n nh? xu?ng d? l�m d?u tinh th?n' }
    ]
  },
  'giup_toi': {
    name: 'Gi�p t�i v?i',
    description: 'B�n tay ph?i d?t l�n mu b�n tay tr�i r?i dua c? hai tay ra ph�a tru?c',
    frames: [
      { lHand: { x: -0.18, y: 0.1, shape: HandShapes.FLAT, angle: 0, palmFacing: 'upward' }, rHand: { x: -0.1, y: 0.02, shape: HandShapes.FLAT, angle: 0, palmFacing: 'downward' }, duration: 420, hint: '�?t b�n tay ph?i l�n mu b�n tay tr�i' },
      { lHand: { x: -0.2, y: -0.05, shape: HandShapes.FLAT, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.02, y: -0.12, shape: HandShapes.FLAT, angle: 0.15, palmFacing: 'downward' }, duration: 450, hint: '�ua c? hai tay ra ph�a tru?c ngang ng?c, l?p l?i 2 l?n' }
    ]
  },
  'di_dau': {
    name: '�i d�u? / ? d�u?',
    description: 'Ng�n tr? ch? hu?ng, tay tr�i m? ng?a d?t c�u h?i',
    frames: [
      { lHand: { x: -0.25, y: 0.1, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.25, y: -0.25, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 420, hint: 'Gio ng�n tr? tay ph?i ch? v? ph�a tru?c' },
      { lHand: { x: -0.32, y: 0.05, shape: HandShapes.PALM_UP, angle: -0.25, palmFacing: 'upward' }, rHand: { x: 0.32, y: -0.28, shape: HandShapes.POINTING, angle: 0.15, palmFacing: 'camera' }, duration: 450, hint: 'Tay tr�i m? ng?a, nhu?ng m�y gi? 1 nh?p' }
    ]
  },
  'dau_bung': {
    name: '�au b?ng',
    description: 'B�n tay ph?i d?t l�n b?ng xoa nh? theo v�ng tr�n',
    frames: [
      { lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: 0.2, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, duration: 450, hint: '�?t b�n tay ph?i ph?ng l�n v�ng b?ng' },
      { lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: 0.22, shape: HandShapes.FLAT, angle: 0.25, palmFacing: 'inward' }, duration: 450, hint: 'Xoa nh? theo v�ng tr�n 2 l?n' }
    ]
  },
  'bac_si': {
    name: 'C?n b�c si',
    description: 'Ch?m ng�n tay v�o c? tay b?t m?ch r?i ch? v? ph�a tru?c',
    frames: [
      { lHand: { x: -0.15, y: 0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'upward' }, rHand: { x: -0.05, y: 0.1, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 450, hint: '�?t hai ng�n tay ph?i l�n c? tay tr�i nhu b?t m?ch' },
      { lHand: { x: -0.2, y: 0.3, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.3, y: -0.2, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 420, hint: 'Gi? 1 nh?p r?i ch? tay ra ph�a tru?c' }
    ]
  },
  'met_moi': {
    name: 'M?t / C?n ngh? ngoi',
    description: 'Hai b�n tay d?t l�n ng?c r?i h? xu?ng ch?m',
    frames: [
      { lHand: { x: -0.2, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, rHand: { x: 0.2, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, duration: 480, hint: '�?t hai b�n tay l�n ng?c' },
      { lHand: { x: -0.2, y: 0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, rHand: { x: 0.2, y: 0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'inward' }, duration: 520, hint: 'H? hai tay xu?ng ch?m, th? l?ng vai c�i d?u nh?' }
    ]
  },
  'me_oi': {
    name: 'Ba / M?',
    description: 'Ng�n c�i tay ph?i ch?m c?m g?i Ba, ch?m m� g?i M?',
    frames: [
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: -0.42, shape: HandShapes.FLAT, angle: -0.15, palmFacing: 'inward' }, duration: 450, hint: 'Ng�n c�i ch?m c?m 2 l?n d? g?i Ba' },
      { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: -0.35, shape: HandShapes.FLAT, angle: 0.15, palmFacing: 'camera' }, duration: 450, hint: 'Ng�n c�i ch?m m� 2 l?n d? g?i M?' }
    ]
  },
  'ban_be': {
    name: 'B?n b�',
    description: 'Hai ng�n tr? m�c v�o nhau d?i chi?u 2 l?n tru?c ng?c',
    frames: [
      { lHand: { x: -0.18, y: 0, shape: HandShapes.POINTING, angle: 0.25, palmFacing: 'camera' }, rHand: { x: 0.18, y: 0, shape: HandShapes.POINTING, angle: -0.25, palmFacing: 'camera' }, duration: 420, hint: 'Gio hai ng�n tr? tru?c ng?c hu?ng v�o nhau' },
      { lHand: { x: -0.12, y: 0.05, shape: HandShapes.POINTING, angle: -0.25, palmFacing: 'camera' }, rHand: { x: 0.12, y: 0.05, shape: HandShapes.POINTING, angle: 0.25, palmFacing: 'camera' }, duration: 450, hint: 'M�c hai ng�n tr? v�o nhau r?i d?i chi?u' }
    ]
  },
  'hen_gap_lai': {
    name: 'H?n g?p l?i',
    description: 'V?y tay t?m bi?t r?i gio ng�n tr? ch? v? ph�a tru?c nhu h?n l?n sau',
    frames: [
      { lHand: { x: -0.32, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.35, y: -0.25, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' }, duration: 380, hint: 'Gio tay ph?i ngang vai v?y nh? 2 l?n' },
      { lHand: { x: -0.25, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.3, y: -0.2, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 450, hint: 'Gio ng�n tr? ch? v? ph�a tru?c, g?t d?u nh?' }
    ]
  },
  'cho_mot_chut': {
    name: 'Ch? m?t ch�t',
    description: 'Gio ng�n tr? tay ph?i l�n, c�c ng�n c�n l?i n?m l?i, gi? y�n 1 nh?p',
    frames: [
      { lHand: { x: -0.2, y: 0.1, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.25, y: -0.1, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 450, hint: 'N?m tay ph?i, gio ri�ng ng�n tr? l�n' },
      { lHand: { x: -0.2, y: 0.1, shape: HandShapes.PALM_UP, angle: 0, palmFacing: 'upward' }, rHand: { x: 0.25, y: -0.08, shape: HandShapes.POINTING, angle: 0.15, palmFacing: 'camera' }, duration: 450, hint: 'L?c nh? ng�n tr? 1 l?n v� gi? y�n 1 nh?p' }
    ]
  },
  'letter_a': { name: 'Ch? A', description: 'N?m tay, ng�n c�i d?t b�n c?nh', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'N?m tay, ng�n c�i u?n ra d?t c?nh ng�n tr?' } ] },
  'letter_b': { name: 'Ch? B', description: 'B�n tay m?, ng�n c�i u?n v�o l�ng b�n tay', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'B�n tay m? ph?ng, ng�n c�i u?n v�o l�ng b�n tay' } ] },
  'letter_c': { name: 'Ch? C', description: 'B�n tay cong h�nh ch? C', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.CUP, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Khum tay h�nh ch? C' } ] },
  'letter_d': { name: 'Ch? D', description: 'Ng�n tr? d?ng th?ng, c�c ng�n c�n l?i n?m, ng�n c�i ch?m ng�n gi?a', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ng�n tr? d?ng, ng�n c�i ch?m ng�n gi?a' } ] },
  'letter_e': { name: 'Ch? E', description: 'C�c ng�n u?n cong, ng�n c�i ch?m d?u ng�n tr?', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.CUP, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'U?n c�c ng�n, ng�n c�i ch?m d?u ng�n tr?' } ] },
  'letter_f': { name: 'Ch? F', description: 'Ng�n c�i ch?m d?u ng�n tr? t?o h�nh O, 3 ng�n c�n l?i d?ng', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.OK, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ng�n c�i ch?m ng�n tr?, 3 ng�n c�n l?i d?ng' } ] },
  'letter_g': { name: 'Ch? G', description: 'Ng�n c�i v� ng�n tr? t?o h�nh L, c�c ng�n c�n l?i n?m', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.POINTING, angle: -0.3, palmFacing: 'camera' }, duration: 500, hint: 'Ng�n c�i v� tr? t?o ch? L' } ] },
  'letter_h': { name: 'Ch? H', description: 'Ng�n tr? v� ng�n gi?a d?ng song song, c�c ng�n c�n l?i n?m', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Hai ng�n tr?, gi?a d?ng song song' } ] },
  'letter_i': { name: 'Ch? I', description: 'Ng�n �t d?ng th?ng, c�c ng�n c�n l?i n?m', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0.3, palmFacing: 'camera' }, duration: 500, hint: 'Ch? d?ng ng�n �t' } ] },
  'letter_j': { name: 'Ch? J', description: 'Ng�n �t d?ng, v? h�nh J trong kh�ng gian', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0.3, palmFacing: 'camera' }, duration: 600, hint: 'Ng�n �t v? ch? J' } ] },
  'letter_k': { name: 'Ch? K', description: 'Ng�n tr? v� gi?a d?ng, ng�n c�i ch?m gi?a hai ng�n', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ng�n c�i ch?m gi?a ng�n tr? v� gi?a' } ] },
  'letter_l': { name: 'Ch? L', description: 'Ng�n c�i v� ng�n tr? t?o h�nh L', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.POINTING, angle: -0.5, palmFacing: 'camera' }, duration: 500, hint: 'Ng�n c�i v� tr? t?o ch? L' } ] },
  'letter_m': { name: 'Ch? M', description: 'Ba ng�n (tr?, gi?a, �p �t) u?n ng�n c�i ch?m', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ba ng�n u?n, ng�n c�i ch?m' } ] },
  'letter_n': { name: 'Ch? N', description: 'Hai ng�n (tr?, gi?a) u?n ng�n c�i ch?m', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Hai ng�n u?n, ng�n c�i ch?m' } ] },
  'letter_o': { name: 'Ch? O', description: 'T?t c? ng�n u?n th�nh h�nh tr�n O', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.OK, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'U?n c�c ng�n th�nh h�nh tr�n O' } ] },
  'letter_p': { name: 'Ch? P', description: 'Tuong t? K nhung ng�n tr?, gi?a cong xu?ng', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0.5, palmFacing: 'camera' }, duration: 500, hint: 'Ng�n tr?, gi?a cong xu?ng' } ] },
  'letter_q': { name: 'Ch? Q', description: 'Ng�n tr?, gi?a cong xu?ng, ng�n c�i ch?m', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0.5, palmFacing: 'camera' }, duration: 500, hint: 'Ng�n tr?, gi?a cong, ng�n c�i ch?m' } ] },
  'letter_r': { name: 'Ch? R', description: 'Ng�n tr? v� gi?a u?n ch�o nhau', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0.3, palmFacing: 'camera' }, duration: 500, hint: 'Hai ng�n u?n ch�o' } ] },
  'letter_s': { name: 'Ch? S', description: 'N?m tay ch?t', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'N?m tay ch?t' } ] },
  'letter_t': { name: 'Ch? T', description: 'Ng�n c�i k?p gi?a ng�n tr? v� gi?a', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ng�n c�i k?p gi?a hai ng�n' } ] },
  'letter_u': { name: 'Ch? U', description: 'Ng�n tr? v� gi?a d?ng s�t nhau', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Hai ng�n d?ng s�t nhau' } ] },
  'letter_v': { name: 'Ch? V', description: 'Ng�n tr? v� gi?a d?ng ch? V', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Hai ng�n d?ng ch? V' } ] },
  'letter_w': { name: 'Ch? W', description: 'Ba ng�n (tr?, gi?a, �p �t) d?ng', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ba ng�n d?ng' } ] },
  'letter_x': { name: 'Ch? X', description: 'Ng�n tr? u?n cong nhu m�c', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.POINTING, angle: 0.5, palmFacing: 'camera' }, duration: 500, hint: 'Ng�n tr? u?n nhu m�c' } ] },
  'letter_y': { name: 'Ch? Y', description: 'Ng�n c�i v� ng�n �t d?ng', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.ILY, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ng�n c�i v� �t d?ng (k� hi?u ILY)' } ] },
  'letter_z': { name: 'Ch? Z', description: 'Ng�n tr? v? ch? Z trong kh�ng gian', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 600, hint: 'Ng�n tr? v? ch? Z' } ] },
  'doi_dien': { name: 'Doi dien', description: 'Hai ban tay huong doi dien nhau truoc nguc', frames: [ { lHand: { x: -0.22, y: 0.12, shape: HandShapes.FLAT, angle: 0.15 }, rHand: { x: 0.22, y: 0.12, shape: HandShapes.FLAT, angle: -0.15, palmFacing: 'inward' }, duration: 420, hint: 'Dua hai ban tay doi dien nhau' }, { lHand: { x: -0.18, y: 0.10, shape: HandShapes.FLAT, angle: 0.10 }, rHand: { x: 0.18, y: 0.10, shape: HandShapes.FLAT, angle: -0.10, palmFacing: 'inward' }, duration: 420, hint: 'Giu nhip doi dien' } ] },
  'mua_dong': { name: 'Mua dong', description: 'Hai tay khep nhe rung cam giac lanh mua dong', frames: [ { lHand: { x: -0.20, y: 0.18, shape: HandShapes.FIST, angle: 0.1 }, rHand: { x: 0.20, y: 0.18, shape: HandShapes.FIST, angle: -0.1, palmFacing: 'inward' }, duration: 360, hint: 'Khep hai tay truoc nguc' }, { lHand: { x: -0.24, y: 0.16, shape: HandShapes.FIST, angle: -0.1 }, rHand: { x: 0.24, y: 0.16, shape: HandShapes.FIST, angle: 0.1, palmFacing: 'inward' }, duration: 360, hint: 'Rung nhe bieu thi lanh' } ] },
  'them': { name: 'Them', description: 'Tay khum vuot nhe tu cam xuong nguc', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: -0.18, shape: HandShapes.CUP, angle: 0, palmFacing: 'inward' }, duration: 400, hint: 'Dua tay khum gan cam' }, { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.14, y: 0.05, shape: HandShapes.CUP, angle: 0.12, palmFacing: 'inward' }, duration: 400, hint: 'Vuot nhe xuong nguc' } ] },
  'mua_xuan': { name: 'Mua xuan', description: 'Hai tay no hoa bieu thi mua xuan', frames: [ { lHand: { x: -0.20, y: 0.10, shape: HandShapes.CUP, angle: 0 }, rHand: { x: 0.20, y: 0.10, shape: HandShapes.CUP, angle: 0, palmFacing: 'camera' }, duration: 400, hint: 'Khum tay chuan bi' }, { lHand: { x: -0.26, y: -0.05, shape: HandShapes.OPEN, angle: -0.15 }, rHand: { x: 0.26, y: -0.05, shape: HandShapes.OPEN, angle: 0.15, palmFacing: 'camera' }, duration: 420, hint: 'Xoe tay no hoa' } ] },
  'mua_thu': { name: 'Mua thu', description: 'Tay luon nhe nhu la roi mua thu', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.26, y: -0.20, shape: HandShapes.OPEN, angle: -0.2, palmFacing: 'camera' }, duration: 400, hint: 'Dua tay ngang vai' }, { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.22, y: 0.08, shape: HandShapes.OPEN, angle: 0.2, palmFacing: 'camera' }, duration: 420, hint: 'Luon nhe xuong duoi' } ] },
  'nguoi_yeu': { name: 'Nguoi yeu', description: 'Hai tay ap nhe truoc nguc tinh cam', frames: [ { lHand: { x: -0.18, y: 0.08, shape: HandShapes.FLAT, angle: 0.2 }, rHand: { x: 0.18, y: 0.08, shape: HandShapes.FLAT, angle: -0.2, palmFacing: 'inward' }, duration: 420, hint: 'Hai tay ap truoc nguc' }, { lHand: { x: -0.14, y: 0.06, shape: HandShapes.FLAT, angle: 0.15 }, rHand: { x: 0.14, y: 0.06, shape: HandShapes.FLAT, angle: -0.15, palmFacing: 'inward' }, duration: 420, hint: 'Giu nhip ap am' } ] },
  'lam_quen': { name: 'Lam quen', description: 'Hai tay dua len chao lam quen', frames: [ { lHand: { x: -0.24, y: 0.10, shape: HandShapes.OPEN, angle: 0 }, rHand: { x: 0.24, y: 0.10, shape: HandShapes.OPEN, angle: 0, palmFacing: 'camera' }, duration: 400, hint: 'Mo hai tay than thien' }, { lHand: { x: -0.18, y: 0.04, shape: HandShapes.OPEN, angle: 0.12 }, rHand: { x: 0.18, y: 0.04, shape: HandShapes.OPEN, angle: -0.12, palmFacing: 'camera' }, duration: 400, hint: 'Ket noi lam quen' } ] },
  'giao_tiep': { name: 'Giao tiep', description: 'Hai tay luon qua lai bieu thi giao tiep', frames: [ { lHand: { x: -0.22, y: 0.04, shape: HandShapes.OPEN, angle: -0.15 }, rHand: { x: 0.22, y: 0.04, shape: HandShapes.OPEN, angle: 0.15, palmFacing: 'inward' }, duration: 380, hint: 'Hai tay luan phien' }, { lHand: { x: -0.18, y: 0.06, shape: HandShapes.OPEN, angle: 0.15 }, rHand: { x: 0.18, y: 0.06, shape: HandShapes.OPEN, angle: -0.15, palmFacing: 'inward' }, duration: 380, hint: 'Chuyen dong doi dap' } ] },
  'hieu_khong': { name: 'Hieu khong', description: 'Ngon tro dua gan thai duong hoi xac nhan', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.20, y: -0.25, shape: HandShapes.POINTING, angle: -0.1, palmFacing: 'camera' }, duration: 400, hint: 'Dua ngon tro gan thai duong' }, { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.24, y: -0.22, shape: HandShapes.POINTING, angle: 0.1, palmFacing: 'camera' }, duration: 400, hint: 'Nhuon may hoi xac nhan' } ] },
  'thich_khong': { name: 'Thich khong', description: 'Tay cham nhe nguc keo ra hoi thich khong', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: 0.02, shape: HandShapes.CUP, angle: 0, palmFacing: 'inward' }, duration: 400, hint: 'Cham nhe truoc nguc' }, { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.24, y: 0.02, shape: HandShapes.OK, angle: 0.1, palmFacing: 'camera' }, duration: 400, hint: 'Keo ra va nhuon may hoi' } ] },
  'bottle': { name: 'Chai nước', description: 'Bàn tay khum thành hình chữ C đỡ chai', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.32, shape: HandShapes.CUP, angle: -0.15, palmFacing: 'inward' }, duration: 400, hint: 'Khum tay đỡ chai' }, { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.42, shape: HandShapes.CUP, angle: 0.25, palmFacing: 'inward' }, duration: 400, hint: 'Nghiêng chai như uống nước' } ] },
  'cup': { name: 'Cốc / Ly', description: 'Bàn tay khum đỡ cốc như đang uống', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.12, y: -0.32, shape: HandShapes.CUP, angle: -0.15, palmFacing: 'inward' }, duration: 400, hint: 'Khum tay đỡ cốc' }, { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: -0.42, shape: HandShapes.CUP, angle: 0.25, palmFacing: 'inward' }, duration: 400, hint: 'Nghiêng cốc vào miệng' } ] },
  'phone': { name: 'Điện thoại', description: 'Ngón tay chỉ vào tai như đang gọi', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.2, y: -0.25, shape: HandShapes.Y, angle: -0.15, palmFacing: 'ear' }, duration: 400, hint: 'Gọi điện thoại' }, { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.2, y: -0.35, shape: HandShapes.Y, angle: 0.15, palmFacing: 'ear' }, duration: 400, hint: 'Điện thoại đến tai' } ] },
  'chair': { name: 'Ghế', description: 'Ngón tay chỉ vào phía dưới như chỉ ghế', frames: [ { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.POINTING, angle: 0, palmFacing: 'down' }, duration: 400, hint: 'Chỉ vào phía dưới' }, { lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: 0.0, shape: HandShapes.POINTING, angle: 0, palmFacing: 'down' }, duration: 400, hint: 'Chỉ ghế' } ] },
  'table': { name: 'Bàn', description: 'Bàn tay phẳng ngang như mặt bàn', frames: [ { lHand: { x: -0.3, y: 0.0, shape: HandShapes.FLAT, angle: 0, palmFacing: 'down' }, rHand: { x: 0.3, y: 0.0, shape: HandShapes.FLAT, angle: 0, palmFacing: 'down' }, duration: 400, hint: 'Hai bàn tay phẳng ngang' }, { lHand: { x: -0.3, y: 0.0, shape: HandShapes.FLAT, angle: 0, palmFacing: 'down' }, rHand: { x: 0.3, y: 0.0, shape: HandShapes.FLAT, angle: 0, palmFacing: 'down' }, duration: 400, hint: 'Biểu thị mặt bàn' } ] },
  'backpack': { name: 'Ba lô', description: 'Hai bàn tay đeo lên vai như đeo ba lô', frames: [ { lHand: { x: -0.25, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'back' }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'back' }, duration: 400, hint: 'Đeo ba lô lên vai' }, { lHand: { x: -0.25, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'back' }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FLAT, angle: 0, palmFacing: 'back' }, duration: 400, hint: 'Biểu thị đeo ba lô' } ] },
  'book': { name: 'Sách', description: 'Bàn tay mở như cuốn sách', frames: [ { lHand: { x: -0.25, y: 0.1, shape: HandShapes.OPEN, angle: 0, palmFacing: 'up' }, rHand: { x: 0.25, y: 0.1, shape: HandShapes.OPEN, angle: 0, palmFacing: 'up' }, duration: 400, hint: 'Mở sách' }, { lHand: { x: -0.25, y: 0.1, shape: HandShapes.OPEN, angle: 0.1, palmFacing: 'up' }, rHand: { x: 0.25, y: 0.1, shape: HandShapes.OPEN, angle: -0.1, palmFacing: 'up' }, duration: 400, hint: 'Lật trang sách' } ] },
  'pen': { name: 'Bút', description: 'Ngón tay cầm bút như đang viết', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.25, shape: HandShapes.POINTING, angle: -0.3, palmFacing: 'down' }, duration: 400, hint: 'Cầm bút viết' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.15, shape: HandShapes.POINTING, angle: -0.3, palmFacing: 'down' }, duration: 400, hint: 'Viết trên giấy' } ] },
  'key': { name: 'Chìa khóa', description: 'Ngón tay xoay như đang mở cửa', frames: [ { lHand: { x: -0.3, y: 0.2, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.1, shape: HandShapes.OK, angle: -0.2, palmFacing: 'inward' }, duration: 400, hint: 'Xoay chìa khóa' }, { lHand: { x: -0.3, y: 0.2, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.1, shape: HandShapes.OK, angle: 0.2, palmFacing: 'inward' }, duration: 400, hint: 'Mở cửa' } ] },
  'watch': { name: 'Đồng hồ', description: 'Ngón cái chỉ vào cổ tay như đeo đồng hồ', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: -0.15, shape: HandShapes.POINTING, angle: -0.15, palmFacing: 'inward' }, duration: 400, hint: 'Chỉ vào cổ tay' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.05, y: -0.15, shape: HandShapes.POINTING, angle: 0.15, palmFacing: 'inward' }, duration: 400, hint: 'Đeo đồng hồ' } ] },
  'shoe': { name: 'Giày', description: 'Bàn tay nhẹ nhàng như đang đeo giày', frames: [ { lHand: { x: -0.3, y: 0.3, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: 0.25, shape: HandShapes.CUP, angle: -0.1, palmFacing: 'down' }, duration: 400, hint: 'Đeo giày' }, { lHand: { x: -0.3, y: 0.3, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: 0.35, shape: HandShapes.CUP, angle: 0.1, palmFacing: 'down' }, duration: 400, hint: 'Chân giày' } ] },
  'bag': { name: 'Túi', description: 'Bàn tay khum như đỡ túi', frames: [ { lHand: { x: -0.3, y: 0.3, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.1, shape: HandShapes.CUP, angle: 0, palmFacing: 'inward' }, duration: 400, hint: 'Khum tay đỡ túi' }, { lHand: { x: -0.3, y: 0.3, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.2, shape: HandShapes.CUP, angle: 0.1, palmFacing: 'inward' }, duration: 400, hint: 'Cầm túi' } ] },
  'hat': { name: 'Nón', description: 'Bàn tay đặt trên đầu như đội nón', frames: [ { lHand: { x: -0.3, y: -0.4, shape: HandShapes.FLAT, angle: 0, palmFacing: 'down' }, rHand: { x: 0.3, y: -0.4, shape: HandShapes.FLAT, angle: 0, palmFacing: 'down' }, duration: 400, hint: 'Đội nón' }, { lHand: { x: -0.3, y: -0.4, shape: HandShapes.FLAT, angle: 0, palmFacing: 'down' }, rHand: { x: 0.3, y: -0.4, shape: HandShapes.FLAT, angle: 0, palmFacing: 'down' }, duration: 400, hint: 'Nón trên đầu' } ] },
  'sunglasses': { name: 'Kính râm', description: 'Ngón tay chỉ vào mắt như đeo kính', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.15, shape: HandShapes.POINTING, angle: -0.1, palmFacing: 'face' }, duration: 400, hint: 'Chỉ vào mắt' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.15, shape: HandShapes.POINTING, angle: 0.1, palmFacing: 'face' }, duration: 400, hint: 'Đeo kính râm' } ] },
  'toothbrush': { name: 'Bàn chải', description: 'Ngón tay chải răng như đang đánh răng', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.35, shape: HandShapes.POINTING, angle: -0.2, palmFacing: 'mouth' }, duration: 400, hint: 'Đánh răng' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.35, shape: HandShapes.POINTING, angle: 0.2, palmFacing: 'mouth' }, duration: 400, hint: 'Chải răng' } ] },
  'toothpaste': { name: 'Kem đánh răng', description: 'Ngón tay chèn kem lên bàn chải', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.15, shape: HandShapes.OK, angle: -0.2, palmFacing: 'inward' }, duration: 400, hint: 'Chèn kem' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.15, shape: HandShapes.OK, angle: 0.2, palmFacing: 'inward' }, duration: 400, hint: 'Đánh răng' } ] },
  'towel': { name: 'Khăn', description: 'Bàn tay lau mặt như đang dùng khăn', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.2, shape: HandShapes.FLAT, angle: -0.2, palmFacing: 'face' }, duration: 400, hint: 'Lau mặt' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.2, shape: HandShapes.FLAT, angle: 0.2, palmFacing: 'face' }, duration: 400, hint: 'Lau mặt bằng khăn' } ] },
  'soap': { name: 'Xà phòng', description: 'Bàn tay xông xáo như đang xịt xà phòng', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.2, shape: HandShapes.OK, angle: -0.2, palmFacing: 'inward' }, duration: 400, hint: 'Xịt xà phòng' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.2, shape: HandShapes.OK, angle: 0.2, palmFacing: 'inward' }, duration: 400, hint: 'Rửa tay' } ] },
  'tissue': { name: 'Giấy vệ sinh', description: 'Bàn tay nhẹ nhàng như dùng giấy vệ sinh', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.35, shape: HandShapes.OK, angle: -0.2, palmFacing: 'nose' }, duration: 400, hint: 'Dùng giấy vệ sinh' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.35, shape: HandShapes.OK, angle: 0.2, palmFacing: 'nose' }, duration: 400, hint: 'Vệ sinh mũi' } ] },
  'mirror': { name: 'Gương', description: 'Bàn tay như đang nhìn gương', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.15, shape: HandShapes.FLAT, angle: -0.2, palmFacing: 'face' }, duration: 400, hint: 'Nhìn gương' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.15, shape: HandShapes.FLAT, angle: 0.2, palmFacing: 'face' }, duration: 400, hint: 'Gương mặt' } ] },
  'coat': { name: 'Áo khoác', description: 'Bàn tay mặc áo khoác', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.2, shape: HandShapes.OPEN, angle: -0.2, palmFacing: 'body' }, duration: 400, hint: 'Mặc áo khoác' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.2, shape: HandShapes.OPEN, angle: 0.2, palmFacing: 'body' }, duration: 400, hint: 'Áo khoác' } ] },
  'belt': { name: 'Dây eo', description: 'Bàn tay đeo dây eo', frames: [ { lHand: { x: -0.3, y: 0.3, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: 0.25, shape: HandShapes.OK, angle: -0.2, palmFacing: 'waist' }, duration: 400, hint: 'Đeo dây eo' }, { lHand: { x: -0.3, y: 0.3, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: 0.25, shape: HandShapes.OK, angle: 0.2, palmFacing: 'waist' }, duration: 400, hint: 'Dây eo' } ] },
  'ring': { name: 'Nhẫn', description: 'Ngón tay đeo nhẫn', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.15, shape: HandShapes.OK, angle: -0.2, palmFacing: 'hand' }, duration: 400, hint: 'Đeo nhẫn' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.15, shape: HandShapes.OK, angle: 0.2, palmFacing: 'hand' }, duration: 400, hint: 'Nhẫn trên tay' } ] },
  'necklace': { name: 'Dây chuyền', description: 'Bàn tay đeo dây chuyền', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.1, shape: HandShapes.OK, angle: -0.2, palmFacing: 'neck' }, duration: 400, hint: 'Đeo dây chuyền' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.1, shape: HandShapes.OK, angle: 0.2, palmFacing: 'neck' }, duration: 400, hint: 'Dây chuyền' } ] },
  'earring': { name: 'Vú tai', description: 'Ngón tay chỉ vào tai', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.15, shape: HandShapes.POINTING, angle: -0.2, palmFacing: 'ear' }, duration: 400, hint: 'Đeo vú tai' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.15, shape: HandShapes.POINTING, angle: 0.2, palmFacing: 'ear' }, duration: 400, hint: 'Vú tai' } ] },
  'plate': { name: 'Đĩa', description: 'Bàn tay khum như đỡ đĩa', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.2, shape: HandShapes.CUP, angle: -0.2, palmFacing: 'up' }, duration: 400, hint: 'Đệ đĩa' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.2, shape: HandShapes.CUP, angle: 0.2, palmFacing: 'up' }, duration: 400, hint: 'Đĩa ăn' } ] },
  'bowl': { name: 'Bát', description: 'Bàn tay khum đỡ bát', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.2, shape: HandShapes.CUP, angle: -0.2, palmFacing: 'up' }, duration: 400, hint: 'Đệ bát' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.2, shape: HandShapes.CUP, angle: 0.2, palmFacing: 'up' }, duration: 400, hint: 'Bát cơm' } ] },
  'spoon': { name: 'Thìa', description: 'Bàn tay cầm thìa ăn', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.35, shape: HandShapes.POINTING, angle: -0.2, palmFacing: 'mouth' }, duration: 400, hint: 'Dùng thìa' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.35, shape: HandShapes.POINTING, angle: 0.2, palmFacing: 'mouth' }, duration: 400, hint: 'Thìa ăn' } ] },
  'fork': { name: 'Nĩa', description: 'Bàn tay cầm nĩa', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.35, shape: HandShapes.POINTING, angle: -0.2, palmFacing: 'mouth' }, duration: 400, hint: 'Dùng nĩa' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.35, shape: HandShapes.POINTING, angle: 0.2, palmFacing: 'mouth' }, duration: 400, hint: 'Nĩa ăn' } ] },
  'knife': { name: 'Dao', description: 'Bàn tay cầm dao', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.35, shape: HandShapes.POINTING, angle: -0.2, palmFacing: 'down' }, duration: 400, hint: 'Dùng dao' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.35, shape: HandShapes.POINTING, angle: 0.2, palmFacing: 'down' }, duration: 400, hint: 'Dao cắt' } ] },
  'chopsticks': { name: 'Đũa', description: 'Bàn tay cầm đũa', frames: [ { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.35, shape: HandShapes.POINTING, angle: -0.2, palmFacing: 'mouth' }, duration: 400, hint: 'Dùng đũa' }, { lHand: { x: -0.3, y: 0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.1, y: -0.35, shape: HandShapes.POINTING, angle: 0.2, palmFacing: 'mouth' }, duration: 400, hint: 'Đũa ăn' } ] },
  'headphone': { name: 'Tai nghe', description: 'Bàn tay đeo tai nghe', frames: [ { lHand: { x: -0.3, y: -0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: -0.35, y: -0.15, shape: HandShapes.CUP, angle: -0.2, palmFacing: 'ear' }, duration: 400, hint: 'Đeo tai nghe' }, { lHand: { x: -0.3, y: -0.1, shape: HandShapes.REST, angle: 0 }, rHand: { x: -0.35, y: -0.15, shape: HandShapes.CUP, angle: 0.2, palmFacing: 'ear' }, duration: 400, hint: 'Tai nghe' } ] },
  'charger': { name: 'Sạc', description: 'Bàn tay cắm sạc', frames: [ { lHand: { x: -0.3, y: 0.3, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.1, shape: HandShapes.OK, angle: -0.2, palmFacing: 'inward' }, duration: 400, hint: 'Cắm sạc' }, { lHand: { x: -0.3, y: 0.3, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.1, shape: HandShapes.OK, angle: 0.2, palmFacing: 'inward' }, duration: 400, hint: 'Sạc điện thoại' } ] },
  'cable': { name: 'Dây sạc', description: 'Bàn tay giữ dây sạc', frames: [ { lHand: { x: -0.3, y: 0.3, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.1, shape: HandShapes.OK, angle: -0.2, palmFacing: 'inward' }, duration: 400, hint: 'Giữ dây sạc' }, { lHand: { x: -0.3, y: 0.3, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.15, y: -0.1, shape: HandShapes.OK, angle: 0.2, palmFacing: 'inward' }, duration: 400, hint: 'Dây sạc điện thoại' } ] }
};
