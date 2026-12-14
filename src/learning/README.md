# Phân hệ Cha: `src/learning/` — Học Tập Tương Tác VSL, Huấn Luyện Cử Chỉ & Tiến Độ Song Thức

## Vai trò phân hệ Cha
Quản lý toàn bộ hành trình học Ngôn ngữ Ký hiệu Việt Nam (VSL) của người dùng: bài kiểm tra thực hành tương tác, huấn luyện viên cử chỉ sư phạm, theo dõi tiến độ ôn tập giãn cách (Spaced Repetition) và hợp nhất mục tiêu học mỗi ngày giữa hai kênh Ký hiệu (Sign) ↔ Phát âm (Speech).

## Cấu trúc Cha → Mẹ → Con
| Tệp / Thư mục | Vai trò đơn nhiệm |
|---|---|
| `vslQuizEngine.js` | Động cơ bài kiểm tra thực hành ký hiệu VSL tương tác (`VslQuizEngine`). |
| `coach/vslGestureCoach.js` | Huấn luyện viên cử chỉ sư phạm (`VslGestureCoach`, re-export qua `coach/index.js`): phản hồi tích cực và chỉ dẫn chỉnh dáng tay theo từng khớp. |
| `progress/vslProgressTracker.js` | Theo dõi tiến độ học VSL (`VslProgressTracker`): sao khích lệ, XP nỗ lực, cấp độ, huy hiệu, chuỗi ngày và lịch ôn tập giãn cách. |
| `progress/unifiedDailyGoal.js` | Cầu nối Song Thức (`UnifiedDailyGoal` & Dual-Modal Matcher, re-export qua `progress/index.js`): gộp mục tiêu 3 bài/ngày từ cả bài học Ký hiệu và Luyện Phát Âm. |
