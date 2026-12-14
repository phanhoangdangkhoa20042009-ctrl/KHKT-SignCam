# Phân hệ Cha: `src/audio/` — Xử Lý Âm Thanh Cục Bộ, TTS/STT, DSP & Acoustic Guardian

## Vai trò phân hệ Cha
Đảm nhiệm toàn bộ chuỗi âm thanh cục bộ trên thiết bị (KHÔNG gọi API ngoài): quản lý vòng đời Web Audio API tập trung, tổng hợp giọng nói tiếng Việt (TTS), nhận dạng giọng nói đối diện (STT), phân tích cao độ F0 (YIN) & 6 thanh điệu tiếng Việt, điều biến cảm xúc giọng nói theo FACS, xử lý tín hiệu trợ thính (DSP) và cảnh báo âm thanh môi trường / tiếng khóc trẻ sơ sinh.

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `audioContextManager.js` | Quản lý tập trung Web Audio API (`SharedAudioContextManager`), tránh tạo nhiều `AudioContext` gây rò rỉ hoặc chặn tự phát âm trên trình duyệt. |
| `tts.js` | Động cơ Text-to-Speech tiếng Việt (`vi-VN`), ưu tiên giọng đọc tự nhiên (HoaiMy/NamMinh/Google Tiếng Việt), tối ưu tốc độ và ngữ điệu; luôn kiểm duyệt văn bản trước khi phát. |
| `speechSpeaker.js` | Bộ phát âm thanh giọng nói tích hợp Web Speech API và chuông phản hồi Web Audio. |
| `stt.js` | Động cơ Speech-to-Text nghe lời người đối diện hiển thị chữ lớn cho người điếc và kích hoạt Avatar làm ký hiệu. |
| `tones.js` | Bộ tạo âm báo hiệu (`ToneGenerator`: Beep, Record, Success) bằng Web Audio API. |
| `pitch.js` | Bộ dò tần số cơ bản F0 (Hz) thời gian thực bằng thuật toán YIN phục vụ luyện phát âm. |
| `vietnameseToneClassifier.js` | Bộ phân loại 6 thanh điệu tiếng Việt cục bộ từ quỹ đạo F0 thời gian thực (Zero-GC). |
| `affectiveProsodyEngine.js` | Điều biến ngữ điệu giọng nói TTS dựa trên 10 FACS Action Units khuôn mặt và động học cử chỉ. |
| `dsp.js` | Bộ xử lý tín hiệu số trợ thính & lọc nhiễu giọng nói (`Digital Signal Processing`). |
| `acousticGuardian.js` | Hệ thống trợ thính môi trường đa giác quan nhận diện âm thanh cảnh báo (còi xe, báo cháy, gọi cửa, tiếng khóc). |
| `acousticGuardianTrainedModel.js` | Mô hình Ensemble Cây Quyết định nhúng sẵn huấn luyện trên ESC-50 (100% cục bộ). |
| `infantCryNeedClassifier.js` | Mô hình chẩn đoán nhu cầu sinh học tiếng khóc trẻ sơ sinh (DonateACry Corpus, 100% cục bộ) hỗ trợ phụ huynh khiếm thính. |
