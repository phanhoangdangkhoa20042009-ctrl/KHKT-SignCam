/**
 * Chức năng duy nhất: Facade điều phối trung tâm `ThreeAvatarRenderer` (và alias `SignAvatarRenderer`) kết nối sân khấu Three.js, khung xương Humanoid hữu cơ (kèm khớp forearmTwistGroup), Thư viện Chuyển động 3D video ưu tiên (`vslMotionLibrary`), kho 100+ cử chỉ VSL procedural, nội suy Quaternion SLERP/lò xo/NMM, phản chiếu tay thật và vòng lặp RAF 60 FPS.
 * Đầu vào: Phần tử `HTMLCanvasElement` khi khởi tạo, từ khóa cử chỉ/chuỗi câu VSL, tốc độ phát, chế độ lật gương CSS hoặc landmark 21 khớp từ MediaPipe.
 * Đầu ra: Lớp `ThreeAvatarRenderer` (và re-export `SignAvatarRenderer`) giữ nguyên 100% API công khai/bảo vệ và bổ sung `setMirrorMode`, `motionSource`, `getMotionSourceForPose`.
 * Phụ thuộc: `./scene/threeSceneSetup.js`, `./rig/organicHumanoidBuilder.js`, `./poses/poseKeyResolver.js`, `./poses/vslPoseCatalog.js`, `./motion/biomechanicalConstraints.js`, `./motion/keyframeTrajectoryEngine.js`, `./motion/springAndSecondaryMotion.js`, `./motion/liveLandmarkMirror.js`, `./motion/vslMotionLibrary.js`.
 */

import {
  detectSoftwareRenderer,
  createThreeSceneContext,
  resizeThreeViewport,
  renderThreeFrame,
  disposeThreeRenderer,
  scheduleAnimationFrame,
  cancelAnimationFrameSafe
} from './scene/threeSceneSetup.js';
import { createOrganicArm, buildOrganicHumanoidSkeleton } from './rig/organicHumanoidBuilder.js';
import { resolvePoseKey, inferPoseNmmTag, expandSequenceTokens } from './poses/poseKeyResolver.js';
import { applyVslSignPose } from './poses/vslPoseCatalog.js';
import {
  curlFinger,
  resetArmToRest,
  resetAvatarToRestPose,
  enforceArmConstraints,
  setForearmTwist
} from './motion/biomechanicalConstraints.js';
import { applyMultiKeyframeMotion } from './motion/keyframeTrajectoryEngine.js';
import {
  capturePoseState,
  blendPoseState,
  applyFacialNmm,
  dampSpring,
  springBlendPoseState,
  applyOrganicSecondaryMotion,
  applyCoarticulationOrSpring,
  advanceSequenceQueue
} from './motion/springAndSecondaryMotion.js';
import { mapLandmarkInputToLivePose, applyLiveHandToRig } from './motion/liveLandmarkMirror.js';
import {
  loadVslMotionLibrary,
  applyVslMotionClip,
  getMotionSourceForPose
} from './motion/vslMotionLibrary.js';

export class ThreeAvatarRenderer {
  static DEFAULT_WORD_DURATION = 1.4;

  constructor(canvas) {
    this.canvas = canvas;
    this.currentPoseKey = 'chao_ban';
    this.isPlaying = false;
    this.isRendering = false;
    this.rafId = null;
    this.speedMultiplier = 1.0;
    this.animTime = 0;
    // Đồng bộ animDuration == wordDuration == 1.4s để triệt tiêu hoàn toàn hiện tượng lệch nhịp (LCM beating drift)
    this.wordDuration = ThreeAvatarRenderer.DEFAULT_WORD_DURATION;
    this.animDuration = ThreeAvatarRenderer.DEFAULT_WORD_DURATION;
    this.lastFrameTime = performance.now();
    this.onFrameChange = null;
    this.liveMirrorEnabled = false;
    this.mirrorMode = false;
    this.liveHandPose = { left: null, right: null };
    this.motionSource = 'procedural';
    this.blinkTime = 0;
    this.isBlinking = false;
    this.breathTime = 0;
    this.sequenceQueue = [];
    this.sequenceIndex = 0;
    this.sequenceTimer = 0;
    this.sequenceLoop = false;
    this.onWordChange = null;
    this.onSequenceComplete = null;
    this.sequenceNmmOverride = null;
    this.transitionFromPose = null;
    this.transitionElapsed = 0;
    this.transitionDuration = 0.24;
    this._restReturnActive = false;
    this._restReturnFromPose = null;
    this._restReturnElapsed = 0;
    this._restReturnDuration = 0.22;
    this._springVelocities = {};
    this.idleTime = 0;

    this._initThree();
    this._buildHumanoidSkeleton();
    this._resetToRestPose();
    this.renderSingleFrame();
  }

