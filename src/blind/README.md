# Phân hệ Cha: `src/blind/` — Hệ Thống Dẫn Đường & Hỗ Trợ Người Khiếm Thị

## Vai trò phân hệ Cha
Cung cấp toàn bộ tính năng hỗ trợ người khiếm thị cục bộ trên thiết bị (ban ngày RGB & ban đêm hồng ngoại NoIR 850nm): nhận diện chướng ngại vật, tránh va chạm chủ động, định vị âm thanh không gian (Sonar/Binaural HRTF), tìm đồ vật bằng giọng nói, nhận diện tiền Polymer Việt Nam, qua đường, đọc biển báo và điều phối giọng nói 1 hàng đợi chống spam.

## Điểm điều phối trung tâm
- `mobilityAssistant.js` (`BlindMobilityAssistant`, `MobilityMode`): Bộ điều phối tên miền gọn nhẹ (`<350` dòng), kết nối các phân hệ Mẹ bên dưới và giữ nguyên 100% API công khai tương thích ngược.

## Cây phân hệ Mẹ → Con
| Phân hệ Mẹ | Vai trò chính |
|---|---|
| `pipeline/` | Luồng hợp nhất thị giác 8 bước (`visionFusionPipeline.js`) và lấy mẫu độ sáng/ước lượng khoảng cách (`frameSamplingHelpers.js`). |
| `voice/` | Dịch vụ phát giọng nói thống nhất, tóm tắt không gian/3 hướng/môi trường và SOS khẩn cấp (`blindAnnouncementService.js`). |
| `hud/` | Kết xuất HUD Radar 180° (`radarHudRenderer.js`), Camera Tracking HUD (`trackingHudRenderer.js`) và bộ chuyển đổi DOM (`blindDomAdapter.js`). |
| `vision/` | Tiền xử lý ảnh hồng ngoại NoIR + CLAHE (`InfraredVisionProcessor.js`). |
| `detector/` | Nhận diện vật thể cục bộ EfficientDet Lite0 & từ điển nhãn tiếng Việt (`InfraredObjectDetector.js`). |
| `avoidance/` | Đánh giá nguy cơ va chạm, phân khu 180° và bộ lọc gậy dò đường (`ObstacleAvoidanceSystem.js`). |
| `environment/` | Hồ sơ môi trường (`street`, `home`, `public`, `quiet`) và lịch trình bật/tắt detector (`detectorScheduler.js`, `profiles.js`). |
| `motion/` | Phân biệt chuyển động bản thân người dùng với vật thể lao tới thật (`egoMotionGuard.js`). |
| `speech/` | Bộ điều tiết chống lặp và ưu tiên giọng nói (`voiceGovernor.js`). |
| `ux/` | Tiết kiệm pin khi đứng yên, gợi ý ban đêm và quét định hướng 3 hướng (`adaptiveFrameGuard.js`, `orientationCompanion.js`). |
| `gemini-live/` | Trợ lý tìm đồ vật tương tác giọng nói Opt-in qua Gemini Live (`index.js`, `liveClient.js`, `audioBridge.js`, `voiceFlow.js`, `promptBuilder.js`). |

## Các mô-đun chuyên biệt cùng cấp
- `speechQueue.js`, `hapticFeedback.js`, `distanceEstimator.js`, `environmentProfiles.js`, `voiceObjectFinder.js`, `spatialSonarRadar.js`, `binauralHrtfSonar.js`, `opticalExpansion.js`, `currencyDetector.js`, `vietnameseCurrencyClassifier.js`, `crosswalkNavigator.js`, `lightweightSignageReader.js`, `audioDescription.js`, `acousticEcholocation.js`, `tactileVocoder.js`.
