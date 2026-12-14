/**
 * SpeechCurriculum (Giáo Trình Luyện Phát Âm Chuẩn Xác Cho Người Khiếm Thính)
 * Hỗ trợ người khiếm thính học nói từ ĐỦ 29 CHỮ CÁI BẢNG TIẾNG VIỆT, khẩu hình miệng, độ rung thanh quản
 * đến ghép từ đơn, câu giao tiếp và hoạt hình thiếu nhi.
 */

import {
  EXTENDED_SPEECH_CATEGORIES,
  EXTENDED_SPEECH_LESSONS,
  enrichLessonPedagogy
} from './curriculum/extendedLessons.js';
import { sanitizeHttpUrl } from '../utils/securitySanitizer.js';

export const SpeechCategories = {
  ALPHABET: { id: 'alphabet', title: 'Bảng Chữ Cái (29 Chữ)', icon: 'font_download', color: 'purple' },
  WORDS: { id: 'words', title: 'Từ Đơn Hàng Ngày', icon: 'translate', color: 'orange' },
  SENTENCES: { id: 'sentences', title: 'Ghép Câu Giao Tiếp', icon: 'forum', color: 'blue' },
  TONES: { id: 'tones', title: 'Dấu Thanh & Ngữ Điệu', icon: 'graphic_eq', color: 'emerald' },
  KIDS: { id: 'kids', title: 'Hoạt Hình Thiếu Nhi', icon: 'child_care', color: 'pink', badge: 'THIẾU NHI 👶' },
  ...EXTENDED_SPEECH_CATEGORIES
};

