/**
 * lipSyncPlayer.js
 * Bộ điều khiển phát hoạt ảnh khẩu hình 3D đồng bộ với Web Speech API (TTS)
 * hoặc chạy chậm không tiếng (playSilentSlow) cho người khiếm thính.
 */

import {
  NEUTRAL_POSE,
  normalizePose,
  interpolatePose,
  textToVisemeTimeline
} from './vietnameseLipSync.js';

const START_FALLBACK_DELAY_MS = 80;
const LATE_ONSTART_IGNORE_MS = 120;
const BOUNDARY_BACKWARD_TOLERANCE_MS = 60;
const MIN_PLAYBACK_RATIO_FOR_ONEND = 0.55;
const TRANSITION_START_RATIO = 0.65;
const BOUNDARY_NUDGE_FACTOR = 0.72;

export class LipSyncPlayer {
  /**
   * @param {{
   *   renderer?: { setPose?: (pose: Record<string, number>) => void } | null,
   *   tts?: { speak?: Function, stop?: Function } | null,
   *   onStateChange?: ((state: Record<string, any>) => void) | null,
   *   onSyllableChange?: ((syllable: string, frame: Record<string, any>) => void) | null,
   *   nowFn?: (() => number) | null,
   *   rafFn?: ((cb: (ts: number) => void) => any) | null,
   *   cancelRafFn?: ((id: any) => void) | null
   * }} [options]
   */
  constructor({
    renderer = null,
    tts = null,
    onStateChange = null,
    onSyllableChange = null,
    nowFn = null,
    rafFn = null,
    cancelRafFn = null
  } = {}) {
    this.renderer = renderer;
    this.tts = tts;
    this.onStateChange = typeof onStateChange === 'function' ? onStateChange : null;
    this.onSyllableChange = typeof onSyllableChange === 'function' ? onSyllableChange : null;

    this._now =
      typeof nowFn === 'function'
        ? nowFn
        : () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

    this._raf =
      typeof rafFn === 'function'
        ? rafFn
        : (cb) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(cb) : setTimeout(() => cb(this._now()), 16));

    this._cancelRaf =
      typeof cancelRafFn === 'function'
        ? cancelRafFn
        : (id) => (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame(id) : clearTimeout(id));

