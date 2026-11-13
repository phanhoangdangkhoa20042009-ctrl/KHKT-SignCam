import { describe, it, expect } from 'vitest';
import { computeDtwDistance, DtwGestureClassifier } from '@/recognition/dtwClassifier.js';
import { DecisionGate } from '@/recognition/decisionGate.js';

describe('dtwClassifier & decisionGate', () => {
  it('Khoảng cách DTW giữa 2 chuỗi trùng nhau bằng 0', () => {
    const seq = Array.from({ length: 15 }, (_, i) => [i, i * 2]);
    const dist = computeDtwDistance(seq, seq);
    expect(dist).toBeCloseTo(0, 5);
  });

  it('DTW phân loại đúng nhãn với kNN', () => {
    const clf = new DtwGestureClassifier({ k: 1 });
    const patternA = [[1, 0], [2, 0], [3, 0]];
    const patternB = [[0, 10], [0, 20], [0, 30]];

    clf.loadDataset([
      { id: '1', label: 'chao', title: 'Xin Chào', sequence: patternA },
      { id: '2', label: 'tam_biet', title: 'Tạm Biệt', sequence: patternB }
    ]);

    const testA = [[1.1, 0], [2.1, 0], [2.9, 0]];
    const pred = clf.predict(testA);

    expect(pred.label).toBe('chao');
    expect(pred.confidence).toBeGreaterThan(0.7);
  });

  it('DecisionGate chặn dự đoán có độ tin cậy thấp hoặc nhãn unknown', () => {
    const gate = new DecisionGate({ minConfidence: 0.65, minMargin: 0.1 });

    const badPred = { label: 'unknown', confidence: 0.2, margin: 0.05 };
    expect(gate.evaluate(badPred).pass).toBe(false);

    const lowConf = { label: 'chao', confidence: 0.50, margin: 0.2 };
    expect(gate.evaluate(lowConf).pass).toBe(false);

    const goodPred = { label: 'chao', confidence: 0.85, margin: 0.25 };
    expect(gate.evaluate(goodPred).pass).toBe(true);
  });

  it('DecisionGate giữ nguyên chốt khóa khi giữ cử chỉ và chống spam khi mất dấu tạm thời (< 1000ms)', () => {
    const gate = new DecisionGate({ minConfidence: 0.65, minMargin: 0.1, releaseTimeoutMs: 1000 });
    const pred = { label: 'chao_ban', confidence: 0.90, margin: 0.3 };
    let t = 1000;

    // Lần đầu: Được thông qua
    const first = gate.evaluate(pred, t);
    expect(first.pass).toBe(true);
    expect(gate.isLatched).toBe(true);

    // Người dùng giữ nguyên tay ở frame tiếp theo: Phải bị khóa (gesture_latched_hold)
    t += 50;
    const hold = gate.evaluate(pred, t);
    expect(hold.pass).toBe(false);
    expect(hold.reason).toBe('gesture_latched_hold');

    // Camera bị mất dấu tạm thời 300ms (prediction = null)
    t += 300;
    const lost = gate.evaluate(null, t);
    expect(lost.pass).toBe(false);
    // Vẫn chưa được nhả chốt vì chưa đủ 1000ms
    expect(gate.isLatched).toBe(true);

    // Camera bắt lại cử chỉ 'chao_ban': VẪN PHẢI BỊ KHÓA, không được phát lại
    t += 50;
    const back = gate.evaluate(pred, t);
    expect(back.pass).toBe(false);
    expect(back.reason).toBe('gesture_latched_hold');

    // Bắt đầu hạ tay xuống
    t += 50;
    gate.evaluate(null, t);

    // Người dùng thực sự hạ tay xuống quá 1100ms
    t += 1100;
    gate.evaluate(null, t);
    expect(gate.isLatched).toBe(false); // Đã nhả chốt an toàn


    // Giờ giơ tay lại sau thời gian dài: Được thông qua như cử chỉ mới
    t += 3500;
    const newGesture = gate.evaluate(pred, t);
    expect(newGesture.pass).toBe(true);
  });


  it('Directional DTW phân biệt chính xác cử chỉ trùng thế tay nhưng ngược hướng di chuyển (Trái sang Phải vs Phải sang Trái)', () => {
    const clf = new DtwGestureClassifier({ k: 1 });
    // Cử chỉ A: Bàn tay di chuyển từ Trái sang Phải (x tăng: 0.1 -> 0.5)
    const gestureRight = [
      [0.1, 0.5],
      [0.2, 0.5],
      [0.3, 0.5],
      [0.4, 0.5],
      [0.5, 0.5]
    ];
    // Cử chỉ B: Bàn tay di chuyển từ Phải sang Trái (x giảm: 0.5 -> 0.1)
    const gestureLeft = [
      [0.5, 0.5],
      [0.4, 0.5],
      [0.3, 0.5],
      [0.2, 0.5],
      [0.1, 0.5]
    ];

    clf.loadDataset([
      { id: '1', label: 'vuot_phai', title: 'Vuốt Sang Phải', sequence: gestureRight },
      { id: '2', label: 'vuot_trai', title: 'Vuốt Sang Trái', sequence: gestureLeft }
    ]);

    // Test 1: Người dùng vuốt sang phải
    const inputRight = [
      [0.12, 0.51],
      [0.21, 0.49],
      [0.31, 0.50],
      [0.41, 0.52],
      [0.49, 0.50]
    ];
    const predRight = clf.predict(inputRight);
    expect(predRight.label).toBe('vuot_phai');
    expect(predRight.confidence).toBeGreaterThan(0.65);

    // Test 2: Người dùng vuốt sang trái
    const inputLeft = [
      [0.48, 0.50],
      [0.39, 0.52],
      [0.29, 0.49],
      [0.21, 0.51],
      [0.11, 0.50]
    ];
    const predLeft = clf.predict(inputLeft);
    expect(predLeft.label).toBe('vuot_trai');
    expect(predLeft.confidence).toBeGreaterThan(0.65);
  });

  it('Weighted Component DTW phân biệt chính xác cử chỉ trùng thế tay (Open Palm) nhưng khác vị trí không gian (Cằm vs Ngực)', () => {
    const clf = new DtwGestureClassifier({ k: 1 });

    // Tạo helper sinh vector 162 chiều
    const make162Seq = (wristY, fingerNoise = 0) => {
      return Array.from({ length: 6 }, (_, i) => {
        const frame = new Array(162).fill(0);
        // Cánh tay phải
        frame[10] = 1.0; // Right arm presence
        frame[11] = 0.5; // Wrist X
        frame[12] = wristY + i * 0.01; // Wrist Y
        frame[17] = 0.45;
        frame[18] = 0.5;

        // Bàn tay phải: Thế tay Xòe bàn tay (Open Palm)
        frame[157] = 1.0; // Right hand presence
        const tipOffset = 89 + 63;
        for (let t = 0; t < 5; t++) {
          frame[tipOffset + t] = 1.6 + fingerNoise; // 5 đầu ngón tay xòe
        }
        for (let j = 89; j < 89 + 63; j++) {
          frame[j] = 0.5 + fingerNoise; // Toàn bộ khớp ngón tay
        }
        return frame;
      });
    };

    // Mẫu 1: "Cảm ơn" (ở Cằm, wristY = 0.28)
    const chinSeq = make162Seq(0.28, 0);
    // Mẫu 2: "Tôi / Đại từ" (ở Ngực, wristY = 0.62)
    const chestSeq = make162Seq(0.62, 0);

    clf.loadDataset([
      { id: '1', label: 'cam_on', title: 'Cảm ơn (Cằm)', sequence: chinSeq },
      { id: '2', label: 'toi_nguc', title: 'Tôi (Ngực)', sequence: chestSeq }
    ]);

    // Test 1: Người dùng làm cử chỉ ở Cằm (wristY = 0.29), nhưng ngón tay có rung nhiễu (noise = 0.15)
    const testChinWithNoise = make162Seq(0.29, 0.15);
    const predChin = clf.predict(testChinWithNoise);

    expect(predChin.label).toBe('cam_on');
    expect(predChin.confidence).toBeGreaterThan(0.70);
    expect(predChin.margin).toBeGreaterThan(0.20);

    // Test 2: Người dùng làm cử chỉ ở Ngực (wristY = 0.61), ngón tay có rung nhiễu
    const testChestWithNoise = make162Seq(0.61, 0.15);
    const predChest = clf.predict(testChestWithNoise);

    expect(predChest.label).toBe('toi_nguc');
    expect(predChest.confidence).toBeGreaterThan(0.70);
    expect(predChest.margin).toBeGreaterThan(0.20);
  });
});

