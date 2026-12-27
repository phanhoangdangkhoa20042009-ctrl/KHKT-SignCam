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

// Danh sách hư từ tiếng Việt cần lược bỏ trong VSL (KHÔNG chứa 'làm' để tránh xung đột với động từ 'làm' và cụm 'làm ơn', 'làm quen', 'làm bài tập')
export const VSL_STOPWORDS = new Set([
  'một', 'cái', 'chiếc', 'thì', 'là', 'mà', 'của', 'và', 'đang', 'đã', 'sẽ',
  'những', 'các', 'rằng', 'bị', 'được', 'với', 'cho', 'để', 'rồi', 'ở', 'tại', 'ơn'
]);

const GRAMMAR_TIME_TOKENS = new Set([
  'hom_nay', 'ngay_mai', 'hom_qua', 'bay_gio', 'nam_ngoai', 'moi_ngay',
  'buoi_chieu', 'buoi_trua', 'cuoi_thang', 'thoi_gian',
  'mua_dong', 'mua_xuan', 'mua_thu'
]);

const GRAMMAR_NEGATION_TOKENS = new Set([
  'khong', 'chua', 'dung_phu_dinh', 'khong_dong_y',
  'khong_cho', 'khong_nen', 'khong_nghe_loi', 'khong_ngon', 'khong_quen', 'tu_choi'
]);

