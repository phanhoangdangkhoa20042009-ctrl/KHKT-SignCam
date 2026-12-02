/**
 * 8 Chế độ người dùng trong hệ sinh thái SignCam
 * Mỗi chế độ có đặc tính camera, pipeline AI, ngưỡng và thiết bị ngoại vi riêng biệt
 */

export const UserModes = {
  // 1. POV · Nói: Người câm (nghe được) đeo mũ, làm ký hiệu tay nhìn xuống -> Loa phát âm thanh
  POV_SPEAK: 'pov-speak',

  // 2. POV · Avatar: Robot Avatar VSL ưu tiên hiển thị to nhất, tay dày dặn, dễ quan sát
  POV_AVATAR: 'pov-avatar',

  // 3. Quan sát (Observer): Người bình thường đeo mũ nhìn người câm đối diện, dịch cử chỉ của họ
  OBSERVER: 'observer',

  // 4. Học ký hiệu AI (Sign Tutor): Học động tác thủ ngữ VSL chuẩn qua Robot và AI Camera
  LEARN: 'learn',

  // 5. Luyện phát âm khiếm thính (Speech Tutor): Dạy người khiếm thính nói chuẩn âm bảng chữ cái, ghép từ, ghép câu
  SPEECH_TUTOR: 'speech-tutor',

  // 6. Trợ năng khiếm thị (Blind Assist): Radar 180° ngày & đêm NoIR, dẫn đường và tránh vật cản
  BLIND: 'blind',

  // 7. Trợ thính: Người nghe kém kết nối tai nghe Bluetooth, micro khử ồn tập trung vào người đối diện + phụ đề
  HEARING: 'hearing',

  // 8. Cài đặt hệ thống: Quản lý cỡ chữ, giao diện, camera, âm thanh, thiết bị IoT
  SETTINGS: 'settings'
};

