# VSL v4 Phase 0 — Chiều B (Text/Speech → VSL) Baseline & E6–E7 Audit

**Ngày thực hiện:** 2026-12-14  
**Scope Lock (Phase 0 Read-Only Audit + Benchmark Harness):**
- Fixture mới: [`tests/fixtures/vsl_sentences_50.json`](../../tests/fixtures/vsl_sentences_50.json) (50 câu tiếng Việt đời thường, 10 chủ đề × 5 câu)
- Script đánh giá tái sử dụng: [`scripts/bench/vsl_dir_b_eval.mjs`](../../scripts/bench/vsl_dir_b_eval.mjs)
- Báo cáo này: `reports/vsl-v4/p0_dirb.md`
- **Không sửa bất kỳ file nào trong `src/` ở Phase 0.**

---

## 1. Tóm tắt số liệu Baseline (50 câu tiếng Việt thực tế)

Lệnh chạy: `node scripts/bench/vsl_dir_b_eval.mjs`

| Chỉ số | Runtime thực tế (`parseVietnameseToSignGloss`) | `reorderToVslGloss` (không được gọi) | `VSLGrammarEngine.parseToVSLSequence` (orphaned) |
|---|---:|---:|---:|
| Số câu đánh giá | **50** | 50 | 50 |
| Tổng số token phát sinh | **687** (160 sign + 527 `letter_*`) | 687 | 1,037 (144 sign + 893 `letter_*`) |
| **% token `letter_*` (tất cả)** | **76.71%** (`527 / 687`) | 76.71% | **86.11%** (`893 / 1,037`) |
| `letter_*` hợp lệ (tên riêng `expectedProperNouns`) | **36** (`8/8` tên riêng = 100% recall) | 36 | 36 |
| **`letter_*` ngoài tên riêng (unintended)** | **491** | 491 | **857** |
| **% token `letter_*` ngoài tên riêng (/ tổng token)** | **71.47%** (`491 / 687`) | 71.47% | **82.64%** (`857 / 1,037`) |
| **% token `letter_*` ngoài tên riêng (/ token non-PN)** | **75.42%** (`491 / 651`) | 75.42% | **85.61%** (`857 / 1,001`) |
| **Câu chứa BẤT KỲ `letter_*`** | **42 / 50 (84.00%)** | 42 / 50 (84%) | 48 / 50 (96%) |
| **Câu chứa `letter_*` NGOÀI tên riêng (unintended)** | **41 / 50 (82.00%)** | 41 / 50 (82%) | **48 / 50 (96.00%)** |
| Unique sign token phát sinh | **74** | 74 | 38 |
| **Unique motion-library signs được kích hoạt (/ 379)** | **50 / 379 (13.19%)** | 50 / 379 | **29 / 379 (7.65%)** |
| — Trong đó thực sự chạy `video_3d` (không bị core-block) | **40 / 379 (10.55%)** | 40 / 379 | — |
| **Độ phủ tĩnh `VSL_PHRASE_DICTIONARY` vs 379 motion signs** | **78 / 379 (20.58%) reached · 301 / 379 (79.42%) UNREACHED** | — | 37 / 379 (`VSL_LEXICON`) |

### Verbatim stdout của `node scripts/bench/vsl_dir_b_eval.mjs`

