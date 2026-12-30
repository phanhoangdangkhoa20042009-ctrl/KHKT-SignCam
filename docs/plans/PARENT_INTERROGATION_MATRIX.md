# Parent Coordinator — 12-Question Adversarial Interrogation Matrix Per Agent Role

> **Mục tiêu:** Mỗi agent chuyên trách BẮT BUỘC trả lời toàn bộ **12 câu hỏi truy vấn kiểm tra/nghi ngờ** bằng **bằng chứng lệnh/file/số liệu thật** (cấm trả lời suông). Bất kỳ câu nào FAIL hoặc chưa đạt chuẩn -> sửa code/data ngay rồi kiểm chứng lại.

---

## A. Nhóm Dữ Liệu & Mở Rộng Đa Người Ký (`auditor` + `hunt-1..8`) — 12 Câu Hỏi
1. Bao nhiêu trong số **23 lớp 1-shot** đã thật sự lên `>=2` và `>=3` người ký độc lập (liệt kê rõ `class -> signer_count -> sample_count`)?
2. Có bất kỳ `youtube_id`, `video_id`, hay `channel/signer_id` nào bị trùng giữa `train`, `val`, `test`, và `blind_holdout_ids.json` không (bằng chứng SHA-256 + set intersection = `0`)?
3. Có còn nhãn rác auto-caption (`am_nhac`, `o0o`, `_12`, ký tự lỗi) nào trong `open_vocab_500_metadata.json` không (`junk_count == 0`)?
4. Tỷ lệ cụm từ & câu (`is_sentence_or_phrase`) và tỷ lệ dấu tiếng Việt UTF-8 đạt chính xác bao nhiêu %?
5. Độ chính xác trích xuất tay **Q2** và tỷ lệ hiện diện tay **Q1** sau lọc có đạt `>= 95%` (sai số `<= 5%`) không?
6. Mọi tệp `.npz` và cache `np.memmap` có đọc lại sạch với `allow_pickle=False` và `0` NaN/Inf không?
7. Biến thể xoay 3D **±10°, ±20°, ±30° + OV5647 POV45** có giữ nguyên độ dài xương & góc gập giải phẫu (`0` đảo tay trái/phải) không?
8. Có lớp nào bị áp đảo số mẫu làm lệch phân phối (như vụ `chao_moi_nguoi` 37/99 trước đó) không — đã áp trần cân bằng chưa?
9. Toàn bộ video thô `.mp4/.mkv/.webm/.part/.vtt` trong `data/raw/youtube_vsl_v4/` đã xóa sạch (`leftover == 0`) và giữ `.gitignore` chưa?
10. Bộ nhớ RAM/Virtual Memory (`mmap_cache`) đã giảm bao nhiêu % tải CPU so với tính toán lặp mỗi epoch?
11. Những lớp nào vẫn còn `< 3` người ký độc lập sau vòng 8 hunter (ghi rõ trung thực, không giấu)?
12. `test_pipeline_audit.py` + `test_vsl_v4_phase3.py` chạy thực tế ra bao nhiêu PASS / 0 FAIL?

---

## B. Nhóm Huấn Luyện ML & Đánh Giá (`exp-1..3`, `retrainer`, `trainer`) — 12 Câu Hỏi
1. Kiến trúc thắng cuộc đạt bao nhiêu % trên **0°, ±10°, ±20°, ±30°, OV5647 POV45** ở cả tập `closed-set/calibrated-user` (mục tiêu **>= 95%, sai số <= 5%**) VÀ tập `unseen-signer holdout`?
2. Sai số dự đoán giữa `0°` và `±10° / ±20°` (cross-angle disagreement) có **<= 5%** (ổn định >= 95%) không?
3. Có bất kỳ bước chọn siêu tham số hoặc dừng sớm (early stopping) nào chạm vào `test` không (chứng minh chọn 100% trên `val`)?
4. `train_loss`, `val_loss`, `test_loss`, `ECE`, và `train_test_acc_gap` thật là bao nhiêu — overfitting đã giảm bao nhiêu so với vòng trước?
5. Với bài kiểm tra lệch động tác tay **5–20%** và tỷ lệ **0.5x–2.0x** và **lật tay trái**, độ chính xác & độ ổn định là bao nhiêu %?
6. Khi nhận diện **ký hiệu tĩnh (pose-only)**, mô hình đạt bao nhiêu % (có bị kẹt như trước không)?
7. Mô hình đã nạp dữ liệu từ `mmap_cache` (`RAM + Virtual Memory`) và chạy ở mức ưu tiên `BelowNormal` (tránh ghim 100% CPU) chưa?
8. Lượng tử hóa **FP32 ↔ INT8**: `cosine >= 0.999`, `argmax_match >= 98%`, `INT8 size <= 3.0 MB`, `CPU latency p50 < 14.5 ms` có đạt hết không?
9. Cổng `Fail-Closed Q5` kiểm chứng độc lập bằng `onnxruntime` có khớp 100% số liệu báo cáo không?
10. Top 5 cặp lớp nhầm lẫn nhiều nhất trong Confusion Matrix là gì và tại sao?
11. Những lớp nào chưa đạt >= 95% trên `unseen-signer` do thiếu dữ liệu (`BLOCKED_BY_DATA`) vs do mô hình?
12. Toàn bộ `test_pipeline_train_eval.py`, `test_pipeline_open_vocab_ml.py`, `test_pipeline_retrain.py` có PASS 100% không?

---

