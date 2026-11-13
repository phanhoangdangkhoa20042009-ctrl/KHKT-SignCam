import { describe, it, expect, beforeEach } from 'vitest';
import { PrimarySignerTracker } from '@/vision/primarySignerTracker.js';
import { VoiceObjectFinder } from '@/blind/voiceObjectFinder.js';
import { SpeechWaveformChart } from '@/ui/render/speechWaveformChart.js';

describe('1. PrimarySignerTracker (Chống nhiễu đa người & khóa người chính)', () => {
  let tracker;

  beforeEach(() => {
    tracker = new PrimarySignerTracker();
  });

  it('ưu tiên bàn tay người chính diện (lớn và gần tâm màn hình) so với người ở góc xa', () => {
    // Bàn tay người chính diện: ở tâm (x=0.5, y=0.5), diện tích to (0.2 x 0.2)
    const primaryHand = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
    // Tạo bounding box cho primaryHand
    primaryHand[0] = { x: 0.4, y: 0.4 };
    primaryHand[12] = { x: 0.6, y: 0.6 };

    // Bàn tay người phụ ở góc mép màn hình: (x=0.9, y=0.8), diện tích nhỏ (0.05 x 0.05)
    const secondaryHand = Array.from({ length: 21 }, () => ({ x: 0.9, y: 0.8 }));
    secondaryHand[0] = { x: 0.88, y: 0.78 };
    secondaryHand[12] = { x: 0.92, y: 0.82 };

    const landmarks = [secondaryHand, primaryHand];
    const handedness = [[{ categoryName: 'Right' }], [{ categoryName: 'Right' }]];

    const res = tracker.filterPrimarySigner(landmarks, handedness, false);

    expect(res.right).toBe(primaryHand);
    expect(res.isLocked).toBe(true);
    expect(res.noiseHands.length).toBe(1);
    expect(res.noiseHands[0].points).toBe(secondaryHand);
  });

  it('loại bỏ các bàn tay ngoại vi có diện tích quá nhỏ ở hậu cảnh', () => {
    // Bàn tay siêu nhỏ ở xa (diện tích < 0.012)
    const tinyHand = Array.from({ length: 21 }, () => ({ x: 0.1, y: 0.1 }));
    tinyHand[0] = { x: 0.10, y: 0.10 };
    tinyHand[12] = { x: 0.12, y: 0.12 }; // width=0.02, height=0.02 -> area=0.0004

    const landmarks = [tinyHand];
    const handedness = [[{ categoryName: 'Left' }]];

    const res = tracker.filterPrimarySigner(landmarks, handedness, false);
    expect(res.left).toBeNull();
    expect(res.noiseHands[0].reason).toBe('too_small_background');
  });

  it('xử lý triệt để ca 2 người đứng sát cạnh nhau (cùng chiều cao & cự ly) bằng liên kết Pose cổ tay với mặt/mũi', () => {
    // Người A (chính diện): Mũi ở tâm (0.50, 0.20), cổ tay phải ở (0.55, 0.50)
    // Người B (đứng sát bên): Giả sử đưa tay vào gần tâm (0.48, 0.50), diện tích ngang ngửa
    const handA = Array.from({ length: 21 }, () => ({ x: 0.55, y: 0.50 }));
    handA[0] = { x: 0.55, y: 0.50 }; // Cổ tay trùng với Pose cổ tay phải
    handA[12] = { x: 0.70, y: 0.65 }; // width=0.15, height=0.15 -> area=0.0225 (> minHandArea 0.012)

    const handB = Array.from({ length: 21 }, () => ({ x: 0.48, y: 0.50 }));
    handB[0] = { x: 0.48, y: 0.50 }; // Cổ tay của người B (cách xa cổ tay phải của Pose chính diện)
    handB[12] = { x: 0.63, y: 0.65 }; // diện tích tương đương 0.0225

    // Khung xương Pose của người chính diện trước camera
    const primaryPose = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5 }));
    primaryPose[0] = { x: 0.50, y: 0.20 }; // Mũi ngay giữa màn hình x=0.5
    primaryPose[16] = { x: 0.55, y: 0.50 }; // Cổ tay phải của người chính diện trùng khớp handA

    const landmarks = [handB, handA];
    const handedness = [[{ categoryName: 'Right' }], [{ categoryName: 'Right' }]];

    const res = tracker.filterPrimarySigner(landmarks, handedness, false, primaryPose);

    // Hệ thống phải khóa 100% vào handA của người nói chính diện
    expect(res.right).toBe(handA);
    expect(res.isLocked).toBe(true);
    expect(res.noiseHands.length).toBe(1);
    expect(res.noiseHands[0].points).toBe(handB);
  });

  it('xử lý kịch bản 5 người đứng trước gian hàng cùng vẫy tay: người trước mặt giám khảo đạt điểm > 0.85, 4 người khác bị gán noiseHands', () => {
    // 1 người chính diện ngay trước mặt bàn giám khảo: tâm (0.50, 0.50), diện tích lớn (gần ống kính)
    const judgeFrontSigner = Array.from({ length: 21 }, () => ({ x: 0.50, y: 0.50 }));
    judgeFrontSigner[0] = { x: 0.40, y: 0.40 };
    judgeFrontSigner[12] = { x: 0.60, y: 0.60 }; // diện tích = 0.04 (rất gần)

    // 4 người xung quanh ở các vị trí lệch tâm / xa hơn
    const bystander1 = Array.from({ length: 21 }, () => ({ x: 0.15, y: 0.30 })); // Trái xa
    bystander1[0] = { x: 0.13, y: 0.28 }; bystander1[12] = { x: 0.18, y: 0.33 };

    const bystander2 = Array.from({ length: 21 }, () => ({ x: 0.85, y: 0.35 })); // Phải xa
    bystander2[0] = { x: 0.83, y: 0.33 }; bystander2[12] = { x: 0.88, y: 0.38 };

    const bystander3 = Array.from({ length: 21 }, () => ({ x: 0.25, y: 0.70 })); // Góc dưới trái
    bystander3[0] = { x: 0.23, y: 0.68 }; bystander3[12] = { x: 0.28, y: 0.73 };

    const bystander4 = Array.from({ length: 21 }, () => ({ x: 0.75, y: 0.75 })); // Góc dưới phải
    bystander4[0] = { x: 0.73, y: 0.73 }; bystander4[12] = { x: 0.78, y: 0.78 };

    const all5Hands = [bystander1, bystander2, judgeFrontSigner, bystander3, bystander4];
    const handedness = [
      [{ categoryName: 'Right' }],
      [{ categoryName: 'Right' }],
      [{ categoryName: 'Right' }],
      [{ categoryName: 'Right' }],
      [{ categoryName: 'Right' }]
    ];

    const res = tracker.filterPrimarySigner(all5Hands, handedness, false);

    // Người đứng trước bàn giám khảo phải đạt điểm cao nhất và được chọn
    expect(res.right).toBe(judgeFrontSigner);
    expect(res.isLocked).toBe(true);

    // 4 người còn lại bị đưa vào danh sách noiseHands
    expect(res.noiseHands.length).toBe(4);
    const noisePoints = res.noiseHands.map(n => n.points);
    expect(noisePoints).toContain(bystander1);
    expect(noisePoints).toContain(bystander2);
    expect(noisePoints).toContain(bystander3);
    expect(noisePoints).toContain(bystander4);
  });
});

