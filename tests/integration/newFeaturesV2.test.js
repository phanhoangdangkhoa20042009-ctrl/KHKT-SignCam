import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';

beforeAll(() => {
  if (typeof globalThis.document === 'undefined') {
    globalThis.document = {
      getElementById: (id) => ({
        id,
        innerHTML: '',
        appendChild: () => {},
        querySelectorAll: () => [],
        classList: { add: () => {}, remove: () => {} },
        style: {}
      }),
      createElement: (tag) => ({
        tagName: tag,
        getContext: () => ({
          clearRect: () => {},
          drawImage: () => {},
          getImageData: () => ({ data: new Uint8ClampedArray(100) })
        }),
        classList: { add: () => {}, remove: () => {} },
        style: {},
        appendChild: () => {}
      })
    };
  }
});

import { VocabExplorer } from '@/ui/vocabExplorer.js';
import { VoiceObjectFinder, OBJECT_SYNONYMS } from '@/blind/voiceObjectFinder.js';
import { BlindMobilityAssistant, MobilityMode } from '@/blind/mobilityAssistant.js';
import { SignAvatarRenderer } from '@/avatar/threeAvatarRenderer.js';

describe('1. VocabExplorer (Kho từ điển VSL và mẫu câu ngữ pháp)', () => {
  let explorer;
  let selectedSentence = null;
  let spokenText = null;

  beforeEach(() => {
    selectedSentence = null;
    spokenText = null;
    explorer = new VocabExplorer('mockContainer', {
      onSelectSentence: (text, tokens) => {
        selectedSentence = { text, tokens };
      },
      onSpeakText: (text) => {
        spokenText = text;
      }
    });
  });

  it('lấy được đầy đủ danh mục ngữ pháp và không bị rỗng', () => {
    const cats = explorer.getAvailableCategories();
    expect(cats.length).toBeGreaterThanOrEqual(5);
    expect(cats.some(c => c.id === 'all')).toBe(true);
    expect(cats.some(c => c.name.includes('Chào hỏi'))).toBe(true);
    expect(cats.some(c => c.name.includes('Y tế'))).toBe(true);
  });

  it('tìm kiếm câu mẫu theo từ khóa hoặc lấy tất cả không bị rỗng', () => {
    const allRules = explorer.searchRules('');
    expect(allRules.length).toBeGreaterThan(0);
    // Mỗi rule phải có output và tokens hợp lệ
    allRules.forEach(rule => {
      expect(rule.output).toBeDefined();
      expect(typeof rule.output).toBe('string');
      expect(rule.tokens).toBeDefined();
      expect(Array.isArray(rule.tokens)).toBe(true);
    });
  });

  it('lọc câu mẫu theo danh mục chuẩn xác', () => {
    const medRules = explorer.searchRules('', 'Y tế');
    expect(medRules.length).toBeGreaterThan(0);
    medRules.forEach(r => {
      expect(r.category).toContain('Y tế');
    });
  });
});

