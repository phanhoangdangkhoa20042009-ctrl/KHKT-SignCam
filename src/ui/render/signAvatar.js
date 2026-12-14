/**
 * SignCam Articulated Volumetric Humanoid Companion Avatar Renderer (Façade)
 * Thiết kế mới: "Có da thịt hơn, dày dặn hơn" (Warm, fleshy, volumetric humanoid companion)
 * - Tông màu da hồng hào ấm áp (Warm Peach Skin: #FED7AA / #FDBA74 / #FFF7ED)
 * - Khuôn mặt biểu cảm thân thiện: Mắt to long lanh có ánh sao phản chiếu, má hồng phấn, khuôn miệng mỉm cười
 * - Thân hình mặc áo hoodie ấm áp, có độ dày dặn 3D (Volumetric Cozy Hoodie)
 * - Cánh tay & 5 ngón tay mũm mĩm, đầy đặn, khớp xương rõ ràng, cử chỉ thủ ngữ trực quan dễ học
 *
 * VRM Integration: Uses VRMAvatarEngine for VRM 1.0 humanoid avatar with MediaPipe/Kalidokit retargeting
 */

import { SIGN_AVATAR_POSES } from '../../data/signLibrary.js';
import {
  ALLOWED_PLAYBACK_SPEEDS,
  sanitizePlaybackSpeed,
  resolveAvatar2dPoseKey
} from './avatar2d/avatar2dPoseResolver.js';
import {
  drawBackgroundGrid,
  drawBody,
  drawMotionArrow,
  drawHintBanner
} from './avatar2d/avatarBodyCanvas.js';
import {
  drawArm,
  drawDetailedHand,
  drawFleshyFinger,
  drawCurledFleshyFinger
} from './avatar2d/avatarHandCanvas.js';
import {
  forceResizeAndRenderAvatar,
  renderRestFrame,
  renderPoseFrame
} from './avatar2d/avatar2dSceneRenderer.js';
import {
  syncSpeedToVrmEngine,
  applyMirrorToCanvas,
  getStepIntervalMs,
  startAnimTimer,
  playAvatarSign,
  playAvatarSequence,
  stepAvatarFrame
} from './avatar2d/avatar2dPlayback.js';
// VRMAvatarRenderer nạp lười qua dynamic import() trong _loadVRMEngine(),
// để vendor-three/vrm không bị kéo vào main chunk lúc mở app.

export { ALLOWED_PLAYBACK_SPEEDS };