const BASE_SPEECH_LESSONS = [
  // ================= 1. ĐỦ 29 CHỮ CÁI TIẾNG VIỆT =================
  {
    id: 'phoneme_a',
    category: 'alphabet',
    title: 'Chữ A (Há rộng miệng)',
    phoneme: 'A',
    sampleWord: 'Áo / An',
    visemeType: 'OPEN_WIDE',
    mouthShape: 'Mở rộng cả chiều dọc và ngang, môi thả lỏng tròn đều.',
    tonguePosition: 'Thân lưỡi nằm dẹt tự nhiên ở đáy miệng, đầu lưỡi chạm chân răng dưới.',
    vibrationNote: 'Dây thanh quản rung mạnh và đều đặn khi đẩy hơi ra.',
    targetPitchHz: 185,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Nguyên_âm_tiếng_Việt',
    tips: 'Đặt ngón tay lên hõm cổ họng để cảm nhận rõ nhịp rung khi phát âm "A".'
  },
  {
    id: 'phoneme_aw',
    category: 'alphabet',
    title: 'Chữ Ă (Há miệng ngắt âm ngắn)',
    phoneme: 'Ă',
    sampleWord: 'Ăn cơm / Mặt trăng',
    visemeType: 'OPEN_WIDE',
    mouthShape: 'Khẩu hình giống âm A nhưng giật ngắn, không kéo dài.',
    tonguePosition: 'Lưỡi hơi cong nhẹ ở phần giữa, kết thúc âm dứt khoát.',
    vibrationNote: 'Dây thanh quản rung một nhịp ngắn, sắc bén.',
    targetPitchHz: 195,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Nguyên_âm_tiếng_Việt',
    tips: 'Tưởng tượng như đang bật nắp chai, âm phát ra nhanh và dứt khoát.'
  },
  {
    id: 'phoneme_aa',
    category: 'alphabet',
    title: 'Chữ Â (Mở miệng vừa phải, âm ngắn)',
    phoneme: 'Â',
    sampleWord: 'Ấm áp / Mầm non',
    visemeType: 'OPEN_FLOW',
    mouthShape: 'Miệng mở hẹp hơn âm Ă, môi thả lỏng tự nhiên.',
    tonguePosition: 'Thân lưỡi nâng nhẹ ở phần giữa vòm miệng.',
    vibrationNote: 'Âm thanh trầm và gọn gàng, rung nhẹ ở cuống họng.',
    targetPitchHz: 180,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Nguyên_âm_tiếng_Việt',
    tips: 'Không mở miệng quá to như âm A, giữ cơ mặt thư giãn.'
  },
  {
    id: 'phoneme_b',
    category: 'alphabet',
    title: 'Chữ B (Ngậm môi bật hơi)',
    phoneme: 'B',
    sampleWord: 'Ba / Bé',
    visemeType: 'LIP_CLOSED',
    mouthShape: 'Hai môi mím chặt kín hoàn toàn trước khi bật mở.',
    tonguePosition: 'Lưỡi thả lỏng tự nhiên trong khoang miệng.',
    vibrationNote: 'Dây thanh quản rung trước khi hai môi tách ra đẩy hơi.',
    targetPitchHz: 170,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Đặt lòng bàn tay trước miệng để cảm nhận luồng hơi bật nhẹ khi phát âm "B".'
  },
  {
    id: 'phoneme_c',
    category: 'alphabet',
    title: 'Chữ C (Cuống lưỡi nâng chặn hơi)',
    phoneme: 'C',
    sampleWord: 'Con cá / Cây',
    visemeType: 'OPEN_FLOW',
    mouthShape: 'Miệng mở vừa phải, hai mép môi hơi căng.',
    tonguePosition: 'Phần cuống lưỡi nâng cao chạm vòm họng mềm chặn luồng hơi rồi bật ra.',
    vibrationNote: 'Âm tắc vô thanh, luồng hơi bật ra dứt khoát.',
    targetPitchHz: 190,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Tập trung cảm nhận cử động ở sâu phía trong cuống họng.'
  },
  {
    id: 'phoneme_d',
    category: 'alphabet',
    title: 'Chữ D (Đầu lưỡi chạm nướu trên nhẹ)',
    phoneme: 'D',
    sampleWord: 'Dê / Da',
    visemeType: 'SPREAD_SMILE',
    mouthShape: 'Mép môi hơi kéo dẹt sang hai bên, răng hở nhẹ.',
    tonguePosition: 'Đầu lưỡi chạm nhẹ vào nướu răng trên rồi miết nhẹ tạo âm xát.',
    vibrationNote: 'Thanh quản rung đều đặn, hơi thoát qua khe răng hẹp.',
    targetPitchHz: 200,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Trong tiếng Việt miền Bắc phát âm như /z/, miền Nam phát âm như /j/.'
  },
  {
    id: 'phoneme_dd',
    category: 'alphabet',
    title: 'Chữ Đ (Đầu lưỡi đập nướu trên bật hơi)',
    phoneme: 'Đ',
    sampleWord: 'Đi / Đỏ',
    visemeType: 'TEETH_TO_ROUND',
    mouthShape: 'Miệng mở tự nhiên, răng hơi hé.',
    tonguePosition: 'Đầu lưỡi áp chặt vào nướu răng trên rồi bật mạnh xuống đáy miệng.',
    vibrationNote: 'Thanh quản rung mạnh ngay lúc đầu lưỡi bật xuống.',
    targetPitchHz: 190,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Âm "Đ" nổ mạnh hơn âm "D", đầu lưỡi phải bật dứt khoát.'
  },
  {
    id: 'phoneme_e',
    category: 'alphabet',
    title: 'Chữ E (Mép môi kéo rộng sang hai bên)',
    phoneme: 'E',
    sampleWord: 'Em bé / Xe',
    visemeType: 'SPREAD_SMILE',
    mouthShape: 'Mép môi kéo dẹt sang hai bên giống như đang mỉm cười nhẹ.',
    tonguePosition: 'Thân lưỡi nâng cao về phía vòm họng cứng trên.',
    vibrationNote: 'Rung thanh quản thanh thoát, hơi thoát ra khe răng hẹp.',
    targetPitchHz: 210,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Nguyên_âm_tiếng_Việt',
    tips: 'Giữ hàm dưới hơi thả lỏng, không cắn chặt răng.'
  },
  {
    id: 'phoneme_ee',
    category: 'alphabet',
    title: 'Chữ Ê (Môi dẹt nâng vòm họng cao)',
    phoneme: 'Ê',
    sampleWord: 'Mẹ hiền / Con bê',
    visemeType: 'SPREAD_SMILE',
    mouthShape: 'Miệng mở hẹp hơn âm E, hai mép môi kéo căng sang hai bên.',
    tonguePosition: 'Lưng lưỡi nâng sát vòm miệng cứng hơn âm E.',
    vibrationNote: 'Âm thanh trong và vang ở phía trước khoang miệng.',
    targetPitchHz: 215,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Nguyên_âm_tiếng_Việt',
    tips: 'Cười tươi khi phát âm để tạo góc môi dẹt chuẩn xác nhất.'
  },
  {
    id: 'phoneme_g',
    category: 'alphabet',
    title: 'Chữ G / Gh (Cuống lưỡi cọ sát vòm họng mềm)',
    phoneme: 'G',
    sampleWord: 'Con gà / Cái ghế',
    visemeType: 'OPEN_FLOW',
    mouthShape: 'Miệng mở tự nhiên, không chúm môi.',
    tonguePosition: 'Cuống lưỡi nâng lên sát vòm mềm tạo khe hẹp để hơi cọ xát đi qua.',
    vibrationNote: 'Dây thanh quản rung mạnh liên tục khi luồng hơi thoát ra.',
    targetPitchHz: 175,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Cảm nhận luồng hơi ấm cọ nhẹ ở sâu bên trong cổ họng.'
  },
  {
    id: 'phoneme_h',
    category: 'alphabet',
    title: 'Chữ H (Mở miệng đẩy luồng hơi tự nhiên)',
    phoneme: 'H',
    sampleWord: 'Hoa / Hát',
    visemeType: 'OPEN_WIDE',
    mouthShape: 'Miệng mở thoải mái, cơ mặt thả lỏng hoàn toàn.',
    tonguePosition: 'Lưỡi nằm yên ở đáy miệng, không chạm vào vòm miệng hay răng.',
    vibrationNote: 'Dây thanh mở, luồng hơi từ phổi đẩy ra ngoài không bị cản trở.',
    targetPitchHz: 180,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Thở ra như khi hà hơi sưởi ấm bàn tay vào mùa đông.'
  },
  {
    id: 'phoneme_i',
    category: 'alphabet',
    title: 'Chữ I (Mép môi dẹt hẹp kéo căng)',
    phoneme: 'I',
    sampleWord: 'Đi / Im lặng',
    visemeType: 'SPREAD_SMILE',
    mouthShape: 'Hai môi kéo căng sang hai bên, khoảng cách giữa hai hàm răng rất hẹp.',
    tonguePosition: 'Đầu lưỡi chạm mặt trong răng cửa dưới, lưng lưỡi nâng rất cao.',
    vibrationNote: 'Âm cao và thanh, rung mạnh ở khoang đầu và hàm trên.',
    targetPitchHz: 235,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Nguyên_âm_tiếng_Việt',
    tips: 'Kéo hai khóe môi tối đa như khi nói từ "Cheese" trong tiếng Anh.'
  },
  {
    id: 'phoneme_k',
    category: 'alphabet',
    title: 'Chữ K (Bật hơi từ cuống họng sắc nét)',
    phoneme: 'K',
    sampleWord: 'Kẹo / Kính',
    visemeType: 'OPEN_FLOW',
    mouthShape: 'Tương tự chữ C, mở miệng tự nhiên.',
    tonguePosition: 'Gốc lưỡi tiếp xúc với ngạc mềm rồi bật mạnh ra luồng hơi dứt khoát.',
    vibrationNote: 'Âm bật sắc bén, không rung thanh quản khi nghẽn hơi.',
    targetPitchHz: 200,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Trong tiếng Việt, chữ K thường ghép với các nguyên âm i, e, ê.'
  },
  {
    id: 'phoneme_l',
    category: 'alphabet',
    title: 'Chữ L (Đầu lưỡi chạm nướu trên uốn cong)',
    phoneme: 'L',
    sampleWord: 'Lá cây / Lúa',
    visemeType: 'TEETH_TO_ROUND',
    mouthShape: 'Miệng mở vừa phải, hai bên mép môi thả lỏng.',
    tonguePosition: 'Đầu lưỡi đặt vào chân răng trên, luồng hơi thoát ra hai bên cạnh lưỡi.',
    vibrationNote: 'Dây thanh rung ngân vang ấm áp.',
    targetPitchHz: 190,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Uốn cong đầu lưỡi chạm chắc vào lợi trên rồi bật trượt nhẹ xuống.'
  },
  {
    id: 'phoneme_m',
    category: 'alphabet',
    title: 'Chữ M (Ngậm hai môi ngân mũi)',
    phoneme: 'M',
    sampleWord: 'Mẹ / Quả mít',
    visemeType: 'LIP_CLOSED',
    mouthShape: 'Hai môi ngậm kín hoàn toàn, cơ môi thả lỏng.',
    tonguePosition: 'Lưỡi nằm yên tự nhiên dưới đáy miệng.',
    vibrationNote: 'Luồng hơi đi lên khoang mũi tạo âm vang "ừm...", cánh mũi rung nhẹ.',
    targetPitchHz: 175,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Đặt ngón tay lên sống mũi để cảm nhận độ rung của âm mũi.'
  },
  {
    id: 'phoneme_n',
    category: 'alphabet',
    title: 'Chữ N (Đầu lưỡi chạm nướu trên ngân mũi)',
    phoneme: 'N',
    sampleWord: 'Nước / Nắng',
    visemeType: 'TEETH_TO_ROUND',
    mouthShape: 'Miệng mở tự nhiên, răng hơi hé.',
    tonguePosition: 'Đầu lưỡi và viền lưỡi áp chặt vào nướu trên chặn khoang miệng.',
    vibrationNote: 'Hơi đi hoàn toàn qua đường mũi, rung rõ ở sống mũi.',
    targetPitchHz: 185,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Phân biệt với L: Lưỡi âm N ép phẳng chân răng, hơi thoát đường mũi.'
  },
  {
    id: 'phoneme_o',
    category: 'alphabet',
    title: 'Chữ O (Tròn vành môi rộng)',
    phoneme: 'O',
    sampleWord: 'Quả bóng / Con ong',
    visemeType: 'ROUND_O',
    mouthShape: 'Môi chúm tròn như quả trứng, không khép mép môi.',
    tonguePosition: 'Cuống lưỡi hơi nâng nhẹ về phía sau họng, đầu lưỡi thụt lùi.',
    vibrationNote: 'Luồng hơi đi thẳng qua khoang miệng tròn, âm trầm ấm.',
    targetPitchHz: 160,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Nguyên_âm_tiếng_Việt',
    tips: 'Soi gương để đảm bảo viền môi tạo thành vòng tròn đối xứng hoàn hảo.'
  },
  {
    id: 'phoneme_oo',
    category: 'alphabet',
    title: 'Chữ Ô (Tròn môi chúm nhỏ hơn O)',
    phoneme: 'Ô',
    sampleWord: 'Ô tô / Cái xô',
    visemeType: 'ROUND_O',
    mouthShape: 'Môi tròn và nhô ra phía trước nhiều hơn âm O, lỗ mở môi nhỏ hơn.',
    tonguePosition: 'Lưng lưỡi nâng cao hơn về phía vòm họng mềm.',
    vibrationNote: 'Âm thanh tròn trịa, vang sâu trong họng.',
    targetPitchHz: 170,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Nguyên_âm_tiếng_Việt',
    tips: 'Môi hơi chu về phía trước như đang huýt sáo nhẹ.'
  },
  {
    id: 'phoneme_ow',
    category: 'alphabet',
    title: 'Chữ Ơ (Môi mở nửa, kéo mép thư giãn)',
    phoneme: 'Ơ',
    sampleWord: 'Quả mơ / Cờ đỏ',
    visemeType: 'OPEN_FLOW',
    mouthShape: 'Môi không chúm tròn, mở rộng tự nhiên ở mức trung bình.',
    tonguePosition: 'Thân lưỡi nằm ngang tự nhiên ở giữa miệng, không nâng cao.',
    vibrationNote: 'Dây thanh quản rung đều, âm thanh êm dịu dễ phát âm.',
    targetPitchHz: 180,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Nguyên_âm_tiếng_Việt',
    tips: 'Đây là nguyên âm thư giãn nhất, cơ mặt hoàn toàn không căng thẳng.'
  },
  {
    id: 'phoneme_p',
    category: 'alphabet',
    title: 'Chữ P (Hai môi mím chặt bật hơi sắc)',
    phoneme: 'P',
    sampleWord: 'Đèn pin / Sa pa',
    visemeType: 'LIP_CLOSED',
    mouthShape: 'Hai môi ép chặt chặn luồng khí từ phổi đẩy lên.',
    tonguePosition: 'Lưỡi thả lỏng trong khoang miệng.',
    vibrationNote: 'Bật mở môi đột ngột, luồng gió phóng mạnh ra phía trước.',
    targetPitchHz: 195,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Để một tờ giấy mỏng trước môi, khi phát âm "P" tờ giấy phải bay lên.'
  },
  {
    id: 'phoneme_q',
    category: 'alphabet',
    title: 'Chữ Q (Chúm môi tròn bật hơi "Qu")',
    phoneme: 'Q',
    sampleWord: 'Quả táo / Quê hương',
    visemeType: 'ROUND_O',
    mouthShape: 'Môi chúm tròn ngay từ đầu để chuẩn bị phát âm tổ hợp "Qu".',
    tonguePosition: 'Cuống lưỡi tiếp xúc ngạc mềm rồi nhả nhanh kết hợp mở tròn môi.',
    vibrationNote: 'Âm thanh lướt nhanh từ tắc sang bán nguyên âm tròn môi.',
    targetPitchHz: 190,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Chữ Q trong tiếng Việt luôn đi kèm chữ u tạo thành âm "Qu".'
  },
  {
    id: 'phoneme_r',
    category: 'alphabet',
    title: 'Chữ R (Rung nhẹ đầu lưỡi)',
    phoneme: 'R',
    sampleWord: 'Con rùa / Rổ rá',
    visemeType: 'SPREAD_SMILE',
    mouthShape: 'Miệng mở vừa phải, hai khóe môi hơi kéo căng.',
    tonguePosition: 'Đầu lưỡi uốn cong về phía ngạc cứng và rung nhẹ khi có luồng hơi đi qua.',
    vibrationNote: 'Dây thanh rung kết hợp độ rung cơ học của đầu lưỡi.',
    targetPitchHz: 185,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Uốn cong đầu lưỡi lên vòm họng trên, đẩy hơi đều để đầu lưỡi rung khẽ.'
  },
  {
    id: 'phoneme_s',
    category: 'alphabet',
    title: 'Chữ S (Đầu lưỡi sát ngạc trên thổi luồng gió)',
    phoneme: 'S',
    sampleWord: 'Quyển sách / Dòng sông',
    visemeType: 'SPREAD_SMILE',
    mouthShape: 'Môi hơi chu nhẹ hoặc dẹt, hai hàm răng khép gần nhau.',
    tonguePosition: 'Đầu lưỡi uốn cong nhẹ áp sát ngạc cứng tạo rãnh hẹp.',
    vibrationNote: 'Âm xát vô thanh, tiếng gió thổi rít rõ ràng qua kẽ răng.',
    targetPitchHz: 220,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Tiếng xì xào mạnh mẽ như tiếng gió rít qua rặng tre.'
  },
  {
    id: 'phoneme_t',
    category: 'alphabet',
    title: 'Chữ T (Đầu lưỡi chạm răng trên bật dứt khoát)',
    phoneme: 'T',
    sampleWord: 'Bàn tay / Ti vi',
    visemeType: 'TEETH_TO_ROUND',
    mouthShape: 'Miệng mở tự nhiên, răng hơi hé.',
    tonguePosition: 'Đầu lưỡi chạm sát mặt sau của răng cửa hàm trên rồi bật ra.',
    vibrationNote: 'Âm tắc vô thanh, luồng hơi bật ra dứt khoát không ngân dài.',
    targetPitchHz: 200,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Đầu lưỡi chạm chân răng trên thật nhanh rồi thụt lại.'
  },
  {
    id: 'phoneme_u',
    category: 'alphabet',
    title: 'Chữ U (Chúm môi tròn nhỏ sâu)',
    phoneme: 'U',
    sampleWord: 'Cây tre / Đu đủ',
    visemeType: 'ROUND_O',
    mouthShape: 'Môi chu ra phía trước nhiều nhất, lỗ mở môi rất nhỏ như đầu đũa.',
    tonguePosition: 'Cuống lưỡi nâng cao nhất về phía ngạc mềm, đầu lưỡi lùi sâu.',
    vibrationNote: 'Âm thanh trầm sâu, rung vang ở lồng ngực và cổ họng.',
    targetPitchHz: 150,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Nguyên_âm_tiếng_Việt',
    tips: 'Chu môi hết cỡ về phía trước như đang thổi một ngọn nến ở xa.'
  },
  {
    id: 'phoneme_uw',
    category: 'alphabet',
    title: 'Chữ Ư (Mép môi hơi dẹt, lưỡi lùi sau)',
    phoneme: 'Ư',
    sampleWord: 'Bức thư / Con sư tử',
    visemeType: 'OPEN_FLOW',
    mouthShape: 'Miệng mở hẹp, hai mép môi hơi căng dẹt sang hai bên (không chu môi như U).',
    tonguePosition: 'Lưng lưỡi nâng cao ở phần sau vòm họng.',
    vibrationNote: 'Âm thanh trong trẻo, rung ở vòm miệng trên.',
    targetPitchHz: 195,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Nguyên_âm_tiếng_Việt',
    tips: 'Khẩu hình giống như đang cười mỉm nhẹ trong khi phát âm u.'
  },
  {
    id: 'phoneme_v',
    category: 'alphabet',
    title: 'Chữ V (Răng trên cắn nhẹ môi dưới rung)',
    phoneme: 'V',
    sampleWord: 'Vui vẻ / Con voi',
    visemeType: 'TEETH_TO_ROUND',
    mouthShape: 'Răng cửa hàm trên chạm nhẹ lên phần ướt của môi dưới.',
    tonguePosition: 'Lưỡi nằm thả lỏng tự nhiên trong miệng.',
    vibrationNote: 'Thanh quản rung mạnh tạo tiếng rè rè khi luồng hơi ma sát qua khe răng và môi.',
    targetPitchHz: 180,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Cảm nhận môi dưới hơi tê tê khi phát âm âm "V".'
  },
  {
    id: 'phoneme_x',
    category: 'alphabet',
    title: 'Chữ X (Đầu lưỡi hạ thấp thổi luồng hơi nhẹ)',
    phoneme: 'X',
    sampleWord: 'Xe đạp / Màu xanh',
    visemeType: 'SPREAD_SMILE',
    mouthShape: 'Hai mép môi kéo sang hai bên, răng khép hờ.',
    tonguePosition: 'Đầu lưỡi chạm nhẹ vào chân răng cửa dưới, luồng hơi đi qua khe răng.',
    vibrationNote: 'Âm xát nhẹ nhàng, tiếng gió thanh thoát êm tai.',
    targetPitchHz: 215,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Khác với S cong lưỡi, âm X đầu lưỡi giữ phẳng hạ thấp chân răng dưới.'
  },
  {
    id: 'phoneme_y',
    category: 'alphabet',
    title: 'Chữ Y (Nguyên âm dài dẹt môi)',
    phoneme: 'Y',
    sampleWord: 'Y tá / Ý nghĩa',
    visemeType: 'SPREAD_SMILE',
    mouthShape: 'Tương tự chữ I nhưng thường có trường độ ngân dài hơn.',
    tonguePosition: 'Lưng lưỡi nâng cao sát vòm cứng, đầu lưỡi chạm chân răng dưới.',
    vibrationNote: 'Âm thanh trong trẻo, trường độ kéo dài rõ ràng.',
    targetPitchHz: 230,
    youtubeUrl: '',
    courseUrl: 'https://vi.wikipedia.org/wiki/Nguyên_âm_tiếng_Việt',
    tips: 'Trong tiếng Việt, chữ Y còn gọi là i dài, dùng trong các từ ghép trang trọng.'
  },

  // ================= 2. TỪ ĐƠN HÀNG NGÀY =================
  {
    id: 'word_me',
    category: 'words',
    title: 'Từ đơn: "MẸ" (Gia đình)',
    phoneme: 'M-Ẹ',
    sampleWord: 'Mẹ',
    visemeType: 'LIP_TO_OPEN',
    mouthShape: 'Khép môi tạo âm "M" -> Mở nhanh xuống dưới tạo âm "Ẹ".',
    tonguePosition: 'Từ trạng thái nghỉ chuyển sang hạ thấp đầu lưỡi.',
    vibrationNote: 'Nhấn giọng có dấu nặng (ngắt hơi dứt khoát ở đáy cổ).',
    targetPitchHz: 155,
    youtubeUrl: '',
    courseUrl: 'https://luyentu.com',
    tips: 'Dấu nặng cần phát âm dứt khoát, âm trầm và khép hơi lại.'
  },
  {
    id: 'word_nuoc',
    category: 'words',
    title: 'Từ đơn: "NƯỚC" (Nhu cầu)',
    phoneme: 'N-ƯỚC',
    sampleWord: 'Uống nước',
    visemeType: 'TEETH_TO_ROUND',
    mouthShape: 'Đầu lưỡi chạm răng trên tạo âm "N" -> kéo mép miệng dẹt "ƯƠ" -> khép cuống họng "C".',
    tonguePosition: 'Đầu lưỡi chạm nướu trên rồi giật nhẹ về sau.',
    vibrationNote: 'Dấu sắc: Tông giọng vút cao lên khoảng 30 Hz.',
    targetPitchHz: 230,
    youtubeUrl: '',
    courseUrl: 'https://luyentu.com',
    tips: 'Luyện tập cùng từ "Uống" để tạo thành cặp từ hoàn chỉnh.'
  },
  {
    id: 'word_cam_on',
    category: 'words',
    title: 'Từ đơn: "CẢM ƠN" (Lịch sự)',
    phoneme: 'C-ẢM ƠN',
    sampleWord: 'Cảm ơn',
    visemeType: 'OPEN_FLOW',
    mouthShape: 'Mở miệng vừa tạo âm "Cảm" (dấu hỏi võng xuống rồi nhấc lên) -> "Ơn" mở thư giãn.',
    tonguePosition: 'Cuống lưỡi nâng chặn hơi rồi mở ra vòm miệng mềm.',
    vibrationNote: 'Ngữ điệu mềm mại, chân thành.',
    targetPitchHz: 195,
    youtubeUrl: '',
    courseUrl: 'https://luyentu.com',
    tips: 'Kết hợp ánh mắt mỉm cười thân thiện khi nói từ này.'
  },

  // ================= 3. GHÉP CÂU GIAO TIẾP =================
  {
    id: 'sent_chao_moi_nguoi',
    category: 'sentences',
    title: 'Câu: "Xin chào mọi người"',
    phoneme: 'XIN CHÀO MỌI NGƯỜI',
    sampleWord: 'Giao tiếp hằng ngày',
    visemeType: 'SENTENCE_COMPOUND',
    mouthShape: 'Môi dẹt "Xin" -> Chúm tròn "Chào" -> Ngậm môi "Mọi" -> Thả lỏng "Người".',
    tonguePosition: 'Lưỡi di chuyển linh hoạt nhịp nhàng giữa các phụ âm.',
    vibrationNote: 'Nhịp thở đều đặn, không ngắt quãng giữa các từ.',
    targetPitchHz: 200,
    youtubeUrl: '',
    courseUrl: 'https://luyentu.com',
    tips: 'Hít sâu một hơi trước khi bắt đầu nói trọn vẹn câu 4 chữ này.'
  },
  {
    id: 'sent_muon_uong_nuoc',
    category: 'sentences',
    title: 'Câu: "Con muốn uống nước"',
    phoneme: 'CON MUỐN UỐNG NƯỚC',
    sampleWord: 'Bày tỏ nhu cầu cấp thiết',
    visemeType: 'SENTENCE_COMPOUND',
    mouthShape: 'Khẩu hình mở nhịp nhàng: Tròn (Con) -> Chúm (Muốn) -> Tròn (Uống) -> Dẹt nhấc cao (Nước).',
    tonguePosition: 'Cuống họng mở rộng để âm thanh thoát ra rõ ràng không bị nghẹt.',
    vibrationNote: 'Từ "Nước" ở cuối câu nâng cao ngữ điệu rõ nét.',
    targetPitchHz: 215,
    youtubeUrl: '',
    courseUrl: 'https://luyentu.com',
    tips: 'Rất quan trọng cho các bạn nhỏ khiếm thính để gọi người thân khi khát.'
  },
  {
    id: 'sent_hom_nay_vui',
    category: 'sentences',
    title: 'Câu: "Hôm nay tôi rất vui"',
    phoneme: 'HÔM NAY TÔI RẤT VUI',
    sampleWord: 'Bày tỏ cảm xúc',
    visemeType: 'SENTENCE_COMPOUND',
    mouthShape: 'Môi mở tròn "Hôm" -> dẹt "Nay" -> tròn "Tôi" -> sắc nét "Rất" -> cười tươi "Vui".',
    tonguePosition: 'Đầu lưỡi linh hoạt di chuyển theo từng âm tiết.',
    vibrationNote: 'Âm điệu tươi vui, cao độ sáng.',
    targetPitchHz: 220,
    youtubeUrl: '',
    courseUrl: 'https://luyentu.com',
    tips: 'Nụ cười khi nói giúp tạo khẩu hình chuẩn xác nhất cho từ "Vui".'
  },

  // ================= 4. DẤU THANH TIẾNG VIỆT =================
  {
    id: 'tone_sac_huyen',
    category: 'tones',
    title: 'Luyện Dấu: Sắc (/) và Huyền (\\)',
    phoneme: 'MA - MÁ - MÀ',
    sampleWord: 'Độ cao âm thanh',
    visemeType: 'TONE_PITCH',
    mouthShape: 'Giữ khẩu hình chuẩn và điều chỉnh độ căng dây thanh quản.',
    tonguePosition: 'Dấu sắc: Nâng nhẹ lưỡi và đẩy hơi mạnh. Dấu huyền: Thả lỏng hạ thấp âm.',
    vibrationNote: 'Dấu sắc vút lên +40Hz; Dấu huyền hạ xuống -30Hz so với thanh ngang.',
    targetPitchHz: 240,
    youtubeUrl: '',
    courseUrl: 'https://luyentu.com',
    tips: 'Quan sát biểu đồ sóng âm thanh trực tiếp để nhìn thấy đường cong cao độ.'
  },

  // ================= 5. BÀI GIẢNG HOẠT HÌNH THIẾU NHI =================
  {
    id: 'kids_animals',
    category: 'kids',
    title: 'Bé Tập Nói: Tiếng Kêu Con Vật (Mèo, Chó, Gà)',
    phoneme: 'MEO - GÂU - CÚC CU',
    sampleWord: 'Con Mèo / Con Chó',
    visemeType: 'CARTOON_CAT',
    mouthShape: 'Khẩu hình chú mèo hoạt hình chúm môi tròn rồi mở rộng mép cười đáng yêu.',
    tonguePosition: 'Đầu lưỡi chạm răng trên rồi lùi nhẹ về sau khoang họng theo nhịp hoạt hình.',
    vibrationNote: 'Dây thanh rung ngân nga, tạo ngữ điệu vui tươi giúp bé hào hứng bắt chước.',
    targetPitchHz: 260,
    youtubeUrl: 'https://www.youtube-nocookie.com/embed/Hd5SxZFgLCk?autoplay=0&rel=0',
    courseUrl: 'https://vtv7.vtv.vn',
    tips: 'Cho bé nhìn vào gương và bắt chước khẩu hình chú mèo hoạt hình sinh động.'
  },
  {
    id: 'kids_alphabet_fun',
    category: 'kids',
    title: 'Bài Ca Bảng Chữ Cái Hoạt Hình (A Ă Â B C)',
    phoneme: 'A-B-C VUI NHỘN',
    sampleWord: 'Bảng chữ cái hoạt hình',
    visemeType: 'CARTOON_BOUNCE',
    mouthShape: 'Môi cử động nhịp nhàng theo từng nốt nhạc hoạt hình vui tươi đầy màu sắc.',
    tonguePosition: 'Lưỡi chuyển động linh hoạt nhảy múa theo giai điệu bài hát.',
    vibrationNote: 'Thanh quản rung theo giai điệu vui vẻ, rèn luyện trường độ âm thanh cho bé.',
    targetPitchHz: 250,
    youtubeUrl: 'https://www.youtube-nocookie.com/embed/yqsux6Y1D1M?autoplay=0&rel=0',
    courseUrl: 'https://vtv7.vtv.vn',
    tips: 'Vừa hát theo nhạc vừa vỗ tay để cảm nhận nhịp điệu phát âm chuẩn xác.'
  },
  {
    id: 'kids_family_love',
    category: 'kids',
    title: 'Bé Gọi Yêu Thương: "Ba Ơi, Mẹ Ơi!"',
    phoneme: 'BA ƠI - MẸ ƠI',
    sampleWord: 'Ba Ơi / Mẹ Ơi',
    visemeType: 'LIP_TO_OPEN',
    mouthShape: 'Ngậm môi bật nhẹ chữ "Ba" và dẹt môi kéo dài chữ "Mẹ", kết thúc tròn vành "Ơi".',
    tonguePosition: 'Thân lưỡi nâng hạ linh hoạt, cổ họng thả lỏng ấm áp.',
    vibrationNote: 'Rung thanh quản tình cảm, âm vang ấm áp thể hiện tình yêu gia đình.',
    targetPitchHz: 230,
    youtubeUrl: 'https://www.youtube-nocookie.com/embed/P24-raUvLOU?autoplay=0&rel=0',
    courseUrl: 'https://luyentu.com',
    tips: 'Đặt tay lên má mẹ hoặc ba để bé cảm nhận độ rung và hơi ấm khi gọi.'
  },
  {
    id: 'kids_magic_words',
    category: 'kids',
    title: 'Phép Lịch Sự Nhí: "Dạ - Vâng - Cảm Ơn"',
    phoneme: 'DẠ - VÂNG - CẢM ƠN',
    sampleWord: 'Dạ ngoan / Cảm ơn',
    visemeType: 'SPREAD_SMILE',
    mouthShape: 'Cười tươi, khép nhẹ răng tạo âm "Dạ", sau đó mở môi tròn nhẹ tạo âm "Vâng".',
    tonguePosition: 'Đầu lưỡi chạm nướu trên dứt khoát rồi thu về giữa miệng.',
    vibrationNote: 'Âm thanh dứt khoát, thanh thoát, thể hiện sự lễ phép ngoan ngoãn.',
    targetPitchHz: 240,
    youtubeUrl: 'https://www.youtube-nocookie.com/embed/g04xhdSqxB8?autoplay=0&rel=0',
    courseUrl: 'https://luyentu.com',
    tips: 'Kết hợp cử chỉ gật đầu nhẹ và mỉm cười khi phát âm.'
  },
  {
    id: 'word_xin_chao',
    category: 'words',
    title: 'Từ đơn: "XIN CHÀO" (Lịch sự)',
    phoneme: 'X-IN CH-ÀO',
    sampleWord: 'Xin chào',
    visemeType: 'SPREAD_SMILE',
    mouthShape: 'Môi dẹt tạo âm Xin, sau đó chu tròn nhẹ tạo âm Chào.',
    tonguePosition: 'Đầu lưỡi hạ thấp ở Xin, cuống lưỡi nâng nhẹ ở Chào.',
    vibrationNote: 'Ngữ điệu tươi, lên nhẹ ở cuối từ.',
    targetPitchHz: 205,
    youtubeUrl: '',
    courseUrl: 'https://luyentu.com',
    tips: 'Kết hợp mỉm cười và gật đầu nhẹ khi nói.'
  },
  {
    id: 'word_benh_vien',
    category: 'words',
    title: 'Từ đơn: "BỆNH VIỆN" (Y tế)',
    phoneme: 'B-ỆNH V-IỆN',
    sampleWord: 'Bệnh viện',
    visemeType: 'OPEN_FLOW',
    mouthShape: 'Ngậm môi bật âm B, mở vừa ở Bệnh, dẹt môi kéo dài ở Viện.',
    tonguePosition: 'Lưỡi thả lỏng, đầu lưỡi chạm nướu dưới ở âm cuối.',
    vibrationNote: 'Giữ nhịp đều, không ngắt giữa hai âm tiết.',
    targetPitchHz: 190,
    youtubeUrl: '',
    courseUrl: 'https://luyentu.com',
    tips: 'Từ quan trọng khi cần đi khám, luyện chậm từng âm tiết trước.'
  },
  {
    id: 'sent_can_giup_do',
    category: 'sentences',
    title: 'Câu: "Bạn có thể giúp tôi không?"',
    phoneme: 'BẠN CÓ THỂ GIÚP TÔI KHÔNG',
    sampleWord: 'Nhờ giúp đỡ',
    visemeType: 'SENTENCE_COMPOUND',
    mouthShape: 'Khẩu hình chuyển nhịp nhàng, cuối câu mở nhẹ tạo ngữ điệu câu hỏi.',
    tonguePosition: 'Lưỡi linh hoạt, giữ hơi đều suốt câu.',
    vibrationNote: 'Lên giọng nhẹ ở từ Không cuối câu.',
    targetPitchHz: 210,
    youtubeUrl: '',
    courseUrl: 'https://luyentu.com',
    tips: 'Hít sâu trước khi nói, giữ tốc độ chậm và rõ từng từ.'
  },
  {
    id: 'sent_nha_ve_sinh_o_dau',
    category: 'sentences',
    title: 'Câu: "Nhà vệ sinh ở đâu?"',
    phoneme: 'NHÀ VỆ SINH Ở ĐÂU',
    sampleWord: 'Hỏi địa điểm thiết yếu',
    visemeType: 'SENTENCE_COMPOUND',
    mouthShape: 'Mở vừa ở Nhà, khép nhẹ ở Vệ Sinh, tròn môi ở Đâu.',
    tonguePosition: 'Đầu lưỡi chạm nướu trên ở âm Đ, thả lỏng cuối câu.',
    vibrationNote: 'Ngữ điệu hỏi rõ ở cuối câu.',
    targetPitchHz: 215,
    youtubeUrl: '',
    courseUrl: 'https://luyentu.com',
    tips: 'Câu thiết yếu khi ra ngoài, ưu tiên luyện thuộc lòng.'
  },
  {
    id: 'tone_hoi_nga',
    category: 'tones',
    title: 'Luyện Dấu: Hỏi (?) và Ngã (~)',
    phoneme: 'MA - MẢ - MÃ',
    sampleWord: 'Độ cong cao độ',
    visemeType: 'TONE_PITCH',
    mouthShape: 'Giữ nguyên khẩu hình, chỉ thay đổi độ căng dây thanh quản.',
    tonguePosition: 'Dấu hỏi: hạ rồi nâng nhẹ. Dấu ngã: gãy khúc giữa âm rồi nâng lên.',
    vibrationNote: 'Dấu hỏi võng xuống rồi lên, dấu ngã ngắt nhẹ giữa chừng.',
    targetPitchHz: 225,
    youtubeUrl: '',
    courseUrl: 'https://luyentu.com',
    tips: 'Quan sát biểu đồ sóng âm để thấy đường cong hỏi/ngã khác sắc/huyền.'
  },
  {
    id: 'tone_nang',
    category: 'tones',
    title: 'Luyện Dấu: Nặng (.)',
    phoneme: 'MA - MẠ',
    sampleWord: 'Âm ngắt mạnh cuối',
    visemeType: 'TONE_PITCH',
    mouthShape: 'Khẩu hình giữ nguyên, kết thúc âm dứt khoát và ngắn.',
    tonguePosition: 'Thả lỏng lưỡi, chặn hơi đột ngột ở cuối âm.',
    vibrationNote: 'Cao độ hạ thấp và ngắt mạnh, rung thanh quản dừng đột ngột.',
    targetPitchHz: 165,
    youtubeUrl: '',
    courseUrl: 'https://luyentu.com',
    tips: 'So sánh với thanh ngang Ma để cảm nhận độ ngắt của dấu nặng.'
  },

];