```text
====================================================================
VSL DIRECTION B BASELINE EVALUATION (parser)
====================================================================
Sentences evaluated                      : 50
Total tokens emitted                     : 687 (sign=160, letter_*=527)
% token letter_* (all)                   : 527/687 (76.71%)
  - Intended proper-noun letter_*        : 36
  - Unintended non-proper-noun letter_*  : 491
% non-proper-noun token letter_* (/all)  : 491/687 (71.47%)
% non-proper-noun token letter_* (/nonPN): 491/651 (75.42%)
Sentences with ANY letter_*              : 42/50 (84%)
Sentences with UNINTENDED letter_*       : 41/50 (82%)
Proper noun fingerspell recall           : 8/8 (100%)
Unique sign tokens emitted               : 74
Unique motion-lib signs exercised        : 50/379 (13.19%)
  - Active video_3d (not core-blocked)   : 40/379
Static dict vs motion-lib reachability   : 78/379 reached, 301 unreached

--- CATEGORY BREAKDOWN ---
greetings_politeness     | sent=5 | tok= 37 | letter= 25 ( 67.6%) | unint= 25 ( 67.6%) | sentUnint=2/5
daily_life_food          | sent=5 | tok= 75 | letter= 59 ( 78.7%) | unint= 59 ( 78.7%) | sentUnint=4/5
family_relationships     | sent=5 | tok= 64 | letter= 45 ( 70.3%) | unint= 45 ( 70.3%) | sentUnint=4/5
school_work              | sent=5 | tok= 79 | letter= 61 ( 77.2%) | unint= 61 ( 77.2%) | sentUnint=5/5
medical_emergency        | sent=5 | tok= 60 | letter= 46 ( 76.7%) | unint= 46 ( 76.7%) | sentUnint=5/5
shopping_travel          | sent=5 | tok= 81 | letter= 67 ( 82.7%) | unint= 67 ( 82.7%) | sentUnint=5/5
weather_emotions         | sent=5 | tok= 67 | letter= 53 ( 79.1%) | unint= 53 ( 79.1%) | sentUnint=4/5
questions_negations      | sent=5 | tok= 56 | letter= 40 ( 71.4%) | unint= 40 ( 71.4%) | sentUnint=4/5
compound_multisentence   | sent=5 | tok= 87 | letter= 64 ( 73.6%) | unint= 64 ( 73.6%) | sentUnint=4/5
proper_nouns             | sent=5 | tok= 81 | letter= 67 ( 82.7%) | unint= 31 ( 38.3%) | sentUnint=4/5

--- SECONDARY COMPARISON: VSLGrammarEngine.parseToVSLSequence (ORPHANED) ---
Total tokens=1037 | letter_*=893 (86.11%) | unintended=857 (82.64% of all, 85.61% of non-PN) | sentWithUnint=48/50 (96%) | motionLib=29/379
```

---

## 2. E6 Audit — VSL Grammar Engine & Parser Runtime Pipeline (`file:line`)

### E6.1 `VSLGrammarEngine` và `reorderToVslGloss` KHÔNG ĐƯỢC GỌI trong runtime sản phẩm
- `src/conversation/vietnameseToSignParser.js:9-10`: `import { VSLGrammarEngine } from './vslGrammarEngine.js'; export { VSLGrammarEngine };` — chỉ re-export, **không hề gọi** ở bất kỳ đâu trong file.
- `src/app/lifecycle/modeOrchestrator.js:14,193,226,242`: Toàn bộ luồng STT live (`193`), VocabExplorer speak (`226`) và selectSentence (`242`) đều gọi thẳng `parseVietnameseToSignGloss(text)`.
- `src/ui/controllers/AvatarHeroController.js:8,456`: Khung nhập câu cho Avatar 3D gọi thẳng `parseVietnameseToSignGloss(trimmed)`.
- `src/conversation/vietnameseToSignParser.js:135-161`: `reorderToVslGloss(sentence)` **không có bất kỳ caller nào trong toàn bộ `src/`**. Kết quả: runtime **hoàn toàn không đảo ngữ pháp VSL** (không Time-First, không Question-Final, không Negation-Shift, không Topic-Comment).