  async initialize() {
    // Nạp lười không chặn (non-blocking) thư viện chuyển động 3D video; nếu chưa sẵn sàng tự fallback sang procedural
    void loadVslMotionLibrary().catch(() => {});
    return this;
  }

  _detectSoftwareRenderer() { return detectSoftwareRenderer(this.renderer); }

  _initThree() {
    const { scene, camera, renderer } = createThreeSceneContext(this.canvas, (createdRenderer) => {
      this.renderer = createdRenderer;
      return this._detectSoftwareRenderer();
    });
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
  }

  _buildHumanoidSkeleton() {
    Object.assign(this, buildOrganicHumanoidSkeleton(this.scene, (...args) => this._createArm(...args)));
    this._resetToRestPose();
  }

  _createArm(side, shirtMat, skinMat, skinShadeMat, nailMat) {
    return createOrganicArm(side, shirtMat, skinMat, skinShadeMat, nailMat);
  }

  resize(w, h) { resizeThreeViewport(this.renderer, this.camera, this.canvas, w, h); }

  forceResizeAndRender(poseKey) {
    this.resize();
    if (poseKey) this.playSign(poseKey);
    else this.renderSingleFrame();
  }

  setSpeed(speed) { this.speedMultiplier = Math.max(0.25, Math.min(2.5, speed || 1.0)); }

  /**
   * Lật gương khung nhìn canvas bằng CSS `scaleX(-1)` (tuyệt đối KHÔNG dùng `rootGroup.scale.x = -1` để bảo toàn pháp tuyến & winding Three.js).
   */
  setMirrorMode(enabled) {
    this.mirrorMode = Boolean(enabled);
    if (this.canvas && this.canvas.style) {
      this.canvas.style.transform = this.mirrorMode ? 'scaleX(-1)' : '';
    }
  }

  getMotionSourceForPose(poseKey = this.currentPoseKey) {
    return getMotionSourceForPose(poseKey);
  }

  setLiveMirror(enabled) {
    this.liveMirrorEnabled = Boolean(enabled);
    if (this.liveMirrorEnabled) {
      if (!this.isRendering) this.startRenderLoop();
    } else {
      this.liveHandPose = { left: null, right: null };
      this._resetArmToRest('left');
      this._resetArmToRest('right');
      if (!this.isPlaying) {
        this.renderSingleFrame();
        this.pauseRenderLoop();
      }
    }
  }

  updateLandmarks(input) { this.liveHandPose = mapLandmarkInputToLivePose(input); }

  _applyLiveHand(side, live) {
    const arm = side === 'left' ? this.leftArm : this.rightArm;
    applyLiveHandToRig(arm, side, live, {
      resetArmFn: (s) => this._resetArmToRest(s),
      enforceConstraintsFn: (targetArm, dir) => this._enforceArmConstraints(targetArm, dir)
    });
  }

  _resetArmToRest(side) {
    resetArmToRest(side === 'left' ? this.leftArm : this.rightArm, side, (f, c) => this._curlFinger(f, c));
  }

  playSign(key, options = {}) {
    if (!key) return;
    this.sequenceQueue = [];
    this.sequenceLoop = false;
    this.sequenceNmmOverride = null;
    this._restReturnActive = false;
    this._restReturnFromPose = null;
    this._restReturnElapsed = 0;
    this._springVelocities = {};
    this.currentPoseKey = this._resolvePoseKey(key);
    if (!this.currentPoseKey) {
      this.isPlaying = false;
      this.motionSource = 'procedural';
      this._resetToRestPose();
      this.renderSingleFrame();
      return;
    }
    if (this.rightArm && this.leftArm) {
      this.transitionFromPose = this._capturePoseState();
      this.transitionElapsed = 0;
      this.transitionDuration = 0.20;
    }
    this.motionSource = getMotionSourceForPose(this.currentPoseKey);
    this.currentNmmTag = options.nmmTag || this._inferPoseNmmTag(this.currentPoseKey);
    this.animTime = 0;
    this.lastFrameTime = performance.now();
    this.isPlaying = true;
    this.startRenderLoop();
  }

  _inferPoseNmmTag(poseKey) { return inferPoseNmmTag(poseKey); }

