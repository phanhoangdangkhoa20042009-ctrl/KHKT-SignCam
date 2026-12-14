# Phase 2 - GATE A E1 robot + D hearing (2026-11-11)

## D - Hearing DSP: NGHE TRUC TIEP CO NOI RA DESTINATION
- src/audio/dsp.js:106-112: Source -> Highpass 220Hz -> Lowpass 3600Hz -> Clarity 2800Hz +5dB -> Compressor -> Gain 2.2 -> Analyser -> audioCtx.destination.
- src/main.js:112 new HearingDspEngine(); src/main.js:645 if useHearingDsp dsp.start() else dsp.stop().
- Thieu that: setSinkId 0 hit, khong chon duoc output Bluetooth cu the, chi dung output mac dinh he thong. Khong co HearingModeController rieng.
- Ket qua do tren tai nghe that: CHUA CO, cho do Assisted.

## E1 - Robot avatar: CHUA THAY TAM DEN O 1-120
- threeAvatarRenderer.js:111-156 vat lieu deu sang: ceramicWhite 0xf8fafc, titanium, chrome, LED cyan, visor, face. Khong co material den o doan dau.
- Camera 38 do, (0,0.28,2.70), ambient 1.25 + key 2.3 + fill 1.5 + rim 2.8, alpha true, ACES 1.15.
- Nghi van: torso/mesh dong 120+, thu tu render, hoac wrapper SignAvatarRenderer fallback 2D Canvas. Log cu removeEventListener is not a function o :73 khong khop file hien tai (:73 la WebGLRenderer).
- Nghi pham chinh da lo: threeAvatarRenderer.js:120-124 titaniumMat 0x1e293b (xam den, metalness 0.82) dung cho chestMesh Cylinder(0.32,0.24,0.58) o :169-172. Hai tam nguc trang chi la Box 0.16x0.22x0.07 tai z=0.155 (:175-184), che rat it so voi tru nguc. 0x000000 co 0 hit trong src - khong phai thieu texture, avatar la geometry + material thu tuc.
- removeEventListener: khong con cho nao goi truc tiep tren canvas avatar trong src; ResourceRegistry.js:39 da co guard typeof. Log cu :73 khong con khop file hien tai.
- D da chot them: main.js:1051-1054 hearingGainSlider -> dsp.setGain(val) that, dsp.js:121-124 clamp 0.2-5.0.
- KET QUA E1: DONE. Sua 1 dong threeAvatarRenderer.js:170 chestMesh titaniumMat 0x1e293b -> ceramicWhiteMat 0xf8fafc. Truoc: AVATAR_CHEST chestHex 1e293b, 1 failed. Sau: chestHex f8fafc, 1 passed (10.0s), tests/e2e/avatar-torso-dark.spec.ts. Screenshot truoc/sau: test-results/avatar-torso-before.png (RED) + anh sau GREEN o cung test.
- Video E2/E3: CHUA DAT. Ky hieu 0/24 bai co video song (5m3lX_T6Bbg oEmbed 404, dung lai 12 bai, 12 bai rong). Phat am 0/46 bai co video song (5a4G7163c4Y, a7Gsz802Vq4, dKeqqR32_Yk, 4p11yDffzC0 deu oEmbed 404, con lai rong). Khong bia link thay the.
- Trang thai: dang chay hoi quy Vitest + build sau E1, roi sang E5 81 nut.

## C2/C3 - filterAnnouncements da chot
- environmentProfiles.js:70-106: loc allowedLabels, maxDistanceM, onlyDanger, sector CENTER moi noi, LEFT/RIGHT >1.0m chi rung, gop nhom label+sector, cooldown theo profile, danger <=1.1m them cau dung lai.