### E6.2 Khiếm khuyết nội tại ngay trong `VSLGrammarEngine` và `reorderToVslGloss`
- `src/conversation/vslGrammarEngine.js:13-15,93`: `'làm'` xuất hiện đồng thời trong `VSL_STOPWORDS` (`line 14`) và `VSL_LEXICON` (`line 93`). Vì `parseToVSLSequence` lọc stopword **TRƯỚC** khi khớp cụm từ (`line 123`), mọi cụm có chứa hư từ (`làm`, `ơn`, `với`, `là`, `cho`) đều bị gãy trước khi vào vòng lặp trigram/bigram (`lines 130-168`).
- `src/conversation/vslGrammarEngine.js:18-99`: `VSL_LEXICON` chỉ có **67 entries (53 unique tokens)** — quá nhỏ, dẫn tới **86.11% `letter_*`** trên 50 câu thực tế.
- `src/conversation/vslGrammarEngine.js:193-212`: `reorderVSLGrammar` chỉ nhận biết đúng 3 token thời gian (`hom_nay`, `ngay_mai`, `hom_qua` — `line 201`) và 2 token phủ định (`khong`, `chua` — `line 203`), không tách mệnh đề/câu ghép, nên gom toàn bộ thời gian/phủ định của nhiều câu vào chung một mảng phẳng.
- `src/conversation/vietnameseToSignParser.js:131,135-161`: JSDoc ghi `"Time-First, Question-Final, Negation-Shift"`, nhưng phần thân hàm `reorderToVslGloss`:
  - Chỉ đảo 2 token thời gian (`['hom_nay', 'ngay_mai']`, `line 141` — thiếu cả `hom_qua`!).
  - **Không có bước Negation-Shift nào** (`lines 135-161`).
  - Không có clause splitting: nếu câu có 2 mệnh đề (`"Hôm nay trời nóng, ngày mai trời mưa"`), hàm kéo `ngay_mai` lên đầu câu trước `hom_nay` làm đảo lộn hoàn toàn ngữ nghĩa!

### E6.3 Các bug nghiêm trọng trong `parseVietnameseToSignGloss` (`src/conversation/vietnameseToSignParser.js`)
1. **Lệch chỉ số (off-by-one) ở `sentenceStartPositions` phá hỏng từ đầu câu thứ 2 trở đi (`lines 263-284`):**
   - Tại `line 270`: lưu khóa `m[0] + '@' + before.replace(...).trim().length`. Với `"Xin chào. Hôm nay..."`, `before = "Xin chào. "` cho `.trim().length = 8`, nhưng trong `casedClean = "Xin chào Hôm nay..."`, vị trí `cm.index` của `"Hôm"` là **9**.
   - Hệ quả: `isSentenceStart` (`line 281`) sai thành `false` -> Bước 0 (`line 284`) tưởng `"Hôm"` / `"Ngày"` là **tên riêng** và đánh vần `letter_h letter_o letter_m` (bằng chứng thực tế ở **S41**: `"Xin chào. Hôm nay trời nắng đẹp..."` -> `chao_ban letter_h letter_o letter_m troi_nang ...`, vỡ luôn cụm `hom_nay`!).
2. **Xóa nhầm từ có nghĩa do đối chiếu `fillerNorm` không dấu (`lines 164-169, 385, 394`):**
   - `line 394`: `if (FILLER_WORDS.has(wOrig) || (!wHasDiacritics && fillerNorm.has(wNorm))) continue;`
   - Bất kỳ từ tiếng Việt **vốn không có dấu** nhưng trùng chuỗi sau khi khử dấu với một từ trong `FILLER_WORDS` đều bị **xóa trắng im lặng**:
     - `'nay'` (trong `"Tối nay"`, `"Chiều nay"`, `"năm nay"`, `"Hôm nay"` sau bug S41) bị khớp với `'này'` -> **bị xóa mất** (xác nhận ở **S09, S27, S32, S41**).
     - `'hay'` ("hoặc" trong `"bên trái hay bên phải?"`) bị khớp với `'hãy'` -> **bị xóa mất** (xác nhận ở **S28**).
   - Ngoài ra `FILLER_WORDS` (`lines 164-169`) tự xóa luôn các từ mang nghĩa ngữ pháp/vị trí như `'phải'` (xóa mất *"bên phải"* ở **S28**!), `'nhưng'`, `'vì'`, `'nên'`, `'hoặc'`, `'khi'`, `'có'`, `'cần'`, `'rất'`, `'về'`.