describe('2. VoiceObjectFinder (Từ đồng nghĩa phương ngữ Bắc - Trung - Nam & 20 đồ vật)', () => {
  let finder;
  let spokenHistory = [];

  beforeEach(() => {
    spokenHistory = [];
    finder = new VoiceObjectFinder({
      speak: (text) => spokenHistory.push(text)
    });
  });

  it('chứa bảng từ đồng nghĩa OBJECT_SYNONYMS đầy đủ cho 20 nhóm vật thể', () => {
    expect(Object.keys(OBJECT_SYNONYMS).length).toBeGreaterThanOrEqual(20);
    expect(OBJECT_SYNONYMS.bottle).toContain('chai');
    expect(OBJECT_SYNONYMS.cup).toContain('ly');
    expect(OBJECT_SYNONYMS.spoon).toContain('muong');
    expect(OBJECT_SYNONYMS.wallet).toContain('bop');
    expect(OBJECT_SYNONYMS.glasses).toContain('kieng');
    expect(OBJECT_SYNONYMS.medicine).toContain('thuoc');
  });

  it('tìm thấy cốc nước khi người dùng nói phương ngữ Nam "cái ly"', () => {
    finder.startSearch('cái ly');
    const detections = [
      { label: 'chair', vietnameseName: 'Ghế ngồi', icon: '🪑', box: { centerX: 0.2, centerY: 0.5, h: 0.4, w: 0.3 } },
      { label: 'cup', vietnameseName: 'Cốc nước / Ly', icon: '🥛', box: { centerX: 0.55, centerY: 0.6, h: 0.25, w: 0.15 } }
    ];

    const res = finder.processFrame(detections);
    expect(res).not.toBeNull();
    expect(res.found).toBe(true);
    expect(res.targetName).toContain('Cốc nước');
  });

  it('tìm thấy thìa ăn khi người dùng nói "muỗng"', () => {
    finder.startSearch('muỗng');
    const detections = [
      { label: 'spoon', vietnameseName: 'Thìa ăn / Muỗng', icon: '🥄', box: { centerX: 0.5, centerY: 0.7, h: 0.2, w: 0.1 } }
    ];

    const res = finder.processFrame(detections);
    expect(res.found).toBe(true);
    expect(res.targetName).toContain('Thìa ăn');
  });

  it('tìm thấy ví tiền khi người dùng nói "cái bóp"', () => {
    finder.startSearch('cái bóp');
    const detections = [
      { label: 'wallet', vietnameseName: 'Ví tiền / Bóp', icon: '👛', box: { centerX: 0.4, centerY: 0.65, h: 0.2, w: 0.15 } }
    ];

    const res = finder.processFrame(detections);
    expect(res.found).toBe(true);
    expect(res.targetName).toContain('Ví tiền');
  });

  it('tìm thấy kính mắt khi người dùng nói "kiếng"', () => {
    finder.startSearch('kiếng');
    const detections = [
      { label: 'glasses', vietnameseName: 'Kính mắt / Kiếng', icon: '👓', box: { centerX: 0.5, centerY: 0.5, h: 0.1, w: 0.15 } }
    ];

    const res = finder.processFrame(detections);
    expect(res.found).toBe(true);
  });
});

describe('3. BlindMobilityAssistant (Danh mục 20 đồ vật thiết yếu & HUD)', () => {
  let assistant;
  let mockTts = { speak: vi.fn() };
  let mockHub = { setIrBrightness: vi.fn() };

  beforeEach(() => {
    assistant = new BlindMobilityAssistant(mockTts, mockHub);
  });

  it('chứa đủ danh mục 20 đồ vật mô phỏng thiết yếu cho đời sống người khiếm thị', () => {
    expect(assistant.simulatedDetections.length).toBe(20);
    const labels = assistant.simulatedDetections.map(d => d.label);
    expect(labels).toContain('bottle');
    expect(labels).toContain('cup');
    expect(labels).toContain('phone');
    expect(labels).toContain('chair');
    expect(labels).toContain('table');
    expect(labels).toContain('person');
    expect(labels).toContain('keys');
    expect(labels).toContain('wallet');
    expect(labels).toContain('backpack');
    expect(labels).toContain('cane');
    expect(labels).toContain('glasses');
    expect(labels).toContain('laptop');
    expect(labels).toContain('spoon');
    expect(labels).toContain('bowl');
    expect(labels).toContain('plate');
    expect(labels).toContain('door');
    expect(labels).toContain('stairs');
    expect(labels).toContain('watch');
    expect(labels).toContain('remote');
    expect(labels).toContain('medicine');
  });

  it('hỗ trợ chuyển đổi chế độ ban ngày và ban đêm NoIR IR', () => {
    assistant.setMode(MobilityMode.NIGHT_VISION);
    expect(assistant.isIrLampOn).toBe(true);
    expect(mockHub.setIrBrightness).toHaveBeenCalledWith(220);

    assistant.setMode(MobilityMode.DAY_VISION);
    expect(assistant.isIrLampOn).toBe(false);
    expect(mockHub.setIrBrightness).toHaveBeenCalledWith(0);
  });

  it('Bộ lọc gậy dò đường (White Cane Filter) triệt tiêu gậy quét tầm thấp, chống spam cảnh báo nguy hiểm', () => {
    const detections = [
      // 1. Gậy dò đường người khiếm thị đang quét ở góc dưới
      { label: 'cane', vietnameseName: 'Gậy dẫn đường', icon: '🦯', score: 95, box: { x: 0.25, y: 0.55, w: 0.05, h: 0.40, centerX: 0.27, centerY: 0.75 } },
      // 2. Chướng ngại vật thật sự (Bàn làm việc)
      { label: 'table', vietnameseName: 'Bàn làm việc', icon: '🪵', score: 90, box: { x: 0.40, y: 0.40, w: 0.35, h: 0.30, centerX: 0.55, centerY: 0.55 } }
    ];

    const evalResult = assistant.avoidanceSystem.evaluateObstacles(detections, 640, 480);
    const blipLabels = evalResult.blips.map(b => b.rawLabel);
    expect(blipLabels).not.toContain('cane');
    expect(blipLabels).toContain('table');
  });

  it('tích hợp nhận diện mệnh giá tiền Polymer và phát âm thông báo qua TTS', () => {
    const res = assistant.identifyCurrency({ width: 190, height: 100 }, { h: 210, s: 0.65, v: 0.55 });
    expect(res.detected).toBe(true);
    expect(res.denomination).toBe(20000);
    expect(mockTts.speak).toHaveBeenCalled();
  });
});

