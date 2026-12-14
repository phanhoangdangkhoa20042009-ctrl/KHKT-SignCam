# Mẹ: `src/avatar/motion/` — Động học, Quỹ đạo, Lò xo & Phản chiếu Tay Thật

## Vai trò
Chịu trách nhiệm toàn bộ lớp xử lý chuyển động mượt và an toàn giải phẫu cho Avatar 3D: ràng buộc khớp không xuyên ngực / không gập ngược khuỷu, biên độ sinh học 3 pha + quỹ đạo Multi-Keyframe, chuyển tiếp đồng cấu âm bằng lò xo giảm chấn tới hạn (critically-damped spring), biểu cảm phi thủ công NMM, chuyển động phụ hữu cơ (thở/nghiêng thân/nhún vai/chớp mắt) và chế độ phản chiếu bàn tay trực tiếp từ MediaPipe.

## Danh sách file Con
| File | Chức năng duy nhất |
|---|---|
| `biomechanicalConstraints.js` | Gập ngón (`curlFinger`), tư thế nghỉ chuẩn (`resetArmToRest`, `resetAvatarToRestPose`) và ràng buộc khớp (`enforceArmConstraints`) |
| `keyframeTrajectoryEngine.js` | Biên độ sinh học 3 pha (`HUMAN_ENVELOPE`) và quỹ đạo đa khung hình (`MULTI_KEYFRAMES`, `applyMultiKeyframeMotion`) |
| `springAndSecondaryMotion.js` | Chụp/trộn pose, giảm chấn lò xo (`dampSpring`, `springBlendPoseState`), biểu cảm NMM (`applyFacialNmm`) và ngôn ngữ cơ thể phụ (`applyOrganicSecondaryMotion`) |
| `liveLandmarkMirror.js` | Ánh xạ và trộn mượt 21 landmark bàn tay MediaPipe lên rig 3D (`mapLandmarkInputToLivePose`, `applyLiveHandToRig`) |

## Luồng dữ liệu
- **Đầu vào:** Rig 3D, `poseKey`, `nmmTag`, thời gian `(t, dt)` và landmark MediaPipe từ `ThreeAvatarRenderer`.
- **Đầu ra:** Biến đổi góc quay khớp an toàn (`z > 0.14`, `elbow.x < 0`) và biểu cảm tự nhiên ở 60 FPS.
- **Ai gọi:** `src/avatar/threeAvatarRenderer.js` và `src/avatar/poses/vslPoseCatalog.js`.