3. **Đánh vần ngón tay tràn lan không kiểm soát (`lines 384-405`):**
   - Mọi từ không khớp `VSL_PHRASE_DICTIONARY` (112 mục) và không thuộc `FILLER_WORDS` bị bung từng chữ cái thành `letter_*` (tối đa 24 ký tự/từ). Trên 50 câu, tạo ra **491 token `letter_*` ngoài tên riêng (71.47% tổng token)**.
4. **Va chạm ngữ nghĩa trong `VSL_PHRASE_DICTIONARY` (`lines 11-128`):**
   - `line 42`: Gom toàn bộ `'không'`, `'chưa'`, `'đừng'`, `'chẳng'` về token **`khong_dong_y`** ("không đồng ý") -> **S35** (*"Đừng buồn"*), **S37** (*"Tôi không biết"*), **S38** (*"rồi chưa?"*), **S40** (*"chưa tìm thấy"*), **S42** (*"không đi học"*), **S44** (*"...nói chậm lại không?"*) đều ra cử chỉ "không đồng ý"!
   - `line 23`: `'ăn cơm'` ánh xạ sang **`doi_bung`** ("đói bụng") -> **S06** (*"tôi rất đói bụng, tôi muốn ăn cơm"*) ra `... doi_bung toi muon doi_bung`; **S38** (*"Bạn đã ăn cơm rồi chưa?"*) ra `ban doi_bung khong_dong_y`!
   - `line 19`: `'tên là'` ánh xạ sang **`ten_gi`** ("tên gì?") -> câu tự giới thiệu `"Tôi tên là Minh"` phát cử chỉ hỏi tên!
   - `line 108`: `'bò'` đơn lẻ ánh xạ sang **`con_bo`** -> **S43** (*"ăn bún bò"*) phát `an letter_b letter_u letter_n con_bo`!
   - `line 29`: `'thuốc'` đơn lẻ ánh xạ sang **`uong_thuoc`** -> **S25** (*"Hiệu thuốc ở chỗ nào?"*) phát `letter_h..u uong_thuoc ... o_dau` thay vì `hieu_thuoc` (vốn đã có sẵn trong motion library!).
   - `line 54`: `'anh'` / `'chị'` ánh xạ sang **`ban`** -> **S19** (*"Anh tôi làm kỹ sư"*) ra `ban toi ...` ("bạn tôi")!
5. **Làm phẳng câu ghép & đa câu (`lines 251-255, 420-425`):**
   - Xóa sạch `. ? ! , ; :` thành dấu cách (`line 252`), không chia clause/sentence, ép 1 `nmmTag` duy nhất cho cả chuỗi. Ví dụ **S40** (*"Nhà vệ sinh ở đâu? Tôi chưa tìm thấy."*) và **S44** (*"Xin lỗi! ... không?"*) gán `nmmTag: 'question'` cho toàn bộ câu.

---

## 3. E7 Audit — Cross-Compare `VSL_PHRASE_DICTIONARY` vs `public/models/vsl_robot_motion_library.json` (379 signs)

### E7.1 Cấu trúc thực tế của `public/models/vsl_robot_motion_library.json`
- Top-level keys: `version` (`"1.0.0"`), `coordSystem` (`"threejs_viewer_mirror_y_up_z_front"`), `restBoneAxis` (`[0, -1, 0]`), `signs`.
- Tổng số signs (top-level keys trong `lib.signs`): **379** (từ **58** `sourceVideoId`).
- Schema mỗi sign: `poseKey`, `slug`, `labelVi`, `sourceVideoId`, `durationSec`, `twoHanded`, `qualityScore`, `keyframes`.
- **`category` field: KHÔNG TỒN TẠI (`0 / 379` signs có trường `category`).**
- **`verifiedCanonical === true`: `0 / 379` signs.**
- Phân bố `poseKey` vs top-level key:
  - `poseKey === key`: **231** signs.
  - `poseKey !== key`: **148** signs (tất cả 148 `poseKey` đích đều tồn tại dưới dạng top-level key khác).
  - Tổng unique `poseKey`: **232**.

