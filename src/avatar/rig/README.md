# Mẹ: `src/avatar/rig/` — Bộ dựng Khung xương & Hình thể Humanoid 3D

## Vai trò
Chịu trách nhiệm tạo toàn bộ hình học thủ tục (procedural geometry) và hệ vật liệu PBR hữu cơ cho nhân vật 3D Humanoid (>80% tỷ lệ giải phẫu người thật): thân trên áo len, cổ, hộp sọ/khuôn mặt, mái tóc phủ kín đỉnh đầu không che mắt, đôi mắt có mí chớp mượt, lông mày NMM, môi mỉm cười, hai cánh tay và hai bàn tay 5 ngón 3 đốt (ngón cái đối chiếu).

## Danh sách file Con
| File | Chức năng duy nhất |
|---|---|
| `organicHumanoidBuilder.js` | Tạo bộ vật liệu PBR hữu cơ, `createOrganicArm` (tay + bàn tay 5 ngón 3 đốt) và `buildOrganicHumanoidSkeleton` (toàn thân trên + đầu) |

## Luồng dữ liệu
- **Đầu vào:** `THREE.Scene` từ `ThreeAvatarRenderer`.
- **Đầu ra:** Đối tượng rig gồm `rootGroup`, `torsoGroup`, `chestMesh`, `neckMesh`, `headGroup`, `headMesh`, `leftEye/rightEye`, `leftEyelid/rightEyelid`, `leftBrow/rightBrow`, `mouthMesh`, `rightArm`, `leftArm`.
- **Ai gọi:** `src/avatar/threeAvatarRenderer.js`.
