# Phân hệ Mẹ: `src/blind/pipeline/` — Luồng Hợp Nhất Thị Giác & Lấy Mẫu Khung Hình

## Vai trò phân hệ Mẹ
Đảm nhiệm toàn bộ xử lý khung hình thời gian thực của Trợ lý Khiếm thị (`BlindMobilityAssistant`): lấy mẫu độ sáng, bổ sung ước lượng khoảng cách Pinhole, chạy chuỗi hợp nhất 8 bước (Tìm đồ vật, `EgoMotionGuard`, `EnvironmentDetectorScheduler`, `ObstacleAvoidanceSystem`, `SpatialSonarRadar`/`BinauralHrtfSonar`, `AdaptiveFrameGuard`, `OrientationCompanion`) và nhịp quét camera trực tiếp.

## Danh sách file Con & Chức năng duy nhất
| File Con | Chức năng duy nhất |
|---|---|
| `visionFusionPipeline.js` | Chạy luồng hợp nhất 8 bước (`processDetectionsFramePipeline`), điều tiết `AdaptiveFrameGuard` (`applyAdaptiveFrameGuard`) và nhịp quét camera trực tiếp (`processLiveVisionStep`). |
| `frameSamplingHelpers.js` | Lấy mẫu độ sáng khung hình (`sampleFrameBrightness`), gắn khoảng cách Pinhole (`enrichDetectionsWithDistance`), chuẩn hóa trạng thái an toàn (`normalizeSafetyStatusForCompanion`) và cung cấp danh mục 20 đồ vật mô phỏng (`DEFAULT_SIMULATED_DETECTIONS`). |

## Đầu vào / Đầu ra
- **Đầu vào**: Khung hình video/canvas từ `InfraredVisionProcessor` & `InfraredObjectDetector`, danh sách detections thô, timestamp `now`, kích thước khung hình và ngữ cảnh điều phối từ `BlindMobilityAssistant`.
- **Đầu ra**: Kết quả phân tích đa tầng (`detections`, `filtered`, `evalResult`, `motionAnalysis`, `loomingAlerts`, `finderResult`, `adaptiveFrame`, `clearPathReassurance`) kèm cập nhật trạng thái radar/sonar/cảnh báo an toàn.
