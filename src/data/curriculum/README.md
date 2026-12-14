# Phân hệ Mẹ: `src/data/curriculum/` — Cơ Sở Dữ Liệu Giáo Trình Chuẩn & Corpus 33 Video VSL

## Vai trò phân hệ Mẹ
Cung cấp hai nguồn dữ liệu giáo trình VSL quy mô lớn đã chuẩn hóa cho cả phần Học tập (Sign Tutor) lẫn huấn luyện/đối chiếu nhãn AI.

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `vslCurriculumMaster.js` | Cơ sở dữ liệu giáo trình chuẩn 10 chủ đề VSL (theo *Giáo trình Ngôn ngữ ký hiệu thực hành* — PGS.TS Trần Thị Thiệp), dùng cho Sign Tutor và đồng bộ Ontology ML. |
| `vslCorpusLessons.js` | Bộ 420 cửa sổ ký hiệu thực tế trích từ 33 video hướng dẫn VSL tiếng Việt (`data/processed/local_33_videos_captions.json`), phân nhóm theo 15 chủ đề đời sống. |
