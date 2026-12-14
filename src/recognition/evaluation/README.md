# Phân hệ Mẹ: `src/recognition/evaluation/` — Khung 4 Cổng Kiểm Soát Chất Lượng AI (Quality Gates)

## Vai trò phân hệ Mẹ
Cung cấp khung đánh giá nội bộ bằng TypeScript gồm 4 Cổng Chất Lượng (Quality Gates) đảm bảo mô hình nhận diện, dữ liệu MediaPipe và Robot 3D đạt tiêu chuẩn khoa học trước khi phát hành.

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `qualityGates.ts` | Định nghĩa toàn bộ kiểu dữ liệu và giao diện (`SignerIndependentSplit`, báo cáo cổng chất lượng). |
| `qualityGate1.ts` | **Cổng 1 — Signer-Independent Evaluation**: kiểm định tách tập huấn luyện/kiểm thử không trùng người ký (chống data leakage). |
| `qualityGate2.ts` | **Cổng 2 — Loss Curve & Per-Class Accuracy**: giám sát đường cong hội tụ và độ chính xác từng lớp ký hiệu. |
| `qualityGate3.ts` | **Cổng 3 — MediaPipe Quality Control**: kiểm định tỷ lệ khung hình đạt chuẩn chất lượng landmark (`clothConfusion`, `edgeProximity`, `landmarkStability`). |
| `qualityGate4.ts` | **Cổng 4 — Robot 3D Validation**: đánh giá dịch ngược (Back-Translation) và độ mượt chuyển động của Robot 3D. |
| `qualityGateRunner.ts` | Bộ chạy tổng hợp (`QualityGateRunner`) điều phối và xuất báo cáo hợp nhất cả 4 cổng. |