  playSequence(tokens, onWordChange = null, onComplete = null, options = {}) {
    if (!tokens || !Array.isArray(tokens) || tokens.length === 0) return;
    const expanded = expandSequenceTokens(tokens, (tok) => this._resolvePoseKey(tok));
    if (expanded.length === 0) return;

    this._restReturnActive = false;
    this._restReturnFromPose = null;
    this._restReturnElapsed = 0;
    this._springVelocities = {};

    if (this.rightArm && this.leftArm && typeof this._capturePoseState === 'function') {
      this.transitionFromPose = this._capturePoseState();
      this.transitionElapsed = 0;
      this.transitionDuration = 0.22;
    }
    this.sequenceQueue = expanded;
    this.sequenceIndex = 0;
    this.sequenceTimer = 0;
    this.sequenceLoop = Boolean(options.loop);
    this.onWordChange = onWordChange;
    this.onSequenceComplete = onComplete;
    this.currentPoseKey = this.sequenceQueue[0];
    this.motionSource = getMotionSourceForPose(this.currentPoseKey);
    this.sequenceNmmOverride = options.nmmTag || tokens.nmmTag || null;
    this.currentNmmTag = this.sequenceNmmOverride || (typeof this._inferPoseNmmTag === 'function' ? this._inferPoseNmmTag(this.currentPoseKey) : 'neutral');
    this.animTime = 0;
    this.lastFrameTime = performance.now();
    this.isPlaying = true;
    if (typeof this.onWordChange === 'function') {
      this.onWordChange(this.currentPoseKey, 0, this.sequenceQueue.length);
    }
    this.startRenderLoop();
  }

  pause() {
    this.isPlaying = false;
    if (!this.liveMirrorEnabled) {
      this.pauseRenderLoop();
    }
  }

  resume() {
    if (!this.currentPoseKey && (!this.sequenceQueue || this.sequenceQueue.length === 0)) {
      this.isPlaying = false;
      if (!this.liveMirrorEnabled) {
        this.pauseRenderLoop();
      }
      return;
    }
    this.lastFrameTime = performance.now();
    this.isPlaying = true;
    this.startRenderLoop();
  }

  stop() {
    this.isPlaying = false;
    this._restReturnActive = false;
    this._restReturnFromPose = null;
    this._restReturnElapsed = 0;
    this.transitionFromPose = null;
    this._springVelocities = {};
    this.animTime = 0;
    this._resetToRestPose();
    this.renderSingleFrame();
    if (!this.liveMirrorEnabled) {
      this.pauseRenderLoop();
    }
  }

  _renderSteppedPose(nextTime) {
    const poseKey = this.currentPoseKey || this.sequenceQueue?.[this.sequenceIndex] || null;
    if (!poseKey) return;
    const dur = Math.max(0.25, this.animDuration || this.wordDuration || ThreeAvatarRenderer.DEFAULT_WORD_DURATION);
    this.isPlaying = false;
    this.transitionFromPose = null;
    this._restReturnActive = false;
    this._springVelocities = {};
    this.animTime = ((nextTime % dur) + dur) % dur;
    this._applySignPose(poseKey, this.animTime, { skipConstraints: true });
    if (this.motionSource !== 'video_3d') {
      this._applyMultiKeyframeMotion(poseKey, this.animTime);
      this._applyFacialNmm(this.currentNmmTag || 'neutral', this.animTime);
    }
    this._enforceArmConstraints(this.rightArm, 1);
    this._enforceArmConstraints(this.leftArm, -1);
    this.renderSingleFrame();
  }

  stepForward() {
    const dur = Math.max(0.25, this.animDuration || this.wordDuration || ThreeAvatarRenderer.DEFAULT_WORD_DURATION);
    this._renderSteppedPose(this.animTime + dur * 0.20);
  }

  stepBackward() {
    const dur = Math.max(0.25, this.animDuration || this.wordDuration || ThreeAvatarRenderer.DEFAULT_WORD_DURATION);
    this._renderSteppedPose(this.animTime - dur * 0.20);
  }

  startRenderLoop() {
    if (this.isRendering) return;
    this.isRendering = true;
    this.lastFrameTime = performance.now();
    const loop = () => {
      if (!this.isRendering) return;
      this._updateFrame();
      this.rafId = scheduleAnimationFrame(loop);
    };
    this.rafId = scheduleAnimationFrame(loop);
  }

  pauseRenderLoop() {
    this.isRendering = false;
    if (this.rafId) {
      cancelAnimationFrameSafe(this.rafId);
      this.rafId = null;
    }
  }

  renderSingleFrame() { renderThreeFrame(this.renderer, this.scene, this.camera); }

  _resetToRestPose() { resetAvatarToRestPose(this, (side) => this._resetArmToRest(side)); }

  _curlFinger(finger, curlFactor) { curlFinger(finger, curlFactor); }

  _resolvePoseKey(key) { return resolvePoseKey(key); }

