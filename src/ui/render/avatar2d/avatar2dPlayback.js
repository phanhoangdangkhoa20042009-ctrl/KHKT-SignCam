/**
 * 2D Avatar Playback Timers, Sequence Scheduling & VRM Sync Helpers
 * Extracted from src/ui/render/signAvatar.js (façade-preserving split).
 */

import { SIGN_AVATAR_POSES } from '../../../data/signLibrary.js';

export function syncSpeedToVrmEngine(renderer) {
  if (!renderer.vrmEngine) return;
  const speed = renderer.playbackSpeed ?? 1.0;
  if (typeof renderer.vrmEngine.setSpeed === 'function') {
    renderer.vrmEngine.setSpeed(speed);
  } else if (renderer.vrmEngine.engine && typeof renderer.vrmEngine.engine.setSpeed === 'function') {
    renderer.vrmEngine.engine.setSpeed(speed);
  }
}

export function applyMirrorToCanvas(renderer) {
  const mirror = Boolean(renderer.mirrorMode);
  if (renderer.vrmEngine) {
    if (typeof renderer.vrmEngine.setMirrorMode === 'function') {
      renderer.vrmEngine.setMirrorMode(mirror);
    } else if (renderer.vrmEngine.engine && typeof renderer.vrmEngine.engine.setMirrorMode === 'function') {
      renderer.vrmEngine.engine.setMirrorMode(mirror);
    }
  }
  if (!renderer.canvas) return;
  if (renderer.canvas.dataset) {
    renderer.canvas.dataset.mirrorMode = mirror ? 'true' : 'false';
  }
  if (renderer.canvas.style) {
    // 3D WebGL (VRM): lật sạch trên <canvas>, không ảnh hưởng chữ overlay HTML bên ngoài.
    // 2D Canvas fallback: lật trực tiếp qua ctx.translate/ctx.scale để giữ chữ gợi ý đọc được.
    renderer.canvas.style.transform = renderer.vrmEngine && mirror ? 'scaleX(-1)' : '';
  }
}

export function getStepIntervalMs(renderer, pose) {
  const baseDuration = pose?.frames?.[0]?.duration || 450;
  const speed = renderer.playbackSpeed || 1.0;
  return Math.max(16, Math.round(baseDuration / speed));
}

export function startAnimTimer(renderer, pose) {
  if (renderer.animTimer) {
    clearInterval(renderer.animTimer);
    renderer.animTimer = null;
  }

  const stepInterval = renderer._getStepIntervalMs(pose);

  renderer.animTimer = setInterval(() => {
    const p = SIGN_AVATAR_POSES[renderer.currentPoseKey];
    if (p && p.frames && p.frames.length > 0) {
      const curIndex = Number.isFinite(renderer.frameIndex) ? renderer.frameIndex : 0;
      renderer.frameIndex = (curIndex + 1) % p.frames.length;
      if (renderer.onFrameChange) {
        renderer.onFrameChange(renderer.frameIndex, p.frames[renderer.frameIndex]);
      }
      renderer.render();
    }
  }, stepInterval);
}

export function playAvatarSign(renderer, phraseKey) {
  const resolvedKey = renderer._resolvePoseKey(phraseKey);
  if (!resolvedKey) {
    renderer.currentPoseKey = null;
    renderer.isPlaying = false;
    if (renderer.vrmEngine) renderer.vrmEngine.stop();
    renderer.renderRest();
    return;
  }
  renderer.currentPoseKey = resolvedKey;
  renderer.isPlaying = true;

  if (renderer.vrmEngine) {
    renderer.vrmEngine.playSign(resolvedKey);
    return;
  }
  // VRM chưa nạp xong: chạy ngay ngã rẽ 2D đồng bộ để giữ hợp đồng sync cũ,
  // _loadVRMEngine() vẫn chạy nền và sẽ tiếp quản + phát lại pose khi xong.
  renderer._loadVRMEngine();

  const pose = SIGN_AVATAR_POSES[resolvedKey] || SIGN_AVATAR_POSES['chao_ban'];
  renderer.frameIndex = 0;

  renderer._startAnimTimer(pose);

  renderer.render();
}

export function playAvatarSequence(renderer, tokens, onWordChange, onComplete) {
  renderer.isPlaying = true;
  if (renderer._sequenceTimer) {
    clearTimeout(renderer._sequenceTimer);
    renderer._sequenceTimer = null;
  }
  if (renderer.vrmEngine && typeof renderer.vrmEngine.playSequence === 'function') {
    const syncOnWordChange = (poseKey, idx, total) => {
      renderer.currentPoseKey = poseKey;
      if (onWordChange) onWordChange(poseKey, idx, total);
    };
    if (tokens && tokens.length > 0) renderer.currentPoseKey = renderer._resolvePoseKey(tokens[0]);
    return renderer.vrmEngine.playSequence(tokens, syncOnWordChange, onComplete);
  }
  // Chưa có VRM: chạy ngay ngã rẽ 2D đồng bộ, không chờ promise.
  // _loadVRMEngine() chạy nền, khi xong sẽ tiếp quản pose hiện tại.
  renderer._loadVRMEngine();
  if (!tokens || tokens.length === 0) {
    if (onComplete) onComplete();
    return;
  }
  let idx = 0;
  const playNext = () => {
    if (idx >= tokens.length) {
      renderer._sequenceTimer = null;
      if (onComplete) onComplete();
      return;
    }
    const token = tokens[idx];
    renderer.playSign(token);
    if (onWordChange) onWordChange(token, idx, tokens.length);
    idx++;
    const speed = renderer.playbackSpeed || 1.0;
    renderer._sequenceTimer = setTimeout(playNext, Math.round(1800 / speed));
  };
  playNext();
}

export function stepAvatarFrame(renderer, direction) {
  if (renderer.vrmEngine) {
    if (direction >= 0) renderer.vrmEngine.stepForward();
    else renderer.vrmEngine.stepBackward();
    return;
  }
  const p = SIGN_AVATAR_POSES[renderer.currentPoseKey];
  if (!p || !p.frames) return;
  renderer.pause();
  const curIndex = Number.isFinite(renderer.frameIndex) ? renderer.frameIndex : 0;
  renderer.frameIndex = direction >= 0
    ? (curIndex + 1) % p.frames.length
    : (curIndex - 1 + p.frames.length) % p.frames.length;
  if (renderer.onFrameChange) renderer.onFrameChange(renderer.frameIndex, p.frames[renderer.frameIndex]);
  renderer.render();
}
