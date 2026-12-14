# Bộ Kiểm Thử Python (`pytest`) — `src/khkt_signcam/tests/`

Gói Mẹ gồm 29 tệp kiểm thử đơn vị và tích hợp bảo vệ toàn bộ pipeline dữ liệu, trích xuất đặc trưng, Ontology giáo trình, học sâu PyTorch/ONNX, Dual-Engine và cổng an toàn cử chỉ khẩn cấp SOS.

## Nhóm kiểm thử chính

- **Ontology & Giáo trình**: `test_textbook_ontology.py`, `test_extract_textbook_pages.py`, `test_vsl_textbook_dataset.py`, `test_vsl_kinematic_synthesizer.py`, `test_vsl_curriculum_scheduler.py`
- **SignNet, Lightning & ONNX**: `test_signnet.py`, `test_vsl_signnet2.py`, `test_vsl_signnet2_trained.py`, `test_vsl_lightning.py`, `test_onnx_export_and_quantization.py`, `test_onnx_benchmark.py`
- **Ngôn ngữ & Phi thủ công**: `test_vsl_grammar_fst.py`, `test_vsl_nmm_engine.py`, `test_non_manual_markers.py`, `test_bigram_model.py`, `test_trigram_model.py`, `test_mouthnet.py`, `test_vietnamese_tone.py`
- **Dữ liệu, Video & Học liên tục**: `test_pipeline.py`, `test_real_pipeline.py`, `test_online_vsl_pipeline.py`, `test_video_landmark_extractor.py`, `test_dual_engine_and_video.py`, `test_continuous_learner.py`
- **Bộ phân loại chuyên biệt & Âm thanh**: `test_asl_fingerspelling.py`, `test_insing1_classifier.py`, `test_currency_classifier.py`, `test_donate_a_cry.py`, `test_real_audio.py`

## Cách chạy

```bash
.\.venv\Scripts\python.exe -m pytest src/khkt_signcam/
```
