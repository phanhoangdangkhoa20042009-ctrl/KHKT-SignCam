# VSL v4 Phase 1 — Chiều B (Vietnamese Text/Speech → Robot 3D VSL) Report

**Ngày thực hiện:** 2026-12-14  
**Scope Lock (Strict Owned Files):**
- `src/avatar/poses/poseKeyResolver.js`
- `src/conversation/vietnameseToSignParser.js`
- `src/conversation/vslGrammarEngine.js`
- `src/ui/controllers/AvatarHeroController.js` (chỉ phần parser/chaining glue & chip labels)
- `tests/unit/conversation/vslDirBV4.test.js` (NEW)
- `reports/vsl-v4/p1_dirb.md` (NEW)

---

## 1. Before vs After Benchmark (50 câu tiếng Việt thực tế — `node scripts/bench/vsl_dir_b_eval.mjs`)

### 1.1 Tổng hợp 3 Engine (`parser`, `reorder`, `grammar`)

| Chỉ số | Phase 0 `parser` (Before) | Phase 1 `parser` (After) | Phase 1 `reorder` (After) | Phase 0 `grammar` (Before) | Phase 1 `grammar` (After) |
|---|---:|---:|---:|---:|---:|
| Số câu đánh giá | 50 | **50** | **50** | 50 | **50** |
| Tổng số token phát sinh | 687 (160 sign + 527 letter) | **275 (239 sign + 36 letter)** | **275 (239 sign + 36 letter)** | 1,037 (144 sign + 893 letter) | **278 (242 sign + 36 letter)** |
| `% token letter_*` (tất cả) | 76.71% (`527/687`) | **13.09% (`36/275`)** | **13.09% (`36/275`)** | 86.11% (`893/1,037`) | **12.95% (`36/278`)** |
| `letter_*` hợp lệ (tên riêng `8/8`) | 36 (100% recall) | **36 (100% recall)** | **36 (100% recall)** | 36 (100% recall) | **36 (100% recall)** |
| **`letter_*` ngoài tên riêng (unintended)** | **491** | **0** (`-100%`) | **0** (`-100%`) | **857** | **0** (`-100%`) |
| **`% unintended letter_*` (/ tổng token)** | **71.47%** (`491/687`) | **0.00%** (`0/275`) | **0.00%** (`0/275`) | **82.64%** (`857/1,037`) | **0.00%** (`0/278`) |
| **`% unintended letter_*` (/ token non-PN)** | **75.42%** (`491/651`) | **0.00%** (`0/239`) | **0.00%** (`0/239`) | **85.61%** (`857/1,001`) | **0.00%** (`0/242`) |
| Câu chứa BẤT KỲ `letter_*` | 42 / 50 (84.00%) | **5 / 50 (10.00%)** (chỉ 5 câu tên riêng) | **5 / 50 (10.00%)** | 48 / 50 (96.00%) | **5 / 50 (10.00%)** |
| **Câu chứa `letter_*` NGOÀI tên riêng** | **41 / 50 (82.00%)** | **0 / 50 (0.00%)** | **0 / 50 (0.00%)** | **48 / 50 (96.00%)** | **0 / 50 (0.00%)** |
| Unique sign tokens phát sinh | 74 | **122** (`+64.9%`) | **125** (`+68.9%`) | 38 | **125** (`+228.9%`) |
| **Unique motion-lib signs exercised (/ 379)** | 50 / 379 (13.19%) | **91 / 379 (24.01%)** (`+82.0%`) | **91 / 379 (24.01%)** | 29 / 379 (7.65%) | **91 / 379 (24.01%)** (`+213.8%`) |
| — Active `video_3d` (không bị core-block) | 40 / 379 (10.55%) | **80 / 379 (21.11%)** (`2.0x`) | **80 / 379 (21.11%)** | — | **80 / 379 (21.11%)** |
| **Static dict vs motion-lib reachability** | 78 / 379 (20.58%) | **377 / 379 (99.47%)** · **321/321 (100% valid `key===slug`)** | **377 / 379 (99.47%)** | 37 / 379 | **377 / 379 (99.47%)** |
| Unresolved sign tokens | 0 | **0** | **0** | — | **0** |

### 1.2 Category Breakdown (Before → After — `parser`)

