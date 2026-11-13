/**
 * Conversational Predictor - Gợi Ý Từ Tiếp Theo Theo Ngữ Cảnh Tự Nhiên
 * Hỗ trợ người câm điếc giao tiếp hai chiều siêu tốc, gợi ý phản hồi thông minh trên giao diện
 */

const PREDICTION_GRAPH = {
  'chao': [
    { text: 'Bạn khỏe không?', token: 'ban' },
    { text: 'Rất vui được gặp', token: 'vui' },
    { text: 'Tên bạn là gì?', token: 'ten' },
    { text: 'Chúc ngày mới vui vẻ', token: 'vui' }
  ],
  'chao_ban': [
    { text: 'Hôm nay bạn khỏe không?', token: 'khoe' },
    { text: 'Rất vui được gặp bạn', token: 'vui' },
    { text: 'Có chuyện gì thế?', token: 'giup' },
    { text: 'Hẹn gặp lại nhé', token: 'tam_biet' }
  ],
  'dong_y': [
    { text: 'Cảm ơn bạn nhiều', token: 'cam_on' },
    { text: 'Cứ làm như vậy đi', token: 'ok' },
    { text: 'Tôi rất thích', token: 'like' },
    { text: 'Hẹn gặp lại', token: 'tam_biet' }
  ],
  'thumb_up': [
    { text: 'Cảm ơn bạn rất nhiều', token: 'cam_on' },
    { text: 'Hoàn toàn đồng ý', token: 'dong_y' },
    { text: 'Rất tuyệt vời', token: 'like' },
    { text: 'Tuyệt vời', token: 'ok' }
  ],
  'khong_dong_y': [
    { text: 'Tôi xin lỗi nhé', token: 'xin_loi' },
    { text: 'Cần suy nghĩ lại', token: 'suy_nghi' },
    { text: 'Tôi không thích việc này', token: 'dislike' }
  ],
  'ok': [
    { text: 'Cảm ơn bạn', token: 'cam_on' },
    { text: 'Tuyệt vời', token: 'like' },
    { text: 'Tạm biệt nhé', token: 'tam_biet' }
  ],
  'like': [
    { text: 'Tôi đồng ý', token: 'dong_y' },
    { text: 'Cảm ơn bạn nhiều', token: 'cam_on' },
    { text: 'Rất vui vẻ', token: 'vui' }
  ],
  'cam_on': [
    { text: 'Rất nhiều', token: 'nhieu' },
    { text: 'Bạn tốt bụng quá', token: 'tot' },
    { text: 'Không có gì đâu', token: 'khong_sao' },
    { text: 'Hẹn gặp lại nhé', token: 'tam_biet' }
  ],
  'xin_loi': [
    { text: 'Không sao đâu bạn', token: 'khong_sao' },
    { text: 'Tôi sơ ý quá', token: 'so_y' },
    { text: 'Cảm ơn bạn đã thông cảm', token: 'cam_on' }
  ],
  'tam_biet': [
    { text: 'Hẹn sớm gặp lại', token: 'hen_gap_lai' },
    { text: 'Chúc thượng lộ bình an', token: 'peace' },
    { text: 'Cảm ơn bạn rất nhiều', token: 'cam_on' }
  ],
  'cuu': [
    { text: 'Tôi bị đau', token: 'dau' },
    { text: 'Gọi bác sĩ giúp', token: 'bac_si' },
    { text: 'Cần xe cấp cứu 115', token: 'cap_cuu' },
    { text: 'Đưa đi bệnh viện', token: 'benh_vien' }
  ],
  'dau': [
    { text: 'Đau đầu dữ dội', token: 'dau_dau' },
    { text: 'Đau bụng quằn quại', token: 'dau_bung' },
    { text: 'Cần uống thuốc', token: 'thuoc' },
    { text: 'Đến bệnh viện khám', token: 'benh_vien' }
  ],
  'dau_dau': [
    { text: 'Cần thuốc giảm đau', token: 'thuoc' },
    { text: 'Muốn nằm nghỉ ngơi', token: 'ngu' },
    { text: 'Cho tôi xin cốc nước', token: 'uong' }
  ],
  'dau_bung': [
    { text: 'Cần uống thuốc', token: 'thuoc' },
    { text: 'Chỉ lối vào nhà vệ sinh', token: 've_sinh' },
    { text: 'Đi bệnh viện khám', token: 'benh_vien' }
  ],
  'sot': [
    { text: 'Cần thuốc hạ sốt', token: 'thuoc' },
    { text: 'Cho tôi xin nước uống', token: 'uong' },
    { text: 'Tôi bị mệt rã rời', token: 'met' }
  ],
  'thuoc': [
    { text: 'Hiệu thuốc ở đâu?', token: 'o_dau' },
    { text: 'Cảm ơn bạn', token: 'cam_on' },
    { text: 'Cho tôi cốc nước lọc', token: 'uong' }
  ],
  'doi': [
    { text: 'Muốn ăn cơm', token: 'an' },
    { text: 'Muốn uống nước', token: 'uong' },
    { text: 'Mua bánh mì', token: 'banh' }
  ],
  'an': [
    { text: 'Ăn cơm trưa / tối', token: 'com' },
    { text: 'Món ăn ngon lắm', token: 'ngon' },
    { text: 'Tôi no rồi, cảm ơn', token: 'cam_on' }
  ],
  'uong': [
    { text: 'Xin một ly nước lọc', token: 'nuoc_loc' },
    { text: 'Cốc nước ấm', token: 'nuoc_am' },
    { text: 'Cảm ơn bạn', token: 'cam_on' }
  ],
  've_sinh': [
    { text: 'Ở hướng nào vậy ạ?', token: 'o_dau' },
    { text: 'Gần đây không?', token: 'gan' },
    { text: 'Cảm ơn bạn rất nhiều', token: 'cam_on' }
  ],
  'yeu': [
    { text: 'Con yêu bố mẹ', token: 'me' },
    { text: 'Yêu quý bạn bè', token: 'ban' },
    { text: 'Biết ơn thầy cô', token: 'thay_co' }
  ],
  'iloveyou': [
    { text: 'Cảm ơn mọi người', token: 'cam_on' },
    { text: 'Chúc luôn bình an', token: 'peace' },
    { text: 'Rất hạnh phúc', token: 'vui' }
  ],
  'khoe': [
    { text: 'Cảm ơn bạn đã hỏi', token: 'cam_on' },
    { text: 'Còn bạn thế nào?', token: 'ban' },
    { text: 'Rất vui được gặp', token: 'vui' }
  ],
  'met': [
    { text: 'Muốn nghỉ ngơi một chút', token: 'ngu' },
    { text: 'Cho tôi xin cốc nước', token: 'uong' },
    { text: 'Cần tìm chỗ ngồi', token: 'cho_ngoi' }
  ]
};

