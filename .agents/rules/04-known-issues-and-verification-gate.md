# KNOWN ISSUES REGISTRY & HONEST VERIFICATION GATE
> **Cập nhật lần cuối:** 2026-12-30 (baseline commit `ae18055`, site `https://suachuadanhda-bnh.web.app`)
> **Hiệu lực:** Mọi tác tử AI BẮT BUỘC đọc file này trước khi sửa code, train model, test hoặc báo cáo hoàn thành.

## 1. LUẬT BẤT BIẾN (NO FAKE PASS / NO DATA FABRICATION)
1. **Không báo số liệu chưa đo thật:** Cấm gộp kết quả synthetic (`signnet2_int8` 97.20%, `visionnet_int8` 57.00%) hoặc centroid chưa split signer (`real_vsl_templates.json`) thành "độ chính xác camera thật".
2. **Không tin Vitest + `vite build` đơn lẻ sau khi deploy:** Mọi thay đổi có import mới / module singleton / deploy Firebase Hosting BẮT BUỘC chạy smoke test **bundle production trong Chrome thật** (`pageerror === 0`, `HTTP >= 400 === 0`) để bắt lỗi TDZ/circular import.
3. **Không gắn mác "chuẩn VSL" khi `verifiedCanonical !== true`:** Mọi clip/từ chưa được người thật thẩm định phải gắn nhãn cảnh báo trung thực trên UI hoặc cách ly.
4. **Chưa sửa xong thì giữ nguyên trạng thái `OPEN`:** Chỉ chuyển `RESOLVED` khi có bằng chứng lệnh/render/số liệu đo lại sau sửa.

## 2. SỔ TAY VẤN ĐỀ ĐÃ XÁC THỰC (2026-12-30)

| ID | Mức độ | Trạng thái | Vấn đề & Bằng chứng thực tế | Vị trí gốc | Tiêu chí đóng (Verify Gate) |
|---|---|---|---|---|---|
| **KI-01** | CRITICAL | `RESOLVED` (`ae18055`) | Crash TDZ production `ReferenceError: Cannot access 'Ca' before initialization` làm chết toàn bộ `/app` | `src/hardware/rpi4Controller.js` ↔ `src/data/edgeDatabaseClient.js` | Bundle production mở trong Chrome thật: `PAGEERRORS: 0`, `CONSOLE_ERRORS: 0`, chuyển được cả 8 mode |
| **KI-02** | CRITICAL | `OPEN` | Cổ tay/cẳng tay Robot 3D xoay ngược phi sinh học: trần `forearmTwistY: [-0.35, Math.PI]` (`-20.1°..180°`); **`143`** lệnh hardcode `twist(arm, 2.0..3.14)` (`corpusPoses:55`, `greetingsPoses:40`, `dailyNeedsPoses:33`, `medicalSosPoses:15`); **`264/379`** từ (`69.7%`) và **`58/65`** câu (`89.2%`) trong motion library có `forearmTwistY > 120°` (max `179.9°`); **`195/379`** từ có Euler cổ tay `> 60°` (max `65.9°`) | `src/avatar/motion/biomechanicalConstraints.js:19`, `src/avatar/poses/*.js`, `public/models/vsl_robot_motion_library.json` | Khóa ROM người thật (sấp/ngửa `~±80°`), giảm lệnh `twist > 1.5 rad` về `0`, audit JSON `> 90° = 0`, kiểm tra ảnh render trực quan các tư thế cốt lõi |
| **KI-03** | CRITICAL | `OPEN` | Kho giao tiếp 1 chạm (27 nút `AVATAR_VOCAB_LIST`) không đáng tin: **`0/27`** có `verifiedCanonical: true`, thiếu **4/27** từ trong motion library (`xin_loi`, `uong_nuoc`, `ve_sinh`, `cuu_toi`), **18/23** từ có `forearmTwistY > 120°` (15 từ chạm `179.9°`), nhiều từ 1 tay bị lưu `twoHanded: true` | `src/ui/controllers/AvatarHeroController.js:70-100`, `public/models/vsl_robot_motion_library.json` | Đủ 27/27 từ map đúng số tay + ROM hợp lệ; từ chưa duyệt phải gắn nhãn `Chưa kiểm chứng` hoặc ẩn khỏi kho chuẩn |
| **KI-04** | HIGH | `OPEN` | Bài giảng dạy sai / lệch nội dung: `lesson_chao` khai `videoStatus: 'CHUA_CO_VIDEO'` trong `signCurriculum.js` nhưng UI live phát video tổng hợp *"[5 KÝ HIỆU MỖI TUẦN] ... Hẹn gặp lại / See you again"* (`0:42/0:50`); robot minh họa lệch hướng dẫn chữ (2 tay vs tay phải) | `src/data/signCurriculum.js`, `src/data/curriculum/vslCorpusLessons.js`, `public/models/vsl_robot_motion_library.json` | Audit 100% bài học: video đúng từ/đúng timestamp, `twoHanded` khớp hướng dẫn text, có test tự động bắt lệch |
| **KI-05** | CRITICAL | `OPEN` | Hệ thống dịch VSL thực tế còn kém & quá khớp: `signnet_vsl_int8.onnx` (`v6.1.0`, **36 lớp**, test **`N = 39`**): Obs Front 0° **`56.41%` Top-1 / `45.94%` Macro-F1**, POV 45° **`53.85%` Top-1 / `46.03%` Macro-F1**, static-only **`38.46%` Top-1**, **`overfitting_detected: true`** (train–test gap `18.34%`). **464/500** lớp open-vocab chưa có benchmark signer-disjoint. `real_vsl_templates.json` thiếu split `signer_id`/`video_id` | `public/models/signnet_vsl_manifest.json`, `models/model_registry.json` | UI phân tách rõ lớp đã đo thật vs lớp thử nghiệm; chỉ công bố accuracy trên tập test multi-signer disjoint (`N >= 3 signer/lớp`); không lấy số synthetic thay thế |
| **KI-06** | LOW | `OPEN` | Đảo slug URL giữa 2 mode: `#navHubPractice` (*Học Ký Hiệu AI*) mở `/app/luyen-phat-am`; `#navHubSpeechTutor` (*Luyện Phát Âm*) mở `/app/hoc-ky-hieu` | Router / sidebar mapping | Chuẩn hóa đúng tên slug hoặc giữ redirect tương thích ngược |
| **KI-07** | LOW | `OPEN` | `getUserMedia` báo `OverconstrainedError` trên fake camera headless / webcam độ phân giải thấp | `src/vision/frameSource.js` | Bổ sung fallback constraints `{ video: true }` khi ràng buộc độ phân giải thất bại |

## 3. CHECKLIST BẮT BUỘC TRƯỚC MỖI LẦN BÁO "XONG" / DEPLOY
- [ ] Đã kiểm tra không có regression mới với **KI-01 .. KI-07**
- [ ] Mọi thay đổi code đã qua: `npm run typecheck`, `npx vitest run`, `npm run build`
- [ ] Đã mở **bundle production (`dist/` hoặc live URL)** bằng Chrome thật: `PAGEERRORS: 0`, `BAD_HTTP: 0`, bấm thử các nút chính của vùng vừa sửa
- [ ] Mọi con số accuracy/ROM/coverage đều trích trực tiếp từ output tool/JSON thật (ghi rõ `N`, `split`, `synthetic` hay `unseen-signer`)