### E7.2 Đứt gãy nghiêm trọng giữa Parser (`VSL_PHRASE_DICTIONARY`), Pose Resolver (`SUPPORTED_POSE_KEYS`) và Motion Library (379 signs)
- `VSL_PHRASE_DICTIONARY` (`src/conversation/vietnameseToSignParser.js:11-128`): **112 entries** (112 unique tokens, 567 cụm từ).
- `SUPPORTED_POSE_KEYS` (`src/avatar/poses/poseKeyResolver.js:9-26`): **117 hardcoded pose keys** — mọi slug mới ngoài 117 key này nếu không được mở rộng ở `resolvePoseKey` sẽ trả `null` hoặc bị fuzzy-hijack (`poseKeyResolver.js:213-257`)!
- `vslMotionLibrary.js:213-229`: `getVslMotionClip(poseKey)` tra trực tiếp `_motionLibrary.signs[poseKey]` (top-level key), và khi `_librarySource === 'auto_corpus'` (`line 220`), **chặn 20 `CORE_CALIBRATED_PROCEDURAL_KEYS`** (`lines 26-47`) trừ khi `verifiedCanonical === true`.

| Đối chiếu | Số lượng | Tỷ lệ |
|---|---:|---:|
| Tổng số signs trong `vsl_robot_motion_library.json` | **379** | 100.0% |
| **Signs khớp trực tiếp với token của `VSL_PHRASE_DICTIONARY`** | **78** | **20.58%** |
| **Signs KHÔNG BAO GIỜ tiếp cận được từ `VSL_PHRASE_DICTIONARY`** | **301** | **79.42%** |
| Signs có thể phát `video_3d` thật khi auto-load (trừ 14 core-blocked trong 78) | **64** | **16.89%** |
| Token trong `VSL_PHRASE_DICTIONARY` KHÔNG có clip trong motion library (chỉ procedural) | **34 / 112** | **30.36%** |
| Signs có `poseKey` khớp 1 trong 112 dict tokens (nhưng slug gốc không được parser gọi) | **215 / 379** | 56.73% |
| Signs hoàn toàn cô lập (cả `key` lẫn `poseKey` đều không nằm trong 112 dict tokens) | **164 / 379** | 43.27% |

**34 token trong `VSL_PHRASE_DICTIONARY` không có clip trong `vsl_robot_motion_library.json`:**
`xin_loi`, `cuu_toi`, `uong_nuoc`, `bac_si`, `ve_sinh`, `chien_thang`, `chu_y`, `hom_nay`, `ngay_mai`, `ban`, `thay_co`, `cong_nhan`, `cong_an`, `troi_mua`, `xe_may`, `xe_dap`, `o_to`, `chi_gai`, `em_ut`, `thi_cu`, `thu_vien`, `giao_vien`, `bo_doi`, `ky_su`, `nong_dan`, `tai_xe`, `uong_tra`, `tam_rua`, `mac_quan_ao`, `gio_bao`, `sam_chop`, `may_bay`, `tau_hoa`, `tram_xe_buyt`.

**14 token trong `VSL_PHRASE_DICTIONARY` có trong `vsl_robot_motion_library.json` nhưng bị `CORE_CALIBRATED_PROCEDURAL_KEYS` chặn ở chế độ auto-load (`verifiedCanonical !== true`):**
`chao_ban`, `cam_on`, `tam_biet`, `khoe_khong`, `giup_do`, `doi_bung`, `dau_met`, `me_oi`, `bo_oi`, `dong_y`, `khong_dong_y`, `tuyet_voi`, `yeu_thuong`, `dung_lai`.