export class SignAvatarRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.currentPoseKey = 'chao_ban';
    this.isPlaying = false;
    this.playbackSpeed = 1.0;
    this.speedMultiplier = 1.0;
    this.mirrorMode = false;
    this.vrmEngine = null;
    this.ctx = null;
    this._vrmLoadPromise = null;
    this._vrmFailed = false;
    this._pendingLandmarks = null;
    this._liveMirror = false;

    // Nạp lười VRM engine khi rảnh, không chặn tải ban đầu.
    if (typeof window !== 'undefined' && canvas) {
      const kickOff = () => this._loadVRMEngine();
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(kickOff, { timeout: 2000 });
      } else {
        setTimeout(kickOff, 0);
      }
    }

    this.frameIndex = 0;
    this.animTimer = null;
    this._sequenceTimer = null;
    this.showTrajectory = true;
    this.onFrameChange = null;
    this.blinkTimer = 0;
    this.isBlinking = false;
  }

  async _loadVRMEngine() {
    if (this.vrmEngine) return this.vrmEngine;
    if (this._vrmFailed) return null;
    if (this._vrmLoadPromise) return this._vrmLoadPromise;
    this._vrmLoadPromise = (async () => {
      try {
        const { ThreeAvatarRenderer } = await import('../../avatar/threeAvatarRenderer.js');
        if (!this.canvas) return null;
        const engine = new ThreeAvatarRenderer(this.canvas);
        await engine.initialize();
        this.vrmEngine = engine;
        this.ctx = null;
        this._syncSpeedToVrmEngine();
        this._applyMirrorToCanvas();
        if (typeof engine.setLiveMirror === 'function') engine.setLiveMirror(Boolean(this._liveMirror));
        if (this._pendingLandmarks && typeof engine.updateLandmarks === 'function') {
          engine.updateLandmarks(this._pendingLandmarks);
        }
        if (this.animTimer) { clearInterval(this.animTimer); this.animTimer = null; }
        if (this.isPlaying) engine.playSign(this.currentPoseKey);
        else engine.stop();
        return engine;
      } catch (e) {
        console.warn('[SignAvatarRenderer] Chạy chế độ dự phòng 2D Canvas:', e);
        this._vrmFailed = true;
        this.ctx = this.canvas && this.canvas.getContext ? this.canvas.getContext('2d') : null;
        this._applyMirrorToCanvas();
        if (this.isPlaying) this.render();
        return null;
      }
    })();
    return this._vrmLoadPromise;
  }

  resize(w, h) {
    if (this.vrmEngine) {
      this.vrmEngine.resize(w, h);
      return;
    }
    if (!this.canvas) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.render();
  }

  forceResizeAndRender(poseKey) {
    forceResizeAndRenderAvatar(this, poseKey);
  }

  _syncSpeedToVrmEngine() {
    syncSpeedToVrmEngine(this);
  }

  _applyMirrorToCanvas() {
    applyMirrorToCanvas(this);
  }

  _getStepIntervalMs(pose) {
    return getStepIntervalMs(this, pose);
  }

  _startAnimTimer(pose) {
    startAnimTimer(this, pose);
  }

  setPlaybackSpeed(speed) {
    const normalized = sanitizePlaybackSpeed(speed);
    this.playbackSpeed = normalized;
    this.speedMultiplier = normalized;
    this._syncSpeedToVrmEngine();
    if (!this.vrmEngine && this.isPlaying && this.currentPoseKey) {
      const pose = SIGN_AVATAR_POSES[this.currentPoseKey] || SIGN_AVATAR_POSES['chao_ban'];
      this._startAnimTimer(pose);
    }
    return this.playbackSpeed;
  }

  getPlaybackSpeed() {
    return this.playbackSpeed ?? 1.0;
  }

  setSpeed(speed) {
    return this.setPlaybackSpeed(speed);
  }

  setMirrorMode(enabled) {
    this.mirrorMode = Boolean(enabled);
    this._applyMirrorToCanvas();
    if (!this.vrmEngine && this.ctx && this.canvas) {
      if (this.isPlaying && this.currentPoseKey) {
        this.render();
      } else {
        this.renderRest();
      }
    }
    return this.mirrorMode;
  }

  getMirrorMode() {
    return Boolean(this.mirrorMode);
  }

  /** Đưa landmark tay thật (MediaPipe) vào avatar 3D */
  updateLandmarks(input) {
    if (!input) {
      this._pendingLandmarks = null;
      if (this.vrmEngine && typeof this.vrmEngine.updateLandmarks === 'function') {
        this.vrmEngine.updateLandmarks(null);
      }
      return;
    }
    this._pendingLandmarks = input;
    if (this.vrmEngine && typeof this.vrmEngine.updateLandmarks === 'function') {
      this.vrmEngine.updateLandmarks(input);
    }
  }

  /** Bật/tắt chế độ avatar bám theo tay thật */
  setLiveMirror(enabled) {
    this._liveMirror = Boolean(enabled);
    if (this.vrmEngine && typeof this.vrmEngine.setLiveMirror === 'function') {
      this.vrmEngine.setLiveMirror(this._liveMirror);
    }
  }

  _resolvePoseKey(key) {
    return resolveAvatar2dPoseKey(key);
  }

  playSign(phraseKey) {
    playAvatarSign(this, phraseKey);
  }

  playSequence(tokens, onWordChange, onComplete) {
    return playAvatarSequence(this, tokens, onWordChange, onComplete);
  }

  stepForward() {
    stepAvatarFrame(this, 1);
  }

  stepBackward() {
    stepAvatarFrame(this, -1);
  }

  pause() {
    this.isPlaying = false;
    if (this._sequenceTimer) {
      clearTimeout(this._sequenceTimer);
      this._sequenceTimer = null;
    }
    if (this.vrmEngine) {
      this.vrmEngine.pause();
      return;
    }
    if (this.animTimer) {
      clearInterval(this.animTimer);
      this.animTimer = null;
    }
  }

  resume() {
    const wasPlaying = this.isPlaying;
    this.isPlaying = true;
    if (this.vrmEngine) {
      this.vrmEngine.resume();
      return;
    }
    if (!wasPlaying) {
      this.playSign(this.currentPoseKey);
    }
  }

  stop() {
    this.isPlaying = false;
    if (this._sequenceTimer) {
      clearTimeout(this._sequenceTimer);
      this._sequenceTimer = null;
    }
    if (this.vrmEngine) {
      this.vrmEngine.stop();
      if (typeof this.vrmEngine.updateLandmarks === 'function') this.vrmEngine.updateLandmarks(null);
      return;
    }
    this.pause();
    this.renderRest();
  }

  destroy() {
    this.stop();
    if (this.canvas && this.canvas.style) {
      this.canvas.style.transform = '';
    }
    if (this.vrmEngine) {
      this.vrmEngine.destroy();
      this.vrmEngine = null;
    }
  }

  renderRest() {
    renderRestFrame(this);
  }

  render() {
    renderPoseFrame(this);
  }

  _drawBackgroundGrid(w, h) {
    drawBackgroundGrid(this.ctx, w, h);
  }

  _drawBody(cx, cy, scaleFactor = 1.0) {
    drawBody(this.ctx, cx, cy, scaleFactor);
  }

  _drawArm(shoulderX, shoulderY, handX, handY, color, handShape, wristAngle, isRightHand) {
    drawArm(this.ctx, shoulderX, shoulderY, handX, handY, color, handShape, wristAngle, isRightHand);
  }

  _drawDetailedHand(hx, hy, shape, angle, isRightHand, accentColor) {
    drawDetailedHand(this.ctx, hx, hy, shape, angle, isRightHand, accentColor);
  }

  _drawFleshyFinger(ctx, rootX, rootY, fingerAngle, length, type, accentColor) {
    drawFleshyFinger(ctx, rootX, rootY, fingerAngle, length, type, accentColor);
  }

  _drawCurledFleshyFinger(ctx, rootX, rootY, radius) {
    drawCurledFleshyFinger(ctx, rootX, rootY, radius);
  }

  _drawMotionArrow(frames, cx, cy, w, h) {
    drawMotionArrow(this.ctx, frames, cx, cy, w, h);
  }

  _drawHintBanner(hintText, w, h) {
    drawHintBanner(this.ctx, hintText, w, h);
  }
}