## C. Nhóm Live Camera, Dịch Câu Liên Tục & Blind Backtest (`sys-coder`, `live-qa`, `backtester`) — 12 Câu Hỏi
1. Khi người dùng **đưa tay lên trước màn hình** (cả giữ tĩnh 0.5–1.5s lẫn vẫy/di chuyển), thời gian phản hồi kích hoạt dịch là bao nhiêu ms — có còn vùng chết/bỏ sót không?
2. Khi người dùng ký **chuỗi 3–6 ký hiệu liên tiếp không dừng tay**, `segmenter.js` + `ObserverPipeline` / `PovPipeline` có tách đúng từng ký hiệu mà không nuốt hay cắt vụn không?
3. Khi dịch câu (ví dụ *"Xin chào tôi cần giúp đỡ"*, *"Bún đậu mắm tôm"*, *"Bao nhiêu tiền"*), đầu ra có ra **câu tiếng Việt có dấu mượt** thay vì `xin_chao_ban` hay từng từ rời rạc không?
4. Khi góc camera bị lệch **±10° và ±20°** trên luồng live frontend (`angleTolerance.js` + `SignNetInference`), độ chính xác & độ ổn định đo trong `liveFullSentence95.test.js` đạt bao nhiêu % (sai số <= 5%?)?
5. Khi động tác tay người dùng lệch **5–15%** so với mẫu bài giảng, matcher có nhận đúng mà không tăng báo động giả (false positive khi tay đứng yên / nhiễu) không?
6. Hệ thống có chế độ **hiệu chuẩn nhanh 1–3 mẫu theo tay người dùng (adaptive prototype enrollment)** ngay trên IndexedDB để đẩy độ chính xác cá nhân lên >= 95% không?
7. Vòng lặp nhận diện live có **0 cấp phát mảng rác GC** (tối ưu cho RPi4B 4GB & máy RAM 7.8 GB) không?
8. Trong **Blind Long-Video Backtest** (5 video dài × 6 góc nhìn), mã giải mã có hoàn toàn cách ly khỏi `hidden_subs/` (chứng minh qua AST/runtime test) không?
9. Kết quả Blind Backtest (WER, Token Recall, Semantic Match, Cross-Angle Agreement ở ±10°/±20°/±30°/POV45) cải thiện thế nào sau vòng 20 agent?
10. Có lỗi hồi quy nào trên `kineticEnergy.test.js`, `staticSignR2.test.js`, `vslDirAV4.test.js`, `htmlParity.test.js` không?
11. Có bất kỳ dữ liệu camera/mic/landmark nào bị gửi ra ngoài máy (vi phạm Local-Only) không?
12. `npm run typecheck` (0 lỗi) và toàn bộ Vitest suite PASS bao nhiêu trên bao nhiêu?

---

## D. Nhóm Robot 3D, RPi4B Plug-and-Play & CAD 3D 1:1 (`robot`, `rpi4-embedded`, `cad-polish`, `hw-qa-auditor`) — 12 Câu Hỏi
1. Robot 3D có còn dạy sai so với video bài giảng bên cạnh không (bằng chứng khớp **1–1** từng bài cốt lõi, Q6 >= 95%)?
2. Khi nhập câu đã học (vd *"Bún đậu mắm tôm"*, *"Bạn ăn cơm rồi chưa"*, *"Tôi tên là..."*), Robot có ưu tiên diễn hoạt **cụm câu/cả câu mượt bằng Quaternion SLERP 15 khớp ngón tay** thay vì đánh vần từng chữ không?
3. Kiểm định **Gate 4** trên toàn bộ `signs + sentences`: có đúng `0` NaN, `0` ROM violation, `0` wrist clip, `0` cặp cử động giống nhau chung chung không?
4. `install_and_provision.sh` có chuẩn LF, chạy lặp lại nhiều lần (idempotent) không nhân đôi dòng trong `/boot/firmware/config.txt`, khóa cứng OV5647 `640×480` 4:3 (cấm 1080p crop) không?
5. Khi rút 1 ngoại vi bất kỳ (TFT, Mic, Loa hoặc Camera), `selftest.py` và `server.py` có chạy tiếp an toàn và báo rõ trạng thái từng ngoại vi qua `/api/health/hardware` không?
6. Kiểm tra an toàn điện: **INMP441 = 3.3V Pin 17 (CẤM 5V)**, **MAX98357A = 5V Pin 2/4 + tụ 1000µF + mặc định 30%**, **ST7735 = SPI0** có khớp 100% giữa code, `HARDWARE_SIGNCAM.md` và `BOM_AND_WIRING_ASSEMBLY.md` không?
7. Sau `cad-polish`, ảnh `06_closeup_wiring_audio.png` (panel B) có còn dây mic chạm sát vỏ vải không (đã tự kiểm bằng `read_file`)?
8. `gemcad_check_step` trên `signcam_hat_all_in_one.step` sau polish có giữ đúng **0 B-Rep errors, 0 collisions, 0 open shells** không?
9. Khối nón **FoV 3D** dưới lưỡi trai có giữ nguyên **0% che khuất & 100% bao phủ 2 bàn tay** không?
10. Tổng khối lượng & tọa độ trọng tâm CoM trên mũ có cân đối và an toàn đeo lâu dài không?
11. Tất cả tệp `dist/`, `public/models/`, `cad/signcam_hat_v3/exports/` có nằm đúng ngân sách dung lượng RPi4B 4GB & không chứa secret/TODO/stub không?
12. Toàn bộ `scripts/ops/verify-setup.ps1` chạy độc lập có trả về Exit code `0` (`PASS 100%`) không?
