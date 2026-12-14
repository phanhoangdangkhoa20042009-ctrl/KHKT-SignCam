# Báo cáo Vi đo hiệu năng cục bộ (PC Micro-Benchmark)

> **Điều kiện đo:** đo cục bộ trên PC — không phải điện thoại thực địa.

## 1. Cấu hình môi trường đo

| Thông số | Giá trị thực tế |
|---|---|
| Hệ điều hành | Windows_NT 10.0.26300 (x64) |
| Bộ xử lý (CPU) | AMD Ryzen 5 7535HS with Radeon Graphics (12 luồng) |
| Phiên bản Node.js | v24.22.1 |
| Thời điểm đo (UTC) | 2026-12-14T05:46:05.789Z |
| Ngưỡng khung hình mục tiêu (60 FPS) | 16.6667 ms |
| Tập mẫu phân loại DTW | 465 mẫu (93 lớp, 7 cụm hình thái, kích thước chuỗi 162 x 35) |

## 2. Kết quả đo từng giai đoạn xử lý (đơn vị: ms)

Mỗi giai đoạn được chạy khởi động (warmup) trước khi đo thời gian thực bằng `performance.now()` trên mã nguồn ES module thực tế của hệ thống.

| Giai đoạn xử lý | Số lần lặp | Trung bình (mean) | Trung vị (p50) | Phân vị 95 (p95) | Nhỏ nhất (min) | Lớn nhất (max) | % Ngân sách 16,67 ms |
|---|---:|---:|---:|---:|---:|---:|---:|
| Làm mượt tọa độ 21 khớp bàn tay | 1500 | 0.0081 | 0.0056 | 0.0176 | 0.0023 | 0.2911 | 0.05% |
| Trích xuất đặc trưng góc nhìn thứ nhất (162 chiều) | 1500 | 0.0053 | 0.0018 | 0.0039 | 0.0005 | 4.3672 | 0.03% |
| Trích xuất đặc trưng quan sát đối diện (162 chiều) | 1500 | 0.0017 | 0.0010 | 0.0042 | 0.0005 | 0.0551 | 0.01% |
| Nhận diện tĩnh, phân đoạn động học & chuẩn hóa 35 bước | 1000 | 0.0363 | 0.0316 | 0.0732 | 0.0162 | 1.3845 | 0.22% |
| Phân loại chuỗi cử chỉ DTW phân cấp (Sakoe-Chiba) | 600 | 1.7124 | 1.4508 | 3.3926 | 0.5632 | 18.4618 | 10.27% |
| Ghép câu tiếng Việt tự nhiên từ chuỗi từ khóa | 1500 | 0.0126 | 0.0069 | 0.0253 | 0.0010 | 1.3665 | 0.08% |
| Nội suy quỹ đạo & ràng buộc sinh cơ học cánh tay 3D | 1000 | 0.0628 | 0.0525 | 0.1221 | 0.0247 | 1.0098 | 0.38% |
| **Tổng cộng toàn chuỗi (End-to-End)** | **—** | **1.8392** | **1.5502** | **3.6389** | **—** | **—** | **11.04%** |

## 3. Nhận xét định lượng

- Tổng thời gian trung bình cộng dồn của toàn bộ các giai đoạn xử lý thuật toán (bao gồm cả trích xuất góc nhìn thứ nhất, góc nhìn đối diện, phân loại DTW phân cấp trên 465 mẫu, ghép câu tiếng Việt và ràng buộc sinh cơ học 3D) là **1.8392 ms**, chiếm **11.04%** ngân sách khung hình 60 FPS (16,67 ms).
- Giai đoạn tốn thời gian nhất là **Phân loại chuỗi cử chỉ DTW phân cấp (Sakoe-Chiba)** với trung bình **1.7124 ms** (p95 = **3.3926 ms**).
- Các số liệu trên phản ánh độ trễ xử lý thuần thuật toán JavaScript trên CPU máy tính cá nhân (**đo cục bộ trên PC — không phải điện thoại thực địa**), chưa bao gồm thời gian suy luận mô hình trích xuất điểm mốc trên luồng camera thực tế.
