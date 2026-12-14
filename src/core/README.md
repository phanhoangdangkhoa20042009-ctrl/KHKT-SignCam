# Phân hệ Cha: `src/core/` — Hạ Tầng Lõi Ứng Dụng (Core Runtime & Lifecycle)

## Vai trò phân hệ Cha
Quản lý các thành phần hạ tầng nền tảng dùng chung cho toàn bộ ứng dụng web SignCam: nạp lười ONNX Runtime Web, quản lý vòng đời tab và tài nguyên phần cứng (Camera/RAF/AudioContext), bộ nhớ đệm tra cứu DOM tập trung và lớp re-export đa ngôn ngữ.

## Cấu trúc Cha → Mẹ → Con
| Tệp / Thư mục | Vai trò đơn nhiệm |
|---|---|
| `onnxRuntime.js` | Bộ nạp lười (`lazy loader`) cho `onnxruntime-web` từ `/ort-wasm`, không chặn khởi động và trả về `null` an toàn khi lỗi để giữ luồng fallback DTW/MediaPipe. |
| `lifecycle/ResourceRegistry.js` | Chủ sở hữu duy nhất của các tài nguyên nặng (camera stream, `requestAnimationFrame`, timer, `AudioContext`, mic); tự giải phóng sạch khi đổi chế độ/route. |
| `lifecycle/TabLifecycleManager.js` | Quản lý giao thức ngủ/thức (`Sleep/Wakeup Protocol`) khi tab trình duyệt ẩn hoặc chuyển chế độ, ngăn rò rỉ CPU/GPU. |
| `state/DomRegistry.js` | Kho cache tập trung toàn bộ phần tử DOM của SignCam, tránh gọi `document.getElementById` lặp lại trong vòng lặp 60 FPS. |
| `i18n/index.js` | Lớp facade re-export tương thích ngược từ `src/i18n/index.js` (nguồn sự thật duy nhất về đa ngôn ngữ). |

## Lưu ý bảo trì
- Mọi vòng lặp RAF, camera track hoặc audio context mới đều phải đăng ký qua `ResourceRegistry` / `TabLifecycleManager` để tránh rò rỉ tài nguyên khi chuyển giữa 8 chế độ.
