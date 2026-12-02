/**
 * VietnameseToSignParser: Bộ phân tích cú pháp tiếng Việt sang chuỗi VSL Gloss
 * Phục vụ Robot / 3D Avatar múa tay biểu thị ngôn ngữ ký hiệu theo giọng nói thời gian thực.
 * - Chuẩn hóa câu nói tiếng Việt thành chuỗi từ tố thủ ngữ VSL chuẩn.
 * - Khớp các cụm từ ghép, từ đồng nghĩa và từ đàm thoại thiết yếu.
 * - Tự động nhận diện tên riêng hoặc từ lạ để chuyển thành đánh vần ngón tay (Fingerspelling).
 */

import { VSLGrammarEngine } from './vslGrammarEngine.js';
export { VSLGrammarEngine };
export const VSL_PHRASE_DICTIONARY = [
  // Cụm 4-3 từ ưu tiên khớp trước
  { phrases: ['xin chào bạn', 'chào bạn nhé', 'xin chào', 'chào bạn', 'xin chao', 'hello', 'hi'], token: 'chao_ban' },
  { phrases: ['cảm ơn bạn rất nhiều', 'cảm ơn bạn', 'cám ơn bạn', 'cảm ơn', 'cám ơn', 'cam on', 'thank you', 'thanks'], token: 'cam_on' },
  { phrases: ['tôi xin lỗi bạn', 'xin lỗi bạn', 'tôi xin lỗi', 'xin lỗi', 'xin loi', 'sorry'], token: 'xin_loi' },
  { phrases: ['tạm biệt hẹn gặp lại', 'tạm biệt bạn', 'tạm biệt', 'tam biet', 'goodbye', 'bye'], token: 'tam_biet' },
  { phrases: ['hẹn gặp lại', 'mai gặp lại', 'hen gap lai', 'see you'], token: 'hen_gap_lai' },
  { phrases: ['bạn có khỏe không', 'hôm nay bạn khỏe không', 'bạn khỏe không', 'khỏe không', 'khoe khong'], token: 'khoe_khong' },
  { phrases: ['bạn tên là gì', 'xin hỏi bạn tên gì', 'bạn tên gì', 'tên là gì', 'tên bạn là gì', 'tên là', 'ten gi'], token: 'ten_gi' },
  { phrases: ['làm ơn cứu tôi với', 'cứu tôi với', 'cứu tôi', 'cứu với', 'khẩn cấp', 'sos'], token: 'cuu_toi' },
  { phrases: ['giúp tôi với', 'hãy giúp tôi', 'cần giúp đỡ', 'làm ơn giúp', 'giup do', 'giup toi', 'help me', 'help'], token: 'giup_do' },
  { phrases: ['tôi muốn uống nước', 'muốn uống nước', 'uống nước', 'cho tôi nước', 'can nuoc', 'uong nuoc'], token: 'uong_nuoc' },
  { phrases: ['tôi muốn ăn cơm', 'muốn ăn cơm', 'ăn cơm', 'đói bụng', 'tôi bị đói', 'doi bung', 'an com'], token: 'doi_bung' },
  { phrases: ['đi bệnh viện', 'đến bệnh viện', 'bệnh viện', 'di benh vien', 'hospital'], token: 'di_benh_vien' },
  { phrases: ['khám bệnh', 'đi khám bệnh', 'chữa bệnh', 'kham benh'], token: 'kham_benh' },
  { phrases: ['bác sĩ', 'bác sỹ', 'y tá', 'bac si', 'doctor'], token: 'bac_si' },
  { phrases: ['đau đầu mệt mỏi', 'đau đầu', 'đau mệt', 'bị đau', 'mệt mỏi', 'dau met', 'met moi'], token: 'dau_met' },
  { phrases: ['đau bụng', 'quặn bụng', 'bị đau bụng', 'dau bung'], token: 'dau_bung' },
  { phrases: ['uống thuốc', 'mua thuốc', 'uong thuoc', 'medicine'], token: 'uong_thuoc' },
  { phrases: ['đi vệ sinh', 'nhà vệ sinh', 'toilet', 'wc', 've sinh', 'nha ve sinh'], token: 've_sinh' },
  { phrases: ['nghỉ ngơi', 'nằm nghỉ', 'đi ngủ', 'nghi ngoi', 'sleep'], token: 'nghi_ngoi' },
  { phrases: ['bao nhiêu tiền', 'hết bao nhiêu tiền', 'giá bao nhiêu', 'bao nhieu tien', 'how much'], token: 'bao_nhieu_tien' },
  { phrases: ['ở đâu', 'chỗ nào', 'nơi nào', 'o dau', 'where'], token: 'o_dau' },
  { phrases: ['đi đâu', 'đến đâu', 'di dau', 'where to'], token: 'di_dau' },
  { phrases: ['mẹ ơi', 'mẹ', 'mẹ yêu', 'người mẹ', 'me oi', 'mother'], token: 'me_oi' },
  { phrases: ['bố ơi', 'bố', 'ba ơi', 'bố yêu', 'người cha', 'bo oi', 'father'], token: 'bo_oi' },
  { phrases: ['bạn bè', 'người bạn', 'bạn thân', 'ban be', 'friend'], token: 'ban_be' },
  { phrases: ['chờ một chút', 'đợi một chút', 'chờ tí', 'đợi tí', 'cho mot chut', 'wait'], token: 'cho_mot_chut' },
  { phrases: ['trời nóng', 'nóng quá', 'thời tiết nóng', 'troi nong', 'hot'], token: 'troi_nong' },
  { phrases: ['trời lạnh', 'lạnh quá', 'thời tiết lạnh', 'troi lanh', 'cold'], token: 'troi_lanh' },
  { phrases: ['tôi đồng ý', 'rất đồng ý', 'đồng ý', 'dong y', 'agree', 'yes', 'like'], token: 'dong_y' },
  { phrases: ['tôi không đồng ý', 'không đồng ý', 'không chịu', 'khong dong y', 'disagree', 'no'], token: 'khong_dong_y' },
  { phrases: ['rất tuyệt vời', 'tuyệt vời', 'quá tốt', 'rất tốt', 'tuyet voi', 'great', 'ok'], token: 'tuyet_voi' },
  { phrases: ['tôi yêu bạn', 'yêu bạn', 'yêu thương', 'yeu thuong', 'i love you', 'ily'], token: 'yeu_thuong' },
  { phrases: ['chiến thắng', 'hòa bình', 'chien thang', 'peace'], token: 'chien_thang' },
  { phrases: ['xin chú ý', 'hãy chú ý', 'chú ý', 'chu y', 'attention'], token: 'chu_y' },
  { phrases: ['dừng lại', 'hãy dừng lại', 'dung lai', 'stop'], token: 'dung_lai' },
  { phrases: ['cố lên', 'cố gắng lên', 'co len', 'fighting'], token: 'co_len' },
  { phrases: ['bình tĩnh', 'hãy bình tĩnh', 'binh tinh', 'calm down'], token: 'binh_tinh' },
  { phrases: ['rất vui', 'vui vẻ', 'hạnh phúc', 'rat vui', 'happy'], token: 'rat_vui' },
  { phrases: ['hôm nay', 'ngày hôm nay', 'hom nay', 'today'], token: 'hom_nay' },
  { phrases: ['ngày mai', 'ngay mai', 'tomorrow'], token: 'ngay_mai' },
  { phrases: ['tôi', 'mình', 'em', 'toi', 'me'], token: 'toi' },
  { phrases: ['bạn', 'anh', 'chị', 'ban', 'you'], token: 'ban' },
  // 10 Chủ đề bổ sung theo Giáo trình VSL Trần Thị Thiệp
  { phrases: ['ông bà', 'ông', 'bà', 'ong ba', 'grandparents'], token: 'ong_ba' },
  { phrases: ['anh chị em', 'anh em', 'chị em', 'anh chi em', 'siblings'], token: 'anh_chi_em' },
  { phrases: ['gia đình', 'nha', 'gia dinh', 'family'], token: 'gia_dinh' },
  { phrases: ['trường học', 'ngôi trường', 'truong hoc', 'school'], token: 'truong_hoc' },
  { phrases: ['thầy cô giáo', 'thầy giáo', 'cô giáo', 'thầy cô', 'thay co', 'teacher'], token: 'thay_co' },
  { phrases: ['học tập', 'học bài', 'đi học', 'hoc tap', 'study'], token: 'hoc_tap' },
  { phrases: ['sách vở', 'quyển sách', 'sách', 'sach vo', 'book'], token: 'sach_vo' },
  { phrases: ['công nhân', 'thợ', 'cong nhan', 'worker'], token: 'cong_nhan' },
  { phrases: ['công an', 'cảnh sát', 'cong an', 'police'], token: 'cong_an' },
  { phrases: ['trời mưa', 'mưa to', 'mưa', 'troi mua', 'rain'], token: 'troi_mua' },
  { phrases: ['trời nắng', 'nắng to', 'nắng', 'troi nang', 'sunny'], token: 'troi_nang' },
  { phrases: ['con chó', 'chó con', 'chó', 'con cho', 'dog'], token: 'con_cho' },
  { phrases: ['con mèo', 'mèo con', 'mèo', 'con meo', 'cat'], token: 'con_meo' },
  { phrases: ['con chim', 'chim chóc', 'chim', 'con chim', 'bird'], token: 'con_chim' },
  { phrases: ['xe máy', 'đi xe máy', 'xe may', 'motorbike'], token: 'xe_may' },
  { phrases: ['xe đạp', 'đi xe đạp', 'xe dap', 'bicycle'], token: 'xe_dap' },
  { phrases: ['ô tô', 'xe hơi', 'xe ô tô', 'o to', 'car'], token: 'o_to' },
  // Mở rộng toàn diện 10 chủ đề Giáo trình VSL Trần Thị Thiệp phục vụ dịch ngược ra POV
  { phrases: ['họ và tên', 'họ tên', 'ho ten', 'full name'], token: 'ho_ten' },
  { phrases: ['vui vẻ', 'vui quá', 'vui ve', 'cheerful'], token: 'vui_ve' },
  { phrases: ['khiếm thính', 'người khiếm thính', 'người điếc', 'khiem thinh', 'nguoi diec', 'deaf'], token: 'khiem_thinh' },
  { phrases: ['con cái', 'các con', 'con cai', 'children'], token: 'con_cai' },
  { phrases: ['anh trai', 'anh ca', 'anh trai', 'older brother'], token: 'anh_trai' },
  { phrases: ['chị gái', 'chị ca', 'chi gai', 'older sister'], token: 'chi_gai' },
  { phrases: ['em út', 'em be', 'em ut', 'youngest sibling'], token: 'em_ut' },
  { phrases: ['chú bác', 'cô chú', 'chu bac', 'uncle'], token: 'chu_bac' },
  { phrases: ['lớp học', 'phòng học', 'lop hoc', 'classroom'], token: 'lop_hoc' },
  { phrases: ['bài tập', 'làm bài', 'bai tap', 'homework'], token: 'bai_tap' },
  { phrases: ['thi cử', 'kỳ thi', 'thi cu', 'exam'], token: 'thi_cu' },
  { phrases: ['bút viết', 'cây bút', 'but viet', 'pen'], token: 'but_viet' },
  { phrases: ['thư viện', 'phòng đọc', 'thu vien', 'library'], token: 'thu_vien' },
  { phrases: ['giáo viên', 'thầy cô giáo', 'giao vien', 'teacher'], token: 'giao_vien' },
  { phrases: ['bộ đội', 'quân nhân', 'bo doi', 'soldier'], token: 'bo_doi' },
  { phrases: ['kỹ sư', 'thiết kế', 'ky su', 'engineer'], token: 'ky_su' },
  { phrases: ['nông dân', 'bác nông dân', 'nong dan', 'farmer'], token: 'nong_dan' },
  { phrases: ['y tá', 'cô y tá', 'điều dưỡng', 'y ta', 'nurse'], token: 'y_ta' },
  { phrases: ['tài xế', 'bác tài', 'lái xe', 'tai xe', 'driver'], token: 'tai_xe' },
  { phrases: ['ăn sáng', 'bữa sáng', 'an sang', 'breakfast'], token: 'an_sang' },
  { phrases: ['uống trà', 'nước chè', 'uong tra', 'tea'], token: 'uong_tra' },
  { phrases: ['tắm rửa', 'đi tắm', 'tam rua', 'bath'], token: 'tam_rua' },
  { phrases: ['mặc quần áo', 'thay quần áo', 'mac quan ao', 'dressed'], token: 'mac_quan_ao' },
  { phrases: ['nấu ăn', 'làm bếp', 'nấu cơm', 'nau an', 'cook'], token: 'nau_an' },
  { phrases: ['gió bão', 'gió to', 'bão', 'gio bao', 'storm'], token: 'gio_bao' },
  { phrases: ['sấm chớp', 'sấm sét', 'chớp', 'sam chop', 'lightning'], token: 'sam_chop' },
  { phrases: ['mặt trời', 'ông mặt trời', 'mat troi', 'sun'], token: 'mat_troi' },
  { phrases: ['mặt trăng', 'ánh trăng', 'mat trang', 'moon'], token: 'mat_trang' },
  { phrases: ['mây trời', 'mây trắng', 'may troi', 'cloud'], token: 'may_troi' },
  { phrases: ['cầu vồng', 'bảy sắc cầu vồng', 'cau vong', 'rainbow'], token: 'cau_vong' },
  { phrases: ['con cá', 'cá', 'con ca', 'fish'], token: 'con_ca' },
  { phrases: ['con gà', 'gà', 'con ga', 'chicken'], token: 'con_ga' },
  { phrases: ['con bò', 'bò', 'con bo', 'cow'], token: 'con_bo' },
  { phrases: ['con lợn', 'con heo', 'lợn', 'heo', 'con lon', 'pig'], token: 'con_lon' },
  { phrases: ['con ngựa', 'ngựa', 'con ngua', 'horse'], token: 'con_ngua' },
  { phrases: ['cây xanh', 'trồng cây', 'cay xanh', 'tree'], token: 'cay_xanh' },
  { phrases: ['bông hoa', 'hoa tươi', 'hoa', 'bong hoa', 'flower'], token: 'bong_hoa' },
  { phrases: ['máy bay', 'phi cơ', 'may bay', 'plane'], token: 'may_bay' },
  { phrases: ['tàu hỏa', 'xe lửa', 'tau hoa', 'train'], token: 'tau_hoa' },
  { phrases: ['trạm xe buýt', 'bến xe buýt', 'xe buýt', 'tram xe buyt', 'bus stop'], token: 'tram_xe_buyt' },
  { phrases: ['chợ', 'siêu thị', 'mua bán', 'cho', 'market'], token: 'cho_mua_ban' }
];

