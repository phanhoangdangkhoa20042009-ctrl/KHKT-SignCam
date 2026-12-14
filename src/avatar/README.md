# Cha: `src/avatar/` — Hệ thống Avatar 3D Thủ ngữ Việt Nam (VSL Humanoid Engine)

## Vai trò miền (Domain)
Cung cấp bộ dựng hình nhân vật 3D Humanoid hữu cơ trên Three.js WebGL phục vụ biểu diễn 100+ cử chỉ Thủ ngữ Việt Nam (VSL), 36 ký tự đánh vần ngón tay, phát chuỗi câu liên tục có đồng cấu âm (co-articulation), biểu cảm khuôn mặt phi thủ công (NMM) và phản chiếu trực tiếp bàn tay người dùng từ MediaPipe.

## Cấu trúc Cha → Mẹ → Con
```text
src/avatar/
├── threeAvatarRenderer.js       # Facade điều phối chính (export ThreeAvatarRenderer & SignAvatarRenderer)
├── landmarkAvatarMapper.js      # Ánh xạ 21 điểm landmark MediaPipe sang góc vai/khuỷu/cổ tay/5 ngón
├── scene/                       # [MẸ] Sân khấu Three.js WebGL (camera, đèn 3 điểm, resize, dispose)
│   └── threeSceneSetup.js
├── rig/                         # [MẸ] Khung xương & hình học Humanoid PBR hữu cơ
│   └── organicHumanoidBuilder.js
├── poses/                       # [MẸ] Bộ ánh xạ từ khóa & kho 100+ cử chỉ VSL theo chủ đề
│   ├── poseKeyResolver.js
│   ├── vslPoseCatalog.js
│   ├── greetingsPoses.js
│   ├── dailyNeedsPoses.js
│   ├── medicalSosPoses.js
│   ├── fingerspellingPoses.js
│   └── corpusPoses.js
├── motion/                      # [MẸ] Động học, quỹ đạo 3 pha, lò xo giảm chấn, NMM & phản chiếu tay thật
│   ├── biomechanicalConstraints.js
│   ├── keyframeTrajectoryEngine.js
│   ├── springAndSecondaryMotion.js
│   └── liveLandmarkMirror.js
└── humanoid/                    # [MẸ] Bộ giải khớp bổ trợ (humanoidRig.js, kalidokitSolver.js)
```

## Giao diện công khai & Khả năng tương thích
- Điểm vào duy nhất cho ứng dụng và bài test: `src/avatar/threeAvatarRenderer.js` (`export class ThreeAvatarRenderer` và `export { ThreeAvatarRenderer as SignAvatarRenderer }`).
- Các caller chính: `src/main.js`, `src/ui/controllers/AvatarHeroController.js`, `src/ui/controllers/TutorModeController.js`, `src/ui/render/signAvatar.js`.
- Đảm bảo an toàn giải phẫu ở mọi khung hình: cổ tay luôn phía trước thân (`z > 0.14`), khuỷu tay không gập ngược (`elbow.x < 0`), tự dừng vòng lặp RAF khi hoàn thành chuỗi hoặc khi tab ẩn.