**Bằng chứng lãng phí trên chính 50 câu benchmark:** Các cụm từ/câu ĐÃ CÓ CLIP THẬT trong 301 signs unreached của `vsl_robot_motion_library.json` nhưng bị parser bung ra `letter_*` hoặc map sai:
- `banh_mi` (*"Bánh mì"* — **S07** bị đánh vần `b-a-n-h-m-i`)
- `ngu_van` (*"Ngữ văn"* — **S17** bị đánh vần `n-g-u-v-a-n`)
- `hieu_thuoc` (*"Hiệu thuốc"* — **S25** bị tách thành `h-i-e-u` + `uong_thuoc`)
- `1_ly_ca_phe_gia_bao_nhieu_tien` (**S26** bị đánh vần 15 chữ cái)
- `ben_trai` (*"Bên trái"* — **S28** bị đánh vần `b-e-n-t-r-a-i`)
- `nam_ngoai` (*"Năm ngoái"* — **S32** bị đánh vần `n-a-m-n-g-o-a-i`)
- `dep_dep_de` & `bau_troi` (*"Đẹp"*, *"Bầu trời"* — **S33** bị đánh vần)
- `ban_bao_nhieu_tuoi` (*"Bạn bao nhiêu tuổi ?"* — **S36** bị đánh vần `b-a-o-n-h-i-e-u-t-u-o-i`)
- `ban_an_com_roi_chua` (*"Bạn ăn cơm rồi chưa?"* — **S38** bị ra `ban doi_bung khong_dong_y`)
- Ngoài ra còn nhiều câu/từ giao tiếp thông dụng có sẵn trong 301 unreached signs: `ai`, `ban_dang_lam_gi`, `ban_khong`, `bay_gio`, `biet_khong`, `buon_khong`, `ban_di_dau_vay`, `cua_ai`, `ben_duoi`, `ben_tren`, `dang_sau`, `benh_nhan`, `ban_hang`, `ong_noi`, `buoi_trua`, v.v.

### E7.3 Phát hiện bổ sung nghiêm trọng: 58 khóa top-level bị gán nhầm `key !== slug` trong `vsl_robot_motion_library.json`
Có tới **58 / 379** khóa top-level trong `lib.signs` đang chứa clip của một từ/khái niệm **khác hẳn về mặt ngữ nghĩa** (do script build motion library gộp coarse bucket theo `poseKey` rồi ghi đè top-level key):

| Top-level key (parser gọi) | `slug` thực tế trong file | `labelVi` thực tế của clip video |
|---|---|---|
| `me_oi` | `ma_hong` | **Má hồng** (bị core-block nên chưa lộ khi auto-load) |
| `binh_tinh` | `bay_gio` | **Bây giờ** (đang phát trực tiếp qua `video_3d`!) |
| `bai_tap` | `may_tinh` | **Máy tính** (đang phát trực tiếp!) |
| `bong_hoa` | `xinh_xan` | **Xinh xắn** (đang phát trực tiếp!) |
| `con_ca` | `con_rua` | **Con rùa** (đang phát trực tiếp!) |
| `con_ngua` | `huou_cao_co` | **Hươu cao cổ** (đang phát trực tiếp!) |
| `cay_xanh` | `mua_thu` | **Mùa thu** (đang phát trực tiếp!) |
| `can_nuoc` | `nuoc_tuong` | **Nước tương** |
| `hen_gap_lai` | `doi_dien` | **Đối diện** (đang phát trực tiếp!) |
| `mat_trang` | `nam_ngoai` | **Năm ngoái** (đang phát trực tiếp!) |
| `nghi_ngoi` | `mat_ngu` | **Mất ngủ** (đang phát trực tiếp!) |
| `truong_hoc` | `ba_lo` | **Ba lô** (đang phát trực tiếp!) |
| `an` | `bun_mam` | **Bún mắm** (đang phát trực tiếp!) |
| `an_sang` | `banh_mi` | **Bánh mì** (đang phát trực tiếp!) |
| `hoc_tap` | `hoa_hoc` | **Hóa học** (đang phát trực tiếp!) |
| `sach_vo` | `ngu_van` | **Ngữ văn** (đang phát trực tiếp!) |
| `ten_gi` | `ai` | **Ai?** (đang phát trực tiếp!) |
| `o_dau` | `hoi` | **Hỏi** (đang phát trực tiếp!) |
| `di_dau` | `o_ngoai` | **Ở ngoài / Bên ngoài** (đang phát trực tiếp!) |
| `uong_thuoc` | `hieu_thuoc` | **Hiệu thuốc** (đang phát trực tiếp!) |
| `troi_nang` | `buoi_trua` | **Buổi trưa** (đang phát trực tiếp!) |

