# Phân hệ Cha: `src/utils/` — Tiện Ích Hiệu Năng 60 FPS & Chống Spam Cử Chỉ

## Vai trò phân hệ Cha
Cung cấp các cấu trúc dữ liệu và bộ điều tiết nhẹ, không cấp phát rác bộ nhớ (Zero-GC) phục vụ vòng lặp thời gian thực 60 FPS và chống lặp phát âm khi nhận diện thủ ngữ.

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `adaptiveBudgetController.js` | Bộ điều phối tải trọng thời gian thực (`AdaptiveBudgetController`): đo thời gian khung hình và tự động bật/tắt hoặc giảm nhịp tác vụ phụ (như `FaceEngine`) để giữ mục tiêu 60 FPS không giật lag. |
| `circularRingBuffer.js` | Bộ đệm xoay vòng cố định bằng TypedArray (`CircularRingBuffer`) loại bỏ cấp phát object mới trong vòng lặp 60 FPS, ngăn khựng do Garbage Collection. |
| `gestureSpamGuard.js` | Bộ kiểm soát chống spam phát âm cử chỉ (`GestureSpamGuard`) theo cơ chế Rising-Edge Trigger & Hysteresis, đảm bảo mỗi cử chỉ mới chỉ kích hoạt phát âm đúng 1 lần. |
