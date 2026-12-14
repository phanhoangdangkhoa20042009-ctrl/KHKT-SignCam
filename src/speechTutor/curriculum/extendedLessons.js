/**
 * Extended Vietnamese Speech Therapy Curriculum for Deaf / Hard-of-Hearing Learners
 * Giáo trình trị liệu ngôn ngữ chuyên sâu tiếng Việt:
 * 1. Khởi Động Hơi Thở (6 bài) — Nền tảng điều khiển luồng hơi & cảm nhận rung thanh quản
 * 2. Cặp Âm Dễ Nhầm (8 bài) — Phân biệt cặp âm tối thiểu qua xúc giác cổ họng & luồng hơi trước tay
 * 3. Giao Tiếp Đời Sống (8 bài) — Mẫu câu thực tế tăng tự tin hòa nhập cộng đồng
 */

export const XP_REWARD_BY_DIFFICULTY = Object.freeze({
  1: 20,
  2: 30,
  3: 45
});

export const EXTENDED_SPEECH_CATEGORIES = {
  BREATH: {
    id: 'breath',
    title: 'Khởi Động Hơi Thở',
    icon: 'air',
    color: 'cyan',
    badge: 'NỀN TẢNG 🌬️'
  },
  PAIRS: {
    id: 'pairs',
    title: 'Cặp Âm Dễ Nhầm',
    icon: 'compare_arrows',
    color: 'rose',
    badge: 'CHUYÊN SÂU 🎯'
  },
  DAILY_SURVIVAL: {
    id: 'daily_survival',
    title: 'Giao Tiếp Đời Sống',
    icon: 'volunteer_activism',
    color: 'amber',
    badge: 'THỰC TẾ 💬'
  }
};

const HARDER_ALPHABET_IDS = new Set([
  'phoneme_dd',
  'phoneme_g',
  'phoneme_k',
  'phoneme_l',
  'phoneme_n',
  'phoneme_p',
  'phoneme_q',
  'phoneme_r',
  'phoneme_s',
  'phoneme_v',
  'phoneme_x'
]);

const DEFAULT_ENCOURAGEMENTS = {
  alphabet: 'Mỗi lần bạn cảm nhận rõ khẩu hình và nhịp rung là một bước tiến vững chắc. Cứ tập thong thả nhé!',
  words: 'Bạn đang ghép âm rất tốt rồi! Luyện chậm từng âm tiết giúp giọng nói ngày càng rõ ràng hơn.',
  sentences: 'Nói trọn một câu cần nhiều hơi thở và sự kiên nhẫn — bạn đã làm rất dũng cảm, tiếp tục nhé!',
  tones: 'Dấu thanh tiếng Việt là thử thách khó nhất, chỉ cần đường sóng âm đổi hướng nhẹ là bạn đã tiến bộ rồi!',
  kids: 'Tuyệt vời quá! Vừa chơi vừa nhìn gương bắt chước khẩu hình mỗi ngày bé sẽ nói ngày càng rõ hơn!',
  breath: 'Hơi thở đều và thả lỏng chính là chiếc chìa khóa vàng giúp giọng nói vang và nhẹ nhàng hơn!',
  pairs: 'Phân biệt cặp âm dễ nhầm cần đôi tay cảm nhận tinh tế — bạn đang rèn kỹ năng rất chuyên sâu đấy!',
  daily_survival: 'Mỗi câu đời sống bạn luyện hôm nay sẽ giúp bạn tự tin hơn khi giao tiếp ngoài xã hội!'
};

function inferDefaultDifficulty(lesson) {
  const cat = lesson?.category || '';
  if (cat === 'breath' || cat === 'kids') return 1;
  if (cat === 'alphabet') {
    return HARDER_ALPHABET_IDS.has(lesson.id) ? 2 : 1;
  }
  if (cat === 'words' || cat === 'tones' || cat === 'pairs') return 2;
  if (cat === 'sentences' || cat === 'daily_survival') return 3;
  return 1;
}

function buildDefaultBreathCue(lesson) {
  const label = lesson.phoneme || lesson.title || 'âm mục tiêu';
  if (lesson.category === 'sentences' || lesson.category === 'daily_survival') {
    return `Hít sâu bằng bụng trong 2 giây, mở rộng lồng ngực rồi đẩy hơi đều xuyên suốt cụm "${label}" mà không gồng vai.`;
  }
  if (lesson.category === 'tones') {
    return `Lấy một hơi nhẹ bằng mũi, giữ cột hơi ổn định rồi điều chỉnh lực đẩy hơi tăng/giảm theo đường dấu thanh của "${label}".`;
  }
  return `Hít nhẹ bằng mũi xuống bụng, thả lỏng vai và đẩy luồng hơi êm đều qua khoang miệng khi phát âm "${label}".`;
}

function buildDefaultTactileCue(lesson) {
  const note = (lesson.vibrationNote || '').toLowerCase();
  if (note.includes('mũi')) {
    return 'Đặt hai đầu ngón tay nhẹ lên sống mũi và cánh mũi để cảm nhận rung ấm, đồng thời kiểm tra không có hơi mạnh thoát ra miệng.';
  }
  if (note.includes('vô thanh') || note.includes('gió')) {
    return 'Đặt một tay lên hõm cổ họng (cảm nhận ít hoặc không rung) và lòng bàn tay kia cách miệng 5cm để cảm nhận luồng hơi thoát ra.';
  }
  return 'Đặt nhẹ hai ngón tay lên hõm cổ họng để cảm nhận nhịp rung dây thanh quản, tay còn lại để cách miệng 5cm kiểm tra độ đều của luồng hơi.';
}

function buildDefaultCommonMistake(lesson) {
  if (lesson.category === 'sentences' || lesson.category === 'daily_survival') {
    return 'Thường nói dồn quá nhanh khiến hụt hơi giữa câu hoặc dính các âm tiết vào nhau mà không kịp chuyển khẩu hình.';
  }
  if (lesson.category === 'tones') {
    return 'Giữ cùng một độ căng cổ họng khiến các thanh điệu bị bằng nhau (nghe giống thanh ngang), chưa tạo độ lên/xuống rõ.';
  }
  if (lesson.category === 'words') {
    return 'Bỏ quên phụ âm cuối hoặc chuyển khẩu hình giữa hai âm tiết chưa dứt khoát nên âm nghe bị mờ.';
  }
  return 'Căng cứng cơ hàm hoặc đẩy hơi quá mạnh khiến cổ họng nhanh mỏi và khẩu hình bị lệch so với gương mẫu.';
}

function buildDefaultMicroSteps(lesson) {
  const phoneme = lesson.phoneme || lesson.sampleWord || lesson.title || 'âm mẫu';
  const shortMouth = lesson.mouthShape
    ? lesson.mouthShape.replace(/\.$/, '')
    : 'điều chỉnh môi và hàm theo hình minh họa';
  return [
    `Khởi động hơi: Hít nhẹ bằng mũi xuống bụng 2 giây, thả lỏng vai và hàm trước khi bật âm "${phoneme}".`,
    `Tập khẩu hình gương: Soi gương và giữ chuẩn tư thế — ${shortMouth}.`,
    `Phát âm cảm nhận rung: Đặt tay lên cổ họng hoặc trước miệng khi đọc "${phoneme}", giữ nhịp rung/hơi ổn định.`
  ];
}

/**
 * Chuẩn hóa và bổ sung đầy đủ metadata sư phạm cho mọi bài học (cả bài cũ và bài mới).
 * Hàm thuần (pure): không mutate object đầu vào.
 */