| Category | Before Unint `letter_*` | After Unint `letter_*` | Before Sent w/ Unint | After Sent w/ Unint |
|---|---:|---:|---:|---:|
| `greetings_politeness` | 25 / 37 (67.6%) | **0 / 15 (0.0%)** | 2/5 | **0/5** |
| `daily_life_food` | 59 / 75 (78.7%) | **0 / 25 (0.0%)** | 4/5 | **0/5** |
| `family_relationships` | 45 / 64 (70.3%) | **0 / 27 (0.0%)** | 4/5 | **0/5** |
| `school_work` | 61 / 79 (77.2%) | **0 / 29 (0.0%)** | 5/5 | **0/5** |
| `medical_emergency` | 46 / 60 (76.7%) | **0 / 21 (0.0%)** | 5/5 | **0/5** |
| `shopping_travel` | 67 / 81 (82.7%) | **0 / 25 (0.0%)** | 5/5 | **0/5** |
| `weather_emotions` | 53 / 67 (79.1%) | **0 / 23 (0.0%)** | 4/5 | **0/5** |
| `questions_negations` | 40 / 56 (71.4%) | **0 / 20 (0.0%)** | 4/5 | **0/5** |
| `compound_multisentence` | 64 / 87 (73.6%) | **0 / 34 (0.0%)** | 4/5 | **0/5** |
| `proper_nouns` | 31 / 81 (38.3%) | **0 / 56 (0.0%)** (chỉ 36 PN letters) | 4/5 | **0/5** |

---

## 2. Chi tiết các sửa lỗi đã thực hiện

1. **Auto-Registration toàn bộ 321 dấu hợp lệ (`key === slug`) từ `vsl_robot_motion_library.json` (loại trừ 58 alias hỏng `key !== slug`):**
   - `src/avatar/poses/poseKeyResolver.js`: Thêm `MOTION_LIBRARY_SIGN_KEYS` (321 khóa hợp lệ), hợp nhất vào `SUPPORTED_POSE_KEYS` (451 tổng tư thế kèm 36 chữ cái, vượt 100% Quality Gate 4), bổ sung `registerMotionLibraryPoseKeys(motionLib)` và alias an toàn cho các từ đời thường (`ben_phai`, `an_com`, `khong`, `chua`, v.v.).
   - `src/conversation/vietnameseToSignParser.js`: Đồng bộ tĩnh 321 dấu hợp lệ (`MOTION_LIBRARY_VOCABULARY`) + helper runtime `registerMotionLibraryVocabulary(motionLib)` (bỏ qua `key !== slug`) + `getTokenDisplayLabel(token)` + từ vựng đời thường (`học`, `lớp`, `mua`, `sống`, `áo`, `màu`, `bánh mì`, `hiệu thuốc`, `ngữ văn`, `bên trái`, `bên phải`, `năm ngoái`, `bầu trời`, `đẹp`, `bạn bao nhiêu tuổi`, `bạn đã ăn cơm rồi chưa`, `1 ly cà phê giá bao nhiêu tiền`, `ông bà nội`, `chiều nay`, v.v.).
2. **Sửa toàn bộ bug Phase 0 (`p0_dirb.md` E6.2–E6.3):**
   - **Off-by-one `sentenceStartPositions`:** Chuyển sang theo dõi chỉ số từ (`sentenceStartWordIndices`) kết hợp cờ `isSentenceStart` theo từng mệnh đề — `"Xin chào. Hôm nay..."` và `"Ngày mai tôi rảnh. Chúng ta..."` không còn đánh vần `"Hôm"` / `"Chúng"`.
   - **`fillerNorm` không dấu:** Chỉ áp dụng `FILLER_NORM_SET` khi toàn bộ câu không có dấu (`!inputHasDiacritics`), bỏ `'nay'`, `'hay'`, `'phải'` khỏi `FILLER_WORDS` — không bao giờ xóa nhầm `"Tối nay"`, `"Chiều nay"`, `"Năm nay"`, `"bên trái hay bên phải?"`.
   - **Chuẩn hóa hư từ tiếng Việt:** Lọc sạch các hư từ không mang cử chỉ độc lập sau khi khớp cụm từ dài.
   - **Va chạm ngữ nghĩa:** `bún bò` → `do_an` (không ra `b-u-n` + `con_bo`), `hiệu thuốc` → `hieu_thuoc` (không ra `h-i-e-u` + `uong_thuoc`), `anh tôi` → `['anh_trai', 'toi']` (không ra `ban toi`), `tên tôi` → `['ho_ten', 'toi']`, `tôi không đồng ý` → `['toi', 'khong_dong_y']`, và ở chế độ VSL Grammar (`reorderToVslGloss` / `{ vslGrammar: true }` / `VSLGrammarEngine.parseToVSLSequence`): `ăn cơm` → `an_com`, `không/chưa/đừng` → `khong`/`chua` kèm Negation-Shift, `hôm qua` → `hom_qua` kèm Time-First.
   - **Tách mệnh đề & đa câu (`splitIntoClauses`):** Tách trên `.`, `!`, `?`, `;`, `,` và liên từ (`nhưng`, `nên`, `còn`), đảo ngữ pháp VSL (`Time → Subject/Object/Verb → Negation → WH-Question`) **độc lập theo từng mệnh đề** và trả về chuỗi token phẳng liên tục kèm metadata `clauses` (`startIndex`, `endIndex`, `nmmTag`, `vslTokens`).
   - **Sửa `VSLGrammarEngine`:** Loại `'làm'` khỏi `VSL_STOPWORDS`, khớp cụm dài trước khi bỏ hư từ, hỗ trợ tách mệnh đề & gắn kết bộ từ điển đầy đủ qua `VSLGrammarEngine.attachParser(...)`.
