# Dữ Liệu & Trích Xuất Landmark — `src/khkt_signcam/data/`

Gói Mẹ quản lý khâu thu thập, phân chia tập dữ liệu không rò rỉ (zero-leakage theo người ký hiệu/video) và trích xuất chuỗi khung xương MediaPipe từ video VSL.

## Thành phần Con

| Tệp | Chức năng chính |
|---|---|
| `make_dataset.py` | Tạo và tiền xử lý bộ dữ liệu cơ sở cho pipeline huấn luyện |
| `download_real_vsl.py` | Tải dữ liệu thủ ngữ Việt Nam thật phục vụ chuẩn hóa tập mẫu |
| `autonomous_internet_downloader.py` | Tải tự động nguồn video thủ ngữ công khai theo danh sách từ vựng |
| `build_online_vsl_dataset.py` | Xây dựng manifest dataset VSL trực tuyến, chia tập train/val/test phân tầng không rò rỉ |
| `video_landmark_extractor.py` | Trích xuất landmark bàn tay/tư thế MediaPipe từ video và phát hiện cửa sổ cử chỉ hoạt động |