const DEAD_SPEECH_YOUTUBE_IDS = [
  '5a4G7163c4Y',
  'a7Gsz802Vq4',
  'dKeqqR32_Yk',
  '4p11yDffzC0',
  '5m3lX_T6Bbg',
  'tgbNymZ7vqY',
  'dQw4w9WgXcQ'
];

function isLiveSpeechYoutubeUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  return !DEAD_SPEECH_YOUTUBE_IDS.some(dead => url.includes(dead));
}

function buildSpeechVideoMeta({
  youtubeId = '',
  videoTitle = '',
  videoSource = '',
  startSec = null,
  endSec = null,
  isCompilationWithTimestamp = false,
  videoStatus = ''
} = {}) {
  if (!youtubeId) {
    return {
      youtubeId: '',
      youtubeUrl: '',
      videoUrl: '',
      youtubeWatchUrl: '',
      videoTitle: '',
      videoSource: '',
      isCompilationWithTimestamp: false,
      startSec: null,
      endSec: null,
      videoStatus: videoStatus || 'CHO_VIDEO_CHUAN'
    };
  }
  const hasTimestamp = Boolean(
    isCompilationWithTimestamp &&
    typeof startSec === 'number' &&
    typeof endSec === 'number' &&
    startSec >= 0 &&
    endSec > startSec
  );
  const startInt = hasTimestamp ? Math.max(0, Math.floor(startSec)) : 0;
  const embedBase = `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=0&rel=0`;
  const watchBase = `https://www.youtube.com/watch?v=${youtubeId}`;
  const youtubeUrl = hasTimestamp && startInt > 0 ? `${embedBase}&start=${startInt}` : embedBase;
  const watchUrl = hasTimestamp && startInt > 0 ? `${watchBase}&t=${startInt}s` : watchBase;
  return {
    youtubeId,
    youtubeUrl,
    videoUrl: watchUrl,
    youtubeWatchUrl: watchUrl,
    videoTitle,
    videoSource,
    isCompilationWithTimestamp: hasTimestamp,
    startSec: hasTimestamp ? startSec : null,
    endSec: hasTimestamp ? endSec : null,
    videoStatus: videoStatus || 'KHOP_NOI_DUNG'
  };
}