const GRAMMAR_QUESTION_TOKENS = new Set([
  'o_dau', 'bao_nhieu_tien', 'ten_gi', 'khoe_khong', 'di_dau', 'hieu_khong', 'thich_khong',
  'ai', 'ban_an_com_roi_chua', 'ban_bao_nhieu_tuoi', 'ban_dang_lam_gi', 'ban_di_dau_vay',
  'ban_khong', 'bay_gio_ban_co_ban_khong', 'biet_khong', 'buon_khong', 'can_khong',
  'cua_ai', 'dung_khong', 'duoc_khong', 'may_bao_nhieu', 'may_tuoi', 'phai_khong',
  'ranh_khong', 'roi_hay_chua', 'tai_sao', 'thu_may', '1_ly_ca_phe_gia_bao_nhieu_tien'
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
  ['làm ơn cứu tôi với', 'cuu_toi'],
  ['làm ơn cứu tôi', 'cuu_toi'],
  ['cứu tôi với', 'cuu_toi'],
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

  // Hành động, Định hướng, Ẩm thực & Trạng thái đời thường
  ['không', 'khong'],
  ['chưa', 'chua'],
  ['đừng', 'khong'],
  ['có', 'co'],
  ['đi', 'di'],
  ['học', 'hoc'],
  ['lớp', 'lop_hoc'],
  ['làm', 'lam'],
  ['mua', 'ban_hang'],
  ['sống', 'gia_dinh'],
  ['áo', 'mac_quan_ao'],
  ['màu', 'cau_vong'],
  ['bánh mì', 'banh_mi'],
  ['hiệu thuốc', 'hieu_thuoc'],
  ['ngữ văn', 'ngu_van'],
  ['bên trái', 'ben_trai'],
  ['bên phải', 'ben_phai'],
  ['năm ngoái', 'nam_ngoai'],
  ['bầu trời', 'bau_troi'],
  ['đẹp', 'dep_dep_de'],
  ['bạn bao nhiêu tuổi', 'ban_bao_nhieu_tuoi'],
  ['đi học', 'hoc_tap'],
  ['biết', 'biet'],
  ['hiểu', 'hieu'],
  ['thích', 'thich'],
  ['khám bệnh', 'kham_benh'],
  ['bệnh viện', 'di_benh_vien'],

  // Nhà cửa & đồ gia dụng (tìm đồ cục bộ)
  ['chai nước', 'bottle'],
  ['cái chai', 'bottle'],
  ['chai', 'bottle'],
  ['cái ly', 'cup'],
  ['cốc', 'cup'],
  ['ly', 'cup'],
  ['điện thoại', 'phone'],
  ['máy điện thoại', 'phone'],
  ['dt', 'phone'],
  ['cái ghế', 'chair'],
  ['ghế', 'chair'],
  ['cái bàn', 'table'],
  ['bàn', 'table'],
  ['cái ba lô', 'backpack'],
  ['ba lô', 'backpack'],
  ['túi xách', 'backpack'],
  ['cái bàn chải', 'toothbrush'],
  ['bàn chải', 'toothbrush'],
  ['chổi đánh răng', 'toothbrush'],
  ['cái kem đánh răng', 'toothpaste'],
  ['kem đánh răng', 'toothpaste'],
  ['cái khăn', 'towel'],
  ['khăn', 'towel'],
  ['khăn mặt', 'towel'],
  ['cái xà phòng', 'soap'],
  ['xà phòng', 'soap'],
  ['cái giấy ve sinh', 'tissue'],
  ['giấy vệ sinh', 'tissue'],
  ['khăn giấy', 'tissue'],
  ['cái sunglasses', 'sunglasses'],
  ['kính mắt', 'sunglasses'],
  ['kính râm', 'sunglasses'],
  ['cái đồng hồ', 'watch'],
  ['đồng hồ', 'watch'],
  ['cái nón', 'hat'],
  ['nón', 'hat'],
  ['cái áo khoác', 'coat'],
  ['áo khoác', 'coat'],
  ['cái giày', 'shoe'],
  ['giày', 'shoe'],
  ['dép', 'shoe'],
  ['cái sách', 'book'],
  ['sách', 'book'],
  ['cái bút', 'pen'],
  ['bút', 'pen'],
  ['bút bi', 'pen'],
  ['cái bút chì', 'pencil'],
  ['bút chì', 'pencil'],
  ['cái sách ghi', 'notebook'],
  ['sách ghi', 'notebook'],
  ['túi', 'bag'],
  ['cái túi', 'bag'],
  ['cái chìa khóa', 'key'],
  ['chìa khóa', 'key'],
  ['tai nghe', 'headphone'],
  ['cái tai nghe', 'headphone'],
  ['cái sạc', 'charger'],
  ['sạc điện thoại', 'charger'],
  ['cái dây sạc', 'cable'],
  ['dây sạc', 'cable'],
  ['cái gương', 'mirror'],
  ['gương', 'mirror'],
  ['cái áo khoác', 'coat'],
  ['cái dây eo', 'belt'],
  ['dây eo', 'belt'],
  ['cái nhẫn', 'ring'],
  ['nhẫn', 'ring'],
  ['cái dây chuyền', 'necklace'],
  ['dây chuyền', 'necklace'],
  ['cái vu tai', 'earring'],
  ['vu tai', 'earring'],
  ['cái đĩa', 'plate'],
  ['đĩa', 'plate'],
  ['cái bát', 'bowl'],
  ['bát', 'bowl'],
  ['cái chén', 'bowl'],
  ['chén', 'bowl'],
  ['cái thìa', 'spoon'],
  ['thìa', 'spoon'],
  ['cái nĩa', 'fork'],
  ['nĩa', 'fork'],
  ['cái dao', 'knife'],
  ['dao', 'knife'],
  ['cái đũa', 'chopsticks'],
  ['đũa', 'chopsticks'],

  // Gia đình & đại từ mở rộng
  ['cha', 'bo_oi'],
  ['bố', 'bo_oi'],
  ['mẹ', 'me_oi'],
  ['bà', 'ong_ba'],
  ['ông', 'ong_ba'],
  ['anh', 'anh_chi_em'],
  ['chị', 'anh_chi_em'],
  ['em', 'anh_chi_em'],

  // Cảm xúc & phản hồi
  ['buồn', 'buon'],
  ['vui', 'vui'],
  ['tuyệt vời', 'tuyet_voi'],
  ['bình tĩnh', 'binh_tinh'],
  ['cố lên', 'co_len'],
  ['đồng ý', 'dong_y'],
  ['không đồng ý', 'khong_dong_y'],

  // Thời gian & ngày lễ
  ['hôm nay', 'hom_nay'],
  ['ngày mai', 'ngay_mai'],
  ['hôm qua', 'hom_qua'],
  ['trời nóng', 'troi_nong'],
  ['trời lạnh', 'troi_lanh'],
  ['mùa đông', 'mua_dong'],
  ['mùa xuân', 'mua_xuan'],
  ['mùa thu', 'mua_thu'],

  // Câu hỏi & định hướng
  ['ở đâu', 'o_dau'],
  ['đi đâu', 'di_dau'],
  ['bao nhiêu tiền', 'bao_nhieu_tien'],
  ['tên gì', 'ten_gi'],
  ['bạn khỏe không', 'khoe_khong'],
  ['hiểu không', 'hieu_khong'],
  ['thích không', 'thich_khong'],

  // Cấp thiết & y tế
  ['cứu tôi', 'cuu_toi'],
  ['giúp đỡ', 'giup_do'],
  ['cần giúp đỡ', 'giup_do'],
  ['giúp tôi', 'giup_do'],
  ['giúp tôi với', 'giup_toi'],
  ['cứu tôi với', 'cuu_toi'],
  ['khẩn cấp', 'cuu_toi'],
  ['SOS', 'cuu_toi'],
  ['đau đầu', 'dau_met'],
  ['đau mệt', 'dau_met'],
  ['mệt mỏi', 'dau_met'],
  ['đau bụng', 'dau_bung'],
  ['đi bệnh viện', 'di_benh_vien'],
  ['bác sĩ', 'bac_si'],
  ['cần bác sĩ', 'bac_si'],
  ['uống thuốc', 'uong_thuoc'],

  // Ăn uống & mua sắm
  ['muốn ăn cơm', 'an_com'],
  ['ăn cơm', 'an_com'],
  ['đói bụng', 'doi_bung'],
  ['muốn ăn', 'doi_bung'],
  ['uống nước', 'uong_nuoc'],
  ['khát nước', 'uong_nuoc'],
  ['đi vệ sinh', 've_sinh'],
  ['nhà vệ sinh', 've_sinh'],
  ['nghỉ ngơi', 'nghi_ngoi'],
  ['đi ngủ', 'nghi_ngoi'],
  ['mệt / cần nghỉ ngơi', 'met_moi'],
  ['tôi yêu bạn', 'yeu_thuong'],
  ['yêu thương', 'yeu_thuong'],
  ['chào bạn', 'chao_ban'],
  ['xin chào', 'chao_ban'],
  ['cảm ơn', 'cam_on'],
  ['cám ơn', 'cam_on'],
  ['xin lỗi', 'xin_loi'],
  ['tạm biệt', 'tam_biet'],
  ['hẹn gặp lại', 'hen_gap_lai'],
  ['rất vui được gặp', 'rat_vui'],
  ['bạn bè', 'ban_be'],
  ['ba / mẹ', 'me_oi'],
  ['chờ một chút', 'cho_mot_chut'],
  ['đóng cửa', 'dung_lai'],
  ['dừng lại', 'dung_lai'],
  ['stop', 'dung_lai'],

  // Thủ ngữ chữ cái (fingerspelling)
  ['chữ A', 'letter_a'],
  ['chữ B', 'letter_b'],
  ['chữ C', 'letter_c'],
  ['chữ D', 'letter_d'],
  ['chữ E', 'letter_e'],
  ['chữ F', 'letter_f'],
  ['chữ G', 'letter_g'],
  ['chữ H', 'letter_h'],
  ['chữ I', 'letter_i'],
  ['chữ J', 'letter_j'],
  ['chữ K', 'letter_k'],
  ['chữ L', 'letter_l'],
  ['chữ M', 'letter_m'],
  ['chữ N', 'letter_n'],
  ['chữ O', 'letter_o'],
  ['chữ P', 'letter_p'],
  ['chữ Q', 'letter_q'],
  ['chữ R', 'letter_r'],
  ['chữ S', 'letter_s'],
  ['chữ T', 'letter_t'],
  ['chữ U', 'letter_u'],
  ['chữ V', 'letter_v'],
  ['chữ W', 'letter_w'],
  ['chữ X', 'letter_x'],
  ['chữ Y', 'letter_y'],
  ['chữ Z', 'letter_z']
]);

