# Luồng Video Thời Gian Thực — `src/khkt_signcam/video/`

Gói Mẹ cung cấp bộ đọc camera tốc độ cao và đường ống xử lý khung hình đa luồng phục vụ nhận diện thủ ngữ liên tục không nghẽn I/O.

## Thành phần Con

| Tệp | Chức năng chính |
|---|---|
| `camera_stream_1080p.py` | Luồng thu hình độ phân giải 1080p độ trễ thấp với bộ đệm an toàn luồng |
| `video_stream_pipeline.py` | Pipeline xử lý khung hình theo cửa sổ trượt (overlapping stride) nối với Dual-Engine AI |