    this._runId = 0;
    this._playing = false;
    this._animStarted = false;
    this._startedAudio = false;
    this._withAudio = false;
    this._rate = 1.0;
    this._timeline = null;
    this._restPose = normalizePose(NEUTRAL_POSE);
    this._currentPose = normalizePose(NEUTRAL_POSE);
    this._currentTimeMs = 0;
    this._lastTickMs = 0;
    this._activeFrameIndex = -1;
    this._activeLabel = '';
    this._activeSyllable = '';
    this._visitedLabels = [];
    this._rafId = null;
    this._startFallbackTimer = null;
    this._disposed = false;
  }

  /**
   * Phát khẩu hình đồng bộ âm thanh (hoặc chỉ hình ảnh nếu withAudio = false).
   * @param {{ text?: string, lesson?: Record<string, any> | string | null, rate?: number, withAudio?: boolean }} [options]
   */
  play({ text = '', lesson = null, rate = 1.0, withAudio = true } = {}) {
    if (this._disposed) return null;

    // Dừng sạch phiên phát trước đó (không reset nháy về restPose giữa hai lần bấm)
    this.stop({ resetToRest: false });

    const runId = this._runId;
    const timeline = textToVisemeTimeline(text, { rate, lesson });

    this._timeline = timeline;
    this._rate = timeline.rate;
    this._withAudio = Boolean(withAudio);
    this._restPose = normalizePose(timeline.restPose);
    this._playing = true;
    this._animStarted = false;
    this._startedAudio = false;
    this._currentTimeMs = 0;
    this._lastTickMs = this._now();
    this._activeFrameIndex = -1;
    this._activeLabel = '';
    this._activeSyllable = '';
    this._visitedLabels = [];

    this._emitStateChange();

    const beginAnimation = () => {
      if (runId !== this._runId || !this._playing || this._animStarted) return;
      this._clearStartFallbackTimer();
      this._animStarted = true;
      this._lastTickMs = this._now();
      this._applyTime(this._currentTimeMs, runId);
      if (this._playing && runId === this._runId) {
        this._scheduleTick(runId);
      }
    };

    const canSpeak =
      this._withAudio &&
      this.tts &&
      typeof this.tts.speak === 'function' &&
      Boolean(timeline.cleanText);

    if (canSpeak) {
      this._startedAudio = true;

      // Fallback 80ms: đảm bảo miệng LUÔN chuyển động kể cả khi trình duyệt/headless không bắn onstart
      this._startFallbackTimer = setTimeout(() => {
        this._startFallbackTimer = null;
        beginAnimation();
      }, START_FALLBACK_DELAY_MS);

      const prosody = {
        rate: timeline.rate,
        onStart: () => {
          if (runId !== this._runId || !this._playing) return;
          // Một khi timeline đã chạy quá 120ms (qua fallback 80ms), bỏ qua onStart trễ để không giật lùi
          if (this._animStarted && this._currentTimeMs > LATE_ONSTART_IGNORE_MS) return;
          beginAnimation();
        },
        onBoundary: (event) => {
          if (runId !== this._runId || !this._playing) return;
          if (!this._animStarted) {
            beginAnimation();
          }
          this._handleBoundary(event, runId);
        },
        onEnd: () => {
          if (runId !== this._runId || !this._playing) return;
          const minRequiredMs = timeline.totalDurationMs * MIN_PLAYBACK_RATIO_FOR_ONEND;
          if (this._animStarted && this._currentTimeMs >= minRequiredMs) {
            this._finishPlayback(runId);
          } else if (!this._animStarted) {
            beginAnimation();
          }
        },
        onError: () => {
          if (runId !== this._runId || !this._playing) return;
          if (!this._animStarted) {
            beginAnimation();
          }
        }
      };

      try {
        const result = this.tts.speak(timeline.cleanText, 'vi', true, prosody);
        if (result && typeof result.catch === 'function') {
          result.catch(() => {
            if (runId === this._runId && this._playing && !this._animStarted) {
              beginAnimation();
            }
          });
        }
      } catch {
        beginAnimation();
      }
    } else {
      beginAnimation();
    }

    return timeline;
  }

  /**
   * Phát khẩu hình chậm không tiếng (mặc định 0.5x) để người khiếm thính quan sát từng chuyển động môi & lưỡi.
   */
  playSilentSlow({ text = '', lesson = null, rate = 0.5 } = {}) {
    return this.play({ text, lesson, rate, withAudio: false });
  }

  /**
   * Dừng ngay lập tức: hủy RAF, mọi timer, tăng runId bỏ qua callback cũ, và tùy chọn trả về restPose.
   * @param {{ resetToRest?: boolean }} [options]
   */
  stop({ resetToRest = true } = {}) {
    this._runId += 1;

    this._clearRaf();
    this._clearStartFallbackTimer();

    const wasPlaying = this._playing;
    const hadAudio = this._startedAudio;

    this._playing = false;
    this._animStarted = false;
    this._startedAudio = false;

    if (hadAudio && this.tts && typeof this.tts.stop === 'function') {
      try {
        this.tts.stop();
      } catch {}
    }

    if (resetToRest) {
      this._currentPose = normalizePose(this._restPose);
      this._pushPoseToRenderer(this._currentPose);
    }

    if (wasPlaying) {
      this._emitStateChange();
    }
  }

  isPlaying() {
    return this._playing;
  }

  getDebugState() {
    return {
      playing: this._playing,
      rate: this._rate,
      withAudio: this._withAudio,
      currentTimeMs: Math.round(this._currentTimeMs),
      totalDurationMs: this._timeline ? Math.round(this._timeline.totalDurationMs) : 0,
      activeFrameIndex: this._activeFrameIndex,
      activeLabel: this._activeLabel,
      activeSyllable: this._activeSyllable,
      currentPose: { ...this._currentPose },
      frameCount: this._timeline ? this._timeline.frames.length : 0,
      visitedLabels: [...this._visitedLabels]
    };
  }

  dispose() {
    this.stop({ resetToRest: false });
    this._disposed = true;
    this.renderer = null;
    this.tts = null;
    this.onStateChange = null;
    this.onSyllableChange = null;
  }

  _clearRaf() {
    if (this._rafId !== null) {
      try {
        this._cancelRaf(this._rafId);
      } catch {}
      this._rafId = null;
    }
  }

  _clearStartFallbackTimer() {
    if (this._startFallbackTimer !== null) {
      clearTimeout(this._startFallbackTimer);
      this._startFallbackTimer = null;
    }
  }

  _scheduleTick(runId) {
    this._clearRaf();
    this._rafId = this._raf((ts) => {
      this._rafId = null;
      if (runId !== this._runId || !this._playing) return;

      const now = Number.isFinite(ts) ? ts : this._now();
      const rawDt = now - this._lastTickMs;
      const dt = Number.isFinite(rawDt) ? Math.max(0, Math.min(rawDt, 200)) : 16;
      this._lastTickMs = now;
      this._currentTimeMs += dt;

      if (!this._timeline || this._currentTimeMs >= this._timeline.totalDurationMs) {
        // Đảm bảo frame cuối cùng được ghi nhận trước khi kết thúc
        if (this._timeline && this._timeline.frames.length > 0) {
          this._applyTime(this._timeline.totalDurationMs - 0.001, runId);
        }
        this._finishPlayback(runId);
        return;
      }

      this._applyTime(this._currentTimeMs, runId);

      if (this._playing && runId === this._runId) {
        this._scheduleTick(runId);
      }
    });
  }

  _handleBoundary(event, runId) {
    if (!this._timeline || !this._timeline.frames.length) return;
    const charIndex = event && typeof event.charIndex === 'number' ? event.charIndex : -1;
    if (!Number.isFinite(charIndex) || charIndex < 0) return;

    const frames = this._timeline.frames;
    let matchedFrame = frames.find((f) => f.charIndex === charIndex && f.label !== 'pause');
    if (!matchedFrame) {
      for (let i = frames.length - 1; i >= 0; i--) {
        if (frames[i].charIndex <= charIndex && frames[i].label !== 'pause') {
          matchedFrame = frames[i];
          break;
        }
      }
    }
    if (!matchedFrame) return;

    const targetMs = matchedFrame.startMs;
    // Giữ tiến trình thuận chiều: không bao giờ kéo lùi về âm tiết trước hoặc lùi quá 60ms
    if (targetMs < this._currentTimeMs - BOUNDARY_BACKWARD_TOLERANCE_MS) return;
    const activeFrame = this._activeFrameIndex >= 0 ? frames[this._activeFrameIndex] : null;
    if (activeFrame && matchedFrame.charIndex < activeFrame.charIndex) return;

    const nudgedMs = this._currentTimeMs + (targetMs - this._currentTimeMs) * BOUNDARY_NUDGE_FACTOR;
    this._currentTimeMs = Math.max(0, Math.min(this._timeline.totalDurationMs, nudgedMs));
    this._lastTickMs = this._now();
    this._applyTime(this._currentTimeMs, runId);
  }

  _applyTime(timeMs, runId) {
    if (runId !== this._runId || !this._timeline || !this._timeline.frames.length) return;

    const frames = this._timeline.frames;
    const clampedMs = Math.max(0, Math.min(timeMs, this._timeline.totalDurationMs));

    let idx = frames.length - 1;
    for (let i = 0; i < frames.length; i++) {
      if (clampedMs >= frames[i].startMs && clampedMs < frames[i].endMs) {
        idx = i;
        break;
      }
    }

    const curr = frames[idx];
    const nextPose = idx + 1 < frames.length ? frames[idx + 1].pose : this._restPose;
    const frameDur = Math.max(1, curr.endMs - curr.startMs);
    const progress = Math.max(0, Math.min(1, (clampedMs - curr.startMs) / frameDur));

    let pose;
    if (progress <= TRANSITION_START_RATIO) {
      pose = normalizePose(curr.pose);
    } else {
      const blendT = (progress - TRANSITION_START_RATIO) / (1 - TRANSITION_START_RATIO);
      pose = interpolatePose(curr.pose, nextPose, blendT, { smooth: true });
    }

    this._activeFrameIndex = idx;
    this._activeLabel = curr.label;
    if (curr.label && this._visitedLabels[this._visitedLabels.length - 1] !== curr.label) {
      this._visitedLabels.push(curr.label);
    }

    if (curr.syllable !== this._activeSyllable) {
      this._activeSyllable = curr.syllable;
      if (curr.syllable && this.onSyllableChange) {
        try {
          this.onSyllableChange(curr.syllable, curr);
        } catch {}
      }
    }

    this._currentPose = pose;
    this._pushPoseToRenderer(pose);
  }

  _finishPlayback(runId) {
    if (runId !== this._runId) return;
    this._clearRaf();
    this._clearStartFallbackTimer();

    this._playing = false;
    this._animStarted = false;
    this._startedAudio = false;
    this._currentTimeMs = this._timeline ? this._timeline.totalDurationMs : 0;
    this._currentPose = normalizePose(this._restPose);
    this._pushPoseToRenderer(this._currentPose);
    this._emitStateChange();
  }

  _pushPoseToRenderer(pose) {
    if (this.renderer && typeof this.renderer.setPose === 'function') {
      try {
        this.renderer.setPose(pose);
      } catch {}
    }
  }

  _emitStateChange() {
    if (this.onStateChange) {
      try {
        this.onStateChange(this.getDebugState());
      } catch {}
    }
  }
}
