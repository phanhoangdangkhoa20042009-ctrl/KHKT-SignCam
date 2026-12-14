# Phase 5 - Vat the nguoi mu (2026-11-11)

## So do COCO
- COCO_SUMMARY: simulatedTotal=20, coveredByCoco=11, uncovered=9 [keys, wallet, cane, glasses, plate, door, stairs, watch, medicine], vnMapped=13, vnKeysTotal=46. Chi tiet: reports/phase5-coco-matrix.md (scripts/blind-coco-matrix.mjs).
- 11 mon COCO thay duoc: bottle, cup, phone->cell phone, chair, table->dining table, person, backpack, laptop, spoon, bowl, remote.

## Detector that
- InfraredObjectDetector.js:61-62 scoreThreshold=0.40, maxResults=8. init() :89-97 modelAssetPath=/models/efficientdet_lite0.tflite, delegate GPU, runningMode VIDEO, KHONG fallback CDN, loi thi isReady=false.
- detectObjects() :115-118 chua ready tra [], :162 score = round(score*100).
- mobilityAssistant.js: radarObstacles=[], nearestDistance=null, safetyStatus=UNKNOWN, isSimulated=true; co detection that thi isSimulated=false, khong co thi ve lai true; 0 blip = UNKNOWN, dist hien '--', khong bao AN TOAN.

## GREEN
- blindDetectorHonesty.test.js 4/4 PASS (2.26s) sau khi sua ky vong trung thuc: 11/20 phu COCO, 9 mon CHUA HO TRO.
- Phat hien hua qua: OBJECT_LABELS_VN :54-55 co door va stairs du COCO khong co 2 class nay - nhan VN co khong co nghia detector thay duoc.

## VoiceObjectFinder - DONE
- RED: voiceObjectFinderHonesty 2 failed | 1 passed. startSearch('chia khoa') va startSearch('thuoc') van isSearching=true du COCO khong co 2 mon nay.
- Sua 1: startSearch() resolve targetKey qua OBJECT_SYNONYMS, chi bat isSearching khi targetKey thuoc 11 mon COCO ho tro [bottle, cup, phone, chair, table, person, backpack, laptop, spoon, bowl, remote]; ngoai COCO thi isSearching=false, tra {supported:false} va noi ro ly do.
- Sua 2: _resolveTargetKey() bo includes() tran - 'chia khoa' chua 'chi' bi nhan nham thanh person. Doi sang khop chinh xac truoc + khop cum tu theo ranh gioi tu.
- GREEN: voiceObjectFinderHonesty 3/3 + blindDetectorHonesty 4/4, tong 7/7 PASS (3.25s). Hoi quy blind-assist truoc do: 10 files, 77/77 PASS.

## Camera that headed - 2026-11-12
- Test: tests/e2e/phase5-blind-live-probe.spec.ts 1 passed (6.2m), 107 dong BLIND_PROBE, detReady=true, cam=true, simulated=false.
- Dem toan log theo label (so gan dung vi log bi vo dong): person ~112 lan (score 42-94%), chair ~115 lan (41-51%), tv ~68 lan (46-61%, nearestLabel 0.6m), cell phone 2 lan (55%, 0.7m, finderDist '0.7m (o huong 1 gio)'), remote 3 lan (can doi chieu them), couch 1 lan, donut 2 lan (57%, nghi false positive, chua tinh).
- Trong 11 mon finder ho tro moi thay that 4 mon: person, chair, phone (cell phone), remote (can xac minh). Chua thay: bottle, cup, table, backpack, laptop, spoon, bowl.
- Radar 2-4 vat, nearest state 1.8-2.9m vs nearestLabel tv 0.6m - chenh lech can doi chieu o DistanceEstimator, chua ket luan sai lech.
- Safety CAUTION/DANGER, status CHU Y / NGUY CAP khi co detection that, khong con MO PHONG.
- 9 mon chua ho tro van dung: keys, wallet, cane, glasses, plate, door, stairs, watch, medicine.

## Chua dat (cap nhat 2026-11-12)
- Chua do tung mon o 0.5/1/2/3m co do bang thuoc, chua do sai lech khoang cach.
- Chua do 7/11 mon con lai: bottle, cup, table, backpack, laptop, spoon, bowl.
- Chua do moi truong thay doi (C2) va tim do that tren may that.
- Buoc tiep: Phase 6 toc do / FPS. Khong complete som.
