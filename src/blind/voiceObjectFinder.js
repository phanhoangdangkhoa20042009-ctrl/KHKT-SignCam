/**
 * VoiceObjectFinder
 * Hệ thống tìm kiếm và định hướng tiếp cận đồ vật bằng giọng nói cho Người Khiếm Thị
 * Người dùng nói tên vật dụng -> Hệ thống phát hiện vị trí -> Dẫn đường bước đi và hướng tay chạm lấy.
 */

import { HapticFeedback } from './hapticFeedback.js';
import { SpatialSonarRadar } from './spatialSonarRadar.js';
import { SpeechPriority } from './speechQueue.js';

/**
 * Bảng từ đồng nghĩa đa phương ngữ (Bắc - Trung - Nam) cho 20 đồ vật đời thực thiết yếu
 */
export const OBJECT_SYNONYMS = {
  bottle: ['chai', 'chai nuoc', 'binh', 'binh nuoc', 'nuoc suoi', 'khoang', 'lon nuoc', 'chai nuoc suoi'],
  cup: ['coc', 'ly', 'coc nuoc', 'ly nuoc', 'tach', 'tach nuoc', 'cai ly', 'cai coc', 'ca nuoc', 'tach tra', 'ly thuy tinh'],
  phone: ['dien thoai', 'dt', 'smartphone', 'de', 'may dien thoai', 'alo', 'dien thoai di dong'],
  chair: ['ghe', 'cai ghe', 'ghe ngoi', 'ghe tua', 'ghe dau', 'ghe sofa', 'ghe xoay'],
  table: ['ban', 'cai ban', 'ban lam viec', 'ban an', 'ban hoc', 'ban tra', 'mat ban'],
  person: ['nguoi', 'ai do', 'nguoi di bo', 'ban be', 'nguoi doi dien', 'con nguoi', 'bac', 'co', 'chu', 'anh', 'chi', 'em'],
  keys: ['chia khoa', 'chum chia khoa', 'khoa', 'chia', 'o khoa', 'khoa cua', 'chia xe'],
  wallet: ['vi', 'bop', 'vi tien', 'bop tien', 'cai vi', 'cai bop', 'vi da'],
  backpack: ['balo', 'ba lo', 'cap', 'cap sach', 'tui xach', 'gio xach', 'tui', 'balo di hoc'],
  cane: ['gay', 'cay gay', 'gay dan duong', 'gay trang', 'gay do duong', 'cay gay trang', 'gay chong'],
  glasses: ['kinh', 'kinh mat', 'mat kinh', 'kieng', 'cap kinh', 'kinh ram', 'kinh can'],
  laptop: ['laptop', 'may tinh', 'may tinh xach tay', 'may vi tinh', 'macbook'],
  spoon: ['thia', 'muong', 'cai thia', 'cai muong', 'muong canh', 'thia an'],
  bowl: ['bat', 'chen', 'cai bat', 'cai chen', 'bat an com', 'to', 'cai to'],
  plate: ['dia', 'dia an', 'cai dia', 'cai dia an', 'dia dung do'],
  door: ['cua', 'cua ra vao', 'canh cua', 'cua phong', 'cong', 'cong vao'],
  stairs: ['cau thang', 'bac thang', 'bac cau thang', 'nac thang', 'bac len xuong'],
  watch: ['dong ho', 'dong ho deo tay', 'dong ho thong minh', 'smartwatch'],
  remote: ['dieu khien', 'remote', 'bam tivi', 'remote tivi', 'remote may lanh', 'cuc dieu khien'],
  medicine: ['thuoc', 'hop thuoc', 'lo thuoc', 'vi thuoc', 'thuoc uong', 'toa thuoc', 'chai thuoc'],
  fork: ['nua', 'cai nua', 'nua an'],
  knife: ['dao', 'cai dao', 'dao an'],
  cake: ['banh', 'banh keo'],
  pizza: ['pizza'],
  sandwich: ['banh mi', 'banh kep'],
  banana: ['chuoi', 'chuoi tay'],
  apple: ['tao', 'qua tao'],
  orange: ['cam', 'qua cam'],
  clock: ['dong ho', 'dong ho tuong'],
  vase: ['vang', 'cai vang'],
  scissors: ['keo', 'cai keo'],
  umbrella: ['ao mua', 'cum', 'cai ao mua'],
  handbag: ['tui xach', 'tui', 'ba lo xach tay'],
  suitcase: ['valy', 'tu xach'],
  tie: ['cavat', 'kravat'],
  tv: ['tivi', 'television', 'may tinh bang'],
  couch: ['ghe sofa', 'sofa'],
  'potted plant': ['cay trong hoa', 'cay canh'],
  bed: ['giuong', 'giuung'],
  toilet: ['nha ve sinh', 've sinh'],
  roof_tile: ['ghe ngoi', 'ngoi', 'ghe o', 'ngoi nha', 'o ghe', 'ghe bep', 'ghe tuong'],
  chicken_wing: ['canh cua', 'cua ga', 'mi cua', 'canh ga', 'cua chan ga'],
  shoe: ['giay', 'dep', 'giay dep', 'giay the thao', 'dep le'],
  book: ['sach', 'cai sach', 'sach giao khoa', 'sach van hoc'],
  pen: ['but', 'but bi', 'but muc', 'cai but'],
  pencil: ['but xoa', 'but than', 'cai but xoa'],
  notebook: ['giay dep', 'sach ghi', 'sach chep', 'tu sach'],
  bag: ['tui', 'ba lo', 'tui xach', 'tui tay'],
  key: ['chua', 'khoa', 'chia khoa', 'chum chua'],
  headphone: ['tai nghe', 'tai nghe tai', 'tai nghe thinh'],
  charger: ['sac', 'bo sac', 'sac dien thoai', 'sac pin'],
  cable: ['day', 'day sac', 'day dien', 'day usb'],
  mirror: ['guong', 'cai guong', 'guong soi'],
  coat: ['ao khoac', 'cai ao khoac'],
  hat: ['non', 'cai non', 'non bai', 'non ngua'],
  sunglasses: ['kinh mat', 'kinh nhan', 'cai kinh mat'],
  belt: ['day eo', 'cai day eo'],
  ring: ['vac', 'cai vac'],
  necklace: ['day chuyen', 'cai day chuyen'],
  earring: ['vac tai', 'cai vac tai'],
  plate: ['dia', 'dia an', 'cai dia', 'cai dia an', 'dia dung do'],
  bowl: ['bat', 'chen', 'cai bat', 'cai chen', 'bat an com', 'to', 'cai to'],
  spoon: ['thia', 'muong', 'cai thia', 'cai muong', 'muong canh', 'thia an'],
  fork: ['nua', 'cai nua', 'nua an'],
  knife: ['dao', 'cai dao', 'dao an'],
  chopsticks: ['dua', 'cai dua', 'dua an com'],
  tissue: ['giay ve sinh', 'khua dien', 'cai khua dien', 'tissue'],
  soap: ['xua', 'cai xua', 'xua tay', 'xua that'],
  towel: ['khan rang', 'cai khan', 'khan mat', 'khan tam'],
  toothbrush: ['choi', 'cai choi', 'choi rang'],
  toothpaste: ['kem', 'cai kem', 'kem rang']
};