// Gợi ý mặc định khi bắt đầu cuộc trò chuyện
const DEFAULT_SUGGESTIONS = [
  { text: 'Xin chào', token: 'chao' },
  { text: 'Tôi đồng ý', token: 'dong_y' },
  { text: 'Cảm ơn', token: 'cam_on' },
  { text: 'Tôi cần giúp đỡ', token: 'giup' },
  { text: 'Cứu tôi với', token: 'cuu' },
  { text: 'Tôi muốn ăn / uống', token: 'an' }
];

export class ConversationalPredictor {
  /**
   * Lấy danh sách gợi ý từ tiếp theo dựa trên từ vừa phát hiện
   */
  static getSuggestions(lastToken) {
    if (!lastToken) return DEFAULT_SUGGESTIONS;
    const key = lastToken.toLowerCase().trim();
    return PREDICTION_GRAPH[key] || DEFAULT_SUGGESTIONS;
  }
}

// Bảng xác suất chuyển tiếp n-gram tiếng Việt nén cho giao tiếp VSL
export const NGRAM_PROBABILITIES = {
  'uong': { 'nuoc': 0.85, 'thuoc': 0.12, 'com': 0.01, 'luoc': 0.001 },
  'an': { 'com': 0.75, 'banh_mi': 0.15, 'nuoc': 0.05, 'thuoc': 0.02 },
  'di': { 'benh_vien': 0.45, 've_sinh': 0.35, 'kham_benh': 0.15 },
  'dau': { 'dau': 0.40, 'bung': 0.35, 'met': 0.20 },
  'cuu': { 'toi': 0.65, 'bac_si': 0.20, 'cap_cuu': 0.15 },
  'xin': { 'chao': 0.50, 'loi': 0.30, 'phep': 0.10, 'cam_on': 0.10 },
  'cam_on': { 'ban': 0.70, 'nhieu': 0.25 },
  'tam': { 'biet': 0.90 }
};

/**
 * Task 4.2 (Ý tưởng 17): Bộ giải mã ngữ cảnh Beam Search với N-gram tiếng Việt nén
 * Kết hợp xác suất thị giác P_vision và xác suất chuyển tiếp mô hình ngôn ngữ P_LM:
 *   Score(W) = sum( 0.65 * log P_vision + 0.35 * log P_LM )
 */
export class BeamSearchDecoder {
  constructor(options = {}) {
    this.beamWidth = options.beamWidth || 4;
    this.alphaVision = options.alphaVision !== undefined ? options.alphaVision : 0.65;
    this.betaLM = options.betaLM !== undefined ? options.betaLM : 0.35;
    this.ngramTable = options.ngramTable || NGRAM_PROBABILITIES;
  }

  getLmProbability(prevWord, currWord) {
    if (!prevWord) return 0.10;
    const transitions = this.ngramTable[prevWord];
    if (transitions && transitions[currWord] !== undefined) {
      return transitions[currWord];
    }
    return 0.01;
  }

  decode(candidateSteps) {
    if (!Array.isArray(candidateSteps) || candidateSteps.length === 0) {
      return [];
    }

    let beams = [{ tokens: [], score: 0 }];

    for (const stepCandidates of candidateSteps) {
      const newBeams = [];

      for (const beam of beams) {
        const prevToken = beam.tokens[beam.tokens.length - 1] || null;

        for (const candidate of stepCandidates) {
          const visionProb = Math.max(1e-6, candidate.prob);
          const lmProb = Math.max(1e-6, this.getLmProbability(prevToken, candidate.token));

          const stepScore = this.alphaVision * Math.log(visionProb) + this.betaLM * Math.log(lmProb);
          newBeams.push({
            tokens: [...beam.tokens, candidate.token],
            score: beam.score + stepScore
          });
        }
      }

      newBeams.sort((a, b) => b.score - a.score);
      beams = newBeams.slice(0, this.beamWidth);
    }

    return beams;
  }
}

