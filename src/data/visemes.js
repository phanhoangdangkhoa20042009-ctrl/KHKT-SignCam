/**
 * Viseme & Pronunciation Definitions for Vietnamese Vowels & Phonemes
 * Giúp người câm / điếc bẩm sinh luyện phát âm bằng cách soi gương khẩu hình:
 * - So sánh độ mở hàm (jawOpen) [0.0 - 1.0]
 * - Độ bè môi / tròn môi (lipRound / lipStretch) [0.0 - 1.0]
 * - Bắt dải tần số cơ bản của giọng nói (Pitch F0: Hz)
 */

export const VIETNAMESE_VISEMES = [
  {
    id: 'phoneme_a',
    char: 'A',
    sampleWord: 'Ba / Ca',
    desc: 'Hàm mở rộng tối đa, lưỡi nằm thấp, môi thả lỏng tự nhiên',
    targetJawOpen: 0.75,
    targetLipStretch: 0.50,
    targetLipRound: 0.15,
    pitchRangeHz: [180, 260],
    visualGuide: 'Mở rộng miệng như khi bác sĩ khám họng, phát âm "Aaaa"'
  },
  {
    id: 'phoneme_o',
    char: 'O / Ô',
    sampleWord: 'Cô / Bò',
    desc: 'Môi chúm tròn về phía trước, hàm mở vừa phải',
    targetJawOpen: 0.45,
    targetLipStretch: 0.15,
    targetLipRound: 0.85,
    pitchRangeHz: [160, 240],
    visualGuide: 'Chu môi tròn như huýt sáo, phát âm "Ôooo"'
  },
  {
    id: 'phoneme_u',
    char: 'U',
    sampleWord: 'Thu / Mua',
    desc: 'Môi chúm lại rất hẹp, đẩy ra trước, hàm khép gần sát',
    targetJawOpen: 0.20,
    targetLipStretch: 0.10,
    targetLipRound: 0.95,
    pitchRangeHz: [150, 220],
    visualGuide: 'Môi chúm nhỏ tròn lại phía trước, phát âm "Uuuu"'
  },
  {
    id: 'phoneme_e',
    char: 'E / Ê',
    sampleWord: 'Mẹ / Bê',
    desc: 'Khóe môi kéo căng sang 2 bên (cười mỉm), hàm mở trung bình',
    targetJawOpen: 0.40,
    targetLipStretch: 0.80,
    targetLipRound: 0.10,
    pitchRangeHz: [200, 280],
    visualGuide: 'Kéo hai khóe miệng sang hai bên như cười nhẹ, phát âm "Êeee"'
  },
  {
    id: 'phoneme_i',
    char: 'I / Y',
    sampleWord: 'Đi / Ký',
    desc: 'Khóe môi bè sang 2 bên tối đa, hai hàm răng gần chạm nhau',
    targetJawOpen: 0.15,
    targetLipStretch: 0.90,
    targetLipRound: 0.05,
    pitchRangeHz: [220, 310],
    visualGuide: 'Hai hàm răng khép hờ, khóe môi bè căng sang hai bên, phát âm "Iiii"'
  },
  {
    id: 'phoneme_m',
    char: 'M / B',
    sampleWord: 'Mẹ / Ba',
    desc: 'Hai môi ngậm kín hoàn toàn, sau đó bật hơi nhẹ',
    targetJawOpen: 0.05,
    targetLipStretch: 0.30,
    targetLipRound: 0.20,
    pitchRangeHz: [120, 200],
    visualGuide: 'Mím chặt hai môi lại với nhau rồi mở nhẹ phát âm "Mmmm"'
  }
];
