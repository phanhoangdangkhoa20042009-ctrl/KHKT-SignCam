# Implementation Plan: Đóng gói Source + Dataset hệ thống dịch Ngôn ngữ Ký hiệu để đẩy GitHub

> Lập 2026-12-02 · Repo `KHKT-SignCam` (origin/main = 6de701b, **PRIVATE**) · pack size hiện tại **245 MB**

## [Overview]
Chuẩn bị **3 gói phát hành** (source code + dataset + model) của hệ thống dịch Ngôn ngữ Ký hiệu VSL để đưa lên GitHub theo dạng có kiểm soát: tự đóng gói bằng script (tái lập được), có MANIFEST sha256, tài liệu mô tả dataset + license, và kiểm chứng giải nén chạy thật trước khi phát hành.

**Vì sao cần:** repo hiện đang chứa lẫn lộn source + artifact (298 MB `data/processed`, checkpoint, log training, PDF giáo trình 223 MB có bản quyền) → không phát hành được, và repo phình 245 MB.

## [Types]
Không thêm type mới. Schema MANIFEST gói phát hành (`scripts/release-manifest.schema.json`):
```jsonc
{ "release": { "version": "2.9.0", "builtAt": "ISO-8601", "gitCommit": "sha" },
  "packages": [ { "file": "signcam-source-v2.9.0.zip", "bytes": 0, "sha256": "",
                  "components": ["src","public/models","android","firmware","scripts","tests","docs"],
                  "fileCount": 0 } ] }
```

## [Files]
### Tạo mới
| File | Mục đích |
|---|---|
| `scripts/package-release.mjs` | Script đóng gói: chọn file theo component → archive + sha256 + MANIFEST. In báo cáo dung lượng, **từ chối** file >100MB |
| `scripts/verify-release-packages.mjs` | Giải nén từng gói vào `%TEMP%` → `npm ci`/`npm run build` → `npx vitest run` → load dataset → PASS/FAIL |
| `docs/RELEASE-v2.9.0.md` | Tài liệu phát hành: nội dung gói, cách chạy, **schema dataset, nguồn, license, trích dẫn**, giới hạn |
| `release/` (gitignored) | Output: 3 gói `.zip` + `MANIFEST-v2.9.0.json` + `SHA256SUMS.txt` |
| `scripts/release-components.json` | Khai báo component → danh sách path + pattern loại trừ (nguồn sự thật cho script) |

### Sửa
| File | Mục đích |
|---|---|
| `.gitignore` | Thêm `release/` |

### Không đưa vào gói
`data/processed/checkpoints/`, `data/processed/real_vsl_*.npz`, PDF giáo trình, log training.

## [Functions]
1. `collectFiles(component)` – `scripts/package-release.mjs` – duyệt path theo component, áp exclude, bỏ file >100MB và **cảnh báo danh sách bị loại**.
2. `buildArchive(files, outFile)` – nén deterministic (mtime cố định) để hash ổn định.
3. `sha256(file)` – hash từng file + ghi `SHA256SUMS.txt`.
4. `writeManifest(packages)` – sinh `MANIFEST-v2.9.0.json` (mở rộng format `MANIFEST.json` sẵn có).
5. `verifyPackage(zip)` – `scripts/verify-release-packages.mjs` – giải nén → build → test → kiểm tra dataset nạp được.


## [Classes]
Không thêm class mới (script dạng hàm thuần).

## [Dependencies]
Không thêm package mới. Dùng `node:zlib` + `node:crypto` (có sẵn) để tạo `.tar.gz`; **nếu cần `.zip` thật** dùng `PowerShell Compress-Archive` (có sẵn Windows) — tránh thêm `archiver`/`adm-zip`.
CI: dùng `gh release create` (đã cài, đã auth scope `repo`).

## [Testing]
1. **Script**: `node scripts/package-release.mjs --dry-run` → in danh sách file + tổng dung lượng từng gói (không nén) → rà soát trước khi nén.
2. **Verify gói**: `node scripts/verify-release-packages.mjs` → mỗi gói: giải nén OK, `npm run build` OK, `npx vitest run` 618/618, dataset JSON parse OK.
3. **MANIFEST**: đối chiếu sha256 bằng `Get-FileHash` cho 2 file ngẫu nhiên.
4. **Sau phát hành**: `gh release view v2.9.0 --json assets` + tải thử 1 asset (Range request) → HTTP 200.

