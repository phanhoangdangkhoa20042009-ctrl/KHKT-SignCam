# Phase 2 - Ke hoach test C2/C3/D (Assisted, CHUA DO)

Ngay: 2026-11-11. Nguon: reports/f1/detector-mapping.csv (11 CO_CLASS / 9 KHONG_CO_CLASS).

## C2 - Thay doi moi truong: CHUA CO TINH NANG SO SANH
- EnvironmentMonitor chi co analyze() tra light/noise/objects, needRetinex, alert khi urgent. Khong co snapshot baseline, khong co ham diff scene.
- Protocol test: chup baseline bang mo ta bang loi + danh sach detection, sau do thay doi co kiem soat 1 bien (them nguoi, doi ghe, mo cua, tat den), ghi he thong co thong bao dung thay doi do bang giong noi trong bao lau, co lap lai khong, co cooldown khong, im lang khi khong doi gi khong.
- Test rieng DAY_VISION vs NIGHT_VISION (MobilityMode DAY/NIGHT, toggleDayNight, setMode).
- Ket qua: CHUA CO, cho do Assisted.

## C3 - Tim do bang giong noi
- Luong: STT nghe ten mon -> isMatchingTarget -> processFrame -> huong dan theo gio + khoang cach (far >1.2m, medium <=1.2m, close <=0.6m, touch <=0.3m, distanceM = 0.28/boxH, gioi han 0.15-4.5m) + haptic tang dan -> bao da thay/chua thay.
- Rui ro da xac minh: isMatchingTarget khop chuoi con 2 chieu + dong nghia ngan. phone co 'de', person co 'bac', 'co', 'chu', 'anh', 'chi', 'em'. Test bat buoc co truong hop vat vang mat va vat gan giong de do ti le bia vi tri.
- Chi test 11 mon CO_CLASS. 9 mon KHONG_CO_CLASS (cane, door, glasses, keys, medicine, plate, stairs, wallet, watch) ghi KHONG TIM DUOC, khong hua.
- Ket qua: CHUA CO, cho do Assisted.

## D - Tai nghe Bluetooth nghe truc tiep tu mic
- Gioi han nen tang: web khong dinh tuyen mic -> tai nghe Bluetooth do tre thap nhu tro thinh that. Lam duoc la getUserMedia -> DSP (loc on, khuech dai, nen) -> phat ra output qua setSinkId/chon output device. setSinkId hien 0 hit trong 1365 file - tinh nang chon output CHUA CO.
- DSP da xac minh: src/audio/dsp.js HearingDspEngine, getUserMedia echoCancellation true, noiseSuppression true, autoGainControl false, channelCount ideal 1; highpass 220Hz Q0.7, lowpass 3600Hz, DynamicsCompressor, gain 2.2, analyser. CHUA XAC MINH co connect ra destination de nghe truc tiep khong - doc dsp.js:78-155 o luot nay. src/modules/hearing-assist chi co 2 file speechTutor, khong co domains/hearing-assist. HearingModeController / btnHearingStart / btnHearingStop 0 hit.
- Env profiles da chot: street 5.0m/2 cau/4000ms/100ms, home 2.5m/1 cau/6000ms/150ms enableObjectFinder=true, public 4.0m/2/5000ms/120ms, quiet 2.0m/1/4000ms/125ms onlyDanger=true. _processLiveVision chi chay finder khi schedule.enableObjectFinder, NIGHT dung visionProcessor 320x240.
- Protocol test tren tai nghe that: enumerateDevices co thay tai nghe khong, chon output co doi that khong, mic 1/3/5m + on quan/duong pho, do tre mieng-nghe, am luong toi da an toan, STT phu de tre bao nhieu, mat Bluetooth giua chung co fallback loa ngoai + bao nguoi dung khong.
- Ket qua: CHUA CO, cho do Assisted tren thiet bi that.
