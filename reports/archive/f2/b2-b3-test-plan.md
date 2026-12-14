# Phase 2 - Ke hoach test B2/B3/B4 (Assisted, CHUA DO)

Ngay: 2026-11-11. Nguon token: reports/f2/b2-b3-tokens-93.txt (chi 93 token CO_THE_TRA tu B1).
Cam: khong test 161 nhan VSL ONNX_CHUA_NOI nhu token dich duoc. Khong suy ket qua Observer tu POV.

## Phat hien GATE A (da doc tu code)
- modes.js: OBSERVER minConfidence 0.70, cooldownMs 800, datasetKey dataset_observer, mirrored true, usePose true, cameraFacing user. POV_SPEAK: 0.65, 700, dataset_pov, mirrored false, usePose false, cameraFacing environment.
- Ca 2 pipeline deu khoi tao DecisionGate({ minConfidence: 0.65, debounceMs: 700 }), DtwGestureClassifier k=3, maxAllowedDistance 2.3, segmenter start 0.030 / stop 0.014, static threshold >= 0.85.
- Ca 2 pipeline deu loadDataset(datasetStore.getSamples()) giong nhau - can xac minh getSamples co loc theo datasetKey khong.
- DecisionGate trung lap: src/recognition/decisionGate.js minMargin 0.10 (ban pipeline import), src/domains/sign-recognition/decisionGate.js minMargin 0.08.
- extractObserverFrameVector khong nhan mirrored; mirrorX chi o nhanh tay trai. Ca POV va Observer deu tu map tay trai don le sang tay phai kem mirror.
- main.js _handleSignDetected: sentenceBuilder + TTS + dialogue chi khi GestureSpamGuard pass; avatar playSign o POV_AVATAR nam ngoai khoi do.
- VoiceObjectFinder.isMatchingTarget khop chuoi con 2 chieu + dong nghia ngan (phone: 'de'; person: 'bac', 'co', 'chu', 'anh', 'chi', 'em') - rui ro khop nham cho C3.

## Thiet ke do B2 (POV) va B3 (Observer)
- Moi token: 5 lan lap x 2 goc nhin = 930 luot ky toi thieu o anh sang thuong.
- POV: khoang cach 0.5 / 1.0 / 1.5 m, camera user facing, kiem mirror dung chieu, tay trai / tay phai, nen phuc tap, tay ra khoi khung, ky nhanh / ky cham, 2 tay cung luc, anh sang yeu / manh / nguoc sang.
- Observer: khong mirror, dung Pose (vai / khuyu) + Hands, khoang cach xa hon POV, goc lech trai / phai 30-45 do, cung bo 93 token, do lai accuracy + confusion rieng.
- Moi luot ghi: token, viewpoint, trial, distance_m, lighting, handedness, angle_deg, expected, predicted, correct, confused_with, latency_ms (tu ket thuc cu chi den khi hien chu), notes.
- File bang chung: reports/f2/confusion-pov.csv va reports/f2/confusion-observer.csv.
- Nguong dat: >= 4/5 dung o ca 2 goc nhin, anh sang thuong. Token duoi nguong vao danh sach CHUA DAT cong khai, khong lam tron.

## B4 - Chuoi hanh dong va cau
- Chuoi 3-5 ky hieu chi dung token CO_THE_TRA, vi du: chao_ban + bao_nhieu_tien, an_com + benh_vien, bac_si + bi_dau + benh_vien.
- Kiem: tach duoc tung ky hieu hay dinh thanh 1; cooldown chong nhau gom segmenter 550ms, gate debounce 700ms, same-label 3000ms, releaseTimeout 1000ms va GestureSpamGuard - co nuot ky hieu ky nhanh khong.
- Giu tay lau: co lap token / lap TTS khong; avatar POV_AVATAR co playSign lai khi TTS da khoa khong.
- Dau ra du 3 duong: chu tren man hinh, TTS doc dung cau sentenceBuilder ghep, avatar ky lai dung token.
- Khi khong chac chan: phai hien 'chua ro, ky lai', cam doan bura - do rieng ti le doan sai nguy hiem.

## Xac nhan GATE A bo sung (2026-11-11, sau khi doc code)
- setModeConfig: 0 caller trong src/ (chi dinh nghia o src/recognition/decisionGate.js:26 va src/domains/sign-recognition/decisionGate.js:26). OBSERVER minConfidence 0.70 / cooldownMs 800 trong modes.js la config chet. Nguong song thuc te: 0.65 / 700 o ca POV va Observer.
- datasetKey: CHOT - 0 code trong src/ doc MODE_CONFIGS[].datasetKey. Cach ly chi o muc store: main.js:102-103 co 2 DatasetStore rieng (dataset_pov, dataset_observer), pipeline rieng. Nhung getBaselineDataset(targetMode) tra cung 93 dinh nghia cho moi mode, chi khac tien to id baseline_pov_ / baseline_dataset_observer_. Baseline giong het nhau; cach ly that chi co o custom sample luu localStorage theo key. Khong duoc noi 2 dataset baseline khac nhau.
- getSamples(): tra thang this.samples, khong loc.
- GestureSpamGuard: minConfirmFrames 3, globalCooldownMs 3500, releaseTimeoutMs 1000, them cua 1200ms giua 2 cu chi khac nhau khi dang HOLDING. Chat hon DecisionGate debounce 700ms - day la nguyen nhan chinh co the nuot ky hieu khi ky chuoi nhanh o B4.
- main.js: pipeline chi chay khi isTranslating va mode POV_SPEAK/OBSERVER; evaluate(null,false) chi khi ca 2 tay null, nha chot phu thuoc tay bien mat khoi khung hinh.

## Trang thai
- Ke hoach nay la thiet ke do. So lieu accuracy / confusion / latency: CHUA CO, cho do Assisted tren camera that.