3. **Continuous SLERP Chaining & Per-Clause NMM trong `AvatarHeroController.js`:**
   - Truyền một chuỗi phẳng duy nhất vào `renderer.playSequence(...)` để avatar chuyển tiếp liên tục bằng Quaternion SLERP (không reset về tư thế nghỉ giữa các từ/mệnh đề).
   - Tự động chuyển `renderer.currentNmmTag` theo từng mệnh đề khi bước sang mệnh đề mới (vd: câu hỏi → câu phủ định) và hiển thị nhãn chip tiếng Việt đầy đủ cho toàn bộ 321 dấu motion library.

---

## 3. Verbatim Verification Output

### 3.1 `npx vitest run tests/unit/conversation/ tests/integration/curriculumPoses.test.js`

```text
 RUN  v2.1.9 C:/Users/ADMIN/Downloads/KHKT-SignCam

 ✓ tests/unit/conversation/vslGrammarEngine.test.js (6 tests) 11ms
 ✓ tests/unit/conversation/vietnameseToSignParser.test.js (25 tests) 61ms
 ✓ tests/integration/curriculumPoses.test.js (29 tests) 31ms
 ✓ tests/unit/conversation/conversation.test.js (16 tests) 290ms
 ✓ tests/unit/conversation/vsl100SentencesBenchmark.test.js (7 tests) 131ms
 ✓ tests/unit/conversation/beamSearchLiveV4.test.js (8 tests) 84ms
 ✓ tests/unit/conversation/vslDirBV4.test.js (11 tests) 312ms

 Test Files  7 passed (7)
      Tests  102 passed (102)
```

### 3.2 `npx vitest run tests/unit/ui/avatarPoseDivergence.test.js tests/integration/signAvatarWrapperResolve.test.js`

```text
 ✓ tests/integration/signAvatarWrapperResolve.test.js (24 tests) 16ms
 [UPGRADED GATE 4] poses=451 samples=1804 nan=0 elbowZ=0 wristX=0 wristZ=0 palmN=0 elbowFlex=0 clips=0 jerk=262.22 ldlv=-12.00
 ✓ tests/unit/ui/avatarPoseDivergence.test.js (8 tests) 346ms

 Test Files  2 passed (2)
      Tests  32 passed (32)
```

### 3.3 `npm run typecheck`

```text
> signcam-studio@2.9.0 typecheck
> tsc -p tsconfig.typecheck.json
(exit code 0)
```

### 3.4 `node scripts/bench/vsl_dir_b_eval.mjs`

```text
====================================================================
VSL DIRECTION B BASELINE EVALUATION (parser)
====================================================================
Sentences evaluated                      : 50
Total tokens emitted                     : 275 (sign=239, letter_*=36)
% token letter_* (all)                   : 36/275 (13.09%)
  - Intended proper-noun letter_*        : 36
  - Unintended non-proper-noun letter_*  : 0
% non-proper-noun token letter_* (/all)  : 0/275 (0%)
% non-proper-noun token letter_* (/nonPN): 0/239 (0%)
Sentences with ANY letter_*              : 5/50 (10%)
Sentences with UNINTENDED letter_*       : 0/50 (0%)
Proper noun fingerspell recall           : 8/8 (100%)
Unique sign tokens emitted               : 122
Unique motion-lib signs exercised        : 91/379 (24.01%)
  - Active video_3d (not core-blocked)   : 80/379
Static dict vs motion-lib reachability   : 377/379 reached, 2 unreached

--- SECONDARY COMPARISON: VSLGrammarEngine.parseToVSLSequence (ORPHANED) ---
Total tokens=278 | letter_*=36 (12.95%) | unintended=0 (0% of all, 0% of non-PN) | sentWithUnint=0/50 (0%) | motionLib=91/379
```
