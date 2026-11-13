/**
 * VietnameseToSignParser: Bộ phân tích cú pháp tiếng Việt sang chuỗi VSL Gloss
 * Phục vụ Robot / 3D Avatar múa tay biểu thị ngôn ngữ ký hiệu theo giọng nói thời gian thực.
 * - Chuẩn hóa câu nói tiếng Việt thành chuỗi từ tố thủ ngữ VSL chuẩn.
 * - Khớp các cụm từ ghép, từ đồng nghĩa và từ đàm thoại thiết yếu.
 * - Tự động nhận diện tên riêng hoặc từ lạ để chuyển thành đánh vần ngón tay (Fingerspelling).
 */

// Bảng tra cứu từ ngữ / cụm từ ghép tiếng Việt sang Token VSL chuẩn
export const VSL_PHRASE_DICTIONARY = [
  // Cụm 4-3 từ ưu tiên khớp trước
  { phrases: ['xin chào bạn', 'chào bạn nhé', 'xin chào'], token: 'chao_ban' },
  { phrases: ['cảm ơn bạn rất nhiều', 'cảm ơn bạn', 'cám ơn bạn', 'cảm ơn', 'cám ơn'], token: 'cam_on' },
  { phrases: ['tôi xin lỗi bạn', 'xin lỗi bạn', 'tôi xin lỗi', 'xin lỗi'], token: 'xin_loi' },
  { phrases: ['tạm biệt hẹn gặp lại', 'tạm biệt bạn', 'tạm biệt'], token: 'tam_biet' },
  { phrases: ['bạn có khỏe không', 'hôm nay bạn khỏe không', 'bạn khỏe không', 'khỏe không'], token: 'khoe_khong' },
  { phrases: ['bạn tên là gì', 'xin hỏi bạn tên gì', 'bạn tên gì', 'tên là gì', 'tên là'], token: 'ten_gi' },
  { phrases: ['làm ơn cứu tôi với', 'cứu tôi với', 'cứu tôi', 'cứu với', 'khẩn cấp'], token: 'cuu_toi' },
  { phrases: ['tôi muốn uống nước', 'muốn uống nước', 'uống nước'], token: 'uong_nuoc' },
  { phrases: ['tôi muốn ăn cơm', 'muốn ăn cơm', 'ăn cơm', 'đói bụng', 'tôi bị đói'], token: 'doi_bung' },
  { phrases: ['đi bệnh viện', 'đến bệnh viện', 'bệnh viện'], token: 'di_benh_vien' },
  { phrases: ['đau đầu mệt mỏi', 'đau đầu', 'đau mệt', 'bị đau', 'mệt mỏi'], token: 'dau_met' },
  { phrases: ['uống thuốc', 'mua thuốc'], token: 'uong_thuoc' },
  { phrases: ['đi vệ sinh', 'nhà vệ sinh', 'toilet', 'wc'], token: 've_sinh' },
  { phrases: ['bao nhiêu tiền', 'hết bao nhiêu tiền', 'giá bao nhiêu'], token: 'bao_nhieu_tien' },
  { phrases: ['ở đâu', 'chỗ nào', 'nơi nào'], token: 'o_dau' },
  { phrases: ['mẹ ơi', 'mẹ yêu'], token: 'me_oi' },
  { phrases: ['bố ơi', 'ba ơi', 'bố yêu'], token: 'bo_oi' },
  { phrases: ['tôi đồng ý', 'rất đồng ý', 'đồng ý'], token: 'dong_y' },
  { phrases: ['tôi không đồng ý', 'không đồng ý', 'không chịu'], token: 'khong_dong_y' },
  { phrases: ['rất tuyệt vời', 'tuyệt vời', 'quá tốt', 'rất tốt'], token: 'tuyet_voi' },
  { phrases: ['tôi yêu bạn', 'yêu bạn', 'yêu thương'], token: 'yeu_thuong' },
  { phrases: ['chiến thắng', 'hòa bình'], token: 'chien_thang' },
  { phrases: ['xin chú ý', 'hãy chú ý', 'chú ý'], token: 'chu_y' },
  { phrases: ['dừng lại', 'hãy dừng lại'], token: 'dung_lai' },
  { phrases: ['cố lên', 'cố gắng lên'], token: 'co_len' },
  { phrases: ['bình tĩnh', 'hãy bình tĩnh'], token: 'binh_tinh' },
  { phrases: ['hôm nay', 'ngày hôm nay'], token: 'hom_nay' },
  { phrases: ['ngày mai'], token: 'ngay_mai' },
  { phrases: ['tôi', 'mình', 'em'], token: 'toi' },
  { phrases: ['bạn', 'anh', 'chị'], token: 'ban' }
];

