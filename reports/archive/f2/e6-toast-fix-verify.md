# E6 - Verify sua toast camera (2026-11-11)

## Sua
- src/main.js:58 import modeForPath; :308-312 gate toast theo MODE_CONFIGS[initialMode].cameraFacing !== 'none'. Chi POV_SPEAK, POV_AVATAR, OBSERVER, LEARN, BLIND moi hien toast loi camera. HEARING, SPEECH_TUTOR, SETTINGS cameraFacing='none' thi khong hien.
- src/styles/index.css:933 border-radius var(--radius-pill)=9999px -> 20px.
- src/ui/themes/responsive.css:111-113 mobile width/max-width calc(100vw - 24px), border-radius 18px.

## Test toast - RED truoc sua, GREEN sau sua
- tests/e2e/e6-toast-360.spec.ts, 3 passed (15.5s).
- RED: tro-thinh/cai-dat van chua 'Khong truy cap duoc camera', dich-pov height 183.78px.
- GREEN: tro-thinh/cai-dat toast text = 'Da chuyen sang giao dien Skeuomorphic Doodle Studio', visible=0; dich-pov box width 336, height 87.78px (<=120), height/width 0.26 (<0.5).

## Hoi quy sau sua
- Vitest: 65 files, 503/503 PASS (29.09s).
- Build: 149 modules PASS (12.66s).

## Buoc tiep
- Chay lai tests/e2e/e6-visual-audit.spec.ts chup lai 32 anh, soi rieng 3 anh 360 tro-thinh/cai-dat/dich-pov bang mat, roi bao cao Phase 2 va chuyen Phase 3.
