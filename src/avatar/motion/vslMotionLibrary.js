/**
 * Chức năng duy nhất: Bộ nạp bất đồng bộ (lazy loader) và trình phát đồng bộ (Quaternion SLERP + 5 ngón tay + NMM) cho Thư viện Chuyển động 3D thực tế (`public/models/vsl_robot_motion_library.json`) trích xuất từ corpus video người ký hiệu VSL thật.
 * Đầu vào: URL hoặc đối tượng JSON motion library `{ signs: { [poseKey]: { durationSec, twoHanded, keyframes: [...] } } }`, mã cử chỉ `poseKey`, thời gian `t` và tham chiếu rig 3D.
 * Đầu ra: Các hàm `loadVslMotionLibrary`, `setVslMotionLibrary`, `clearVslMotionLibrary`, `getVslMotionClip`, `hasMotionClip`, `getMotionSourceForPose`, `sampleMotionClip`, `applyMotionFrameToRig`, `applyVslMotionClip`.
 * Phụ thuộc: `three`, `./biomechanicalConstraints.js`.
 */

import * as THREE from 'three';
import { registerMotionLibraryPoseKeys } from '../poses/poseKeyResolver.js';
import {
  curlFinger,
  resetArmToRest,
  setForearmTwist,
  enforceArmConstraints,
  softClamp,
  BIOMECHANICAL_LIMITS
} from './biomechanicalConstraints.js';

export const DEFAULT_MOTION_LIBRARY_URL = '/models/vsl_robot_motion_library.json';

/**
 * 20 cử chỉ VSL cốt lõi đã được hiệu chuẩn giải phẫu & thẩm định thị giác (Gate-4 procedural).
 * Khi thư viện corpus video được nạp tự động (`loadVslMotionLibrary`), các poseKey này
 * (cùng 36 chữ cái đánh vần `letter_*`) ưu tiên tư thế procedural chuẩn mực trừ khi clip
 * được gắn cờ `verifiedCanonical === true` hoặc caller truyền `{ includeCoreVideoOverride: true }`.
 */
export const CORE_CALIBRATED_PROCEDURAL_KEYS = new Set([
  'chao_ban',
  'cam_on',
  'xin_loi',
  'tam_biet',
  'yeu_thuong',
  'giup_do',
  'giup_toi',
  'cuu_toi',
  'uong_nuoc',
  'can_nuoc',
  'doi_bung',
  'dau_met',
  'nha_ve_sinh',
  'dong_y',
  'khong_dong_y',
  'dung_lai',
  'tuyet_voi',
  'khoe_khong',
  'me_oi',
  'bo_oi'
]);

let _motionLibrary = null;
let _librarySource = 'none';
let _loadPromise = null;

export function isCoreCalibratedPoseKey(poseKey) {
  if (typeof poseKey !== 'string' || !poseKey) return false;
  return CORE_CALIBRATED_PROCEDURAL_KEYS.has(poseKey) || poseKey.startsWith('letter_');
}

const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qOut = new THREE.Quaternion();
const _eulerTmp = new THREE.Euler(0, 0, 0, 'XYZ');

function _isFiniteArray(arr, len) {
  if (!Array.isArray(arr) || arr.length < len) return false;
  for (let i = 0; i < len; i++) {
    if (!Number.isFinite(arr[i])) return false;
  }
  return true;
}

function _isValidArmKeyframe(armKf) {
  if (!armKf || typeof armKf !== 'object') return false;
  if (!_isFiniteArray(armKf.shoulderQ, 4)) return false;
  if (!_isFiniteArray(armKf.elbowQ, 4)) return false;
  if (!_isFiniteArray(armKf.wristQ, 4)) return false;
  if (typeof armKf.forearmTwistY !== 'number' || !Number.isFinite(armKf.forearmTwistY)) return false;
  const hasFingers5 = _isFiniteArray(armKf.fingers, 5);
  const hasJoints15 = _isFiniteArray(armKf.fingerJoints15, 15) || _isFiniteArray(armKf.flexion15, 15);
  if (!hasFingers5 && !hasJoints15) return false;
  return true;
}