describe('2. VoiceObjectFinder (Tìm đồ vật bằng giọng nói cho người khiếm thị)', () => {
  let finder;
  let spokenHistory = [];

  beforeEach(() => {
    spokenHistory = [];
    const mockSpeaker = {
      speak: (text) => spokenHistory.push(text)
    };
    finder = new VoiceObjectFinder(mockSpeaker);
  });

  it('bắt đầu tìm kiếm và đưa ra chỉ dẫn định hướng theo góc đồng hồ', () => {
    finder.startSearch('chai nước');
    expect(finder.isSearching).toBe(true);
    expect(spokenHistory.length).toBeGreaterThan(0);

    // Giả lập phát hiện chai nước ở góc phải (x=0.7 -> deltaX=0.2 -> hướng 1 giờ)
    const mockDetections = [
      {
        label: 'bottle',
        vietnameseName: 'Chai nước',
        icon: '🍾',
        box: { centerX: 0.7, centerY: 0.6, h: 0.35, w: 0.15 }
      }
    ];

    const res = finder.processFrame(mockDetections);
    expect(res.found).toBe(true);
    expect(res.targetName).toBe('Chai nước');
    expect(res.clockText).toContain('hướng 1 giờ');
    expect(res.distanceM).toBeLessThan(1.5);
    expect(res.stage).toBeDefined();
  });

  it('phát hiện giai đoạn chạm tới (touch) khi khoảng cách <= 0.3m', () => {
    finder.startSearch('điện thoại');
    // Vật thể rất to chiếm nửa khung hình -> khoảng cách gần <= 0.3m
    const mockDetections = [
      {
        label: 'cell phone',
        vietnameseName: 'Điện thoại di động',
        icon: '📱',
        box: { centerX: 0.5, centerY: 0.5, h: 0.95, w: 0.5 }
      }
    ];

    const res = finder.processFrame(mockDetections);
    expect(res.found).toBe(true);
    expect(res.stage).toBe('touch');
    expect(res.guidance).toContain('cầm lấy');
  });
});

describe('3. SpeechWaveformChart (Trực quan hóa dải sóng âm thanh luyện phát âm)', () => {
  it('khởi tạo phong bì sóng âm tham chiếu mẫu chuẩn', () => {
    const mockCanvas = {
      width: 480,
      height: 130,
      getContext: () => ({
        clearRect: () => {},
        save: () => {},
        restore: () => {},
        beginPath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        stroke: () => {},
        fill: () => {},
        fillText: () => {},
        setLineDash: () => {},
        closePath: () => {}
      })
    };

    const chart = new SpeechWaveformChart(mockCanvas);
    expect(chart.targetWaveEnvelope.length).toBe(120);

    // Đỉnh âm tiết ở khoảng giữa mảng
    const maxVal = Math.max(...chart.targetWaveEnvelope);
    expect(maxVal).toBeGreaterThan(0.7);

    // Cập nhật tín hiệu âm thanh và kiểm tra độ tương quan
    const mockAudio = new Float32Array(512).fill(0.3);
    chart.update(mockAudio, 0.4);
    expect(chart.userWaveBuffer.length).toBe(120);
    expect(chart.similarityScore).toBeGreaterThanOrEqual(0);
  });
});