> **Cảnh báo cho Phase 2:** Khi lập chỉ mục tự động 379 signs từ `vsl_robot_motion_library.json` vào từ điển parser, **phải phân biệt rõ `slug` + `labelVi` thật của clip** thay vì tin mù vào 58 khóa alias ghi đè ở trên!

---

## 4. Phân tích chi tiết Top 15 câu tệ nhất (Worst Offenders — Runtime `parser`)

| Rank | ID | Category | Unintended `letter_*` / Total | % Unint | Sign tok | PN `letter_*` | NMM | Câu đầu vào & ghi chú lỗi chính |
|---:|---|---|---:|---:|---:|---:|---|---|
| 1 | **S07** | `daily_life_food` | 29 / 31 | 93.55% | 2 | 0 | `neutral` | *"Buổi sáng tôi thường ăn bánh mì và uống cà phê."* (`banh_mi` có trong lib nhưng bị đánh vần) |
| 2 | **S29** | `shopping_travel` | 22 / 25 | 88.00% | 3 | 0 | `neutral` | *"Tôi thường đi làm bằng xe máy, thỉnh thoảng đi xe đạp."* (`đi`, `làm`, `thường`, `thỉnh thoảng` bị đánh vần) |
| 3 | **S33** | `weather_emotions` | 20 / 22 | 90.91% | 2 | 0 | `neutral` | *"Sau cơn mưa to có cầu vồng rất đẹp trên bầu trời."* (`dep_dep_de`, `bau_troi` có trong lib!) |
| 4 | **S45** | `compound_multisentence` | 20 / 23 | 86.96% | 3 | 0 | `neutral` | *"Ngày mai tôi rảnh. Chúng ta hẹn gặp lại ở quán cà phê nhé!"* (multi-sentence không tách) |
| 5 | **S32** | `weather_emotions` | 19 / 21 | 90.48% | 2 | 0 | `neutral` | *"Mùa đông năm nay trời lạnh hơn năm ngoái nhiều."* (`nay` bị xóa; `nam_ngoai` có trong lib!) |
| 6 | **S43** | `compound_multisentence` | 19 / 24 | 79.17% | 5 | 0 | `neutral` | *"Tôi thích ăn phở, nhưng em tôi lại thích ăn bún bò."* (`bún bò` -> `b-u-n` + `con_bo`!) |
| 7 | **S12** | `family_relationships` | 18 / 20 | 90.00% | 2 | 0 | `neutral` | *"Cuối tuần này tôi về quê thăm ông bà nội."* |
| 8 | **S49** | `proper_nouns` | 18 / 30 | 60.00% | 1 | 11 | `neutral` | *"Cô Hương là giáo viên dạy ngôn ngữ ký hiệu ở Đà Nẵng."* (đánh vần cả `"Cô"`, `"dạy ngôn ngữ ký hiệu"`) |
| 9 | **S26** | `shopping_travel` | 15 / 16 | 93.75% | 1 | 0 | `question` | *"Một ly cà phê sữa đá giá bao nhiêu tiền?"* (`1_ly_ca_phe_gia_bao_nhieu_tien` có trong lib!) |
| 10 | **S08** | `daily_life_food` | 15 / 18 | 83.33% | 3 | 0 | `neutral` | *"Tôi khát nước quá, cho tôi một ly nước lọc."* (`quá`, `một ly nước lọc` bị đánh vần) |
| 11 | **S23** | `medical_emergency` | 15 / 19 | 78.95% | 4 | 0 | `neutral` | *"Bác sĩ dặn tôi uống thuốc đúng giờ và nghỉ ngơi nhiều."* |
| 12 | **S20** | `school_work` | 14 / 15 | 93.33% | 1 | 0 | `neutral` | *"Thầy cô giáo giảng bài rất dễ hiểu."* (`giảng bài`, `dễ hiểu` bị đánh vần hết) |
| 13 | **S03** | `greetings_politeness` | 14 / 16 | 87.50% | 2 | 0 | `neutral` | *"Xin lỗi bạn, tôi đến muộn một chút."* |
| 14 | **S17** | `school_work` | 13 / 16 | 81.25% | 3 | 0 | `neutral` | *"Ngày mai lớp học có kỳ thi môn toán và ngữ văn."* (`ngu_van` có trong lib!) |
| 15 | **S44** | `compound_multisentence` | 13 / 18 | 72.22% | 5 | 0 | `question` | *"Xin lỗi! Tôi là người khiếm thính, bạn có thể nói chậm lại không?"* (`không?` -> `khong_dong_y`) |