// Danh sách các từ đệm có thể lược bỏ khi dịch sang ngữ pháp thủ ngữ
const FILLER_WORDS = new Set([
  'thì', 'là', 'mà', 'của', 'ở', 'được', 'bị', 'ạ', 'nhé', 'nha', 'với', 'và', 'thế', 'rồi', 'đang', 'đã', 'sẽ', 'cái'
]);

/**
 * Phân tích câu nói tiếng Việt sang mảng Tokens VSL Gloss
 * @param {string} rawText - Câu nói tiếng Việt
 * @returns {{ text: string, tokens: Array<string>, isSequence: boolean }}
 */
export function parseVietnameseToSignGloss(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    return { text: '', tokens: [], isSequence: false };
  }

  const cleanText = rawText.trim();
  if (!cleanText) {
    return { text: '', tokens: [], isSequence: false };
  }

  let lower = cleanText.toLowerCase()
    .replace(/[,\.\?!;:\(\)\[\]\{\}"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Phase 2 fix: bo dau truoc khi khop tu dien — go khong dau ('Toi doi bung muon an') phai khop 'doi bung'/'muon an com' nhu ban co dau, khong roi ve fingerspelling letter_* roi bi loc het thanh 'Chua co cu chi'.
  const stripDiacritics = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  const lowerNorm = stripDiacritics(lower);

  const matchedTokens = [];
  const wordsToFingerSpell = [];

  // 1. Quét tìm các cụm từ VSL dài nhất trước (Greedy Phrase Matching) — khop tren ban khong dau
  let remainingText = lowerNorm;

  for (const entry of VSL_PHRASE_DICTIONARY) {
    for (const phrase of entry.phrases) {
      const phraseNorm = stripDiacritics(phrase);
      const idx = remainingText.indexOf(phraseNorm);
      if (idx !== -1) {
        matchedTokens.push({
          pos: idx,
          token: entry.token,
          len: phraseNorm.length
        });
        // Đánh dấu đã dùng bằng khoảng trắng
        const mask = ' '.repeat(phraseNorm.length);
        remainingText = remainingText.slice(0, idx) + mask + remainingText.slice(idx + phraseNorm.length);
      }
    }
  }

  // Sắp xếp các cụm từ theo đúng thứ tự xuất hiện trong câu nói
  matchedTokens.sort((a, b) => a.pos - b.pos);
  const resultTokens = matchedTokens.map(m => m.token);

  // 2. Kiểm tra các từ riêng lẻ còn lại (ví dụ tên riêng viết hoa trong rawText: "Nam", "An")
  const originalWords = cleanText.split(/\s+/);
  for (const w of originalWords) {
    const cleanWord = w.replace(/[,\.\?!;:]/g, '');
    // Nếu là từ viết hoa chữ cái đầu và không phải từ đầu câu hoặc chưa được khớp
    if (cleanWord.length >= 2 && /^[A-Z][a-zà-ỹ]+$/.test(cleanWord)) {
      const wLower = cleanWord.toLowerCase();
      // Nếu từ này chưa có trong matchedTokens
      const isKnown = VSL_PHRASE_DICTIONARY.some(entry => entry.phrases.some(p => p.includes(wLower)));
      if (!isKnown && !FILLER_WORDS.has(wLower)) {
        // Tách thành chữ cái đánh vần ngón tay
        for (const char of cleanWord) {
          const letterToken = `letter_${char.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')}`;
          resultTokens.push(letterToken);
        }
      }
    }
  }

  // Nếu không khớp được cụm từ nào, fallback tìm theo từng từ đơn — khop tren ban khong dau
  if (resultTokens.length === 0) {
    const words = lowerNorm.split(/\s+/);
    const fillerNorm = new Set([...FILLER_WORDS].map((f) => stripDiacritics(f)));
    for (const w of words) {
      if (fillerNorm.has(w)) continue;
      // Tra từ đơn
      const match = VSL_PHRASE_DICTIONARY.find(entry => entry.phrases.some((p) => stripDiacritics(p) === w));
      if (match) {
        resultTokens.push(match.token);
      } else if (w.length > 0 && w.length <= 4) {
        // Đánh vần chữ cái
        for (const ch of w) {
          if (/[a-z]/.test(ch)) {
            resultTokens.push(`letter_${ch}`);
          }
        }
      }
    }
  }

  return {
    text: cleanText,
    tokens: resultTokens,
    isSequence: resultTokens.length > 1
  };
}

/**
 * VSL-to-Text Grammar FST Parser (Ý tưởng 16)
 * Chuyển đổi chuỗi từ tố thủ ngữ VSL (SOV, Topic-Comment, Post-verbal Negation, Time-First)
 * sang câu tiếng Việt chuẩn mực, tự nhiên và kính ngữ thích hợp.
 * 
 * @param {Array<string>} tokens - Danh sách token VSL
 * @param {Object} options - Tùy chọn ngữ pháp { politeMode: boolean }
 * @returns {{ text: string, pattern: string, tokens: Array<string> }}
 */
export function parseSignGlossToVietnamese(tokens = [], options = {}) {
  if (!Array.isArray(tokens) || tokens.length === 0) {
    return { text: '', pattern: 'EMPTY', tokens: [] };
  }

  const polite = options.politeMode === true;
  const tks = tokens.map(t => String(t).toLowerCase().trim());

  // Bảng từ vựng và vai trò ngữ pháp
  const wordMap = {
    toi: { text: 'Tôi', role: 'SUBJ' },
    ban: { text: 'Bạn', role: 'SUBJ' },
    me: { text: 'Mẹ', role: 'SUBJ', honorific: true },
    bo: { text: 'Bố', role: 'SUBJ', honorific: true },
    bac_si: { text: 'Bác sĩ', role: 'SUBJ', honorific: true },
    com: { text: 'cơm', role: 'OBJ' },
    nuoc: { text: 'nước', role: 'OBJ' },
    thuoc: { text: 'thuốc', role: 'OBJ' },
    tien: { text: 'tiền', role: 'OBJ' },
    ve_sinh: { text: 'Nhà vệ sinh', role: 'TOPIC' },
    nha_ve_sinh: { text: 'Nhà vệ sinh', role: 'TOPIC' },
    an: { text: 'ăn', role: 'VERB' },
    uong: { text: 'uống', role: 'VERB' },
    di_benh_vien: { text: 'đi bệnh viện', role: 'VERB' },
    di: { text: 'đi', role: 'VERB' },
    khoe: { text: 'khỏe', role: 'ADJ' },
    dau: { text: 'đau', role: 'ADJ' },
    met: { text: 'mệt', role: 'ADJ' },
    dong_y: { text: 'đồng ý', role: 'VERB' },
    chao_ban: { text: 'Xin chào bạn', role: 'GREET' },
    chao: { text: 'Xin chào', role: 'GREET' },
    cam_on: { text: 'Cảm ơn bạn', role: 'GREET' },
    tam_biet: { text: 'Tạm biệt', role: 'GREET' },
    hom_qua: { text: 'Hôm qua', role: 'TIME_PAST' },
    hom_nay: { text: 'Hôm nay', role: 'TIME_PRES' },
    ngay_mai: { text: 'Ngày mai', role: 'TIME_FUT' }
  };

  // 1. Token đơn lẻ
  if (tks.length === 1) {
    const single = tks[0];
    const dictMatch = VSL_PHRASE_DICTIONARY.find(entry => entry.token === single);
    let outputText = '';
    if (dictMatch && dictMatch.phrases[0]) {
      const phrase = dictMatch.phrases[0];
      outputText = phrase.charAt(0).toUpperCase() + phrase.slice(1);
    } else if (wordMap[single]) {
      outputText = wordMap[single].text;
    } else {
      outputText = single.replace(/_/g, ' ');
      outputText = outputText.charAt(0).toUpperCase() + outputText.slice(1);
    }
    if (!outputText.endsWith('.') && !outputText.endsWith('!') && !outputText.endsWith('?')) {
      outputText += '!';
    }
    return { text: outputText, pattern: 'SINGLE_TOKEN', tokens: tks };
  }

  // 2. FST Pattern: INTERROGATIVE_CONFIRM
  // [SUBJ (ngôi thứ 2), ADJ/VERB, 'khong'] -> e.g. ['ban', 'khoe', 'khong'] -> "Bạn có khỏe không?"
  if (tks.length === 3 && tks[2] === 'khong' && tks[0] === 'ban') {
    const subj = wordMap[tks[0]]?.text || 'Bạn';
    const pred = wordMap[tks[1]]?.text || tks[1];
    return {
      text: `${subj} có ${pred} không?`,
      pattern: 'INTERROGATIVE_CONFIRM',
      tokens: tks
    };
  }

  // 3. FST Pattern: LOCATION_QUERY
  // [TOPIC, 'o_dau'] -> e.g. ['ve_sinh', 'o_dau'] -> "Nhà vệ sinh ở đâu vậy?"
  if (tks.includes('o_dau')) {
    const topicTokens = tks.filter(t => t !== 'o_dau');
    const topicName = topicTokens.map(t => wordMap[t]?.text || t.replace(/_/g, ' ')).join(' ');
    const formattedTopic = topicName.charAt(0).toUpperCase() + topicName.slice(1);
    return {
      text: `${formattedTopic} ở đâu vậy?`,
      pattern: 'LOCATION_QUERY',
      tokens: tks
    };
  }

  // 4. FST Pattern: NEGATION
  // [SUBJ, OBJ, 'khong'] -> e.g. ['toi', 'tien', 'khong'] -> "Tôi không có tiền."
  if (tks[tks.length - 1] === 'khong' || tks[tks.length - 1] === 'khong_dong_y') {
    const subj = wordMap[tks[0]]?.text || 'Tôi';
    if (tks.includes('tien')) {
      return {
        text: `${subj} không có tiền.`,
        pattern: 'NEGATION',
        tokens: tks
      };
    }
    const middleTokens = tks.slice(1, -1);
    const middleText = middleTokens.map(t => wordMap[t]?.text || t.replace(/_/g, ' ')).join(' ');
    return {
      text: `${subj} không ${middleText}.`,
      pattern: 'NEGATION',
      tokens: tks
    };
  }

  // 5. FST Pattern: TIME_FUTURE
  // ['ngay_mai', SUBJ, VERB...] -> e.g. ['ngay_mai', 'toi', 'di_benh_vien'] -> "Ngày mai tôi sẽ đi bệnh viện."
  if (tks[0] === 'ngay_mai') {
    const timeStr = 'Ngày mai';
    const subj = wordMap[tks[1]]?.text?.toLowerCase() || 'tôi';
    const actionTokens = tks.slice(2);
    const actionStr = actionTokens.map(t => wordMap[t]?.text || t.replace(/_/g, ' ')).join(' ');
    return {
      text: `${timeStr} ${subj} sẽ ${actionStr}.`,
      pattern: 'TIME_FUTURE',
      tokens: tks
    };
  }

  // 6. FST Pattern: SOV_COMPLETED
  // [SUBJ, OBJ, VERB, 'roi'] -> e.g. ['toi', 'com', 'an', 'roi'] -> "Tôi đã ăn cơm rồi."
  // ['me', 'thuoc', 'uong', 'roi'] -> "Mẹ đã uống thuốc rồi ạ."
  if (tks.includes('roi')) {
    const withoutRoi = tks.filter(t => t !== 'roi');
    if (withoutRoi.length >= 3) {
      const subjToken = withoutRoi[0];
      const objToken = withoutRoi[1];
      const verbToken = withoutRoi[2];

      const subj = wordMap[subjToken]?.text || (subjToken.charAt(0).toUpperCase() + subjToken.slice(1));
      const obj = wordMap[objToken]?.text || objToken;
      const verb = wordMap[verbToken]?.text || verbToken;

      const isHonorific = wordMap[subjToken]?.honorific || polite;
      const closing = isHonorific ? ' rồi ạ.' : ' rồi.';
      return {
        text: `${subj} đã ${verb} ${obj}${closing}`,
        pattern: 'SOV_COMPLETED',
        tokens: tks
      };
    }
  }

  // Fallback FST synthesis
  const words = tks.map((t, idx) => {
    const w = wordMap[t]?.text || t.replace(/_/g, ' ');
    return idx === 0 ? (w.charAt(0).toUpperCase() + w.slice(1)) : w.toLowerCase();
  });
  let finalText = words.join(' ');
  if (polite && !finalText.endsWith('ạ')) {
    finalText += ' ạ';
  }
  if (!finalText.endsWith('.') && !finalText.endsWith('!') && !finalText.endsWith('?')) {
    finalText += '.';
  }

  return {
    text: finalText,
    pattern: 'GENERAL_SYNTHESIS',
    tokens: tks
  };
}

