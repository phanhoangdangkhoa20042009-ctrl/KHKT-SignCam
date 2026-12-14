# Phân hệ Cha: `src/recognition/` — Nhận Diện Thủ Ngữ VSL Lưỡng Góc Nhìn (POV & Observer)

## Vai trò phân hệ Cha
Trái tim thuật toán nhận diện Ngôn ngữ Ký hiệu Việt Nam (VSL) chạy 100% trên thiết bị: phân đoạn động học cử chỉ, chuẩn hóa tốc độ và bất biến hình học, nhận diện tay tĩnh tức thì (Static Heuristics), phân loại chuỗi động bằng DTW phân cấp Sakoe-Chiba, đánh vần ngón tay ASL/quốc tế, giải mã câu liên tục Beam Search, thích ứng phương ngữ Bắc–Trung–Nam và 4 cổng kiểm định chất lượng AI.

## Cấu trúc Cha → Mẹ → Con
| Tệp / Thư mục | Vai trò đơn nhiệm |
|---|---|
| `segmenter.js` | Bộ phân đoạn cử chỉ (`MotionSegmenter`) dựa trên năng lượng động học cục bộ (Top-K Active Energy) xác định điểm bắt đầu/kết thúc cử chỉ. |
| `resampler.js` | Chuẩn hóa chuỗi chuyển động có độ dài bất kỳ về đúng `35 timesteps` (Speed Invariance). |
| `staticSigns.js` | Bộ nhận diện ký hiệu tĩnh tức thì bằng hình học (`detectStaticSign`: Xin chào, OK/Tuyệt vời, Đồng ý, Không đồng ý, Yêu thương, Chiến thắng, Gọi cho tôi, Chú ý) hỗ trợ cả tay trái và tay phải. |
| `dtwClassifier.js` | Bộ phân loại DTW phân cấp (`DtwGestureClassifier`): lọc nhanh theo cụm hình thái bàn tay (7 cụm) rồi căn chỉnh dải Sakoe-Chiba. |
| `decisionGate.js` | Cổng quyết định chống nhận nhầm/phát sai: kiểm tra ngưỡng tự tin tối thiểu theo từng chế độ và khoảng cách biên top-1/top-2. |
| `vslBeamSearchDecoder.js` | Bộ giải mã chuỗi ký hiệu VSL liên tục thời gian thực bằng Beam Search kết hợp mô hình ngôn ngữ thống kê. |
| `vslDialectAdapter.js` | Bộ thích ứng phương ngữ Thủ ngữ Việt Nam Bắc – Trung – Nam. |
| `aslFingerspellingClassifier.js` | Mô hình Random Forest cục bộ nhận diện 26 chữ cái ngón tay A–Z (nhúng trọng số nội tuyến, Zero-GC). |
| `internationalSignClassifier.js` | Bộ phân loại 13 ký hiệu thủ ngữ quốc tế đối sánh VSL (`InSing1`, chạy 100% cục bộ). |
| [`pipelines/`](./pipelines/README.md) | **[MẸ]** Hai đường ống hoàn chỉnh tách biệt cho góc nhìn thứ nhất (`povPipeline.js`) và góc nhìn thứ ba (`observerPipeline.js`). |
| [`features/`](./features/README.md) | **[MẸ]** Trích xuất vector 162 chiều, phép biến đổi SO(3) Observer↔POV (`viewpointTransform.js`), chuẩn hóa cổ tay và ngữ pháp phi thủ công (FACS/NMM). |
| [`evaluation/`](./evaluation/README.md) | **[MẸ]** Khung 4 Cổng Kiểm Soát Chất Lượng AI (`QualityGate1`–`QualityGate4` & `QualityGateRunner`, TypeScript). |
| `clusters/` | Bộ phân cụm hình thái bàn tay (`handShapeCluster.js`) phục vụ tầng lọc nhanh của DTW. |
| `normalization/` | Chuẩn hóa bất biến góc xoay (`rotationInvariant.js`) và tỷ lệ khoảng cách (`scaleInvariant.js`). |

*(Lưu ý: `corrNet/` và `uniSign/` hiện là các thư mục giữ chỗ trống cho nghiên cứu tương lai, chưa có mã nguồn hoạt động.)*
