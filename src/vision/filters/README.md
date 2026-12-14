# Phân hệ Mẹ: `src/vision/filters/` — Bộ Lọc Chất Lượng Khung Hình & Khử Rung One-Euro (TypeScript)

## Vai trò phân hệ Mẹ
Cung cấp hai bộ lọc toán học cốt lõi bằng TypeScript cho tầng thị giác trước khi đưa vector đặc trưng vào bộ nhận diện cử chỉ: cổng kiểm soát chất lượng khung hình (Quality Gate 3) và bộ lọc làm mượt thích ứng 1€ (One-Euro Filter).

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `frameQualityChecker.ts` | Triển khai cốt lõi Quality Gate 3: đánh giá độ ổn định mốc (`landmarkStability`), độ gần mép khung hình (`edgeProximity`) và cờ nhầm vải/áo (`clothConfusion`) để chặn khung hình nhiễu gây nhận sai. |
| `frameQualityTypes.ts` | Định nghĩa kiểu dữ liệu TypeScript (`FrameQualityConfig`, kết quả kiểm định cờ chất lượng khung hình). |
| `oneEuroFilter.ts` | Bộ lọc thông thấp 1D/3D thích ứng theo vận tốc (`OneEuroConfig`, `OneEuroFilter`): tự động mịn khi tay đứng yên và phản hồi tức thì khi tay di chuyển nhanh. |

## Kiểm thử nhanh
```bash
npm run typecheck
node scripts/benchmark-3tier-latency.mjs
```