describe('4. ThreeAvatarRenderer (Robot Avatar 3D & 27+ Cử Chỉ VSL & Tab Sleep Mode)', () => {
  it('ánh xạ đúng các từ khóa cử chỉ tiếng Việt sang pose key chuẩn', () => {
    const renderer = Object.create(SignAvatarRenderer.prototype);

    expect(renderer._resolvePoseKey('Xin chào')).toBe('chao_ban');
    expect(renderer._resolvePoseKey('cảm ơn')).toBe('cam_on');
    expect(renderer._resolvePoseKey('xin lỗi')).toBe('xin_loi');
    expect(renderer._resolvePoseKey('tạm biệt')).toBe('tam_biet');
    expect(renderer._resolvePoseKey('uống nước')).toBe('can_nuoc');
    expect(renderer._resolvePoseKey('đói bụng')).toBe('doi_bung');
    expect(renderer._resolvePoseKey('cứu tôi')).toBe('cuu_toi');
    expect(renderer._resolvePoseKey('khám bệnh')).toBe('kham_benh');
    expect(renderer._resolvePoseKey('bạn khỏe không')).toBe('khoe_khong');
    expect(renderer._resolvePoseKey('bạn tên gì')).toBe('ten_gi');
    expect(renderer._resolvePoseKey('rất vui')).toBe('rat_vui');
    expect(renderer._resolvePoseKey('nhà vệ sinh')).toBe('nha_ve_sinh');
    expect(renderer._resolvePoseKey('mẹ ơi')).toBe('me_oi');
    expect(renderer._resolvePoseKey('bố ơi')).toBe('bo_oi');
    expect(renderer._resolvePoseKey('đi đâu')).toBe('di_dau');

    // Các cử chỉ VSL nâng cao mới
    expect(renderer._resolvePoseKey('nghỉ ngơi')).toBe('nghi_ngoi');
    expect(renderer._resolvePoseKey('đi ngủ')).toBe('nghi_ngoi');
    expect(renderer._resolvePoseKey('trời nóng')).toBe('troi_nong');
    expect(renderer._resolvePoseKey('trời lạnh')).toBe('troi_lanh');
    expect(renderer._resolvePoseKey('cần giúp đỡ')).toBe('giup_do');
    expect(renderer._resolvePoseKey('bị đau mệt mỏi')).toBe('dau_met');
    expect(renderer._resolvePoseKey('uống thuốc')).toBe('uong_thuoc');
    expect(renderer._resolvePoseKey('đi bệnh viện')).toBe('di_benh_vien');
    expect(renderer._resolvePoseKey('tôi yêu bạn')).toBe('yeu_thuong');
    expect(renderer._resolvePoseKey('đồng ý')).toBe('dong_y');
    expect(renderer._resolvePoseKey('không đồng ý')).toBe('khong_dong_y');
    expect(renderer._resolvePoseKey('tuyệt vời')).toBe('tuyet_voi');
    expect(renderer._resolvePoseKey('cố lên')).toBe('co_len');
    expect(renderer._resolvePoseKey('bình tĩnh')).toBe('binh_tinh');
    expect(renderer._resolvePoseKey('ở đâu')).toBe('o_dau');
    expect(renderer._resolvePoseKey('bao nhiêu tiền')).toBe('bao_nhieu_tien');
    expect(renderer._resolvePoseKey('dừng lại')).toBe('dung_lai');
  });

  it('hỗ trợ cơ chế Sleep Mode tạm dừng render loop khi tab ẩn để triệt tiêu tải GPU', () => {
    const renderer = Object.create(SignAvatarRenderer.prototype);
    renderer.isRendering = false;
    renderer.isPlaying = true;
    renderer.rafId = null;

    // Giả lập pauseRenderLoop
    renderer.pauseRenderLoop = SignAvatarRenderer.prototype.pauseRenderLoop;
    renderer.startRenderLoop = SignAvatarRenderer.prototype.startRenderLoop;
    renderer.pause = SignAvatarRenderer.prototype.pause;
    renderer.resume = SignAvatarRenderer.prototype.resume;

    renderer.isRendering = true;
    renderer.rafId = 12345;
    renderer.pause();

    expect(renderer.isPlaying).toBe(false);
    expect(renderer.isRendering).toBe(false);
    expect(renderer.rafId).toBeNull();
  });

  it('hỗ trợ phát chuỗi cử chỉ liên tục playSequence() theo câu nói của người đối diện', () => {
    const renderer = Object.create(SignAvatarRenderer.prototype);
    renderer.sequenceQueue = [];
    renderer.sequenceIndex = 0;
    renderer.isPlaying = false;
    renderer.currentPoseKey = null;
    renderer.startRenderLoop = () => {};
    renderer.pauseRenderLoop = () => {};
    renderer._resolvePoseKey = SignAvatarRenderer.prototype._resolvePoseKey;
    renderer.playSequence = SignAvatarRenderer.prototype.playSequence;

    const wordsHistory = [];
    renderer.playSequence(['chao_ban', 'khoe_khong', 'can_nuoc'], (token, idx, total) => {
      wordsHistory.push({ token, idx, total });
    });

    expect(renderer.sequenceQueue).toEqual(['chao_ban', 'khoe_khong', 'can_nuoc']);
    expect(renderer.currentPoseKey).toBe('chao_ban');
    expect(renderer.isPlaying).toBe(true);
    expect(wordsHistory[0].token).toBe('chao_ban');
    expect(wordsHistory[0].total).toBe(3);
  });

  it('hỗ trợ ánh xạ các chữ cái ngón tay Fingerspelling 3D (A, B, C, N, M...)', () => {
    const renderer = Object.create(SignAvatarRenderer.prototype);
    renderer._resolvePoseKey = SignAvatarRenderer.prototype._resolvePoseKey;

    expect(renderer._resolvePoseKey('letter_a')).toBe('letter_a');
    expect(renderer._resolvePoseKey('letter_b')).toBe('letter_b');
    expect(renderer._resolvePoseKey('letter_c')).toBe('letter_c');
    expect(renderer._resolvePoseKey('letter_n')).toBe('letter_n');
    expect(renderer._resolvePoseKey('letter_m')).toBe('letter_m');
  });

  it('SignAvatarRenderer trong src/ui/render/signAvatar.js ủy quyền playSequence() chuẩn xác', async () => {
    const { SignAvatarRenderer: CanvasRenderer } = await import('@/ui/render/signAvatar.js');
    const mockCanvas = { getContext: () => null, width: 300, height: 300 };
    const renderer = new CanvasRenderer(mockCanvas);

    let playedSign = null;
    renderer.playSign = (sign) => { playedSign = sign; };

    const wordsHistory = [];
    renderer.playSequence(['letter_a', 'letter_b'], (token, idx, total) => {
      wordsHistory.push({ token, idx, total });
    });

    expect(playedSign).toBe('letter_a');
    expect(wordsHistory.length).toBe(1);
    expect(wordsHistory[0].token).toBe('letter_a');
  });
});

