# Phân hệ Mẹ: `src/blind/voice/` — Dịch Vụ Phát Giọng Nói & Báo Cáo Khiếm Thị

## Vai trò phân hệ Mẹ
Đảm nhiệm định tuyến toàn bộ thông báo giọng nói tiếng Việt qua một hàng đợi `BlindSpeechQueue` thống nhất, tạo speaker cho các mô-đun con (`crosswalkNavigator`, `signageReader`), tổng hợp báo cáo không gian/3 hướng/môi trường và kích hoạt tín hiệu SOS khẩn cấp.

## Danh sách file Con & Chức năng duy nhất
| File Con | Chức năng duy nhất |
|---|---|
| `blindAnnouncementService.js` | Cung cấp `createSubmoduleSpeaker`, `speakBlindAnnouncement`, `announceSingleObstacle`, `announceSpaceSummaryService`, `announceThreeZoneScanService`, `readEnvironmentSummaryService` và `triggerEmergencySosService`. |

## Đầu vào / Đầu ra
- **Đầu vào**: Thực thể `BlindMobilityAssistant`, thông điệp/tùy chọn ưu tiên `SpeechPriority`, dữ liệu chướng ngại vật hiện tại (`radarObstacles`, `latestDetections`) và trạng thái an toàn.
- **Đầu ra**: Lời nói đã qua bộ điều tiết `BlindSpeechQueue`/`BlindVoiceGovernor`, rung phản hồi `HapticFeedback`, cảnh báo DOM tương ứng và kết quả chuỗi báo cáo.
