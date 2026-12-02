# E5 - Verify sua loi sau audit (2026-11-11)

- SettingsController.js:129 getAllSamples() -> getSamples(), :142-143 .clear() -> .clearAll() ca pov va obs store.
- Header CSV cuoi test E5 da sua thanh 6 cot route,button,visible,outcome,changed,after.
- Vitest: 65 files, 503/503 PASS (28.12s).
- Build: 149 modules PASS (11.91s).
- getAllSamples trong src: 0 hit. Chi con backup_2026-11-11_act va android build cu, khong tinh vao src.
- Buoc tiep: phan loai 25 nut VISIBLE+SILENT bang chi so rieng tung nut, khong dung toast/modal chung.