## [Implementation Order]
1. `scripts/release-components.json` — khai báo 3 component:
   - **source**: `src/`, `public/models/`, `android/` (trừ `build/`, `assets/public/`), `firmware/` (trừ `backups/`), `scripts/`, `tests/`, `docs/`, `package.json`, `package-lock.json`, `vite.config.js`, `playwright*.config.ts`, `tsconfig*.json`, `index.html`, `app.html`, `spa.html`, `capacitor.config.json`, `AGENTS.md`, `GEMINI.md`
   - **dataset**: `data/processed/` (trừ `checkpoints/`, `lightning_logs/`, `*.npz`), `data/raw/` (trừ file log), `data/external/`, `src/data/defaultDataset.js`, `models/model_registry.json`
   - **models**: `public/models/`, `models/`
2. `scripts/package-release.mjs` (+ `--dry-run`) → chạy dry-run, rà soát danh sách.
3. Sinh 3 gói + MANIFEST + SHA256SUMS.
4. `scripts/verify-release-packages.mjs` → verify từng gói (build + test + dataset).
5. `docs/RELEASE-v2.9.0.md` → viết tài liệu (kèm license/dataset schema).
6. **Quyết định phát hành** (xem [Quyết định cần chốt]):
   - (A) `gh release create v2.9.0 release/*` trong repo **private** hiện tại → tải được khi đã đăng nhập GitHub (giống APK).
   - (B) Tạo repo **public** mirror `KHKT-SignCam-Public` chỉ chứa source + dataset đã lọc → tải ẩn danh cho ban giám khảo.
   - (C) Bật **Git LFS** + `git rm --cached` các file >10MB để repo không phình.
7. Commit script + docs + `.gitignore` → push.
8. Cập nhật `PROJECT_MEMORY.md` / `ANCHOR.md` (R8) với số liệu gói + link release.

## [Rủi ro & giảm thiểu]
| Rủi ro | Mức | Giảm thiểu |
|---|---|---|
| Dataset có bản quyền (VOYA_VSL, giáo trình scan) | Cao | **Không** đưa PDF giáo trình vào gói; ghi rõ nguồn + license + trích dẫn; chỉ đưa dữ liệu đã xử lý |
| Repo phình 245 MB do blob lớn đã commit | Trung bình | C3: LFS + untrack file >10MB |
| `gh release` asset trả 404 cho người ẩn danh | Cao | Repo private → dùng (B) nếu cần tải ẩn danh |
| Gói source thiếu file → build fail | Trung bình | Verify tự động: giải nén → build → test → fail thì không phát hành |
| Hash không ổn định giữa 2 lần build | Thấp | Archive deterministic (mtime cố định) |

## [Kết quả mong đợi]
- `release/signcam-source-v2.9.0.zip` (~60-80 MB) — build + test được ngay sau giải nén
- `release/signcam-dataset-v2.9.0.zip` (~70 MB) — có schema + license trong `docs/RELEASE-v2.9.0.md`
- `release/signcam-models-v2.9.0.zip` (~60 MB) — model chạy offline
- `release/MANIFEST-v2.9.0.json` + `SHA256SUMS.txt` — truy vết từng file
- 1 GitHub Release `v2.9.0` (hoặc repo public mirror) + link trong tài liệu dự án

## [Quyết định cần chốt]
1. **Phát hành ở đâu?** (A) release trong repo private hiện tại · (B) tạo repo public mirror mới · (C) cả hai
2. **Git LFS + untrack file >10MB?** (khuyến nghị Có — repo 245 MB → ~60 MB)
3. **Dataset nào được phép publish?** (khuyến nghị: `processed` + `raw` đã lọc; **không** PDF giáo trình, **không** checkpoint, **không** log training)
4. **Có đưa APK vào gói?** (APK đã có release riêng `apk-v2.9.0`)