function _isValidClip(clip) {
  if (!clip || typeof clip !== 'object') return false;
  if (!Array.isArray(clip.keyframes) || clip.keyframes.length < 2) return false;
  for (const kf of clip.keyframes) {
    if (!kf || typeof kf.t !== 'number' || !Number.isFinite(kf.t)) return false;
    if (!_isValidArmKeyframe(kf.rightArm)) return false;
    if (kf.leftArm !== null && kf.leftArm !== undefined && !_isValidArmKeyframe(kf.leftArm)) return false;
  }
  return true;
}

function _readQuatInto(arr, target) {
  target.set(arr[0], arr[1], arr[2], arr[3]);
  const lenSq = target.lengthSq();
  if (lenSq > 1e-8) {
    target.normalize();
  } else {
    target.identity();
  }
  return target;
}

function _slerpQuatArrays(arrA, arrB, alpha) {
  _readQuatInto(arrA, _qA);
  _readQuatInto(arrB, _qB);
  _qOut.slerpQuaternions(_qA, _qB, alpha).normalize();
  return [_qOut.x, _qOut.y, _qOut.z, _qOut.w];
}

function _lerpNum(a, b, alpha) {
  const va = Number.isFinite(a) ? a : 0;
  const vb = Number.isFinite(b) ? b : va;
  return va + (vb - va) * alpha;
}

function _interpolateArm(armA, armB, alpha) {
  if (!armA && !armB) return null;
  if (!armA) return armB;
  if (!armB) return armA;

  const rawJointsA = _isFiniteArray(armA.fingerJoints15, 15) ? armA.fingerJoints15 : (_isFiniteArray(armA.flexion15, 15) ? armA.flexion15 : null);
  const rawJointsB = _isFiniteArray(armB.fingerJoints15, 15) ? armB.fingerJoints15 : (_isFiniteArray(armB.flexion15, 15) ? armB.flexion15 : null);
  let fingerJoints15 = null;
  if (rawJointsA && rawJointsB) {
    fingerJoints15 = new Array(15);
    for (let i = 0; i < 15; i++) {
      fingerJoints15[i] = Math.max(0, Math.min(1.85, _lerpNum(rawJointsA[i], rawJointsB[i], alpha)));
    }
  } else if (rawJointsA || rawJointsB) {
    const src = rawJointsA || rawJointsB;
    fingerJoints15 = src.slice(0, 15).map((v) => Math.max(0, Math.min(1.85, Number(v) || 0)));
  }

  const fingers = _isFiniteArray(armA.fingers, 5) && _isFiniteArray(armB.fingers, 5)
    ? [0, 1, 2, 3, 4].map((i) => Math.max(0, Math.min(1.2, _lerpNum(armA.fingers[i], armB.fingers[i], alpha))))
    : (fingerJoints15
        ? [0, 1, 2, 3, 4].map((fi) => Math.max(0, Math.min(1.2, (fingerJoints15[fi * 3] + fingerJoints15[fi * 3 + 1] + fingerJoints15[fi * 3 + 2]) / (fi === 0 ? 2.1 : 3.2))))
        : [0.2, 0.2, 0.2, 0.2, 0.2]);

  return {
    shoulderQ: _slerpQuatArrays(armA.shoulderQ, armB.shoulderQ, alpha),
    elbowQ: _slerpQuatArrays(armA.elbowQ, armB.elbowQ, alpha),
    forearmTwistY: _lerpNum(armA.forearmTwistY, armB.forearmTwistY, alpha),
    wristQ: _slerpQuatArrays(armA.wristQ, armB.wristQ, alpha),
    fingers,
    ...(fingerJoints15 ? { fingerJoints15 } : {}),
    thumbOpposition: _lerpNum(armA.thumbOpposition ?? 0.2, armB.thumbOpposition ?? 0.2, alpha),
    spread: _lerpNum(armA.spread ?? 0.15, armB.spread ?? 0.15, alpha)
  };
}

