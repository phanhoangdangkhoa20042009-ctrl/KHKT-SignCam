# VSL v5 Phase 2 — YouTube & Local Video Inventory Audit

Generated: 2026-12-15 | Machine-readable JSON: `reports/vsl_v5_yt_inventory.json`

## 1. Executive Summary
- **vsl_youtube_sources.json**: **168** unique YouTube VSL videos (`word`: 50, `phrase`: 47, `sentence`: 71; 30 channels; 66 `signer_id`s).
  - **Already downloaded (`data/raw/youtube_vsl_v4/*.mp4`)**: **11** (3 phrase, 8 sentence; 5 already extracted to `data/interim/youtube_vsl_v4/yt_*.npz`).
  - **Already local via 33-Video Corpus (`local_33_videos_manifest.json` + `data/interim/vid33_3d/`)**: **33** (24 word, 7 phrase, 2 sentence; all 33 exist on disk at `C:\Users\ADMIN\Desktop\vid hướng dẫn\` AND have `.npz` caches).
  - **Truly missing raw video locally**: **124** (26 word, 37 phrase, 61 sentence) — includes `1` `PARTIAL_OVER_LIMIT` (`9trjbdhheIo`), `1` `TIMEOUT` (`sShwhZiIsNU`), `122` never attempted.
- **curated_lesson_videos.json**: **87** total = **44** VSL videos (all 44 in `vsl_youtube_sources.json`: 33 in `local_33`, **11 missing**) + **43** speech/phoneme videos (OLM/VTV7, excluded from VSL).
- **src/data/curriculum/vslCurriculumMaster.js**: **26** distinct `youtubeId`s (all 26 in `vsl_youtube_sources.json`: 15 in `local_33`, **11 missing**). `vslCorpusLessons.js` has all 33 corpus IDs (all in `local_33`).
- **data/raw/online_vsl/**: **78** `.mp4` files across **26** class folders/files (24 folders x 3 QIPEDC views `B/N/T`, `banh_mi` x 2 `N/T`, `thuong_yeu` x 6 `W03373+W03450`, root `xin_loi.mp4`).

## 2. Class Signer Coverage (`>=2` distinct signers vs `1` signer)
- **Benchmark classes (`data/processed/online_vsl_metadata.json`)**: **36 / 36** classes have **>=2 distinct signers** (`0` have 1 signer), using QIPEDC `B/N/T` + `local_signer_01..10`.
- **Gallery-only classes (`data/processed/online_vsl_gallery_metadata.json`)**: **281 / 281** classes have **1 signer** only (`0` have >=2 signers; 363 samples total, `dtw_retrieval_gallery_only`).
- **YouTube manifest (`vsl_youtube_sources.json`)**: 10/30 channels have >=2 distinct `signer_id`s (118/168 videos; 66 distinct `signer_id`s total). Multi-sign videos require segmentation/gloss annotation to populate >=2 signers per target class.

## 3. Already Downloaded in `data/raw/youtube_vsl_v4/` (11)
| youtube_id | type | channel | signer_id | npz_extracted |
|---|---|---|---|---|
| `0CIhypHnksg` | phrase | AnhDai Vu | `anhdaivu_signer_01` | True |
| `39HZLwEB2nA` | sentence | PARD Vietnam | `pard_signer_01` | True |
| `7USRCVHeUsU` | sentence | Ban vận động Hội người Điếc Việt Nam | `bvdhndvn_signer_01` | False |
| `7YzrKFAQ9N4` | phrase | Trung tâm Nhân Hòa | `nhanhoa_signer_01` | False |
| `Gc8rLkVjX6Q` | phrase | Trung tâm đào tạo Ngôn ngữ ký hiệu Hà Nội | `hsl_signer_02` | True |
| `LDS9emDoJRU` | sentence | Sign Language For You | `slfy_signer_01` | False |
| `NBOorsNfoCg` | sentence | SCDeaf - Công ty phiên dịch Ngôn ngữ ký hiệu | `scdeaf_multi_01` | False |
| `NP9j2Ztb_nU` | sentence | Intergenerational Deaf Education Outreach Vietnam | `ideo_signer_01` | True |
| `_RDDRMmyRDQ` | sentence | CDS | `cds_signer_01` | False |
| `_hKmeGqGc34` | sentence | CED - Người khiếm thính kể chuyện | `ced_signer_01` | False |
| `w7dnttju2IE` | sentence | NGUYỄN NGỌC | `ngokimoanh_signer_01` | True |

## 4. P1 Curriculum Missing Videos (11 — MUST NOT be skipped by harvester's `'Existing repo'` filter!)
| youtube_id | type | channel | signer_id | title |
|---|---|---|---|---|
| `1BO1nX8dyWU` | word | CDS | `cds_signer_01` | #37 Chủ đề "Các loại bệnh" (Phần 1) - 1O Ký Hiệu Mỗi Ngày [10 DISEASES SIGNS PART 1] |
| `G_U4svXvlVg` | phrase | CDS | `cds_signer_01` | #44 Chủ đề "SINH HOẠT HÀNG NGÀY" -1O Ký Hiệu Mỗi Ngày [10 ACTIVITIES OF DAILY LIVING SIGNS] |
| `RBnMJKW9PnQ` | phrase | UNDP in Viet Nam | `undp_multi_signer` | Giao tiếp bằng Ngôn ngữ ký hiệu - communicate in sign language |
| `YSPRe4TeTxw` | phrase | Trung tâm đào tạo Ngôn ngữ ký hiệu Hà Nội | `hsl_signer_01` | [5 KÝ HIỆU MỖI TUẦN] Giới thiệu bản thân bằng Ngôn ngữ ký hiêu |
| `do_62EgejTQ` | phrase | CDS | `cds_signer_01` | #13 Chủ Đề "Các Hoạt Động Thường Ngày" (Phần 1) - 1O Ký Hiệu Mỗi Ngày |
| `eTnH5yPzdc4` | phrase | Mẹ Hồng Nghĩa học NNKH | `hongnghia_signer_01` | 2- Học 5 ngôn ngữ kí hiệu mỗi ngày: Xin lỗi, cám ơn, biết ơn,yêu thương, hạnh phúc |
| `ggQY-g4aQp8` | word | Trung tâm đào tạo Ngôn ngữ ký hiệu Hà Nội | `hsl_hanoi_signer` | Bảng chữ cái Ngôn ngữ ký hiệu |
| `hLEQuuht_wI` | phrase | Trung tâm đào tạo Ngôn ngữ ký hiệu Hà Nội | `hsl_signer_01` | [5 KÝ HIỆU MỖI TUẦN] Giới thiệu bản thân bằng Ngôn ngữ ký hiệu (P2) |
| `m8KYh78rpqc` | word | CDS | `cds_signer_01` | 10 Ký hiệu Cảm Xúc Cơ Bản - Sign Language Emotions |
| `obBaOwK1JT0` | phrase | CDS | `cds_signer_01` | TOP 20 Ký Hiệu Phải Biết - Top 20 Signs To Learn |
| `sM-1XNtmYa0` | phrase | CDS | `cds_danang_signer` | Các tính từ chỉ cảm xúc bằng Ngôn Ngữ Ký Hiệu |

## 5. Deduplicated Download Plan for `@yt-harvest` (124 unique missing IDs, 4 Shards)
- Skip the 11 already in `data/raw/youtube_vsl_v4/` and the 33 already in `local_33_videos_manifest.json` (`curated_lesson_videos.vslCorpusVideos`).
- **Harvester bug to note (`youtube_vsl_harvester.py:73`)**: `select_candidate_sources()` excludes `'Existing repo' in license_note` and does not map `local_33` corpus IDs, so pass explicit `--target-ids` / shard lists from `reports/vsl_v5_yt_inventory.json -> download_plan.shards`.
- **Priority order**: `P1_CURRICULUM` (11 missing `vslCoreLessons`/`vslThemes` videos) -> `P2_PHRASE_SENTENCE` (87 round-robin across channels) -> `P3_WORD` (26 round-robin across channels).
- **`yt-harvest-1`**: 31 videos {'P1_CURRICULUM': 3, 'P2_PHRASE_SENTENCE': 23, 'P3_WORD': 5} -> IDs: `G_U4svXvlVg, eTnH5yPzdc4, 1BO1nX8dyWU, 8xDJqr4VjsU, kzZ8Os7rszo, JrMCHOAGthw, sShwhZiIsNU, QJKLNwhg6xE, FUc2criLmzw, oJCwQz-ESBY, 0mfbK1kbzlM, ZzqcJ-yMnKc, uGrixObq6_E, Ghm853w2jYA, iIy-aCyu7bE, AH3w_dEHlrI, bqIm86OobsM, pt3TZdw16fM, Jaj0XF_4i60, uSJBayjqsBA, _E-_PEpLJ0U, ZYPQ9SKp7Ws, N5VyaFTtXSs, un6RdPMXfBo, WQPVMaNlnu4, sc9WXvzA_qs, 527i4ygiBiM, W5QhiFVtX4A, N49q-vvPr7I, phg6zYTe1aA, WVNOP7GNh_Q`
- **`yt-harvest-2`**: 31 videos {'P1_CURRICULUM': 3, 'P2_PHRASE_SENTENCE': 22, 'P3_WORD': 6} -> IDs: `RBnMJKW9PnQ, hLEQuuht_wI, ggQY-g4aQp8, 9aPZWZ6GJbo, 0sOxYP2-KFo, Tx5qf6GO48g, F2UWljsNQNA, 9trjbdhheIo, gmXPl6YmrnU, 7znPYVlW3No, 4avGnxaLmb0, VmyTyS7Z18g, 911GVU5o3HA, snqnvEH9v50, fMZF8Ta9D7k, -r7_qQ8hmYA, dNvgFch-dPc, UDWBNAY0lsQ, JeM93XCL9io, KwsFgqWuY-k, L8_e-ha4380, LIFs3Gl4rIQ, l8jTWgbukqU, 1xTltPlus10, YFGNdIY7PPA, EiMXKttQTlg, QNvNDilWzBE, LqPdWS7fXb0, YqNdmA1VXSM, QZUSj2eIqIA, ry4RcOfm0UA`
- **`yt-harvest-3`**: 31 videos {'P1_CURRICULUM': 3, 'P2_PHRASE_SENTENCE': 22, 'P3_WORD': 6} -> IDs: `YSPRe4TeTxw, obBaOwK1JT0, m8KYh78rpqc, pkASSG_Zhno, UnpUPmjNO6M, X_fUzuXcpIY, X5j-rB4r-os, NQ_ooFISIxY, wRxQznM7vpg, s8s44xLyTT8, RwVsLOM6Ag8, kirX5uzMof8, 9Le-Jjgcrao, K9DQNrieeeg, fa7pjhwBjvg, nqDrL_o_ths, GUmWmTZ_-jI, chMMYhp39Ds, wLYFoKK-w0U, X9KxoW6jvT0, YYKrfjaGUh4, gk4EbgfixSA, CSsRenK7Oss, TpzKKhP17_c, fY8A5TLFPlE, IJ8SHtzJags, ViA_98MeIjw, RRt7XFLGuW8, e-ga_FlyxV4, _aROuprQPks, tLDUB5oTCfU`
- **`yt-harvest-4`**: 31 videos {'P1_CURRICULUM': 2, 'P2_PHRASE_SENTENCE': 23, 'P3_WORD': 6} -> IDs: `do_62EgejTQ, sM-1XNtmYa0, 6cF6hKYpmRw, -dPVA7RXyxc, Q_Wp-Ea35lM, 4zdNkumZG8Q, lqIrNd5J354, iJ6_YjPaa00, AmHHjzifjFo, BgJZ9xsGKYU, 20NuLJf9R4Y, d-O8HccdwDo, LZ5SBdIcuB8, 4FLb1MKhn4U, bJMt-gF1HVs, GyT0qomFDbU, HouuQG0pqn0, D3LvsSUGF3Y, R42GsLGGwF8, HKsJRe56eHQ, sCgHyrY8wbg, -b9f7WofvFw, T3lX7kR8VVM, U5rCoMTivdo, ifPxbKJHSTQ, tJU9GfghVA0, F4W11wGeKyU, iUecp-T5ho0, q0nGEGsryy4, exjdSlBv5hE, vg9viWAQmZw`
