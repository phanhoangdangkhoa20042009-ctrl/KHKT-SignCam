# Phân hệ Mẹ: `src/recognition/pipelines/` — Đường Ống Nhận Diện POV & Observer

## Vai trò phân hệ Mẹ
Tách bạch hoàn toàn đường ống xử lý cho hai góc nhìn vật lý khác nhau nhằm tránh lẫn nhãn và sai chiều tọa độ khi chuyển chế độ.

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `povPipeline.js` | Đường ống Góc nhìn thứ nhất (`PovPipeline`) dành cho người điếc đeo mũ SignCam hoặc dùng camera sau nhìn xuống tay mình: kết hợp Ego-Filter, `extractPovFrameVector`, nhận diện tay tĩnh `detectStaticSign`, phân đoạn `MotionSegmenter` và DTW trên tập mẫu POV. |
| `observerPipeline.js` | Đường ống Góc nhìn thứ ba (`ObserverPipeline`) dành cho người nghe nhìn người điếc đối diện: kết hợp `PoseLandmarker` + 2 bàn tay, `extractObserverFrameVector`, phép đồng bộ góc nhìn Observer↔POV (`viewpointTransform.js`), tay tĩnh và DTW trên tập mẫu Observer. |

## Điểm tra cứu nhanh khi sửa lỗi
- Khi gặp lệch nhãn giữa chế độ Observer và POV hoặc nhận sai tay tĩnh R2: kiểm tra lần lượt `observerPipeline.js`, `povPipeline.js`, `src/recognition/features/viewpointTransform.js` và `src/recognition/staticSigns.js`.