const RAW_CURATED_SPEECH_VIDEOS = {
  // 1. Bảng chữ cái tiếng Việt (29 chữ cái) — mỗi YouTube ID chỉ gán cho 1 bài chính (không trùng lặp không timestamp)
  phoneme_a: { youtubeId: 'K_PtYuP3MHc', videoTitle: 'Làm quen với nhóm chữ a, ă, â - Tiếng Việt mẫu giáo [OLM.VN]', videoSource: 'YouTube · Học trực tuyến OLM' },
  phoneme_aw: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  phoneme_aa: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  phoneme_b: { youtubeId: 'X66UrX4UyqM', videoTitle: 'Làm quen với nhóm chữ b, d, đ - Tiếng Việt mẫu giáo [OLM.VN]', videoSource: 'YouTube · Học trực tuyến OLM' },
  phoneme_c: { youtubeId: 'NtSTYx-2EOM', videoTitle: 'Bài 2: Chữ C, O và dấu sắc | TIẾNG VIỆT 1 | VTV7', videoSource: 'YouTube · VTV7 - Vietnam national education channel' },
  phoneme_d: { youtubeId: '5Pc9K-iyNa8', videoTitle: 'Bài 3: Chữ D, Đ và dấu ngã | TIẾNG VIỆT 1 | VTV7', videoSource: 'YouTube · VTV7 - Vietnam national education channel' },
  phoneme_dd: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  phoneme_e: { youtubeId: 'WGX9zed67r4', videoTitle: 'Làm quen với nhóm chữ e, ê - Tiếng Việt mẫu giáo [OLM.VN]', videoSource: 'YouTube · Học trực tuyến OLM' },
  phoneme_ee: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  phoneme_g: { youtubeId: 'U9FLQ5TJMcY', videoTitle: 'Bài 5: Âm G, GH | TIẾNG VIỆT 1 | VTV7', videoSource: 'YouTube · VTV7 - Vietnam national education channel' },
  phoneme_h: { youtubeId: '1n-1jdIq4rg', videoTitle: 'Làm quen chữ cái H, K - OLM Mầm non [OLM.VN]', videoSource: 'YouTube · OLM Kids' },
  phoneme_i: { youtubeId: 'T-5N4m9iiYQ', videoTitle: 'Làm quen với nhóm chữ i, t, c - Tiếng Việt mẫu giáo [OLM.VN]', videoSource: 'YouTube · Học trực tuyến OLM' },
  phoneme_k: { youtubeId: '2vhlLJFvQmg', videoTitle: 'Bài 4: Âm H, K, KH, và dấu nặng | TIẾNG VIỆT 1 | VTV7', videoSource: 'YouTube · VTV7 - Vietnam national education channel' },
  phoneme_l: { youtubeId: '-O4dFQ3Xkcw', videoTitle: 'Bài 6 (FULL): Âm L, M, N, NH | TIẾNG VIỆT 1 | VTV7', videoSource: 'YouTube · VTV7 - Vietnam national education channel' },
  phoneme_m: { youtubeId: 'zYYQJITqRU8', videoTitle: 'Làm quen chữ cái l m n - OLM Mầm non [OLM.VN]', videoSource: 'YouTube · OLM Kids' },
  phoneme_n: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  phoneme_o: { youtubeId: 'UO0dBe8MJCU', videoTitle: 'Làm quen với nhóm chữ cái o, ô , ơ - Tiếng Việt mẫu giáo [OLM.VN]', videoSource: 'YouTube · Học trực tuyến OLM' },
  phoneme_oo: { youtubeId: 'vmi44_Xa9HY', videoTitle: 'Học phát âm tiếng Việt nguyên âm Ô cùng MC Thu Hằng | How to pronounce vowel " Ô "', videoSource: 'YouTube · Learn Vietnamese' },
  phoneme_ow: { youtubeId: 'SPbGTVh2uxk', videoTitle: 'Bài 3: Chữ Ô, Ơ và dấu hỏi | TIẾNG VIỆT 1 | VTV7', videoSource: 'YouTube · VTV7 - Vietnam national education channel' },
  phoneme_p: { youtubeId: 's7JvZ4F4zEs', videoTitle: 'HỌC CHỮ P | ABC Vui từng giờ Tập 18 | Bé làm quen với bảng chữ cái tiếng Việt', videoSource: 'YouTube · VTV7 KIDS' },
  phoneme_q: { youtubeId: 'bzQH9SDTxwQ', videoTitle: 'Bài 8: Âm QU, PH | TIẾNG VIỆT 1 | VTV7', videoSource: 'YouTube · VTV7 - Vietnam national education channel' },
  phoneme_r: { youtubeId: 'DCXbHgxIRmw', videoTitle: 'Bài 8: Âm R, V | TIẾNG VIỆT 1 | VTV7', videoSource: 'YouTube · VTV7 - Vietnam national education channel' },
  phoneme_s: { youtubeId: 'XrXjvHmHYWQ', videoTitle: 'Bài 10: Âm S, X | TIẾNG VIỆT 1 | VTV7', videoSource: 'YouTube · VTV7 - Vietnam national education channel' },
  phoneme_t: { youtubeId: 'f6zXUs-VM7Q', videoTitle: 'Bài 9: Âm T, TH | TIẾNG VIỆT 1 | VTV7', videoSource: 'YouTube · VTV7 - Vietnam national education channel' },
  phoneme_u: { youtubeId: '0iy8RseeJts', videoTitle: 'Bài 7: Âm U, Ư | TIẾNG VIỆT 1 | VTV7', videoSource: 'YouTube · VTV7 - Vietnam national education channel' },
  phoneme_uw: { youtubeId: 'iXokRPOe0Rs', videoTitle: 'Làm quen với nhóm chữ u, ư - Tiếng Việt mẫu giáo [OLM.VN]', videoSource: 'YouTube · Học trực tuyến OLM' },
  phoneme_v: { youtubeId: 'hGeQbcDqBlg', videoTitle: 'Âm V - Luyện phát âm Tiếng Việt - Giọng chuẩn Hà Nội', videoSource: 'YouTube · MỘC TIẾNG VIỆT' },
  phoneme_x: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  phoneme_y: { youtubeId: '-003H1ZF2pk', videoTitle: 'Làm quen với nhóm chữ g, y - Tiếng Việt mẫu giáo [OLM.VN]', videoSource: 'YouTube · Học trực tuyến OLM' },

  // 2. Từ đơn hàng ngày
  word_me: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  word_nuoc: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  word_cam_on: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  word_xin_chao: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  word_benh_vien: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },

  // 3. Ghép câu giao tiếp
  sent_chao_moi_nguoi: { youtubeId: 'EDCiCgU14kU', videoTitle: 'Dạy bé chào hỏi mọi người để trở thành em bé lễ phép lịch sự | CÙNG BÉ HỌC BÀI', videoSource: 'YouTube · Cùng Bé Học Bài' },
  sent_muon_uong_nuoc: { youtubeId: 'eYqA9HpPuG8', videoTitle: 'Dạy bé cách chia sẻ nhu cầu của bản thân - Dạy bé tập nói | | CÙNG BÉ HỌC BÀI', videoSource: 'YouTube · Cùng Bé Học Bài' },
  sent_hom_nay_vui: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  sent_can_giup_do: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  sent_nha_ve_sinh_o_dau: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },

  // 4. Dấu thanh tiếng Việt
  tone_sac_huyen: { youtubeId: 'vpWYf3jJ6xY', videoTitle: 'Bài 1: Thanh ngang, dấu huyền, dấu sắc | TIẾNG VIỆT 1 | VTV7', videoSource: 'YouTube · VTV7 - Vietnam national education channel' },
  tone_hoi_nga: { youtubeId: 'k0lVQRgfBoU', videoTitle: 'Tiếng Việt Lớp 1 | Học Phân Biệt Dấu Hỏi Và Dấu Ngã | VioEdu TV', videoSource: 'YouTube · VioEdu TV' },
  tone_nang: { youtubeId: 'YjgXo9h6cZ4', videoTitle: 'Bài 1: Dấu hỏi, dấu ngã, dấu nặng | TIẾNG VIỆT 1 | VTV7', videoSource: 'YouTube · VTV7 - Vietnam national education channel' },

  // 5. Hoạt hình thiếu nhi
  kids_animals: { youtubeId: 'Hd5SxZFgLCk', videoTitle: 'Tiếng kêu của các con vật kêu cho bé nghe - Gà, Vịt, Trâu, Bò - Tiếng kêu của động vật xung quanh bé', videoSource: 'YouTube · Kênh Thiếu Nhi - BHMEDIA' },
  kids_alphabet_fun: { youtubeId: 'yqsux6Y1D1M', videoTitle: 'ABC Song - Bài hát ABC Tiếng Việt [ Full ] | Giúp Bé Học Chữ Cái Qua Bài hát | VOI TV', videoSource: 'YouTube · VOI TV' },
  kids_family_love: { youtubeId: 'P24-raUvLOU', videoTitle: 'Dạy bé tập nói | Dạy bé học các thành viên trong gia đình của bé ông bà bố mẹ | Dạy bé học', videoSource: 'YouTube · DẠY BÉ HỌC' },
  kids_magic_words: { youtubeId: 'g04xhdSqxB8', videoTitle: 'Bài học cảm ơn và xin lỗi của Gấu con | Chun Chin | Chuyện kể cho bé', videoSource: 'YouTube · Chun Chin - Chill cùng bé iu' },

  // 6. Khởi động hơi thở & cơ miệng trị liệu
  breath_feather_blow: { youtubeId: 'SthgLgVLqsw', videoTitle: 'LUYỆN CỘT HƠI CHẮC KHỎE KHI NÓI | LUYỆN GIỌNG NÓI CÙNG GREEN VOICES | IMPROVE YOUR SPEAKING VOICES', videoSource: 'YouTube · LUYỆN GIỌNG NÓI' },
  breath_candle_puff: { youtubeId: 'P7BJ8bhawX0', videoTitle: '3 BÍ KÍP LUYỆN HƠI - Giọng nói truyền cảm - Trainer Đặng Tiến Dũng', videoSource: 'YouTube · Đặng Tiến Dũng Mentor' },
  breath_lip_trill: { youtubeId: '7IzskEy-uU4', videoTitle: 'Các bài tập cơ miệng giúp trẻ bật âm | Can thiệp trẻ chậm nói tại nhà | Cô Phạm Thuần Mẹ Việt', videoSource: 'YouTube · Mẹ Việt - Trẻ Chậm Nói. Giáo Dục Đặc Biệt' },
  breath_throat_hum: { youtubeId: 'ixvj7KLfCEE', videoTitle: 'Những bài tập môi miệng cho bé rối loạn ngôn ngữ và chậm nói', videoSource: 'YouTube · Dr PSY Việt Nam' },
  breath_vowel_a_sustain: { youtubeId: '_HnmxufXV2o', videoTitle: '5 Phút Tập Hơi Thở Mỗi Ngày Thay Đổi Hoàn Toàn Giọng Hát Của Bạn | Phạm Thành Luân', videoSource: 'YouTube · Thanh Nhạc Phạm Thành Luân' },
  breath_staccato_stop: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },

  // 7. Cặp âm dễ nhầm
  pair_b_p: { youtubeId: '_aOx-UVDDOE', videoTitle: 'Cách phát âm phụ âm chuẩn xác trong Tiếng Việt - MC MỸ VÂN', videoSource: 'YouTube · MC Mỹ Vân Official' },
  pair_d_dd: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  pair_t_th: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  pair_c_kh: { youtubeId: 'IJUsfjSd0KM', videoTitle: 'Cách chữa ngọng chữ “kh” ❤️', videoSource: 'YouTube · Trường Mầm Non Vinschool Smart City' },
  pair_s_x: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  pair_tr_ch: { youtubeId: 'FDGcQaR08xs', videoTitle: 'Bài 9: Âm CH, TR | TIẾNG VIỆT 1 | VTV7', videoSource: 'YouTube · VTV7 - Vietnam national education channel' },
  pair_l_n: { youtubeId: 'UFxN4h9J5Bs', videoTitle: 'Hướng dẫn chi tiết sửa ngọng L và N tận gốc cùng Hoàng Kim Ngọc', videoSource: 'YouTube · Hoàng Kim Ngọc' },
  pair_a_aw_aa: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },

  // 8. Giao tiếp đời sống
  survival_self_intro: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  survival_order_food: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  survival_ask_way: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  survival_medical_pain: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  survival_thanks_sorry: { youtubeId: 'p2a38xT8tTk', videoTitle: 'Dạy Bé 2 Tuổi Ứng Xử Chào Hỏi, Lễ Phép – Cảm Ơn Xin Lỗi | Playlist CÙNG BÉ HỌC BÀI', videoSource: 'YouTube · Cùng Bé Học Bài' },
  survival_emergency_help: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  survival_school_question: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  survival_family_chat: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' }
};