export function enrichLessonPedagogy(lesson) {
  if (!lesson || typeof lesson !== 'object') {
    throw new TypeError('enrichLessonPedagogy requires a lesson object');
  }

  const rawDiff = Number(lesson.difficulty);
  const difficulty = [1, 2, 3].includes(rawDiff) ? rawDiff : inferDefaultDifficulty(lesson);
  const xpReward =
    typeof lesson.xpReward === 'number' && lesson.xpReward > 0
      ? lesson.xpReward
      : XP_REWARD_BY_DIFFICULTY[difficulty];

  const breathCue =
    typeof lesson.breathCue === 'string' && lesson.breathCue.trim().length > 0
      ? lesson.breathCue
      : buildDefaultBreathCue(lesson);

  const tactileCue =
    typeof lesson.tactileCue === 'string' && lesson.tactileCue.trim().length > 0
      ? lesson.tactileCue
      : buildDefaultTactileCue(lesson);

  const commonMistake =
    typeof lesson.commonMistake === 'string' && lesson.commonMistake.trim().length > 0
      ? lesson.commonMistake
      : buildDefaultCommonMistake(lesson);

  const encouragement =
    typeof lesson.encouragement === 'string' && lesson.encouragement.trim().length > 0
      ? lesson.encouragement
      : DEFAULT_ENCOURAGEMENTS[lesson.category] || DEFAULT_ENCOURAGEMENTS.alphabet;

  const hasValidMicroSteps =
    Array.isArray(lesson.microSteps) &&
    lesson.microSteps.length === 3 &&
    lesson.microSteps.every((s) => typeof s === 'string' && s.trim().length > 0);

  const microSteps = hasValidMicroSteps ? [...lesson.microSteps] : buildDefaultMicroSteps(lesson);

  return {
    ...lesson,
    topic: lesson.topic || lesson.category || '',
    targetText: lesson.targetText || lesson.sampleWord || lesson.phoneme || '',
    youtubeWatchUrl: lesson.youtubeWatchUrl || lesson.videoUrl || '',
    isCompilationWithTimestamp: Boolean(lesson.isCompilationWithTimestamp),
    startSec: lesson.startSec ?? null,
    endSec: lesson.endSec ?? null,
    videoStatus: lesson.videoStatus || (lesson.youtubeUrl ? 'KHOP_NOI_DUNG' : 'CHUA_CO_VIDEO'),
    difficulty,
    xpReward,
    breathCue,
    tactileCue,
    commonMistake,
    encouragement,
    microSteps
  };
}

