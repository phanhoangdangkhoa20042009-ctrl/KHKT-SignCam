# Mẹ: `src/avatar/poses/` — Kho Tư thế VSL 3D & Ánh xạ Từ khóa

## Vai trò
Quản lý toàn bộ kho từ vựng cử chỉ Thủ ngữ Việt Nam (VSL) cho Avatar 3D: chuẩn hóa/ánh xạ từ khóa tiếng Việt (có dấu/không dấu) sang mã tư thế (`poseKey`), suy luận nhãn biểu cảm khuôn mặt NMM, tách từ lạ sang đánh vần ngón tay (`letter_*`), và tổ chức 100+ cử chỉ + 36 ký tự chữ cái/chữ số theo 5 chủ đề độc lập.

## Danh sách file Con
| File | Chức năng duy nhất |
|---|---|
| `poseKeyResolver.js` | `SUPPORTED_POSE_KEYS`, ánh xạ từ khóa sang `poseKey`, `inferPoseNmmTag`, mở rộng chuỗi `expandSequenceTokens` |
| `vslPoseCatalog.js` | Bộ điều phối thống nhất `applyVslSignPose` gọi lần lượt 5 chủ đề và áp ràng buộc khớp |
| `greetingsPoses.js` | Từ cốt lõi (`toi`, `muon`, `an`), Chào hỏi & Xã giao, Cảm xúc & Ý kiến, Hỏi đáp & Định hướng, Đại từ/Thời gian |
| `dailyNeedsPoses.js` | Sinh hoạt hàng ngày, Ẩm thực, Gia đình & Họ hàng, Trường học & Học tập |
| `medicalSosPoses.js` | Y tế & Khẩn cấp SOS, Nghề nghiệp xã hội |
| `fingerspellingPoses.js` | Bảng chữ cái ngón tay 3D (`FINGERSPELL_PROFILES`, `letter_a..z` và `letter_0..9`) |
| `corpusPoses.js` | Tự nhiên & Thời tiết, Động vật & Thực vật, Giao thông & Địa điểm, 10 cử chỉ corpus 33 video |

## Luồng dữ liệu
- **Đầu vào:** Từ khóa tiếng Việt/ID (`key`), `poseKey`, thời gian `t` và các nhóm khớp tay/đầu từ `ThreeAvatarRenderer`.
- **Đầu ra:** Góc xoay mục tiêu cho vai/khuỷu/cổ tay/5 ngón và góc nghiêng đầu.
- **Ai gọi:** `src/avatar/threeAvatarRenderer.js`.