export const MODE_CONFIGS = {
  [UserModes.POV_SPEAK]: {
    id: UserModes.POV_SPEAK,
    titleVi: 'POV · Phát Loa',
    titleEn: 'POV · Speaker',
    icon: 'record_voice_over',
    descVi: 'Người câm đeo mũ ký hiệu -> Loa điện thoại/mũ phát tiếng nói',
    descEn: 'Mute person signs from POV -> Speaker speaks aloud',
    cameraFacing: 'environment', // Cam sau nhìn xuống tay hoặc ESP32
    mirrored: false,
    useHands: true,
    usePose: false,
    useFace: false,
    useTTS: true,
    useSTT: false,
    useAvatar: false,
    useHearingDsp: false,
    minConfidence: 0.65,
    cooldownMs: 700,
    datasetKey: 'dataset_pov'
  },
  [UserModes.POV_AVATAR]: {
    id: UserModes.POV_AVATAR,
    titleVi: 'POV · Avatar Ký Hiệu',
    titleEn: 'POV · Sign Avatar',
    icon: 'smart_toy',
    descVi: 'Người câm điếc bẩm sinh: Lời nói người đối diện chuyển thành chữ to & Avatar ký hiệu',
    descEn: 'Deaf-mute user: Speech translated to large text & 3D/2D Sign Avatar',
    cameraFacing: 'environment',
    mirrored: false,
    useHands: true,
    usePose: false,
    useFace: false,
    useTTS: true,
    useSTT: true, // Bật mic lắng nghe người đối diện
    useAvatar: true, // Bật avatar robot thực hiện cử chỉ
    useHearingDsp: false,
    minConfidence: 0.65,
    cooldownMs: 700,
    datasetKey: 'dataset_pov'
  },
  [UserModes.OBSERVER]: {
    id: UserModes.OBSERVER,
    titleVi: 'Quan Sát Đối Diện',
    titleEn: 'Observer (3rd Person)',
    icon: 'visibility',
    descVi: 'Người bình thường đeo mũ/dùng camera trước nhìn và dịch ngôn ngữ ký hiệu người đối diện',
    descEn: 'Observer translating sign language of the person opposite',
    cameraFacing: 'user', // Hoặc camera mũ nhìn thẳng người đối diện
    mirrored: true, // Khi dùng camera trước máy tính cần mirror hiển thị
    useHands: true,
    usePose: true, // Cần cả khớp vai và khuỷu tay người đối diện
    useFace: false,
    useTTS: true,
    useSTT: false,
    useAvatar: false,
    useHearingDsp: false,
    minConfidence: 0.70,
    cooldownMs: 800,
    datasetKey: 'dataset_observer'
  },
  [UserModes.HEARING]: {
    id: UserModes.HEARING,
    titleVi: 'Trợ Thính Lọc Ồn',
    titleEn: 'Hearing Assist',
    icon: 'hearing',
    descVi: 'Người nghe kém kết nối tai nghe Bluetooth: Lọc tiếng ồn, tăng âm đối diện & phụ đề',
    descEn: 'Hard of hearing: Bluetooth headset noise-reduction & live captions',
    cameraFacing: 'none',
    mirrored: false,
    useHands: false,
    usePose: false,
    useFace: false,
    useTTS: false,
    useSTT: true,
    useAvatar: false,
    useHearingDsp: true,
    minConfidence: 0,
    cooldownMs: 0,
    datasetKey: 'none'
  },
  [UserModes.LEARN]: {
    id: UserModes.LEARN,
    titleVi: 'Học Nói & Ký Hiệu',
    titleEn: 'Pronunciation & Sign Tutor',
    icon: 'school',
    descVi: 'Luyện phát âm theo khẩu hình miệng & tần số giọng nói, và học bảng ký hiệu VSL',
    descEn: 'Practice speech through lip visemes & pitch, plus learn VSL sign library',
    cameraFacing: 'user',
    mirrored: true,
    useHands: true,
    usePose: false,
    useFace: false, // Chế độ Học Ký Hiệu AI chỉ cần nhận diện bàn tay (Hand Tracking), giúp duy trì 60 FPS
    useTTS: true,
    useSTT: false,
    useAvatar: true,
    useHearingDsp: false,
    minConfidence: 0.60,
    cooldownMs: 500,
    datasetKey: 'dataset_learn'
  },
  [UserModes.BLIND]: {
    id: UserModes.BLIND,
    titleVi: 'Trợ Năng Khiếm Thị',
    titleEn: 'Blind Assist & Audio Tutor',
    icon: 'blind',
    descVi: 'Người khiếm thị đọc thủ ngữ qua Audio Description & Rung Haptic, học làm ký hiệu bằng âm thanh',
    descEn: 'Blind users read signs via Audio Description & Haptics, learn signs via voice tutor',
    cameraFacing: 'environment',
    mirrored: false,
    useHands: true,
    usePose: false,
    useFace: false,
    useTTS: true,
    useSTT: false,
    useAvatar: false,
    useHearingDsp: false,
    useHaptic: true,
    useAudioDescription: true,
    minConfidence: 0.65,
    cooldownMs: 900,
    datasetKey: 'dataset_pov'
  },
  [UserModes.SPEECH_TUTOR]: {
    id: UserModes.SPEECH_TUTOR,
    titleVi: 'Luyện Phát Âm Khiếm Thính',
    titleEn: 'Speech Tutor for the Deaf',
    icon: 'record_voice_over',
    descVi: 'Luyện phát âm chuẩn bảng chữ cái, ghép từ, câu giao tiếp và thanh điệu tiếng Việt',
    descEn: 'Speech training: Alphabet visemes, words, daily sentences and tones',
    cameraFacing: 'user',
    mirrored: true,
    useHands: false,
    usePose: false,
    useFace: true,
    useTTS: true,
    useSTT: false,
    useAvatar: false,
    useHearingDsp: false,
    minConfidence: 0,
    cooldownMs: 0,
    datasetKey: 'none'
  },
  [UserModes.SETTINGS]: {
    id: UserModes.SETTINGS,
    titleVi: 'Cài Đặt Hệ Thống',
    titleEn: 'General Settings',
    icon: 'settings',
    descVi: 'Tùy chỉnh cỡ chữ, chủ đề sáng/tối, ngôn ngữ, camera và cấu hình thiết bị',
    descEn: 'Configure font size, bright/dark theme, language, camera, and device connectivity',
    cameraFacing: 'none',
    mirrored: false,
    useHands: false,
    usePose: false,
    useFace: false,
    useTTS: false,
    useSTT: false,
    useAvatar: false,
    useHearingDsp: false,
    minConfidence: 0,
    cooldownMs: 0,
    datasetKey: 'none'
  }
};