let _attachedParser = null;

export class VSLGrammarEngine {
  /**
   * Kết nối bộ phân tích từ điển đầy đủ (curated + 321 motion library) từ `vietnameseToSignParser.js`
   * mà không tạo vòng lặp phụ thuộc lúc khởi tạo module.
   */
  static attachParser(parserFn) {
    _attachedParser = typeof parserFn === 'function' ? parserFn : null;
  }

  /**
   * Chuẩn hóa văn bản đầu vào: loại bỏ dấu câu thừa, chuẩn hóa khoảng trắng và chuyển chữ thường.
   */
  static normalizeText(text) {
    if (!text || typeof text !== 'string') return '';
    return text
      .normalize('NFC')
      .toLowerCase()
      .replace(/[.,?!;:""''()\[\]{}—–-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Tách câu ghép/đa câu thành các mệnh đề độc lập để đảo ngữ pháp VSL đúng từng mệnh đề.
   */
  static splitClauses(rawText) {
    if (!rawText || typeof rawText !== 'string') return [];
    const clean = rawText.normalize('NFC').trim();
    if (!clean) return [];
    const sentences = clean.split(/[.!?;]+/).map((s) => s.trim()).filter(Boolean);
    const clauses = [];
    for (const sent of sentences) {
      for (const part of sent.split(/\s*,\s*/).map((s) => s.trim()).filter(Boolean)) {
        const subParts = part.split(/\s+(?:nhưng|nên|còn)\s+/iu).map((s) => s.trim()).filter(Boolean);
        clauses.push(...subParts);
      }
    }
    return clauses.length > 0 ? clauses : [clean];
  }

  /**
   * Phân tích và chuyển câu tiếng Việt sang chuỗi Token VSL chuẩn theo từng mệnh đề kèm fallback Fingerspelling.
   */
  static parseToVSLSequence(rawText) {
    if (!rawText || typeof rawText !== 'string' || !rawText.trim()) return [];

    if (_attachedParser) {
      const parsed = _attachedParser(rawText, { vslGrammar: true, deduplicateConsecutive: false });
      return Array.isArray(parsed?.tokens) ? parsed.tokens : [];
    }

    const clauses = this.splitClauses(rawText);
    const allTokens = [];

    for (const clause of clauses) {
      const normalized = this.normalizeText(clause);
      if (!normalized) continue;

      const words = normalized.split(' ').filter(Boolean);
      if (words.length === 0) continue;

      // Thuật toán Greedy Phrase Matching TRƯỚC khi lược bỏ hư từ (tránh gãy cụm 'làm ơn', 'cứu tôi với', 'bạn bao nhiêu tuổi')
      const clauseTokens = [];
      let idx = 0;

      while (idx < words.length) {
        let matched = false;
        const maxN = Math.min(5, words.length - idx);
        for (let n = maxN; n >= 2; n--) {
          const phrase = words.slice(idx, idx + n).join(' ');
          if (VSL_LEXICON.has(phrase)) {
            clauseTokens.push(VSL_LEXICON.get(phrase));
            idx += n;
            matched = true;
            break;
          }
        }
        if (matched) continue;

        const unigram = words[idx];
        if (VSL_LEXICON.has(unigram)) {
          clauseTokens.push(VSL_LEXICON.get(unigram));
          idx += 1;
          continue;
        }
        if (VSL_STOPWORDS.has(unigram)) {
          idx += 1;
          continue;
        }

        const letters = this.wordToFingerspellingTokens(unigram);
        clauseTokens.push(...letters);
        idx += 1;
      }

      allTokens.push(...this.reorderVSLGrammar(clauseTokens));
    }

    return allTokens;
  }

  /**
   * Chuyển từ lạ thành chuỗi tokens đánh vần chữ cái ngón tay.
   */
  static wordToFingerspellingTokens(word) {
    if (!word) return [];
    const letters = [];
    const normalizedWord = word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
    for (const ch of normalizedWord) {
      if (/[a-z0-9]/.test(ch)) {
        letters.push(`letter_${ch}`);
      }
    }
    return letters;
  }

  /**
   * Tái sắp xếp 1 mệnh đề theo cấu trúc VSL chuẩn:
   * [Thời gian] -> [Chủ ngữ / Tân ngữ / Vị ngữ] -> [Phủ định] -> [Nghi vấn WH-Question].
   */
  static reorderVSLGrammar(tokens) {
    if (!Array.isArray(tokens) || tokens.length <= 1) return Array.isArray(tokens) ? tokens : [];

    const timeTokens = [];
    const coreTokens = [];
    const negationTokens = [];
    const questionTokens = [];

    for (const tok of tokens) {
      if (GRAMMAR_TIME_TOKENS.has(tok)) {
        timeTokens.push(tok);
      } else if (GRAMMAR_QUESTION_TOKENS.has(tok)) {
        questionTokens.push(tok);
      } else if (GRAMMAR_NEGATION_TOKENS.has(tok)) {
        negationTokens.push(tok);
      } else {
        coreTokens.push(tok);
      }
    }

    return [...timeTokens, ...coreTokens, ...negationTokens, ...questionTokens];
  }

  /**
   * Trích xuất các dấu hiệu ngữ pháp phi thủ ngữ (Non-Manual Markers - NMM)
   * phục vụ diễn hoạt biểu cảm khuôn mặt 3D Avatar (Lắc đầu khi phủ định, nhíu mày khi hỏi, v.v.).
   */
  static getNonManualMarkers(rawText) {
    const text = String(rawText || '').normalize('NFC').toLowerCase();
    const hasNegation = /(?:^|[\s.,?!;:])(không|chưa|chẳng|đừng|chả)(?=$|[\s.,?!;:])/u.test(text);
    const hasQuestion = /(?:^|[\s.,?!;:])(sao|gì|ở đâu|đi đâu|đâu|nào|mấy|bao nhiêu|ai|phải không|khỏe không|hiểu không|thích không)(?=$|[\s.,?!;:])/u.test(text) || text.includes('?');
    const hasGreeting = /(?:^|[\s.,?!;:])(chào|vui|cảm ơn|cám ơn|tuyệt)(?=$|[\s.,?!;:])/u.test(text);

    return {
      headShake: hasNegation,
      browLower: hasQuestion && !hasGreeting,
      smile: hasGreeting,
      headNod: !hasNegation && !hasQuestion && hasGreeting
    };
  }
}
