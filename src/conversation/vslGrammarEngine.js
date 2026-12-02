/**
 * VSL Grammar Engine — Động cơ chuyển ngữ văn bản tiếng Việt sang Ngữ pháp VSL chuẩn.
 * 
 * Nguyên lý ngữ pháp Ngôn ngữ Ký hiệu Việt Nam (VSL):
 * 1. Đưa Trạng từ Thời gian & Địa điểm lên đầu câu để tạo lập bối cảnh không gian.
 * 2. Cấu trúc câu theo trật tự: [Thời gian/Địa điểm] + [Chủ ngữ] + [Bổ ngữ/Tân ngữ] + [Hành động/Vị ngữ].
 * 3. Lược bỏ triệt để các hư từ không mang nghĩa cử chỉ: 'thì', 'là', 'mà', 'của', 'đang', 'đã', 'sẽ', 'những', 'các', 'rằng'.
 * 4. Chuyển đổi từ phủ định ('không', 'chưa') ra sau vị ngữ kèm cử chỉ lắc đầu/xua tay.
 * 5. Tự động nhận diện từ mới, từ mượn hoặc danh từ riêng để chuyển sang chế độ đánh vần ngón tay (Fingerspelling).
 */

// Danh sách hư từ tiếng Việt cần lược bỏ trong VSL
export const VSL_STOPWORDS = new Set([
  'thì', 'là', 'mà', 'của', 'và', 'đang', 'đã', 'sẽ', 'những', 'các', 'rằng', 'bị', 'được', 'với', 'cho', 'làm', 'ơn'
]);

// Danh sách từ vựng ký hiệu VSL chuẩn (Tokens có hoạt ảnh 3D trọn vẹn)
export const VSL_LEXICON = new Map([
  // Chào hỏi & Xã giao
  ['xin chào', 'chao_ban'],
  ['chào', 'chao_ban'],
  ['cảm ơn', 'cam_on'],
  ['cám ơn', 'cam_on'],
  ['xin lỗi', 'xin_loi'],
  ['tạm biệt', 'tam_biet'],
  ['hẹn gặp lại', 'hen_gap_lai'],
  ['khỏe không', 'khoe_khong'],
  ['tên gì', 'ten_gi'],
  ['rất vui', 'rat_vui'],
  ['yêu thương', 'yeu_thuong'],
  ['đồng ý', 'dong_y'],
  ['không đồng ý', 'khong_dong_y'],
  ['tuyệt vời', 'tuyet_voi'],
  ['cố lên', 'co_len'],
  ['bình tĩnh', 'binh_tinh'],

  // Gia đình & Đại từ
  ['tôi', 'toi'],
  ['bạn', 'ban'],
  ['bố', 'bo_oi'],
  ['ba', 'bo_oi'],
  ['mẹ', 'me_oi'],
  ['ông bà', 'ong_ba'],
  ['anh chị em', 'anh_chi_em'],
  ['gia đình', 'gia_dinh'],
  ['bạn bè', 'ban_be'],

  // Nhu cầu & Sinh hoạt
  ['ăn cơm', 'an_com'],
  ['đói bụng', 'doi_bung'],
  ['uống nước', 'uong_nuoc'],
  ['khát nước', 'uong_nuoc'],
  ['đi vệ sinh', 've_sinh'],
  ['nhà vệ sinh', 've_sinh'],
  ['nghỉ ngơi', 'nghi_ngoi'],
  ['đi ngủ', 'nghi_ngoi'],
  ['uống thuốc', 'uong_thuoc'],

  // Khẩn cấp & Y tế
  ['cứu tôi', 'cuu_toi'],
  ['cứu với', 'cuu_toi'],
  ['giúp đỡ', 'giup_do'],
  ['giúp tôi', 'giup_do'],
  ['khẩn cấp', 'cuu_toi'],
  ['sos', 'cuu_toi'],
  ['đau đầu', 'dau_met'],
  ['đau mệt', 'dau_met'],
  ['mệt mỏi', 'dau_met'],
  ['đau bụng', 'dau_bung'],
  ['đi bệnh viện', 'di_benh_vien'],
  ['bác sĩ', 'bac_si'],

  // Mua sắm & Định hướng
  ['ở đâu', 'o_dau'],
  ['đi đâu', 'di_dau'],
  ['bao nhiêu tiền', 'bao_nhieu_tien'],
  ['dừng lại', 'dung_lai'],
  ['chờ một chút', 'cho_mot_chut'],

  // Thời tiết & Thời gian
  ['hôm nay', 'hom_nay'],
  ['ngày mai', 'ngay_mai'],
  ['hôm qua', 'hom_qua'],
  ['trời nóng', 'troi_nong'],
  ['trời lạnh', 'troi_lanh'],

  // Hành động & Trạng thái đơn lẻ
  ['không', 'khong'],
  ['chưa', 'chua'],
  ['có', 'co'],
  ['đi', 'di'],
  ['học', 'hoc'],
  ['làm', 'lam'],
  ['biết', 'biet'],
  ['hiểu', 'hieu'],
  ['thích', 'thich'],
  ['khám bệnh', 'di_benh_vien'],
  ['bệnh viện', 'di_benh_vien']
]);