export const EXTENDED_SPEECH_LESSONS = [
  // ================= 6. KHỞI ĐỘNG HƠI THỞ (6 BÀI) =================
  {
    id: 'breath_feather_blow',
    category: 'breath',
    title: 'Thổi Lông Vũ Kéo Dài Hơi',
    phoneme: 'PHÙ---',
    sampleWord: 'Hơi thở mảnh kéo dài 4 giây',
    visemeType: 'ROUND_O',
    mouthShape: 'Môi chu tròn nhỏ như đang cầm ống hút, hai má thả lỏng không phồng căng.',
    tonguePosition: 'Thân lưỡi hạ thấp nằm phẳng ở đáy miệng để luồng khí đi thẳng ra giữa.',
    vibrationNote: 'Dây thanh mở hoàn toàn không rung; chỉ nghe và cảm nhận luồng khí mát chảy đều.',
    targetPitchHz: 150,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://vi.wikipedia.org/wiki/Âm_ngữ_trị_liệu',
    tips: 'Tưởng tượng trước mặt có một chiếc lông vũ nhẹ: thổi thật êm để lông vũ bay lơ lửng chứ không rơi vút đi.',
    difficulty: 1,
    xpReward: 20,
    breathCue: 'Hít sâu bằng mũi cho bụng phình nhẹ 3 giây, sau đó đẩy ra một sợi hơi thật mảnh và đều suốt 4–5 giây.',
    tactileCue: 'Đặt lòng bàn tay cách môi 10cm: cảm nhận làn gió mát liên tục, đều đặn không bị ngắt quãng; đặt tay lên cổ họng thấy êm tĩnh.',
    commonMistake: 'Phồng hai má và thổi hết hơi trong 1 giây đầu khiến hụt hơi nhanh và căng cơ mặt.',
    encouragement: 'Hơi thở êm dịu này chính là nền tảng cho mọi câu nói dài. Bạn kiểm soát hơi rất tốt rồi!',
    microSteps: [
      'Khởi động hơi: Đặt một tay lên bụng, hít sâu bằng mũi 3 giây thấy bụng nâng nhẹ, vai không nhấc lên.',
      'Tập khẩu hình gương: Soi gương chu tròn hai môi tạo khe mở nhỏ bằng đầu ống hút, giữ hai má thư giãn.',
      'Phát âm cảm nhận rung: Thổi luồng hơi mát đều vào lòng bàn tay trong 4 giây, giữ cổ họng hoàn toàn mềm.'
    ]
  },
  {
    id: 'breath_candle_puff',
    category: 'breath',
    title: 'Thổi Nến Bật Hơi Mạnh',
    phoneme: 'PHÙ!',
    sampleWord: 'Bật hơi dứt khoát tắt nến',
    visemeType: 'ROUND_O',
    mouthShape: 'Hai môi khép hờ tích nhẹ áp suất rồi mở lỗ tròn nhỏ bật luồng hơi mạnh về phía trước.',
    tonguePosition: 'Lưỡi rút nhẹ về sau, không cản luồng hơi đẩy từ cơ hoành lên.',
    vibrationNote: 'Không rung dây thanh quản; năng lượng tập trung vào cú bật áp suất không khí dứt khoát.',
    targetPitchHz: 165,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://vi.wikipedia.org/wiki/Âm_ngữ_trị_liệu',
    tips: 'Cầm một dải giấy mỏng trước miệng 8cm: mỗi cú thổi dứt khoát phải làm dải giấy bật ngang rõ rệt.',
    difficulty: 1,
    xpReward: 20,
    breathCue: 'Hít nhanh xuống bụng, siết nhẹ cơ bụng và đẩy ra một cú bật hơi ngắn, gọn, có lực trong 0.5 giây.',
    tactileCue: 'Đưa lòng bàn tay cách miệng 8cm để cảm nhận luồng gió đập mạnh rõ rệt vào giữa bàn tay; cổ họng không rung.',
    commonMistake: 'Rướn cổ về phía trước hoặc gồng chặt cổ họng thay vì dùng lực đẩy nhẹ từ cơ bụng.',
    encouragement: 'Cú bật hơi dứt khoát này sẽ giúp bạn chinh phục dễ dàng các âm bật hơi như P, Th, Kh đấy!',
    microSteps: [
      'Khởi động hơi: Hít nhanh một hơi đầy xuống bụng, giữ cổ và vai hoàn toàn thoải mái.',
      'Tập khẩu hình gương: Mím nhẹ viền môi rồi tạo lỗ tròn nhỏ hướng thẳng về phía trước như nhắm ngọn nến.',
      'Phát âm cảm nhận rung: Đẩy hơi bụng thật gọn 3 nhịp liên tiếp vào lòng bàn tay, cảm nhận luồng gió bật rõ.'
    ]
  },
  {
    id: 'breath_lip_trill',
    category: 'breath',
    title: 'Rung Môi Thả Lỏng Hàm (Brrr)',
    phoneme: 'BRRR---',
    sampleWord: 'Rung môi như tiếng xe máy nhỏ',
    visemeType: 'LIP_CLOSED',
    mouthShape: 'Hai môi chạm hờ mềm mại hoàn toàn (không mím cứng) để luồng hơi làm môi rung lật phật liên tục.',
    tonguePosition: 'Lưỡi thả lỏng nằm yên dưới đáy miệng, hàm dưới buông tự nhiên không nghiến răng.',
    vibrationNote: 'Kết hợp rung dây thanh quản nhẹ nhàng cùng độ rung cơ học liên hồi ở hai viền môi.',
    targetPitchHz: 170,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://vi.wikipedia.org/wiki/Âm_ngữ_trị_liệu',
    tips: 'Nếu môi khó rung, hãy dùng hai ngón tay đỡ nhẹ hai bên khóe má nâng lên một chút để môi mềm hơn.',
    difficulty: 1,
    xpReward: 20,
    breathCue: 'Hít vào thoải mái rồi đẩy luồng hơi đều và đủ lực qua khe môi khép hờ để duy trì tiếng "Brrr" suốt 2–3 giây.',
    tactileCue: 'Cảm nhận cảm giác tê buồn rất vui ở cả hai bờ môi và nhịp rung ấm nhẹ khi đặt ngón tay lên cổ họng.',
    commonMistake: 'Mím môi quá chặt khiến hơi bị tắc lại, hoặc thổi hơi quá yếu làm môi ngừng rung ngay lập tức.',
    encouragement: 'Bài tập rung môi giúp gỡ bỏ mọi căng thẳng cơ mặt — cười lên nếu thấy buồn buồn ở môi nhé!',
    microSteps: [
      'Khởi động hơi: Hít hơi nhẹ bằng mũi, lắc nhẹ hàm sang hai bên để đảm bảo cơ hàm hoàn toàn thả lỏng.',
      'Tập khẩu hình gương: Khép hờ hai môi thật mềm, có thể đặt nhẹ đầu ngón tay ở hai má để hỗ trợ môi rung.',
      'Phát âm cảm nhận rung: Đẩy hơi kèm âm "Brrr" đều 2–3 giây, cảm nhận cả hai môi và cổ họng cùng rung êm.'
    ]
  },
  {
    id: 'breath_throat_hum',
    category: 'breath',
    title: 'Cảm Nhận Rung Cổ Họng (M / N)',
    phoneme: 'MMM - NNN',
    sampleWord: 'Ngân âm mũi cảm nhận rung',
    visemeType: 'LIP_CLOSED',
    mouthShape: 'Với M: ngậm kín hai môi tự nhiên. Với N: môi hé nhẹ, đầu lưỡi áp kín nướu trên.',
    tonguePosition: 'Âm M lưỡi nghỉ ở đáy miệng; âm N đầu lưỡi áp phẳng vào nướu răng trên chặn đường miệng.',
    vibrationNote: 'Dây thanh quản rung rõ rệt và liên tục, âm vang chạy lên khoang mũi làm sống mũi rung ấm.',
    targetPitchHz: 175,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://vi.wikipedia.org/wiki/Âm_ngữ_trị_liệu',
    tips: 'Nhắm mắt 2 giây khi ngân "Mmm..." để tập trung toàn bộ cảm giác vào độ rung dưới đầu ngón tay.',
    difficulty: 1,
    xpReward: 20,
    breathCue: 'Hít sâu nhẹ nhàng bằng mũi, giữ cột hơi ổn định và đẩy hơi thoát hoàn toàn qua đường mũi suốt 3 giây.',
    tactileCue: 'Một tay đặt lên hõm cổ họng, một ngón tay đặt nhẹ lên sống mũi: cảm nhận cả hai điểm cùng rung ấm rõ ràng.',
    commonMistake: 'Gồng chặt cổ họng tạo âm bị nghẹt hoặc mở khe môi khi ngân M làm mất độ rung sống mũi.',
    encouragement: 'Khi đôi tay bạn nhận ra nhịp rung cổ họng và sống mũi, bạn đã có "đôi tai xúc giác" cực kỳ lợi hại!',
    microSteps: [
      'Khởi động hơi: Hít chậm bằng mũi 2 giây, giữ cổ thẳng và cằm không ngước lên cao.',
      'Tập khẩu hình gương: Ngậm kín hai môi thật nhẹ (cho âm M) rồi chuyển sang hé môi áp lưỡi nướu trên (cho âm N).',
      'Phát âm cảm nhận rung: Ngân dài "Mmm..." 3 giây rồi "Nnn..." 3 giây, kiểm tra độ rung rõ ở cổ họng và sống mũi.'
    ]
  },
  {
    id: 'breath_vowel_a_sustain',
    category: 'breath',
    title: 'Ngân Nguyên Âm A Đều 3 Giây',
    phoneme: 'A--- (3s)',
    sampleWord: 'Giữ giọng vang ổn định',
    visemeType: 'OPEN_WIDE',
    mouthShape: 'Mở miệng rộng tự nhiên theo chiều dọc khoảng hai đốt ngón tay, viền môi mềm không căng cứng.',
    tonguePosition: 'Thân lưỡi nằm phẳng tự nhiên dưới đáy miệng, đầu lưỡi chạm nhẹ mặt sau răng cửa dưới.',
    vibrationNote: 'Dây thanh quản rung mạnh, tròn và giữ nguyên cao độ ổn định suốt 3 giây không chao đảo.',
    targetPitchHz: 185,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://vi.wikipedia.org/wiki/Nguyên_âm_tiếng_Việt',
    tips: 'Nhìn đường sóng âm trên màn hình và cố giữ sóng phẳng đều như một mặt hồ êm suốt 3 nhịp đếm.',
    difficulty: 1,
    xpReward: 20,
    breathCue: 'Hít sâu xuống bụng 2 giây rồi thả hơi ra thật đều khi mở giọng "A---", không đẩy ồ ạt ở giây đầu.',
    tactileCue: 'Đặt ba ngón tay lên cổ họng và ngực trên: cảm nhận độ rung ổn định liên tục không giật cục suốt 3 giây.',
    commonMistake: 'Mở giọng quá to lúc đầu rồi tụt hơi tắt dần ở giây thứ 2, hoặc khép dần hàm trước khi hết hơi.',
    encouragement: 'Giữ được âm A vang đều 3 giây nghĩa là cột hơi và dây thanh của bạn đã phối hợp cực kỳ ăn ý!',
    microSteps: [
      'Khởi động hơi: Hít một hơi sâu vừa đủ xuống bụng, giữ ngực mở và cổ họng hoàn toàn thư giãn.',
      'Tập khẩu hình gương: Soi gương mở rộng miệng chữ A, giữ cố định cằm không đóng mở nhấp nhô.',
      'Phát âm cảm nhận rung: Ngân "A---" đếm nhẩm 1-2-3, giữ nhịp rung dưới tay trên cổ họng đều đặn từ đầu đến cuối.'
    ]
  },
  {
    id: 'breath_staccato_stop',
    category: 'breath',
    title: 'Ngắt Hơi Dứt Khoát',
    phoneme: 'A! - A! - A!',
    sampleWord: 'Ngắt âm gọn có kiểm soát',
    visemeType: 'OPEN_WIDE',
    mouthShape: 'Mở miệng nhanh ở mỗi nhịp "A!" và giữ nguyên khuôn mở trong khoảnh khắc ngắt hơi giữa các nhịp.',
    tonguePosition: 'Lưỡi giữ phẳng ở đáy miệng, không cử động thừa giữa các lần ngắt.',
    vibrationNote: 'Dây thanh rung ngắn sắc nét rồi dừng hẳn tức thì tạo khoảng lặng sạch giữa 3 nhịp.',
    targetPitchHz: 190,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://vi.wikipedia.org/wiki/Âm_ngữ_trị_liệu',
    tips: 'Vỗ nhẹ tay lên đùi theo 3 nhịp "1 - 2 - 3": mỗi cái vỗ là một âm ngắn, gọn, dứt khoát.',
    difficulty: 2,
    xpReward: 30,
    breathCue: 'Hít một hơi duy nhất ở đầu bài, chia thành 3 nhịp đẩy cơ bụng ngắn gọn liên tiếp và dừng hơi sắc nét sau mỗi âm.',
    tactileCue: 'Đặt tay lên hõm cổ họng: cảm nhận rõ 3 nhịp "rung – tắt hẳn – rung – tắt hẳn – rung – tắt hẳn".',
    commonMistake: 'Kéo đuôi hơi thành "Aàa... Aàa..." khiến các nhịp dính liền nhau thay vì ngắt sạch.',
    encouragement: 'Kỹ năng ngắt hơi sắc nét này sẽ giúp bạn phát âm chuẩn nguyên âm Ă, Â và dấu nặng cực kỳ tự nhiên!',
    microSteps: [
      'Khởi động hơi: Hít sâu một lần xuống bụng, tập nhấp nhẹ cơ bụng 3 cái không thành tiếng để cảm nhận nhịp ngắt.',
      'Tập khẩu hình gương: Mở khẩu hình chữ A gọn gàng, giữ hàm ổn định không giật cổ.',
      'Phát âm cảm nhận rung: Đọc "A! – A! – A!" dứt khoát, tay đặt cổ họng kiểm tra độ rung dừng sạch sau từng nhịp.'
    ]
  },

  // ================= 7. CẶP ÂM DỄ NHẦM (8 BÀI) =================
  {
    id: 'pair_b_p',
    category: 'pairs',
    title: 'Cặp Âm B vs P (Rung Cổ Hữu Thanh vs Bật Hơi Vô Thanh)',
    phoneme: 'B / P',
    sampleWord: 'Ba / Đèn pin (Pa)',
    visemeType: 'LIP_CLOSED',
    mouthShape: 'Cả B và P đều mím kín hai môi giống hệt nhau khi nhìn gương, khác nhau ở độ rung cổ họng và lực bật hơi.',
    tonguePosition: 'Lưỡi thả lỏng nằm yên trong khoang miệng cho cả hai âm.',
    vibrationNote: 'Âm B: cổ họng RUNG rõ trước và khi mở môi, luồng hơi nhẹ. Âm P: cổ họng KHÔNG rung, luồng hơi bật mạnh ra trước tay.',
    targetPitchHz: 180,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Nhìn gương B và P trông y hệt nhau — hãy dùng một tay áp cổ họng, một tay để trước miệng để phân biệt 100%.',
    difficulty: 2,
    xpReward: 30,
    breathCue: 'Âm B đẩy hơi vừa phải kèm bật giọng ngay; âm P nén nhẹ luồng hơi sau hai môi rồi phóng mạnh gió ra trước bàn tay.',
    tactileCue: 'Tay trái chạm cổ họng, tay phải cách miệng 5cm: nói "B" thấy cổ họng RUNG và gió nhẹ; nói "P" thấy cổ họng IM và gió đập mạnh vào lòng bàn tay.',
    commonMistake: 'Phát âm P thành B do quen bật rung cổ họng quá sớm, hoặc phát âm B mà thổi quá nhiều gió.',
    encouragement: 'Phân biệt B và P qua đôi tay là bước ngoặt lớn của người khiếm thính — bạn đang làm cực kỳ bài bản!',
    microSteps: [
      'Khởi động hơi: Hít nhẹ xuống bụng, tập 1 nhịp rung cổ "B" nhẹ rồi 1 nhịp thổi nến "P" không tiếng.',
      'Tập khẩu hình gương: Soi gương mím kín hai môi đều nhau, quan sát khuôn môi bật mở dứt khoát.',
      'Phát âm cảm nhận rung: Luân phiên "Ba – Pa – Ba – Pa" với một tay ở cổ họng và một tay trước miệng để đối chiếu rõ rung và gió.'
    ]
  },
  {
    id: 'pair_d_dd',
    category: 'pairs',
    title: 'Cặp Âm D vs Đ (Xát Mềm vs Đập Lưỡi Bật Mạnh)',
    phoneme: 'D / Đ',
    sampleWord: 'Da / Đá',
    visemeType: 'TEETH_TO_ROUND',
    mouthShape: 'Âm D mép hơi dẹt, răng hé nhẹ; âm Đ miệng mở rộng hơn ngay khi đầu lưỡi bật xuống.',
    tonguePosition: 'Âm D đầu lưỡi chỉ chạm nhẹ gần nướu tạo khe xát êm; âm Đ đầu lưỡi áp chặt nướu trên rồi đập bật mạnh xuống.',
    vibrationNote: 'Cả hai đều rung cổ họng nhưng D rung êm kéo nhẹ kèm luồng hơi xát mảnh, còn Đ rung bùng mạnh và bật hơi dứt khoát.',
    targetPitchHz: 195,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Cảm nhận lực nhấn của đầu lưỡi: D lướt nhẹ như chạm lông vũ, Đ bật mạnh như gõ trống nhỏ trên lợi.',
    difficulty: 2,
    xpReward: 30,
    breathCue: 'Âm D đẩy luồng hơi mảnh êm qua khe răng; âm Đ giữ hơi kín một tích tắc sau đầu lưỡi rồi xả bật dứt khoát.',
    tactileCue: 'Đặt tay lên cổ họng và trước miệng: "D" rung đều êm và luồng hơi xát nhẹ trước bàn tay; "Đ" cổ họng giật rung rõ kèm một nhịp hơi bật gọn.',
    commonMistake: 'Ấn đầu lưỡi quá nhẹ khi đọc Đ khiến "Đi" nghe giống "Di", hoặc bật quá mạnh khi đọc D.',
    encouragement: 'Cảm nhận sự khác nhau ở đầu lưỡi lúc đầu hơi tinh tế, nhưng luyện vài lần lưỡi bạn sẽ nhớ rất nhanh!',
    microSteps: [
      'Khởi động hơi: Hít nhẹ, tập đẩy đầu lưỡi chạm lợi trên rồi thả nhẹ (D) và bật mạnh (Đ) không tiếng.',
      'Tập khẩu hình gương: Quan sát răng hé nhẹ ở "Da" và hàm hạ nhanh hơn khi bật "Đá".',
      'Phát âm cảm nhận rung: Đọc cặp "Da – Đá", "Dê – Đê" với tay kiểm tra nhịp rung cổ họng và luồng hơi trước miệng.'
    ]
  },
  {
    id: 'pair_t_th',
    category: 'pairs',
    title: 'Cặp Âm T vs Th (Không Bật Hơi vs Bật Hơi Mát Rõ)',
    phoneme: 'T / TH',
    sampleWord: 'Ta / Tha',
    visemeType: 'TEETH_TO_ROUND',
    mouthShape: 'Miệng mở nhẹ tự nhiên, hai hàm răng hé thấy đầu lưỡi phía sau răng cửa trên ở cả hai âm.',
    tonguePosition: 'Cả T và Th đều đặt đầu lưỡi áp mặt sau răng cửa trên; âm Th giữ khe hơi mở rộng hơn lúc nhả lưỡi để luồng gió ào ra.',
    vibrationNote: 'Cả hai phụ âm đầu đều vô thanh (cổ họng chưa rung ở phụ âm), nhưng âm Th tạo luồng hơi bật mạnh rõ rệt trước bàn tay.',
    targetPitchHz: 200,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Đưa lòng bàn tay hoặc mẩu giấy cách miệng 5cm: nói "Ta" giấy hầu như đứng yên, nói "Tha" giấy phải rung bật rõ!',
    difficulty: 2,
    xpReward: 30,
    breathCue: 'Âm T chặn hơi ngắn và nhả gọn không phì gió; âm Th tích thêm hơi và xả một luồng gió mát rõ rệt ngay trước nguyên âm.',
    tactileCue: 'Tay đặt trước miệng 5cm và tay kia ở cổ họng: "T" hầu như không thấy gió mạnh và cổ họng rung ngay khi vào A; "Th" cảm nhận luồng hơi mát đập mạnh vào bàn tay trước khi cổ họng rung.',
    commonMistake: 'Đọc "Th" thiếu luồng gió bật khiến "Thỏ" nghe thành "Tỏ", hoặc thổi quá mạnh ở "T".',
    encouragement: 'Mẹo đặt bàn tay trước miệng giúp bạn kiểm tra T và Th chính xác 100% mà không cần nghe âm thanh!',
    microSteps: [
      'Khởi động hơi: Hít nhẹ xuống bụng, tập thổi một hơi "hà" ngắn để chuẩn bị luồng gió cho âm Th.',
      'Tập khẩu hình gương: Đưa đầu lưỡi áp sau răng cửa trên, soi gương giữ môi thả lỏng tự nhiên.',
      'Phát âm cảm nhận rung: Đọc luân phiên "Ta – Tha", "Tô – Thô", kiểm tra bàn tay trước miệng cảm nhận rõ luồng hơi mạnh ở Th và độ rung cổ họng.'
    ]
  },
  {
    id: 'pair_c_kh',
    category: 'pairs',
    title: 'Cặp Âm C vs Kh (Tắc Cuống Họng vs Xát Luồng Hơi Ấm)',
    phoneme: 'C / KH',
    sampleWord: 'Cá / Khá',
    visemeType: 'OPEN_FLOW',
    mouthShape: 'Miệng mở vừa tự nhiên cho cả hai âm, không chu môi hay kéo căng mép.',
    tonguePosition: 'Âm C gốc lưỡi nâng chạm kín ngạc mềm rồi bật gọn; âm Kh gốc lưỡi chỉ nâng sát tạo khe hẹp để hơi ma sát kéo dài.',
    vibrationNote: 'Cả hai đều là phụ âm vô thanh (cổ họng không rung lúc bắt đầu); âm Kh tạo luồng hơi ấm cọ xát rõ và dài hơn âm C.',
    targetPitchHz: 190,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Tưởng tượng âm Kh giống như tiếng hà hơi làm mờ mặt kính nhưng khe họng hẹp hơn một chút.',
    difficulty: 2,
    xpReward: 30,
    breathCue: 'Âm C chặn kín rồi bật nhanh dứt khoát; âm Kh đẩy một dòng hơi ấm liên tục qua khe hẹp cuống họng.',
    tactileCue: 'Đặt tay trước miệng 5cm và tay kia dưới cằm/cổ họng: "C" cảm thấy gốc lưỡi bật ngắn gọn, ít gió; "Kh" cảm nhận luồng hơi ấm kéo dài thổi vào bàn tay và cổ họng chưa rung cho tới nguyên âm.',
    commonMistake: 'Chặn kín hoàn toàn cuống họng khi đọc Kh khiến "Không" nghe giống "Công", hoặc gồng mạnh cổ làm rát họng.',
    encouragement: 'Phân biệt được điểm chạm ở sâu trong cuống họng là một bước tiến siêu ấn tượng đấy!',
    microSteps: [
      'Khởi động hơi: Hít nhẹ, tập hà hơi ấm "Khà..." thật nhẹ vào lòng bàn tay để cảm nhận khe mở cuống họng.',
      'Tập khẩu hình gương: Giữ miệng mở vừa tự nhiên, đầu lưỡi nằm yên dưới đáy miệng không cong lên.',
      'Phát âm cảm nhận rung: Luân phiên "Cá – Khá", "Cô – Khô", cảm nhận luồng hơi ấm dài ở Kh so với nhịp bật ngắn ở C và độ rung cổ họng khi vào nguyên âm.'
    ]
  },
  {
    id: 'pair_s_x',
    category: 'pairs',
    title: 'Cặp Âm S vs X (Uốn Cong Lưỡi Hơi Dày vs Hạ Lưỡi Hơi Mảnh)',
    phoneme: 'S / X',
    sampleWord: 'Sông / Xong',
    visemeType: 'SPREAD_SMILE',
    mouthShape: 'Âm S môi hơi nhô tròn nhẹ về trước; âm X hai khóe môi kéo dẹt sang hai bên như mỉm cười nhẹ.',
    tonguePosition: 'Âm S đầu lưỡi uốn cong lên gần vòm cứng; âm X đầu lưỡi hạ phẳng chạm nhẹ chân răng cửa dưới.',
    vibrationNote: 'Cả S và X đều vô thanh (cổ họng không rung khi xì hơi); luồng gió S dày và ấm hơn, còn X mảnh và sắc hơn trước bàn tay.',
    targetPitchHz: 215,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Nhìn gương sẽ thấy ngay sự khác biệt ở khóe môi: S hơi chu nhẹ, X kéo dẹt mỉm cười.',
    difficulty: 3,
    xpReward: 45,
    breathCue: 'Đẩy luồng hơi xì liên tục qua khe răng khép hờ: âm S hơi rộng sâu hơn, âm X hơi tập trung mảnh thẳng ra kẽ răng cửa.',
    tactileCue: 'Tay trái chạm cổ họng (không rung trong pha gió), tay phải đặt trước miệng 5cm: cảm nhận luồng hơi dày ấm khi uốn lưỡi "S" và tia hơi mảnh mát khi cười dẹt "X".',
    commonMistake: 'Để đầu lưỡi thẳng giống nhau cho cả hai âm hoặc cắn chặt răng làm luồng hơi bị tắc.',
    encouragement: 'Cặp S – X ngay cả nhiều người nghe bình thường cũng hay nhầm — bạn luyện chuẩn được là quá xuất sắc!',
    microSteps: [
      'Khởi động hơi: Hít nhẹ, tập thổi tiếng gió "Xì..." mảnh rồi "Sì..." dày hơn mà không bật tiếng cổ họng.',
      'Tập khẩu hình gương: Soi gương chuyển đổi giữa môi hơi chu (S) và môi mỉm cười dẹt (X), răng khép hờ.',
      'Phát âm cảm nhận rung: Đọc "Sông – Xong", "Sẻ – Xẻ", kiểm tra cổ họng chỉ rung khi sang nguyên âm và cảm nhận tia hơi khác nhau trước bàn tay.'
    ]
  },
  {
    id: 'pair_tr_ch',
    category: 'pairs',
    title: 'Cặp Âm Tr vs Ch (Uốn Đầu Lưỡi Vòm Cứng vs Mặt Lưỡi Phẳng)',
    phoneme: 'TR / CH',
    sampleWord: 'Trà / Chà',
    visemeType: 'TEETH_TO_ROUND',
    mouthShape: 'Âm Tr môi hơi nhô tròn nhẹ; âm Ch khóe môi kéo dẹt nhẹ tự nhiên hơn.',
    tonguePosition: 'Âm Tr uốn đầu lưỡi chạm sâu vào vòm cứng trên rồi bật xuống; âm Ch mặt lưỡi trước áp phẳng vào nướu trên.',
    vibrationNote: 'Cả hai phụ âm đầu đều không rung cổ họng ở điểm chặn, cổ họng bắt đầu rung ngay khi mở vào nguyên âm; Tr có độ bật hơi dày hơn Ch.',
    targetPitchHz: 205,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Cảm nhận mặt dưới đầu lưỡi: khi đọc Tr bạn thấy đầu lưỡi cuộn nhẹ lên trần miệng, còn Ch lưỡi nằm phẳng.',
    difficulty: 3,
    xpReward: 45,
    breathCue: 'Tích hơi nhẹ sau vị trí chặn lưỡi rồi bật gọn ra trước: âm Tr bật sâu có độ dày hơi, âm Ch bật nhẹ nhàng thanh thoát.',
    tactileCue: 'Đặt tay lên cổ họng và trước miệng: cảm nhận cổ họng chỉ bắt đầu rung ở nguyên âm sau khi đầu lưỡi bật; bàn tay trước miệng cảm thấy luồng hơi Tr trầm dày hơn tia hơi nhẹ của Ch.',
    commonMistake: 'Quên uốn đầu lưỡi ở Tr nên "Trà" thành "Chà", hoặc gồng cứng cuống lưỡi làm âm bị nặng.',
    encouragement: 'Lưỡi là cơ bắp linh hoạt nhất — luyện cặp Tr – Ch giúp lưỡi bạn khỏe và chuẩn xác hơn từng ngày!',
    microSteps: [
      'Khởi động hơi: Hít nhẹ, tập chạm đầu lưỡi uốn lên vòm cứng (Tr) rồi đặt phẳng mặt lưỡi ở nướu (Ch) vài lần.',
      'Tập khẩu hình gương: Soi gương thấy môi hơi nhô tròn khi chuẩn bị "Trà" và thoải mái dẹt hơn ở "Chà".',
      'Phát âm cảm nhận rung: Đọc "Trà – Chà", "Tre – Che", tay cảm nhận thời điểm cổ họng rung và độ mạnh luồng hơi trước miệng.'
    ]
  },
  {
    id: 'pair_l_n',
    category: 'pairs',
    title: 'Cặp Âm L vs N (Thoát Hơi Miệng vs Rung Sống Mũi)',
    phoneme: 'L / N',
    sampleWord: 'Lá / Ná',
    visemeType: 'TEETH_TO_ROUND',
    mouthShape: 'Miệng mở vừa tự nhiên cho cả L và N, răng hơi hé để thấy đầu lưỡi chạm lợi trên.',
    tonguePosition: 'Âm L chỉ đầu lưỡi chạm lợi trên, hai cạnh lưỡi thả hở cho hơi đi qua miệng; âm N viền lưỡi áp kín lợi chặn miệng đẩy hơi lên mũi.',
    vibrationNote: 'Cả hai đều rung cổ họng mạnh, nhưng N làm SỐNG MŨI rung rất rõ và hơi thoát qua mũi, còn L không rung mũi và hơi thoát ra miệng.',
    targetPitchHz: 190,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://vi.wikipedia.org/wiki/Phụ_âm_tiếng_Việt',
    tips: 'Bịt nhẹ hai cánh mũi khi tập: âm L vẫn đọc thông suốt bình thường, còn âm N sẽ bị nghẹt lại — cách kiểm tra siêu chuẩn!',
    difficulty: 2,
    xpReward: 30,
    breathCue: 'Âm L đẩy luồng hơi êm ra hai bên lưỡi qua đường miệng; âm N hướng luồng hơi đi lên khoang mũi tạo âm vang mũi.',
    tactileCue: 'Một ngón tay đặt lên sống mũi, tay kia đặt trước miệng và cổ họng: "L" cổ họng rung, hơi ấm ra trước bàn tay, mũi KHÔNG rung; "N" cổ họng và sống mũi RUNG rõ, hơi ấm thoát nhẹ dưới lỗ mũi.',
    commonMistake: 'Ép kín viền lưỡi khi đọc L làm "Lá" bị ngọng thành "Ná", hoặc thả hở lưỡi khi đọc N.',
    encouragement: 'Mẹo chạm ngón tay lên sống mũi là bí quyết trị liệu kinh điển — bạn sẽ phân biệt L và N cực kỳ tự tin!',
    microSteps: [
      'Khởi động hơi: Hít nhẹ, thở ra 1 nhịp bằng miệng (cho L) rồi 1 nhịp bằng mũi (cho N).',
      'Tập khẩu hình gương: Đưa đầu lưỡi chạm nướu trên, quan sát hai bên lưỡi thoáng mở (L) đối chiếu với lưỡi ép kín (N).',
      'Phát âm cảm nhận rung: Đọc "Lá – Ná", "Lên – Nên" với ngón tay đặt trên sống mũi và tay trước miệng để cảm nhận rõ rung mũi và luồng hơi.'
    ]
  },
  {
    id: 'pair_a_aw_aa',
    category: 'pairs',
    title: 'Cặp Âm A vs Ă / Â (Mở Rộng Kéo Dài vs Ngắt Ngắn Gọn)',
    phoneme: 'A / Ă / Â',
    sampleWord: 'Bàn / Bắn / Bận',
    visemeType: 'OPEN_WIDE',
    mouthShape: 'Âm A há rộng tối đa và giữ mở; âm Ă há rộng nhưng khép nhanh; âm Â miệng mở vừa hẹp hơn và gọn.',
    tonguePosition: 'Âm A lưỡi nằm phẳng thấp; âm Ă lưỡi hơi nâng nhẹ ở giữa và ngắt nhanh; âm Â thân lưỡi nâng cao hơn về giữa vòm miệng.',
    vibrationNote: 'Cả ba đều rung cổ họng rõ: A rung kéo dài êm và hơi ấm trải đều, còn Ă và Â rung thành một nhịp ngắn sắc nét rồi ngắt hơi ngay.',
    targetPitchHz: 185,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://vi.wikipedia.org/wiki/Nguyên_âm_tiếng_Việt',
    tips: 'Dùng động tác bàn tay minh họa trường độ: kéo dài tay ngang cho A, chặt gọn ngắn cho Ă và Â.',
    difficulty: 2,
    xpReward: 30,
    breathCue: 'Âm A đẩy luồng hơi đều kéo dài 1–2 giây; âm Ă và Â chỉ dùng một nhịp đẩy hơi ngắn gọn rồi đóng nhanh vào âm cuối.',
    tactileCue: 'Tay trái chạm cổ họng, tay phải đặt trước miệng: "A" thấy cổ họng rung dài và hơi ấm chảy đều vào bàn tay; "Ă/Â" thấy nhịp rung cổ họng và làn hơi trước tay dứt gọn tức thì.',
    commonMistake: 'Kéo dài âm Ă và Â quá lâu khiến "Ăn" nghe giống "An", hoặc không thu gọn độ mở miệng ở âm Â.',
    encouragement: 'Nắm vững bộ ba A – Ă – Â giúp hàng trăm từ tiếng Việt hàng ngày của bạn trở nên rõ nghĩa ngay lập tức!',
    microSteps: [
      'Khởi động hơi: Hít nhẹ xuống bụng, tập 1 hơi kéo dài rồi 2 nhịp hơi ngắt ngắn gọn.',
      'Tập khẩu hình gương: Soi gương so sánh độ mở hàm: A (rộng giữ lâu) → Ă (rộng khép nhanh) → Â (mở vừa gọn).',
      'Phát âm cảm nhận rung: Đọc bộ ba "An – Ăn – Ân" và "Bàn – Bắn – Bận", tay đặt cổ họng và trước miệng đo độ dài nhịp rung và luồng hơi.'
    ]
  },

  // ================= 8. GIAO TIẾP ĐỜI SỐNG (8 BÀI) =================
  {
    id: 'survival_self_intro',
    category: 'daily_survival',
    title: 'Tự Giới Thiệu Tên',
    phoneme: 'XIN CHÀO, TÔI TÊN LÀ...',
    sampleWord: 'Xin chào, tôi tên là Minh',
    visemeType: 'SENTENCE_COMPOUND',
    mouthShape: 'Môi dẹt cười ở "Xin" → chu nhẹ "Chào" → tròn vừa "Tôi" → hé nhẹ "Tên" → mở rộng "Là".',
    tonguePosition: 'Đầu lưỡi chuyển nhịp nhàng từ răng dưới (Xin), chạm nướu (Tên), đến uốn nhẹ (Là).',
    vibrationNote: 'Giọng ấm thân thiện, ngắt hơi rất nhẹ sau "Xin chào" rồi nói liền mạch "tôi tên là".',
    targetPitchHz: 200,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://luyentu.com',
    tips: 'Mỉm cười, nhìn thẳng người đối diện và có thể kết hợp cử chỉ đặt tay lên ngực khi nói "tôi tên là".',
    difficulty: 2,
    xpReward: 30,
    breathCue: 'Hít sâu một hơi ở đầu câu, nói "Xin chào", lấy một nhịp thở nhỏ 0.5 giây rồi nói trọn "tôi tên là..." + tên của bạn.',
    tactileCue: 'Đặt tay nhẹ lên cổ họng để cảm nhận giọng ngân đều ở "Chào" và "Là", tránh hạ giọng quá nhỏ ở cuối tên.',
    commonMistake: 'Nói phần tên của mình quá nhanh hoặc quá nhỏ vì ngại ngùng khiến người nghe chưa kịp nhận ra.',
    encouragement: 'Tự giới thiệu tên bằng chính giọng nói của mình là khoảnh khắc vô cùng tự hào — bạn làm rất tuyệt!',
    microSteps: [
      'Khởi động hơi: Hít sâu bằng bụng, mỉm cười nhẹ để cơ mặt thoải mái trước khi bắt đầu.',
      'Tập khẩu hình gương: Luyện chuyển khẩu hình chậm 2 cụm: "Xin chào" — nghỉ nửa nhịp — "tôi tên là...".',
      'Phát âm cảm nhận rung: Nói trọn câu kèm tên thật của bạn, giữ tay cảm nhận độ rung rõ nét ở âm tên cuối câu.'
    ]
  },
  {
    id: 'survival_order_food',
    category: 'daily_survival',
    title: 'Gọi Nước & Đồ Ăn',
    phoneme: 'CHO TÔI MỘT LY NƯỚC',
    sampleWord: 'Cho tôi một ly nước / phần cơm',
    visemeType: 'SENTENCE_COMPOUND',
    mouthShape: 'Mở tròn "Cho", "Tôi", "Một" → kéo dẹt "Ly" → nâng rõ khẩu hình "Nước".',
    tonguePosition: 'Lưỡi hạ mở ở "Cho", chạm nướu rõ ở "Tôi", "Một", "Ly", "Nước" và khép cuống họng gọn ở âm cuối "C".',
    vibrationNote: 'Thanh ngang đều ở "Cho tôi", ngắt gọn dấu nặng ở "Một" và nâng cao tông ở dấu sắc "Nước".',
    targetPitchHz: 205,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://luyentu.com',
    tips: 'Có thể giơ 1 ngón tay khi nói "một" để người bán nắm thông tin nhanh và chính xác ngay lập tức.',
    difficulty: 2,
    xpReward: 30,
    breathCue: 'Hít một hơi vừa đủ, giữ nhịp chậm rãi đều đặn từng từ: "Cho tôi / một ly nước", không nói nuốt chữ.',
    tactileCue: 'Đặt tay lên cổ họng cảm nhận nhịp ngắt gọn ở "Một" và độ căng nâng nhẹ khi lên dấu sắc ở "Nước".',
    commonMistake: 'Đọc dính "một ly" thành một âm mờ hoặc bỏ mất dấu sắc ở từ "Nước".',
    encouragement: 'Tự tin gọi món nước hay món ăn yêu thích giúp cuộc sống hàng ngày của bạn độc lập và vui hơn rất nhiều!',
    microSteps: [
      'Khởi động hơi: Hít sâu 2 giây xuống bụng, thả lỏng vai và hàm dưới.',
      'Tập khẩu hình gương: Soi gương tập rõ từng chữ tròn môi "Cho – Tôi – Một" rồi chuyển dẹt "Ly – Nước".',
      'Phát âm cảm nhận rung: Ghép trọn câu chậm rãi, đặt tay cổ họng cảm nhận nhịp dừng ở "Một" và độ sáng cao ở "Nước".'
    ]
  },
  {
    id: 'survival_ask_way',
    category: 'daily_survival',
    title: 'Hỏi Đường & Xe Buýt',
    phoneme: 'CHO HỎI TRẠM XE BUÝT Ở ĐÂU?',
    sampleWord: 'Cho hỏi trạm xe buýt ở đâu?',
    visemeType: 'SENTENCE_COMPOUND',
    mouthShape: 'Mở tròn "Cho hỏi" → bật rõ "Trạm" → dẹt môi "Xe" → chu tròn nhanh "Buýt" → mở đều "Ở đâu".',
    tonguePosition: 'Lưỡi linh hoạt: uốn nhẹ ở "Trạm", hạ thấp ở "Xe", áp nướu bật mạnh ở "Đâu".',
    vibrationNote: 'Chia làm 2 cụm nhịp rõ ràng; từ "Hỏi" và "Ở" có dấu hỏi trầm võng, cuối câu "Đâu" mở rõ ngữ điệu hỏi.',
    targetPitchHz: 210,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://luyentu.com',
    tips: 'Ngắt nhẹ sau "Cho hỏi" giúp người đi đường chú ý lắng nghe trước khi bạn nói địa điểm cần tìm.',
    difficulty: 3,
    xpReward: 45,
    breathCue: 'Lấy hơi ở đầu câu cho "Cho hỏi", hít bổ sung cực nhanh rồi đẩy hơi đều cho cụm "trạm xe buýt ở đâu".',
    tactileCue: 'Đặt tay trên cổ họng cảm nhận nhịp rung gọn ở "Trạm", nâng sắc ở "Buýt" và độ mở rõ ràng ở "Ở đâu".',
    commonMistake: 'Đọc liền một mạch 7 từ không ngắt hơi làm cuối câu "ở đâu" bị nhỏ và mất rõ chữ.',
    encouragement: 'Câu 7 từ là mức nâng cao rồi — tách thành 2 cụm nhịp sẽ giúp bạn nói trôi chảy và cực kỳ tự nhiên!',
    microSteps: [
      'Khởi động hơi: Hít sâu và luyện ngắt nhịp 2 cụm: [Cho hỏi] — [trạm xe buýt ở đâu].',
      'Tập khẩu hình gương: Tập riêng cụm khó "Trạm – Xe – Buýt" trước gương cho môi chuyển tròn-dẹt-chu linh hoạt.',
      'Phát âm cảm nhận rung: Đọc trọn câu với ánh mắt hướng về người nghe, giữ tay kiểm tra độ rung rõ tới tận chữ "Đâu".'
    ]
  },
  {
    id: 'survival_medical_pain',
    category: 'daily_survival',
    title: 'Đi Khám Bệnh Báo Chỗ Đau',
    phoneme: 'BÁC SĨ ƠI, TÔI BỊ ĐAU Ở ĐÂY',
    sampleWord: 'Bác sĩ ơi, tôi bị đau ở đây',
    visemeType: 'SENTENCE_COMPOUND',
    mouthShape: 'Mím môi bật "Bác" → môi dẹt "Sĩ" → mở tròn "Ơi", "Tôi" → mím bật "Bị" → mở rộng "Đau ở đây".',
    tonguePosition: 'Đầu lưỡi bật rõ ràng ở hai âm quan trọng "Đau" và "Đây" để bác sĩ hiểu chính xác.',
    vibrationNote: 'Nhấn rõ và chậm hơn một chút ở từ khóa "ĐAU" và "ĐÂY", cổ họng rung chắc và rõ.',
    targetPitchHz: 195,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://luyentu.com',
    tips: 'Khi nói "ở đây", hãy chỉ thẳng tay vào vị trí bị đau để hỗ trợ bác sĩ chẩn đoán nhanh và chính xác nhất.',
    difficulty: 3,
    xpReward: 45,
    breathCue: 'Hít sâu bình tĩnh, nói cụm gọi "Bác sĩ ơi", nghỉ 1 nhịp lấy hơi rồi nói chậm rõ "tôi bị đau ở đây".',
    tactileCue: 'Đặt tay lên cổ họng cảm nhận nhịp ngắt dấu nặng ở "Bị" và độ rung mạnh, rõ ràng ở từ khóa "Đau".',
    commonMistake: 'Lo lắng khi đi khám khiến nói gấp, hơi nông và nuốt mất từ quan trọng "đau".',
    encouragement: 'Luyện sẵn mẫu câu y tế lúc khỏe mạnh sẽ giúp bạn luôn bình tĩnh và chủ động chăm sóc bản thân!',
    microSteps: [
      'Khởi động hơi: Hít thở chậm sâu 2 lần để giữ bình tĩnh và lấy đủ cột hơi.',
      'Tập khẩu hình gương: Luyện rõ 2 cụm khẩu hình [Bác sĩ ơi] và [tôi bị đau ở đây], mở rộng miệng rõ chữ "Đau".',
      'Phát âm cảm nhận rung: Nói chậm rõ kèm động tác chỉ tay minh họa, kiểm tra cổ họng rung chắc ở "Đau – Ở – Đây".'
    ]
  },
  {
    id: 'survival_thanks_sorry',
    category: 'daily_survival',
    title: 'Cảm Ơn & Xin Lỗi',
    phoneme: 'CẢM ƠN - XIN LỖI',
    sampleWord: 'Cảm ơn bạn / Xin lỗi bạn',
    visemeType: 'OPEN_FLOW',
    mouthShape: 'Mở vừa khép môi ở "Cảm", mở thư giãn "Ơn"; kéo dẹt môi "Xin", mở tròn môi "Lỗi".',
    tonguePosition: 'Lưỡi linh hoạt: cuống lưỡi bật "Cảm", hạ thấp răng dưới ở "Xin", uốn chạm lợi trên ở "Lỗi".',
    vibrationNote: 'Ngữ điệu ấm áp, mềm mại; dấu hỏi "Cảm" trầm võng nhẹ, dấu ngã "Lỗi" gãy nhẹ rồi nâng ấm.',
    targetPitchHz: 200,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://luyentu.com',
    tips: 'Kết hợp gật đầu nhẹ khi cảm ơn hoặc đặt tay lên ngực bày tỏ sự chân thành khi xin lỗi.',
    difficulty: 1,
    xpReward: 20,
    breathCue: 'Hít nhẹ bằng mũi, đẩy hơi êm dịu không quá gắt để giọng nói mang cảm giác lịch sự và ấm áp.',
    tactileCue: 'Đặt tay lên cổ họng cảm nhận độ rung mềm đều ở "Cảm ơn", và chú ý nhịp gãy nhẹ giữa âm ở dấu ngã "Lỗi".',
    commonMistake: 'Mở môi quá hẹp ở "Cảm" hoặc không khép hai môi ở âm cuối "M" làm từ nghe không trọn vẹn.',
    encouragement: 'Hai câu nói ngắn nhưng mang sức mạnh kết nối trái tim tuyệt vời nhất — bạn nói rất ấm áp!',
    microSteps: [
      'Khởi động hơi: Hít vào êm dịu, thả lỏng vai và mỉm cười nhẹ nhàng.',
      'Tập khẩu hình gương: Soi gương thấy rõ hai môi khép lại ở cuối chữ "Cảm" và môi tròn rõ ở chữ "Lỗi".',
      'Phát âm cảm nhận rung: Đọc "Cảm ơn" rồi "Xin lỗi" chậm rãi, cảm nhận cổ họng rung êm không bị gắt.'
    ]
  },
  {
    id: 'survival_emergency_help',
    category: 'daily_survival',
    title: 'Cầu Cứu Khẩn Cấp',
    phoneme: 'LÀM ƠN GIÚP TÔI VỚI!',
    sampleWord: 'Làm ơn giúp tôi với!',
    visemeType: 'OPEN_WIDE',
    mouthShape: 'Mở khẩu hình rộng và rõ ràng ở từng từ: "Làm" (mở-khép M) → "Ơn" → "Giúp" (chu tròn khép P) → "Tôi" → "Với" (răng chạm môi dưới).',
    tonguePosition: 'Đầu lưỡi uốn chắc ở "Làm", bật dứt khoát ở "Tôi" và thả lỏng mở vang ở "Với".',
    vibrationNote: 'Cột hơi khỏe, cổ họng rung vang mạnh và nâng cao độ ở từ "Giúp" và "Với" để thu hút sự chú ý ngay.',
    targetPitchHz: 225,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://luyentu.com',
    tips: 'Luyện phát âm to, rõ bằng hơi bụng (không la rát cổ) kết hợp vẫy tay mạnh để người xung quanh nhận ra ngay.',
    difficulty: 2,
    xpReward: 30,
    breathCue: 'Hít sâu nhanh xuống bụng, dùng lực đẩy chắc từ cơ bụng để giọng vang xa rõ từng chữ mà không bị khàn họng.',
    tactileCue: 'Đặt tay lên ngực trên và cổ họng: cảm nhận độ rung vang mạnh hơn bình thường và hai môi khép rõ ở "Làm", "Giúp".',
    commonMistake: 'Gồng cổ hét gấp làm tắt giọng hoặc nói quá nhanh khiến người xung quanh không kịp nghe rõ chữ "Giúp".',
    encouragement: 'Luyện thuần thục câu cầu cứu là lớp lá chắn an toàn vô giá cho chính bạn trong mọi tình huống!',
    microSteps: [
      'Khởi động hơi: Hít sâu đầy bụng, giữ cổ thẳng mở thoáng đường hơi thay vì gồng cứng cổ.',
      'Tập khẩu hình gương: Mở khẩu hình to hơn bình thường 20% để người ở xa cũng đọc được hình miệng của bạn.',
      'Phát âm cảm nhận rung: Đọc rõ ràng, vang khỏe "Làm ơn – giúp tôi – với!", kiểm tra độ rung mạnh ở cổ và ngực.'
    ]
  },
  {
    id: 'survival_school_question',
    category: 'daily_survival',
    title: 'Hỏi Bài Ở Trường',
    phoneme: 'THƯA CÔ, CHO EM HỎI CHỖ NÀY Ạ',
    sampleWord: 'Thưa cô, cho em hỏi chỗ này ạ',
    visemeType: 'SENTENCE_COMPOUND',
    mouthShape: 'Mở vừa "Thưa" → tròn môi "Cô", "Cho" → dẹt khép môi "Em" → mở rõ "Hỏi chỗ này ạ".',
    tonguePosition: 'Bật hơi rõ ở "Thưa", cuống lưỡi gọn ở "Cô", mặt lưỡi phẳng ở "Chỗ" và ngắt nhẹ lễ phép ở "Ạ".',
    vibrationNote: 'Nhịp lễ phép rõ ràng: ngắt nhẹ sau "Thưa cô", giọng trong sáng và hạ gọn gàng ở chữ "Ạ" cuối câu.',
    targetPitchHz: 215,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://luyentu.com',
    tips: 'Giơ tay trước khi nói "Thưa cô" để thầy cô hướng mặt về phía bạn giúp hai bên trao đổi thuận lợi nhất.',
    difficulty: 3,
    xpReward: 45,
    breathCue: 'Hít nhẹ nói "Thưa cô", ngừng nửa nhịp lấy hơi rồi nói liền mạch cụm "cho em hỏi chỗ này ạ".',
    tactileCue: 'Đặt tay trước miệng kiểm tra luồng hơi bật mát ở "Thưa", sau đó áp cổ họng cảm nhận dấu hỏi "Hỏi" và nhịp ngắt gọn ở "Ạ".',
    commonMistake: 'Quên bật hơi chữ "Thưa" (thành "Tưa") hoặc bỏ mất tiếng "Ạ" lễ phép ở cuối câu do hết hơi.',
    encouragement: 'Chủ động giơ tay hỏi bài cho thấy tinh thần học hỏi cực kỳ đáng quý — thầy cô luôn vui lòng giúp bạn!',
    microSteps: [
      'Khởi động hơi: Hít sâu xuống bụng, chia câu thành 2 nhịp rõ: [Thưa cô] — [cho em hỏi chỗ này ạ].',
      'Tập khẩu hình gương: Luyện chuyển môi tròn "Cô – Cho" sang khép môi "Em" và mở gọn "Chỗ này ạ".',
      'Phát âm cảm nhận rung: Nói trọn câu nhẹ nhàng, lễ phép, cảm nhận luồng hơi bật ở "Thưa" và nhịp dừng gọn ở "Ạ".'
    ]
  },
  {
    id: 'survival_family_chat',
    category: 'daily_survival',
    title: 'Trò Chuyện Với Gia Đình',
    phoneme: 'BA MẸ ĂN CƠM CHƯA? CON VUI LẮM',
    sampleWord: 'Ba mẹ ăn cơm chưa ạ?',
    visemeType: 'SENTENCE_COMPOUND',
    mouthShape: 'Ngậm môi bật ấm áp "Ba", "Mẹ" → mở nhanh "Ăn" → tròn nhẹ "Cơm", "Chưa" → cười tươi "Vui lắm".',
    tonguePosition: 'Lưỡi mềm mại thả lỏng, chuyển nhịp tự nhiên giữa các từ thân thuộc trong bữa cơm gia đình.',
    vibrationNote: 'Giọng trầm ấm tình cảm, hơi lên nhẹ ở cuối câu hỏi "Chưa" và tươi sáng ở "Con vui lắm".',
    targetPitchHz: 205,
    youtubeUrl: '',
    youtubeWatchUrl: '',
    videoStatus: 'CHUA_CO_VIDEO',
    courseUrl: 'https://luyentu.com',
    tips: 'Hãy thử thực hành ngay câu này với ba mẹ tối nay — gia đình là không gian luyện nói ấm áp nhất!',
    difficulty: 2,
    xpReward: 30,
    breathCue: 'Hít một hơi ấm áp, nói gọn câu hỏi "Ba mẹ ăn cơm chưa?", nghỉ 1 giây mỉm cười rồi nói tiếp "Con vui lắm".',
    tactileCue: 'Đặt tay lên cổ họng cảm nhận độ rung ấm và đều ở "Ba mẹ", nhịp ngắt gọn ở "Ăn" và khép môi nhẹ ở "Cơm", "Lắm".',
    commonMistake: 'Nói "Ba mẹ" đều ngang thiếu dấu nặng ở "Mẹ", hoặc quên khép môi ở âm cuối "M" của từ "Cơm" và "Lắm".',
    encouragement: 'Mỗi câu hỏi thăm nhỏ bé bằng giọng nói của bạn đều mang lại niềm hạnh phúc lớn lao cho ba mẹ!',
    microSteps: [
      'Khởi động hơi: Hít sâu thật thoải mái, thả lỏng vai và nở nụ cười ấm áp.',
      'Tập khẩu hình gương: Soi gương tập khép môi rõ ở "Ba – Mẹ", "Cơm" và "Lắm", mở nhẹ khi hỏi "Chưa?".',
      'Phát âm cảm nhận rung: Đọc trọn hai câu ngắn chậm rãi, tay đặt cổ họng cảm nhận nhịp rung ấm áp và dấu nặng gọn ở "Mẹ".'
    ]
  }
];