function _interpolateNmm(nmmA, nmmB, alpha) {
  if (!nmmA && !nmmB) return null;
  const a = nmmA || nmmB;
  const b = nmmB || nmmA;
  return {
    browRaise: _lerpNum(a.browRaise, b.browRaise, alpha),
    browFurrow: _lerpNum(a.browFurrow, b.browFurrow, alpha),
    smile: _lerpNum(a.smile, b.smile, alpha),
    mouthOpen: _lerpNum(a.mouthOpen, b.mouthOpen, alpha),
    cheekPuff: _lerpNum(a.cheekPuff, b.cheekPuff, alpha),
    headYaw: _lerpNum(a.headYaw, b.headYaw, alpha),
    headPitch: _lerpNum(a.headPitch, b.headPitch, alpha),
    headRoll: _lerpNum(a.headRoll, b.headRoll, alpha)
  };
}

/**
 * Nạp bất đồng bộ (lazy) thư viện chuyển động 3D từ `public/models/vsl_robot_motion_library.json`.
 * An toàn khi offline / 404 / môi trường test không có fetch (trả về null và tự fallback sang procedural).
 */
export async function loadVslMotionLibrary(url = DEFAULT_MOTION_LIBRARY_URL) {
  if (_motionLibrary) return _motionLibrary;
  if (_loadPromise) return _loadPromise;
  if (typeof fetch !== 'function') return null;

  _loadPromise = (async () => {
    try {
      const resp = await fetch(url);
      if (!resp || !resp.ok) return null;
      const contentType = resp.headers && typeof resp.headers.get === 'function'
        ? (resp.headers.get('content-type') || '')
        : '';
      if (contentType && !contentType.toLowerCase().includes('json')) {
        return null;
      }
      const data = await resp.json();
      if (data && typeof data === 'object' && data.signs && typeof data.signs === 'object') {
        _motionLibrary = data;
        _librarySource = 'auto_corpus';
        registerMotionLibraryPoseKeys(data);
        return _motionLibrary;
      }
      return null;
    } catch {
      return null;
    } finally {
      _loadPromise = null;
    }
  })();

  return _loadPromise;
}

/**
 * Nạp đồng bộ dữ liệu thư viện chuyển động (dùng cho preload hoặc unit test Gate 4).
 */
export function setVslMotionLibrary(libraryData, options = {}) {
  if (libraryData && typeof libraryData === 'object' && libraryData.signs && typeof libraryData.signs === 'object') {
    _motionLibrary = libraryData;
    _librarySource = options && options.source === 'auto_corpus' ? 'auto_corpus' : 'injected';
  } else {
    _motionLibrary = null;
    _librarySource = 'none';
  }
}

/**
 * Xóa bộ đệm thư viện chuyển động hiện tại (phục vụ test cô lập).
 */
export function clearVslMotionLibrary() {
  _motionLibrary = null;
  _librarySource = 'none';
  _loadPromise = null;
}

/**
 * Trả về clip đã kiểm chứng hợp lệ cho `poseKey`, hoặc `null` nếu chưa có / dữ liệu hỏng
 * hoặc bị chặn ghi đè bởi lớp ưu tiên tư thế cốt lõi Gate-4.
 */