  _applySignPose(poseKey, t, options = {}) {
    const cycleDur = Math.max(0.25, this.animDuration || this.wordDuration || ThreeAvatarRenderer.DEFAULT_WORD_DURATION);
    const skipConstraints = Boolean(options.skipConstraints);
    // Đặt sạch góc xoay cẳng tay trước mỗi khung để không rò rỉ giữa các cử chỉ
    if (this.rightArm) setForearmTwist(this.rightArm, 0);
    if (this.leftArm) setForearmTwist(this.leftArm, 0);

    // Ưu tiên Thư viện Chuyển động 3D trích xuất từ video thật (`video_3d`) nếu có clip hợp lệ
    const usedVideo3d = applyVslMotionClip(this, poseKey, t, {
      duration: cycleDur,
      skipConstraints,
      includeCoreVideoOverride: this.preferVideoMotion !== false,
      curlFinger: (f, curl) => this._curlFinger(f, curl),
      resetLeftArm: () => this._resetArmToRest('left'),
      enforceArmConstraints: (arm, side) => this._enforceArmConstraints(arm, side)
    });
    if (usedVideo3d) {
      this.motionSource = 'video_3d';
      return;
    }

    this.motionSource = 'procedural';
    applyVslSignPose(poseKey, t, {
      animDuration: cycleDur,
      rArm: this.rightArm,
      lArm: this.leftArm,
      headGroup: this.headGroup,
      curlFinger: (f, curl) => this._curlFinger(f, curl),
      resetLeftArm: () => this._resetArmToRest('left'),
      resetToRestPose: () => this._resetToRestPose(),
      enforceArmConstraints: skipConstraints ? () => {} : (arm, side) => this._enforceArmConstraints(arm, side)
    });
  }

  _enforceArmConstraints(arm, side) { enforceArmConstraints(arm, side, this.rootGroup); }

  _capturePoseState() { return capturePoseState(this); }

  _blendPoseState(prev, alpha) { blendPoseState(this, prev, alpha); }

  _applyMultiKeyframeMotion(poseKey, t) {
    const cycleDur = Math.max(0.25, this.animDuration || this.wordDuration || ThreeAvatarRenderer.DEFAULT_WORD_DURATION);
    applyMultiKeyframeMotion(this.rightArm, poseKey, t, cycleDur, this.leftArm);
  }

  _applyFacialNmm(nmmTag, t) { applyFacialNmm(this, nmmTag, t); }

  _dampSpring(key, current, target, dt, smoothTime = 0.085) {
    if (!this._springVelocities) this._springVelocities = {};
    return dampSpring(this._springVelocities, key, current, target, dt, smoothTime);
  }

  _springBlendPoseState(prev, dt, smoothTime = 0.085) {
    springBlendPoseState(this, (...args) => this._dampSpring(...args), prev, dt, smoothTime);
  }

  _applyOrganicSecondaryMotion(dt) {
    applyOrganicSecondaryMotion(this, (...args) => this._dampSpring(...args), dt);
  }

  _updateFrame() {
    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    const dt = Math.min(0.1, Math.max(0.001, Number.isFinite(rawDt) ? rawDt : 0.016));
    this.lastFrameTime = now;

    if (this.isPlaying) {
      this.animTime += dt * this.speedMultiplier;
      if (advanceSequenceQueue(this, dt)) return;

      const prevPose = this._capturePoseState();
      this._applySignPose(this.currentPoseKey, this.animTime, { skipConstraints: true });
      // Bỏ qua HUMAN_ENVELOPE khi đang phát clip 3D video thật (`video_3d`)
      if (this.motionSource !== 'video_3d') {
        this._applyMultiKeyframeMotion(this.currentPoseKey, this.animTime);
        this._applyFacialNmm(this.currentNmmTag || 'neutral', this.animTime);
      } else if (this.currentNmmTag && this.currentNmmTag !== 'neutral') {
        this._applyFacialNmm(this.currentNmmTag, this.animTime);
      }
      applyCoarticulationOrSpring(this, prevPose, dt);
      // Gọi enforceArmConstraints 1 lần duy nhất sau khi hoàn tất hòa trộn SLERP/lò xo
      this._enforceArmConstraints(this.rightArm, 1);
      this._enforceArmConstraints(this.leftArm, -1);
      this._applyOrganicSecondaryMotion(dt);
    }

    if (this.liveMirrorEnabled && !this.isPlaying) {
      this._applyLiveHand('left', this.liveHandPose?.left || null);
      this._applyLiveHand('right', this.liveHandPose?.right || null);
    }

    this.renderSingleFrame();
  }

  destroy() {
    this.liveMirrorEnabled = false;
    this.setMirrorMode(false);
    this.stop();
    this.pauseRenderLoop();
    if (this.renderer) {
      disposeThreeRenderer(this.renderer);
      this.renderer = null;
    }
  }
}

export { ThreeAvatarRenderer as SignAvatarRenderer };