export const CURATED_SPEECH_VIDEOS = Object.fromEntries(
  Object.entries(RAW_CURATED_SPEECH_VIDEOS).map(([k, v]) => [k, buildSpeechVideoMeta(v)])
);

function attachVerifiedSpeechVideo(lesson) {
  const curated = CURATED_SPEECH_VIDEOS[lesson.id] || buildSpeechVideoMeta({ youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' });
  const useExisting = isLiveSpeechYoutubeUrl(lesson.youtubeUrl);
  const youtubeUrl = useExisting ? lesson.youtubeUrl : curated.youtubeUrl;
  const watchUrl = useExisting ? (lesson.videoUrl || lesson.youtubeWatchUrl || curated.videoUrl) : curated.videoUrl;
  const videoStatus = youtubeUrl ? 'KHOP_NOI_DUNG' : (curated.videoStatus || 'CHO_VIDEO_CHUAN');
  return {
    ...lesson,
    topic: lesson.topic || lesson.category,
    targetText: lesson.targetText || lesson.sampleWord || lesson.phoneme || '',
    youtubeId: useExisting ? (lesson.youtubeId || curated.youtubeId) : curated.youtubeId,
    youtubeUrl,
    videoUrl: watchUrl,
    youtubeWatchUrl: watchUrl,
    videoTitle: lesson.videoTitle || curated.videoTitle,
    videoSource: lesson.videoSource || curated.videoSource,
    isCompilationWithTimestamp: useExisting ? Boolean(lesson.isCompilationWithTimestamp) : curated.isCompilationWithTimestamp,
    startSec: useExisting ? (lesson.startSec ?? null) : curated.startSec,
    endSec: useExisting ? (lesson.endSec ?? null) : curated.endSec,
    videoStatus
  };
}

export const SPEECH_LESSONS = [
  ...BASE_SPEECH_LESSONS,
  ...EXTENDED_SPEECH_LESSONS
].map(enrichLessonPedagogy).map(attachVerifiedSpeechVideo);

export class SpeechCurriculumManager {
  static getCategories() {
    return Object.values(SpeechCategories);
  }

  static getLessons() {
    try {
      const custom = localStorage.getItem('signcam_speech_lessons');
      if (custom) {
        const parsed = JSON.parse(custom);
        if (!parsed || typeof parsed !== 'object') return SPEECH_LESSONS;
        return SPEECH_LESSONS.map(l => {
          const found = parsed[l.id];
          if (!found || typeof found !== 'object') return l;
          const safeCustomYt = sanitizeHttpUrl(found.youtubeUrl, '');
          const validCustomYt = Boolean(safeCustomYt) && isLiveSpeechYoutubeUrl(safeCustomYt);
          const safeCustomVideo = sanitizeHttpUrl(found.videoUrl, '');
          const safeCustomCourse = sanitizeHttpUrl(found.courseUrl, '');
          return {
            ...l,
            youtubeUrl: validCustomYt ? safeCustomYt : l.youtubeUrl,
            videoUrl: validCustomYt && safeCustomVideo ? safeCustomVideo : l.videoUrl,
            courseUrl: safeCustomCourse || l.courseUrl,
            videoTitle: typeof found.videoTitle === 'string' && found.videoTitle ? found.videoTitle : l.videoTitle,
            videoSource: typeof found.videoSource === 'string' && found.videoSource ? found.videoSource : l.videoSource
          };
        });
      }
    } catch (e) {}
    return SPEECH_LESSONS;
  }

  static getLessonsByCategory(catId) {
    if (!catId || typeof catId !== 'string') return [];
    return this.getLessons().filter(l => l.category === catId);
  }

  static getLessonsByDifficulty(level) {
    const numericLevel = Number(level);
    if (![1, 2, 3].includes(numericLevel)) return [];
    return this.getLessons().filter(l => l.difficulty === numericLevel);
  }

  static getLessonById(id) {
    if (!id || typeof id !== 'string') return null;
    return this.getLessons().find(l => l.id === id) || null;
  }

  static saveCustomLessonLink(lessonId, youtubeUrl, courseUrl) {
    try {
      let store = {};
      const raw = localStorage.getItem('signcam_speech_lessons');
      if (raw) store = JSON.parse(raw);
      const safeYoutubeUrl = sanitizeHttpUrl(youtubeUrl, '');
      const safeCourseUrl = sanitizeHttpUrl(courseUrl, '');
      store[lessonId] = {
        youtubeUrl: safeYoutubeUrl,
        courseUrl: safeCourseUrl
      };
      localStorage.setItem('signcam_speech_lessons', JSON.stringify(store));
      return true;
    } catch (e) {
      console.warn(e);
      return false;
    }
  }
}
