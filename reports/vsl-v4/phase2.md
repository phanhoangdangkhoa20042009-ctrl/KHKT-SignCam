# Phase 2 — Dịch Liên Tục Thành Câu (Chiều A — Beam Search Live)

> Chi tiết kỹ thuật & output kiểm chứng đầy đủ tại `reports/vsl-v4/p2_p4_loop.md`.

## Thay đổi cốt lõi
- `src/recognition/vslBeamSearchDecoder.js`: Chuẩn hóa ứng viên (`label`/`token`, `prob`/`confidence`/`distance`), khử trùng lặp đường đi, mở rộng prior bigram/trigram VSL 3–5 từ.
- `src/conversation/sentenceBuilder.js`: Nâng cấp `addBeamStep(candidates, { nmm, timestamp })`, đồng bộ ngược chuỗi token tối ưu từ beam decoder, ghép cụm/nhiều câu tự nhiên với `commitClause()`, `checkSilenceTimeout()`, `getFullTranscript()`, hỗ trợ `NonManualGrammar` (câu hỏi, phủ định, nhấn mạnh) và giữ tương thích ngược `addToken()`.
- `src/app/loop/inferenceLoopController.js`: Nối `handleSignDetected()` và `trySignNetFallback()` trực tiếp vào `sentenceBuilder.addBeamStep()` với danh sách top-k ứng viên từ ensemble DTW + SignNet và tín hiệu NMM.

## Kết quả Đánh giá Chuỗi Liên Tiếp (`tests/unit/conversation/beamSearchLiveV4.test.js`)
- Bộ kịch bản: 10 câu giao tiếp tiếng Việt 3–5 ký hiệu liên tiếp (ứng viên top-1 nhiễu, đáp án đúng nằm ở top-2):
  - **Greedy Top-1 (Before):** WER = **73.7%**, Sentence Accuracy = **0.0% (0/10)**
  - **Beam Search v4 (After):** WER = **0.0%**, Sentence Accuracy = **100.0% (10/10)** (**-73.7pp WER**, **+100pp SentAcc**)