**Nhóm câu có 0 `letter_*` ngoài tên riêng (chỉ 9 / 50 câu = 18%):**
`S01`, `S02`, `S04`, `S06` (nhưng `ăn cơm` -> `doi_bung`), `S15`, `S34`, `S38` (nhưng `ăn cơm rồi chưa` -> `doi_bung khong_dong_y`), `S42` (nhưng `không` -> `khong_dong_y`, không đảo phủ định), `S48` (2 tên riêng `Lan`, `Đức` được đánh vần đúng 6 chữ cái).

---

## 5. Đề xuất mục tiêu đo kiểm cho Phase 2 (Chiều B)

Dùng lại chính `node scripts/bench/vsl_dir_b_eval.mjs` sau khi triển khai Phase 2 để đối chiếu trực tiếp với baseline Phase 0:
1. **Giảm mạnh unintended `letter_*`**: từ **71.47% (/all) / 75.42% (/non-PN)** và **82% số câu** xuống mục tiêu **< 10–15% token non-PN** (chỉ giữ fingerspelling cho tên riêng thật sự và từ OOV hiếm).
2. **Tăng độ phủ tĩnh & động của 379 motion-library signs**: tự động sinh/đồng bộ bảng từ điển từ `slug` + `labelVi` thực tế của `vsl_robot_motion_library.json` (xử lý tách biệt 58 khóa alias bị gán nhầm) và đồng bộ với `poseKeyResolver.js` để đạt **~100% reachability (379/379)** thay vì 78/379 (20.6%).
3. **Kích hoạt lại VSL Grammar Engine theo từng mệnh đề/câu (clause-aware)**:
   - Tách câu theo `. ? !` và mệnh đề theo `, nhưng / vì...nên / và` trước khi đảo ngữ pháp (Time-First, Topic-Comment, Question-Final, Negation-Shift) và gán `nmmTag` theo từng câu/mệnh đề.
   - Sửa ngay bug off-by-one `sentenceStartPositions` (`vietnameseToSignParser.js:270`) và bug xóa từ không dấu qua `fillerNorm` (`line 394`).
   - Tách token phủ định (`khong`, `chua`, `dung`) khỏi `khong_dong_y`, sửa `ăn cơm` ≠ `doi_bung`, `tên là` ≠ `ten_gi`, tránh `bún bò` -> `con_bo`.