export class VoiceObjectFinder {
  constructor(speaker) {
    this.speaker = speaker;
    this.isSearching = false;
    this.targetQuery = '';
    this.targetNorm = '';
    this.lastAnnouncementTime = 0;
    this.lastNotFoundTime = 0;
    this.consecutiveLostFrames = 0;
    this.lastDistanceStage = null; // 'far', 'medium', 'close', 'touch'
    this.sonarRadar = new SpatialSonarRadar();
  }

  /**
   * Chuẩn hóa từ khóa tiếng Việt không dấu để so khớp linh hoạt
   */
  _normalizeStr(str) {
    if (!str) return '';
    return str.toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Bắt đầu tìm kiếm một đồ vật cụ thể
   * @param {string} objectName - Tên đồ vật cần tìm (ví dụ: "chai nước", "điện thoại", "cái ly")
   */
  startSearch(objectName) {
    if (!objectName || !objectName.trim()) return { supported: false, found: false, targetName: '', guidance: 'Chưa có tên đồ vật để tìm.' };
    this.targetQuery = objectName.trim();
    this.targetNorm = this._normalizeStr(objectName);
    const targetKey = this._resolveTargetKey(this.targetNorm);
    const supported = new Set(['bottle', 'cup', 'phone', 'chair', 'table', 'person', 'backpack', 'laptop', 'spoon', 'bowl', 'remote', 'wallet', 'glasses',
    'fork', 'knife', 'cake', 'pizza', 'sandwich', 'banana', 'apple', 'orange',
    'clock', 'vase', 'scissors', 'umbrella', 'handbag', 'suitcase', 'tie',
    'tv', 'couch', 'potted plant', 'bed', 'toilet',
    'roof_tile', 'chicken_wing', 'shoe', 'book', 'pen', 'pencil', 'notebook', 'bag',
    'key', 'headphone', 'charger', 'cable', 'mirror', 'coat', 'hat', 'sunglasses',
    'belt', 'ring', 'necklace', 'earring', 'plate', 'bowl', 'spoon', 'fork', 'knife',
    'chopsticks', 'tissue', 'soap', 'towel', 'toothbrush', 'toothpaste']);
    if (!targetKey || !supported.has(targetKey)) {
      this.isSearching = false;
      this.targetKey = targetKey || null;
      const msg = `Món "${this.targetQuery}" chưa được hỗ trợ tìm bằng camera — EfficientDet Lite0 (COCO) không có class này nên không thể nhìn thấy nó. Hãy thử chai nước, điện thoại, ghế, bàn, ba lô hoặc điều khiển.`;
      this._speak(msg, true);
      return { supported: false, found: false, targetName: this.targetQuery, targetKey: targetKey || null, guidance: msg };
    }
    this.targetKey = targetKey;
    this.isSearching = true;
    this.lastAnnouncementTime = 0;
    this.lastNotFoundTime = Date.now();
    this.consecutiveLostFrames = 0;
    this.lastDistanceStage = null;
    this.sonarRadar.start();

    const msg = `Bắt đầu tìm kiếm ${this.targetQuery}. Hãy cầm camera hướng ra phía trước và quét chậm xung quanh.`;
    this._speak(msg, true);
    HapticFeedback.trigger('pulse');
    return { supported: true, found: false, targetName: this.targetQuery, targetKey, guidance: msg };
  }

  _resolveTargetKey(norm) {
    if (!norm) return null;
    const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // 1. Khop chinh xac truoc cho toan bo key/synonym: 'chia khoa' phai ve keys, khong duoc roi vao person vi chua 'chi'.
    for (const [key, syns] of Object.entries(OBJECT_SYNONYMS)) {
      if (norm === key || norm === this._normalizeStr(key)) return key;
      for (const syn of syns || []) {
        if (norm === this._normalizeStr(syn)) return key;
      }
    }
    // 2. Khop cum tu nguyen ven theo ranh gioi tu, bo includes() tran cho tu ngan (chi, co, em, dt...).
    for (const [key, syns] of Object.entries(OBJECT_SYNONYMS)) {
      for (const syn of syns || []) {
        const sn = this._normalizeStr(syn);
        if (!sn) continue;
        if (new RegExp(`\\b${escapeRegExp(sn)}\\b`).test(norm)) return key;
      }
    }
    return null;
  }

  /**
   * Dừng tìm kiếm
   */
  stopSearch() {
    if (this.isSearching) {
      this.isSearching = false;
      this.targetQuery = '';
      this.targetNorm = '';
      this.sonarRadar.updateTarget(null);
      this.sonarRadar.stop();
      this._speak('Đã dừng tìm kiếm đồ vật.');
    }
  }

  /**
   * So khớp mục tiêu với một vật thể phát hiện, có kiểm tra từ đồng nghĩa
   */
  isMatchingTarget(det) {
    if (!det || !this.targetNorm) return false;
    const vNameNorm = this._normalizeStr(det.vietnameseName);
    const labelNorm = this._normalizeStr(det.label);

    // 1. So khớp trực tiếp chuỗi con
    if (vNameNorm.includes(this.targetNorm) || this.targetNorm.includes(vNameNorm)) return true;
    if (labelNorm.includes(this.targetNorm) || this.targetNorm.includes(labelNorm)) return true;

    // 2. Tra cứu qua bảng từ đồng nghĩa (OBJECT_SYNONYMS)
    const synList = OBJECT_SYNONYMS[det.label] || [];
    for (const syn of synList) {
      const synNorm = this._normalizeStr(syn);
      if (synNorm.includes(this.targetNorm) || this.targetNorm.includes(synNorm)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Xử lý danh sách vật thể được phát hiện từ camera thời gian thực
   * @param {Array} detections - Danh sách từ InfraredObjectDetector
   * @returns {Object|null} Thông tin điều hướng chi tiết
   */
  processFrame(detections = []) {
    if (!this.isSearching || !this.targetNorm) return null;

    const now = Date.now();

    // Tìm ứng viên phù hợp với từ khóa và từ đồng nghĩa
    const match = detections.find(det => this.isMatchingTarget(det));

    if (match) {
      this.consecutiveLostFrames = 0;

      // Ước lượng khoảng cách từ chiều cao bounding box (Calibration model)
      const boxH = Math.max(0.04, match.box.h);
      const distanceM = Math.max(0.15, Math.min(4.5, 0.28 / boxH));

      // Tính góc lệch ngang so với tâm màn hình (-30° đến +30°)
      const deltaX = match.box.centerX - 0.5;
      const angleDeg = deltaX * 60;

      // Hướng theo quy ước mặt đồng hồ
      let clockText = 'ngay trước mặt';
      let sideText = 'chính diện';
      if (angleDeg > 18) {
        clockText = 'ở hướng 2 giờ';
        sideText = 'lệch sang phải';
      } else if (angleDeg > 6) {
        clockText = 'ở hướng 1 giờ';
        sideText = 'chếch nhẹ bên phải';
      } else if (angleDeg < -18) {
        clockText = 'ở hướng 10 giờ';
        sideText = 'lệch sang trái';
      } else if (angleDeg < -6) {
        clockText = 'ở hướng 11 giờ';
        sideText = 'chếch nhẹ bên trái';
      }

      // Xác định giai đoạn tiếp cận
      let stage = 'far';
      let guidance = '';
      if (distanceM <= 0.30) {
        stage = 'touch';
        guidance = `Bạn đã ở ngay trước ${match.vietnameseName}! Hãy đưa tay ra và hạ thấp xuống một chút để cầm lấy.`;
      } else if (distanceM <= 0.60) {
        stage = 'close';
        guidance = `Rất gần! ${match.vietnameseName} cách bạn ${Math.round(distanceM * 100)} cm, ${sideText}. Đưa tay về phía trước.`;
      } else if (distanceM <= 1.2) {
        stage = 'medium';
        guidance = `Đã thấy ${match.vietnameseName} ${clockText}, cách khoảng ${Math.round(distanceM * 100)} cm. Hãy bước tới 1 bước ngắn.`;
      } else {
        stage = 'far';
        const steps = Math.max(1, Math.round(distanceM / 0.65));
        guidance = `Đã thấy ${match.vietnameseName} ${clockText}, cách khoảng ${distanceM.toFixed(1)} mét. Hãy bước tới ${steps} bước.`;
      }

      // Thông báo giọng nói khi đổi giai đoạn hoặc sau mỗi 2.8 giây
      const shouldSpeak = (stage !== this.lastDistanceStage) || (now - this.lastAnnouncementTime > 2800);
      if (shouldSpeak) {
        this.lastAnnouncementTime = now;
        this.lastDistanceStage = stage;
        this._speak(guidance, stage === 'touch' || stage === 'close');

        // Phản hồi rung haptic
        if (stage === 'touch') {
          HapticFeedback.trigger('success');
        } else if (stage === 'close') {
          HapticFeedback.trigger('warning');
        } else {
          HapticFeedback.trigger('pulse');
        }
      }

      // Cập nhật tọa độ 3D vào Radar âm thanh Sonar
      this.sonarRadar.updateTarget({
        centerX: match.box.centerX,
        distanceM,
        area: (match.box.w || 0.1) * (match.box.h || 0.1),
        label: match.vietnameseName
      });

      return {
        found: true,
        targetName: match.vietnameseName,
        icon: match.icon,
        distanceM: Number(distanceM.toFixed(2)),
        angleDeg: Math.round(angleDeg),
        clockText,
        guidance,
        stage,
        box: match.box
      };
    } else {
      this.consecutiveLostFrames++;
      this.sonarRadar.updateTarget(null);

      // Nếu mất dấu quá 4 giây thì nhắc nhở xoay camera
      if (now - this.lastNotFoundTime > 4500 && now - this.lastAnnouncementTime > 4000) {
        this.lastNotFoundTime = now;
        this.lastAnnouncementTime = now;
        this._speak(`Chưa thấy ${this.targetQuery} trong góc nhìn. Bạn hãy từ từ xoay người sang bên để camera quét thêm.`);
        HapticFeedback.trigger('tick');
      }

      return {
        found: false,
        targetName: this.targetQuery,
        guidance: `Đang quét tìm ${this.targetQuery}... Hãy lia camera xung quanh.`
      };
    }
  }

  _speak(text, interrupt = false) {
    if (this.speaker && typeof this.speaker.speak === 'function') {
      // Luôn dùng FIND_OBJECT priority (3) để không bị BlindVoiceGovernor chặn
      // khi focusMode = 'object_finding' (chỉ cho phép SYSTEM_FEEDBACK/FIND_OBJECT/EMERGENCY)
      this.speaker.speak(text, {
        priority: SpeechPriority.FIND_OBJECT,
        categoryKey: 'finder',
        force: interrupt
      }, interrupt);
    }
  }
}