export function getVslMotionClip(poseKey, options = {}) {
  if (!poseKey || !_motionLibrary) return null;
  // Whole-sentence clips in `library.sentences` are explicitly compiled for whole-sentence Robot expression
  const sentenceClip = _motionLibrary.sentences && _motionLibrary.sentences[poseKey];
  if (sentenceClip && _isValidClip(sentenceClip)) {
    return sentenceClip;
  }

  const clip = (_motionLibrary.signs && _motionLibrary.signs[poseKey]) || null;
  if (!_isValidClip(clip)) return null;

  const allowCoreOverride = Boolean(options && options.includeCoreVideoOverride);
  if (
    _librarySource === 'auto_corpus'
    && !allowCoreOverride
    && isCoreCalibratedPoseKey(poseKey)
    && clip.verifiedCanonical !== true
  ) {
    return null;
  }

  return clip;
}

function _normalizeSentenceMatchText(text) {
  return String(text || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[.,?!;:""''()\[\]{}—–-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Look up a whole-phrase/sentence motion clip in `vsl_robot_motion_library.json`
 * (`sentences` or multi-word `signs`) before falling back to word-by-word decomposition.
 * Returns `{ poseKey, clip, labelVi }` or `null`.
 */
export function findWholeSentenceMotionClip(rawText, options = {}) {
  if (!rawText || !_motionLibrary) return null;
  const normInput = _normalizeSentenceMatchText(rawText);
  if (!normInput) return null;

  const pools = [];
  if (_motionLibrary.sentences && typeof _motionLibrary.sentences === 'object') {
    pools.push({ entries: _motionLibrary.sentences, isSentencePool: true });
  }
  if (_motionLibrary.signs && typeof _motionLibrary.signs === 'object') {
    pools.push({ entries: _motionLibrary.signs, isSentencePool: false });
  }

  for (const { entries, isSentencePool } of pools) {
    for (const [key, clip] of Object.entries(entries)) {
      if (!clip || typeof clip !== 'object') continue;
      if (!_isValidClip(clip)) continue;
      const allowCoreOverride = Boolean(options && options.includeCoreVideoOverride);
      if (
        !isSentencePool
        && _librarySource === 'auto_corpus'
        && !allowCoreOverride
        && isCoreCalibratedPoseKey(key)
        && clip.verifiedCanonical !== true
      ) {
        continue;
      }
      const candidates = [
        clip.sentenceVi,
        clip.labelVi,
        ...(Array.isArray(clip.phrases) ? clip.phrases : [])
      ].filter(Boolean);
      for (const c of candidates) {
        if (_normalizeSentenceMatchText(c) === normInput) {
          return { poseKey: key, clip, labelVi: clip.sentenceVi || clip.labelVi || key };
        }
      }
    }
  }
  return null;
}

/**
 * Kiểm tra xem `poseKey` có clip 3D từ video thật hợp lệ hay không.
 */
export function hasMotionClip(poseKey, options = {}) {
  return getVslMotionClip(poseKey, options) !== null;
}

/**
 * Trả về nguồn chuyển động hiệu lực cho `poseKey`: `'video_3d'` hoặc `'procedural'`.
 */
export function getMotionSourceForPose(poseKey, options = {}) {
  return hasMotionClip(poseKey, options) ? 'video_3d' : 'procedural';
}

/**
 * Trả về trạng thái thẩm định VSL thực tế cho `poseKey`:
 * - `'canonical'`: clip đã được người thật duyệt (`verifiedCanonical === true`)
 * - `'unverified_corpus'`: có clip trích từ video nhưng chưa được người thật duyệt
 * - `'unverified_procedural'`: fallback pose procedural chưa được người thật duyệt
 */
export function getMotionVerificationStatus(poseKey, options = {}) {
  const clip = getVslMotionClip(poseKey, options);
  if (clip && clip.verifiedCanonical === true) return 'canonical';
  if (clip) return 'unverified_corpus';
  return 'unverified_procedural';
}

/**
 * Nội suy khung hình chuyển động tại pha chuẩn hóa `u ∈ [0, 1]` bằng `THREE.Quaternion.slerpQuaternions`.
 */
export function sampleMotionClip(clip, tNormalized) {
  if (!_isValidClip(clip)) return null;
  const kfs = clip.keyframes;
  const u = Math.max(0, Math.min(1, Number.isFinite(tNormalized) ? tNormalized : 0));

  let k0 = kfs[0];
  let k1 = kfs[kfs.length - 1];
  for (let i = 0; i < kfs.length - 1; i++) {
    if (u >= kfs[i].t && u <= kfs[i + 1].t) {
      k0 = kfs[i];
      k1 = kfs[i + 1];
      break;
    }
  }
  const span = Math.max(1e-5, k1.t - k0.t);
  const rawA = Math.max(0, Math.min(1, (u - k0.t) / span));
  // Làm mượt nhẹ giữa 2 keyframe bằng cubic smoothstep
  const alpha = rawA * rawA * (3 - 2 * rawA);

  return {
    t: u,
    twoHanded: Boolean(clip.twoHanded),
    rightArm: _interpolateArm(k0.rightArm, k1.rightArm, alpha),
    leftArm: (k0.leftArm || k1.leftArm) ? _interpolateArm(k0.leftArm, k1.leftArm, alpha) : null,
    nmm: _interpolateNmm(k0.nmm, k1.nmm, alpha)
  };
}

function _applyArmPoseFrame(arm, armFrame, side, curlFn) {
  if (!arm || !armFrame) return;

  // 1. Shoulder Quaternion
  _readQuatInto(armFrame.shoulderQ, _qOut);
  arm.group.quaternion.copy(_qOut);

  // 2. Elbow Pure Flexion Quaternion -> chiết xuất góc gập X thuần túy, ép elbow.z = 0
  _readQuatInto(armFrame.elbowQ, _qOut);
  _eulerTmp.setFromQuaternion(_qOut, 'XYZ');
  arm.elbowGroup.rotation.set(
    softClamp(_eulerTmp.x, BIOMECHANICAL_LIMITS.elbowX[0], BIOMECHANICAL_LIMITS.elbowX[1], 0.08),
    0,
    0
  );

  // 3. Forearm Pronation/Supination Twist Y (guard optional forearmTwistGroup)
  setForearmTwist(
    arm,
    softClamp(armFrame.forearmTwistY, BIOMECHANICAL_LIMITS.forearmTwistY[0], BIOMECHANICAL_LIMITS.forearmTwistY[1], 0.08)
  );

  // 4. Wrist Quaternion
  if (arm.wristGroup && arm.wristGroup.quaternion) {
    _readQuatInto(armFrame.wristQ, _qOut);
    arm.wristGroup.quaternion.copy(_qOut);
  }

  // 5. Exact 15-Joint Finger Flexion (5 fingers x 3 phalanges MCP/PIP/DIP) with 5-scalar fallback
  if (Array.isArray(arm.fingers)) {
    const joints15 = _isFiniteArray(armFrame.fingerJoints15, 15)
      ? armFrame.fingerJoints15
      : (_isFiniteArray(armFrame.flexion15, 15) ? armFrame.flexion15 : null);

    if (joints15) {
      arm.fingers.forEach((f, fi) => {
        if (!f || !Array.isArray(f.phalanxes)) return;
        const base = fi * 3;
        const isThumb = f.name === 'thumb' || fi === 0;
        for (let si = 0; si < 3 && si < f.phalanxes.length; si++) {
          const seg = f.phalanxes[si];
          if (!seg || !seg.rotation) continue;
          const rad = Math.max(0, Math.min(1.85, Number(joints15[base + si]) || 0));
          seg.rotation.x = -rad;
          if (isThumb && si === 0) {
            const opp = Number.isFinite(armFrame.thumbOpposition) ? armFrame.thumbOpposition : 0.2;
            seg.rotation.y = side * -rad * (0.14 + opp * 0.12);
            seg.rotation.z = side * -rad * (0.24 + opp * 0.18);
          }
        }
      });
    } else if (Array.isArray(armFrame.fingers)) {
      const scaleCurl = 1.20;
      arm.fingers.forEach((f, idx) => {
        const rawCurl = armFrame.fingers[idx];
        if (typeof rawCurl === 'number' && Number.isFinite(rawCurl)) {
          curlFn(f, Math.max(0, rawCurl) * scaleCurl);
        }
      });
    }
  }
}

/**
 * Áp dụng 1 khung chuyển động (đã nội suy từ `sampleMotionClip`) lên rig 3D,
 * lọc chặt qua `enforceArmConstraints` và áp biểu cảm đầu/NMM an toàn.
 */
export function applyMotionFrameToRig(rig, frame, options = {}) {
  if (!rig || !frame || !rig.rightArm || !rig.leftArm) return false;

  const curlFn = typeof options.curlFinger === 'function' ? options.curlFinger : curlFinger;
  const resetLeftFn = typeof options.resetLeftArm === 'function'
    ? options.resetLeftArm
    : () => resetArmToRest(rig.leftArm, 'left', curlFn);
  const enforceFn = typeof options.enforceArmConstraints === 'function'
    ? options.enforceArmConstraints
    : (arm, side) => enforceArmConstraints(arm, side, rig.rootGroup);

  if (frame.rightArm) {
    _applyArmPoseFrame(rig.rightArm, frame.rightArm, 1, curlFn);
  }

  if (frame.leftArm) {
    _applyArmPoseFrame(rig.leftArm, frame.leftArm, -1, curlFn);
  } else {
    resetLeftFn();
  }

  // Biểu cảm NMM & góc quay đầu từ video thật (chỉ áp nhẹ trong biên giải phẫu)
  if (frame.nmm) {
    const nmm = frame.nmm;
    if (rig.headGroup) {
      rig.headGroup.rotation.set(
        softClamp(nmm.headPitch || 0, -0.35, 0.35, 0.05),
        softClamp(nmm.headYaw || 0, -0.42, 0.42, 0.05),
        softClamp(nmm.headRoll || 0, -0.32, 0.32, 0.05)
      );
    }
    const browDelta = ((nmm.browRaise || 0) - (nmm.browFurrow || 0)) * 0.018;
    const browTilt = ((nmm.browRaise || 0) - (nmm.browFurrow || 0)) * 0.12;
    if (rig.leftBrow) {
      rig.leftBrow.position.y = 0.088 + browDelta;
      rig.leftBrow.rotation.z = browTilt;
    }
    if (rig.rightBrow) {
      rig.rightBrow.position.y = 0.088 + browDelta;
      rig.rightBrow.rotation.z = -browTilt;
    }
    if (rig.mouthMesh) {
      const sx = 1 + (nmm.smile || 0) * 0.16;
      const sy = 1 + (nmm.mouthOpen || 0) * 0.30 + (nmm.smile || 0) * 0.12;
      rig.mouthMesh.scale.set(sx, sy, 1);
    }
  }

  if (!options.skipConstraints) {
    enforceFn(rig.rightArm, 1);
    enforceFn(rig.leftArm, -1);
  }
  return true;
}

/**
 * Tra cứu và áp dụng trực tiếp clip 3D video cho `poseKey` tại thời điểm `t`.
 * Trả về `true` nếu đã phát từ Motion Library (`video_3d`), ngược lại `false` để renderer fallback sang procedural.
 */
export function applyVslMotionClip(rig, poseKey, t, options = {}) {
  const clip = getVslMotionClip(poseKey, options);
  if (!clip) return false;

  const duration = Math.max(0.25, Number(options.duration) || Number(clip.durationSec) || 1.4);
  const safeT = Number.isFinite(t) ? Math.max(0, t) : 0;
  const u = (safeT % duration) / duration;
  const frame = sampleMotionClip(clip, u);
  if (!frame) return false;
  return applyMotionFrameToRig(rig, frame, options);
}