/**
 * Đảo trật tự câu tiếng Việt sang VSL Gloss chuẩn ngữ pháp (Time-First, Question-Final, Negation-Shift)
 * @param {string} sentence
 * @returns {Array<string>} Danh sách token gloss theo ngữ pháp VSL
 */
export function reorderToVslGloss(sentence) {
  const parsed = parseVietnameseToSignGloss(sentence);
  const tokens = [...parsed.tokens];
  if (tokens.length <= 1) return tokens;

  // 1. Time-First: Đưa token thời gian lên đầu
  const timeTokens = ['hom_nay', 'ngay_mai'];
  for (const tt of timeTokens) {
    const idx = tokens.indexOf(tt);
    if (idx > 0) {
      tokens.splice(idx, 1);
      tokens.unshift(tt);
    }
  }

  // 2. Question-Final: Đưa token nghi vấn xuống cuối
  const questionTokens = ['o_dau', 'bao_nhieu_tien', 'ten_gi', 'khoe_khong', 'di_dau'];
  for (const qt of questionTokens) {
    const idx = tokens.indexOf(qt);
    if (idx !== -1 && idx < tokens.length - 1) {
      tokens.splice(idx, 1);
      tokens.push(qt);
    }
  }

  return tokens;
}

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

  const matchedTokens = [];
  const padLower = ' ' + lower + ' ';
  let remainingText = padLower;

  // Gom các cụm từ sắp xếp theo độ dài giảm dần (từ dài nhất khớp trước)
  const sortedEntries = [];
  for (const entry of VSL_PHRASE_DICTIONARY) {
    for (const phrase of entry.phrases) {
      const pClean = phrase.toLowerCase().trim();
      sortedEntries.push({ phrase: pClean, token: entry.token, len: pClean.length });
    }
  }
  sortedEntries.sort((a, b) => b.len - a.len);

  // Pass 1: Khớp chính xác có dấu trên ranh giới từ hoàn chỉnh
  for (const item of sortedEntries) {
    const target = ' ' + item.phrase + ' ';
    let idx = remainingText.indexOf(target);
    while (idx !== -1) {
      matchedTokens.push({
        pos: idx,
        token: item.token,
        len: item.phrase.length
      });
      const mask = ' ' + ' '.repeat(item.phrase.length) + ' ';
      remainingText = remainingText.slice(0, idx) + mask + remainingText.slice(idx + target.length);
      idx = remainingText.indexOf(target);
    }
  }

  // Pass 2: Khớp trên bản không dấu nếu còn từ sót lại (dành cho người gõ telex-free)
  let remainingNorm = ' ' + stripDiacritics(remainingText).replace(/\s+/g, ' ').trim() + ' ';
  for (const item of sortedEntries) {
    const phraseNorm = stripDiacritics(item.phrase);
    if (phraseNorm.length <= 2) continue; // Bỏ qua từ quá ngắn tránh va chạm khi bỏ dấu
    const target = ' ' + phraseNorm + ' ';
    let idx = remainingNorm.indexOf(target);
    while (idx !== -1) {
      matchedTokens.push({
        pos: idx,
        token: item.token,
        len: phraseNorm.length
      });
      const mask = ' ' + ' '.repeat(phraseNorm.length) + ' ';
      remainingNorm = remainingNorm.slice(0, idx) + mask + remainingNorm.slice(idx + target.length);
      idx = remainingNorm.indexOf(target);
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
      const isKnown = VSL_PHRASE_DICTIONARY.some(entry =>
        entry.phrases.some(p => p.toLowerCase().split(/\s+/).includes(wLower))
      );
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
    const lowerNorm = stripDiacritics(lower);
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

