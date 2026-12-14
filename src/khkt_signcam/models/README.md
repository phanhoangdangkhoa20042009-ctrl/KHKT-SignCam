# Mô Hình Chuyên Biệt, Ontology & Xuất ONNX — `src/khkt_signcam/models/`

Gói Mẹ tập trung tri thức giáo trình VSL, bộ tổng hợp động học, mô hình đa tác vụ (thủ ngữ, khẩu hình/thanh điệu, tiền tệ, âm thanh khẩn cấp, biểu cảm phi thủ công NMM) và xuất mô hình chạy cục bộ.

## Cấu trúc Mẹ → Con

| Thư mục / Nhóm tệp | Chức năng chính |
|---|---|
| [`ontology/`](./ontology/README.md) | Kho tri thức 10 chủ đề & 102 ký hiệu giáo trình PGS.TS Trần Thị Thiệp (tách từ `build_textbook_ontology.py`) |
| `build_textbook_ontology.py` | Facade tương thích ngược tái xuất toàn bộ API từ `ontology/` |
| `dual_engine/` | Điều phối AI kép (`dual_engine_orchestrator.py`, `dual_engine_pipeline.py`) và từ điển nhãn/ngữ nghĩa VSL |
| `vsl_signnet2.py`, `vsl_textbook_dataset.py`, `vsl_textbook_trainer.py`, `vsl_kinematic_synthesizer.py` | Pipeline SignNet 2.0 phân cấp theo giáo trình và bộ tổng hợp chuỗi landmark 3D |
| `vsl_grammar_fst.py`, `vsl_nmm_engine.py`, `train_vsl_bigrams.py`, `train_vsl_trigrams.py` | Ngữ pháp VSL (SOV, Time-first), phân tích biểu cảm phi thủ công (NMM) và mô hình ngôn ngữ N-gram |
| `vsl_onnx_exporter.py` | Xuất và lượng tử hóa (FP32 / INT8) mô hình sang ONNX |
| `train_*.py`, `evaluate_*.py`, `predict_model.py`, `extract_textbook_pages.py` | Script huấn luyện, đánh giá các bộ phân loại chuyên biệt (ASL, tiền tệ, tiếng khóc trẻ sơ sinh, thanh điệu tiếng Việt, âm thanh thật) |
