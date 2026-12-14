# Phân hệ Cha: `src/data/` — Từ Điển VSL, Giáo Trình, Mẫu Trọng Tâm & Kho Dữ Liệu Cục Bộ

## Vai trò phân hệ Cha
Lưu trữ toàn bộ dữ liệu tri thức ngôn ngữ và học liệu cục bộ của SignCam: kho từ vựng thuần Việt, từ điển VSL chuẩn CED, bộ nhãn 161 lớp VOYA_VSL, bộ mẫu trọng tâm DTW, giáo trình đa phương tiện, dữ liệu khung xương Avatar và thông số khẩu hình nguyên âm.

## Cấu trúc Cha → Mẹ → Con
| Tệp / Thư mục | Vai trò đơn nhiệm |
|---|---|
| `vocabulary.js` | Kho từ vựng Ngôn ngữ Ký hiệu Việt Nam chuẩn hóa 100% thuần Việt. |
| `cedVocabulary.js` | Bộ từ điển ký hiệu VSL theo chuẩn Trung tâm CED (y tế, bệnh viện, cấp cứu, đời sống). |
| `vslLabelMap.js` | Bảng ánh xạ gọn nhẹ 161 lớp `VOYA_VSL` (`label → tên hiển thị tiếng Việt`), tách riêng khỏi payload trọng tâm lớn để giữ bundle khởi động nhẹ. |
| `realVslTemplates.js` | **[ĐƯỢC BẢO VỆ — KHÔNG TỰ SỬA]** Bộ nạp lười (lazy loader) mẫu trọng tâm Sakoe-Chiba DBA huấn luyện từ tập `VOYA_VSL` thật. |
| `defaultDataset.js` | Tập dữ liệu mẫu cơ sở chuẩn hóa `35 timesteps × 162 dims` giúp ứng dụng nhận diện được ngay sau khi cài đặt. |
| `datasetStore.js` | Kho lưu trữ mẫu cử chỉ cục bộ cô lập theo chế độ (`dataset_pov` tách biệt `dataset_observer`) để chống lẫn nhãn. |
| `signCurriculum.js` | Giáo trình học VSL tương tác đa phương tiện (bài học, video YouTube/fallback, Robot 3D/2D và tham số chấm điểm). |
| `signLibrary.js` | Thư viện tư thế khung xương từng ngón tay phục vụ mô phỏng Avatar. |
| `visemes.js` | Định nghĩa thông số khẩu hình nguyên âm/âm vị tiếng Việt (`jawOpen`, `lipStretch`, `lipRound`) cho luyện phát âm. |
| [`curriculum/`](./curriculum/README.md) | **[MẸ]** Cơ sở dữ liệu giáo trình chuẩn 10 chủ đề VSL và bộ 33 video corpus thực tế. |
