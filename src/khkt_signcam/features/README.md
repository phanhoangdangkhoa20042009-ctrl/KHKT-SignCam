# Đặc Trưng & Gom Cụm Quỹ Đạo — `src/khkt_signcam/features/`

Gói Mẹ biến đổi chuỗi tọa độ landmark thô thành vector đặc trưng chuẩn hóa bất biến tỷ lệ và gom cụm mẫu quỹ đạo cử chỉ.

## Thành phần Con

| Tệp | Chức năng chính |
|---|---|
| `build_features.py` | Tính khoảng cách 3D, góc khớp và chuyển đổi khung landmark đầy đủ về vector 162 chiều |
| `dtw_clustering.py` | Đo khoảng cách Dynamic Time Warping (ràng buộc Sakoe-Chiba) và tính tâm chuỗi trung bình DBA |