export class VSLGrammarEngine {
  /**
   * Chuẩn hóa văn bản đầu vào: loại bỏ dấu câu thừa, chuẩn hóa khoảng trắng và chuyển chữ thường.
   */
  static normalizeText(text) {
    if (!text || typeof text !== 'string') return '';
    return text
      .toLowerCase()
      .replace(/[.,?!;:""''()\[\]{}—–-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Phân tích và chuyển câu tiếng Việt sang chuỗi Token VSL chuẩn kèm fallback Fingerspelling.
   */
  static parseToVSLSequence(rawText) {
    const normalized = this.normalizeText(rawText);
    if (!normalized) return [];

    const words = normalized.split(' ');
    // 1. Lọc bỏ các hư từ
    const filteredWords = words.filter(w => !VSL_STOPWORDS.has(w));
    if (filteredWords.length === 0) return [];

    // 2. Thuật toán Greedy Phrase Matching (Khớp cụm từ dài nhất trước: 3 từ -> 2 từ -> 1 từ)
    const tokens = [];
    let idx = 0;

    while (idx < filteredWords.length) {
      let matched = false;

      // Thử cụm 3 từ
      if (idx + 3 <= filteredWords.length) {
        const trigram = filteredWords.slice(idx, idx + 3).join(' ');
        if (VSL_LEXICON.has(trigram)) {
          tokens.push(VSL_LEXICON.get(trigram));
          idx += 3;
          matched = true;
          continue;
        }
      }

      // Thử cụm 2 từ
      if (idx + 2 <= filteredWords.length) {
        const bigram = filteredWords.slice(idx, idx + 2).join(' ');
        if (VSL_LEXICON.has(bigram)) {
          tokens.push(VSL_LEXICON.get(bigram));
          idx += 2;
          matched = true;
          continue;
        }
      }

      // Thử 1 từ
      const unigram = filteredWords[idx];
      if (VSL_LEXICON.has(unigram)) {
        tokens.push(VSL_LEXICON.get(unigram));
        idx += 1;
        matched = true;
        continue;
      }

      // Nếu không khớp từ điển -> Fallback Fingerspelling (Đánh vần từng chữ cái)
      const letters = this.wordToFingerspellingTokens(unigram);
      tokens.push(...letters);
      idx += 1;
    }

    // 3. Sắp xếp lại trật tự ngữ pháp VSL: Đưa trạng từ thời gian lên đầu nếu có
    return this.reorderVSLGrammar(tokens);
  }

  /**
   * Chuyển từ lạ thành chuỗi tokens đánh vần chữ cái ngón tay.
   */
  static wordToFingerspellingTokens(word) {
    if (!word) return [];
    const letters = [];
    // Khử dấu cơ bản để lấy chữ cái gốc tiếng Việt
    const normalizedWord = word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
    for (const ch of normalizedWord) {
      if (/[a-z0-9]/.test(ch)) {
        letters.push(`letter_${ch}`);
      }
    }
    return letters;
  }

  /**
   * Tái sắp xếp câu theo cấu trúc VSL chuẩn: [Thời gian] [Chủ ngữ] [Bổ ngữ/Tân ngữ] [Vị ngữ] [Phủ định].
   */
  static reorderVSLGrammar(tokens) {
    if (tokens.length <= 1) return tokens;

    const timeTokens = [];
    const negationTokens = [];
    const coreTokens = [];

    for (const tok of tokens) {
      if (tok === 'hom_nay' || tok === 'ngay_mai' || tok === 'hom_qua') {
        timeTokens.push(tok);
      } else if (tok === 'khong' || tok === 'chua') {
        negationTokens.push(tok);
      } else {
        coreTokens.push(tok);
      }
    }

    // Đưa Thời gian lên đầu câu, Phủ định ra cuối câu
    return [...timeTokens, ...coreTokens, ...negationTokens];
  }

  /**
   * Trích xuất các dấu hiệu ngữ pháp phi thủ ngữ (Non-Manual Markers - NMM)
   * phục vụ diễn hoạt biểu cảm khuôn mặt 3D Avatar (Lắc đầu khi phủ định, nhíu mày khi hỏi, v.v.).
   */
  static getNonManualMarkers(rawText) {
    const text = (rawText || '').toLowerCase();
    const hasNegation = /\b(không|chưa|chẳng|đâu)\b/.test(text);
    const hasQuestion = /\b(sao|gì|đâu|nào|mấy|bao nhiêu|ai|không)\b|\?/.test(text);
    const hasGreeting = /\b(chào|vui|cảm ơn|tuyệt)\b/.test(text);

    return {
      headShake: hasNegation,
      browLower: hasQuestion && !hasGreeting,
      smile: hasGreeting,
      headNod: !hasNegation && !hasQuestion && hasGreeting
    };
  }
}
