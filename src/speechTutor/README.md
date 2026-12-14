# Phân hệ Cha: `src/speechTutor/` — Luyện Phát Âm, Khẩu Hình 2D/3D & Sư Phạm Trị Liệu Ngôn Ngữ

## Vai trò phân hệ Cha
Cung cấp nền tảng luyện phát âm và trị liệu ngôn ngữ tiếng Việt trực quan cho người điếc/khiếm thính: giáo trình đủ 29 chữ cái, phân tích khẩu hình miệng từ MediaPipe, chấm điểm đồng thời khẩu hình + cao độ F0, mô phỏng khí động học luồng hơi, vẽ miệng giải phẫu 2D SVG và 3D WebGL đồng bộ nhép môi, dẫn nhịp thở và hệ thống khen thưởng nhân văn.

## Cấu trúc Cha → Mẹ → Con
| Tệp / Thư mục | Vai trò đơn nhiệm |
|---|---|
| `speechCurriculum.js` | Giáo trình luyện phát âm chuẩn tiếng Việt (29 chữ cái, khẩu hình, rung thanh quản, từ đơn, câu giao tiếp, bài hoạt hình thiếu nhi). |
| `speechPracticeEngine.js` | Động cơ luyện âm thời gian thực: thu micro và phân tích cao độ F0 (Autocorrelation/YIN). |
| `mouthAnalyzer.js` | Phân tích động học khẩu hình miệng (`Viseme & Mouth Shape Kinematics`) từ MediaPipe `FaceLandmarker`. |
| `pitchScorer.js` | Chấm điểm phát âm tiếng Việt thang 100 kết hợp đồng thời khẩu hình miệng và cao độ F0, sinh góp ý chỉnh âm tức thì. |
| `gestureEvaluator.js` | So khớp 21 mốc bàn tay học viên với cấu hình mẫu của bài học để chấm điểm cử chỉ (0–100%). |
| `airflowSimulator.js` | Mô phỏng khí động học luồng hơi phát âm (Zero-Hardware) giúp người điếc "nhìn thấy" hơi bật/xát. |
| [`mouth2d/`](./mouth2d/README.md) | **[MẸ]** Phân hệ vẽ miệng giải phẫu 2D SVG đã tách sạch từ `realisticMouthRenderer.js` (`mouthProfileResolver`, `anatomySvgParts`, `pedagogyOverlays`, `humanMouthComposer`, `cartoonMouthComposer`, `index.js`). |
| `mouth3d/` | **[MẸ]** Mô hình miệng giải phẫu 3D Three.js WebGL và đồng bộ nhép môi (`mouth3dRenderer.js`, `vietnameseLipSync.js`, `lipSyncPlayer.js`, `index.js`). |
| `curriculum/` | **[MẸ]** Giáo trình trị liệu ngôn ngữ mở rộng (`extendedLessons.js`, `index.js`). |
| `pedagogy/` | **[MẸ]** Bộ dẫn nhịp thở trực quan (`breathingPacer.js`) và huấn luyện viên tâm lý sư phạm (`learnerCoach.js`, `index.js`). |
| `scoring/` | **[MẸ]** Bộ chấm điểm đa thành phần làm mượt theo hướng khích lệ (`smoothedScorer.js`, `index.js`). |
| `gamification/` | **[MẸ]** Hệ thống sao, XP nỗ lực, huy hiệu, chuỗi ngày học và rung xúc giác (`rewardSystem.js`, `index.js`). |
