/**
 * VRMAvatarEngine: Adapter that provides the VRM interface using the existing ThreeAvatarRenderer
 * This provides the interface expected by signAvatar.js
 */

import { ThreeAvatarRenderer as SignAvatarRenderer } from './threeAvatarRenderer.js';

/**
 * Adapter class that provides the VRMAvatarEngine interface expected by signAvatar.js
 * Maps: initialize() -> initialize(), playSign() -> playSign(), etc.
 */
export class VRMAvatarEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.engine = new SignAvatarRenderer(canvas);
  }

  async initialize() {
    // ThreeAvatarRenderer initializes in constructor
    return this;
  }

  playSign(poseKey) {
    this.engine.playSign(poseKey);
  }

  playSequence(tokens, onWordChange, onComplete) {
    this.engine.playSequence(tokens, onWordChange, onComplete);
  }

  resize(w, h) {
    this.engine.resize(w, h);
  }

  /**
   * Nhan landmark MediaPipe (21 khop) de avatar 3D bam theo tay that.
   * @param {null | {leftHand?: Array, rightHand?: Array, mirrored?: boolean}} input
   */
  updateLandmarks(input) {
    if (this.engine && typeof this.engine.updateLandmarks === 'function') {
      this.engine.updateLandmarks(input);
    }
  }

  /** Bat/tat che do avatar "phong hien" (uu tien tay that khi avatar khong phat ky hieu) */
  setLiveMirror(enabled) {
    if (this.engine && typeof this.engine.setLiveMirror === 'function') {
      this.engine.setLiveMirror(enabled);
    }
  }

  stop() {
    this.engine.stop();
  }

  destroy() {
    this.engine.destroy?.();
  }

  // Expose the underlying engine for advanced usage
  getEngine() {
    return this.engine;
  }
}

// Also export the original renderer for direct usage
export { SignAvatarRenderer as ThreeAvatarRenderer };