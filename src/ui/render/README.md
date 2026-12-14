# Phân hệ Mẹ: `src/ui/render/` — Bộ Kết Xuất Đồ Họa 2D Canvas & Biểu Đồ Trực Quan

## Vai trò phân hệ Mẹ
Chịu trách nhiệm kết xuất toàn bộ đồ họa 2D thời gian thực (khung xương bàn tay, biểu đồ sóng âm, cao độ, vận tốc cử chỉ, khí động học luồng hơi, nhân vật 2D dự phòng) và cung cấp lớp facade tương thích ngược cho bộ vẽ miệng giải phẫu 2D SVG.

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `skeletonRenderer.js` | Vẽ khung xương 21 mốc bàn tay, ngón tay & cánh tay thời gian thực phong cách HUD Neon trên Canvas 2D (tối ưu 60 FPS). |
| `realisticMouthRenderer.js` | Lớp facade tương thích ngược (`13` dòng) tái xuất toàn bộ API công khai vẽ miệng 2D SVG từ `src/speechTutor/mouth2d/index.js`. |
| `signAvatar.js` | Bộ vẽ nhân vật đồng hành 2D khối ấm áp (SVG/Canvas) dùng làm phương án dự phòng nhẹ cho Avatar 3D. |
| `speechWaveformChart.js` | Biểu đồ so sánh sóng âm chuẩn mẫu (`Target Waveform`) với sóng phát âm thực tế của học viên (`User Live Waveform`). |
| `pitchChart.js` | Biểu đồ hiển thị thời gian thực tần số giọng nói F0 (Hz) so với dải mục tiêu của nguyên âm/thanh điệu. |
| `velocityChart.js` | Biểu đồ năng lượng động học (`Kinetic Energy Waveform`) hiển thị nhịp độ cử chỉ và ngưỡng start/stop của bộ phân đoạn. |
| `airflowVisualizer.js` | Bộ kết xuất hạt luồng hơi khí động học Zero-GC trên Canvas 2D hỗ trợ luyện phát âm hơi bật/xát. |
