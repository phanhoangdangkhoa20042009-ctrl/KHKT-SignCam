/**
 * SignCam Articulated Volumetric Humanoid Companion Avatar Renderer
 * Thiết kế mới: "Có da thịt hơn, dày dặn hơn" (Warm, fleshy, volumetric humanoid companion)
 * - Tông màu da hồng hào ấm áp (Warm Peach Skin: #FED7AA / #FDBA74 / #FFF7ED)
 * - Khuôn mặt biểu cảm thân thiện: Mắt to long lanh có ánh sao phản chiếu, má hồng phấn, khuôn miệng mỉm cười
 * - Thân hình mặc áo hoodie ấm áp, có độ dày dặn 3D (Volumetric Cozy Hoodie)
 * - Cánh tay & 5 ngón tay mũm mĩm, đầy đặn, khớp xương rõ ràng, cử chỉ thủ ngữ trực quan dễ học
 * 
 * VRM Integration: Uses VRMAvatarEngine for VRM 1.0 humanoid avatar with MediaPipe/Kalidokit retargeting
 */

import { SIGN_AVATAR_POSES, HandShapes } from '../../data/signLibrary.js';
// VRMAvatarRenderer nạp lười qua dynamic import() trong _loadVRMEngine(),
// để vendor-three/vrm không bị kéo vào main chunk lúc mở app.

export const ALLOWED_PLAYBACK_SPEEDS = Object.freeze([0.5, 0.75, 1.0]);

const MIN_PLAYBACK_SPEED = 0.25;
const MAX_PLAYBACK_SPEED = 2.0;

function sanitizePlaybackSpeed(speed) {
  if (speed === null || speed === undefined || typeof speed === 'boolean') {
    return 1.0;
  }
  if (typeof speed === 'string' && speed.trim() === '') {
    return 1.0;
  }
  const parsed = Number(speed);
  if (!Number.isFinite(parsed)) {
    return 1.0;
  }
  const clamped = Math.max(MIN_PLAYBACK_SPEED, Math.min(MAX_PLAYBACK_SPEED, parsed));
  return Math.round(clamped * 100) / 100;
}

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
    this.canvas.width = w;
    this.canvas.height = h;
    this.render();
  }

  forceResizeAndRender(poseKey) {
    const canvas = this.canvas;
    if (!canvas) return;
    const w = canvas.clientWidth || canvas.offsetWidth || 480;
    const h = canvas.clientHeight || canvas.offsetHeight || 360;
    if (this.vrmEngine) {
      if (w > 0) this.vrmEngine.resize(w, h);
      if (poseKey) this.vrmEngine.playSign(poseKey);
      else this.vrmEngine.stop();
      return;
    }
    if (this._vrmLoadPromise && !this._vrmFailed) {
      this._vrmLoadPromise.then((engine) => {
        if (engine) {
          const cw = canvas.clientWidth || canvas.offsetWidth || 480;
          const ch = canvas.clientHeight || canvas.offsetHeight || 360;
          if (cw > 0) engine.resize(cw, ch);
          if (poseKey) engine.playSign(poseKey);
          else engine.stop();
        } else {
          if (w > 0) { this.canvas.width = w; this.canvas.height = h; }
          if (poseKey) this.playSign(poseKey); else this.renderRest();
        }
      }).catch(() => {
        if (w > 0) { this.canvas.width = w; this.canvas.height = h; }
        this.renderRest();
      });
      return;
    }
    if (w > 0) { this.canvas.width = w; this.canvas.height = h; }
    if (poseKey) this.playSign(poseKey);
    else this.renderRest();
  }

  _syncSpeedToVrmEngine() {
    if (!this.vrmEngine) return;
    if (typeof this.vrmEngine.setSpeed === 'function') {
      this.vrmEngine.setSpeed(this.playbackSpeed);
    } else if (this.vrmEngine.engine && typeof this.vrmEngine.engine.setSpeed === 'function') {
      this.vrmEngine.engine.setSpeed(this.playbackSpeed);
    }
  }

  _applyMirrorToCanvas() {
    if (this.vrmEngine) {
      if (typeof this.vrmEngine.setMirrorMode === 'function') {
        this.vrmEngine.setMirrorMode(this.mirrorMode);
      } else if (this.vrmEngine.engine && typeof this.vrmEngine.engine.setMirrorMode === 'function') {
        this.vrmEngine.engine.setMirrorMode(this.mirrorMode);
      }
    }
    if (!this.canvas) return;
    if (this.canvas.dataset) {
      this.canvas.dataset.mirrorMode = this.mirrorMode ? 'true' : 'false';
    }
    if (this.canvas.style) {
      // 3D WebGL (VRM): lật sạch trên <canvas>, không ảnh hưởng chữ overlay HTML bên ngoài.
      // 2D Canvas fallback: lật trực tiếp qua ctx.translate/ctx.scale để giữ chữ gợi ý đọc được.
      this.canvas.style.transform = this.vrmEngine && this.mirrorMode ? 'scaleX(-1)' : '';
    }
  }

  _getStepIntervalMs(pose) {
    const baseDuration = pose?.frames?.[0]?.duration || 450;
    return Math.max(16, Math.round(baseDuration / this.playbackSpeed));
  }

  _startAnimTimer(pose) {
    if (this.animTimer) {
      clearInterval(this.animTimer);
      this.animTimer = null;
    }

    const stepInterval = this._getStepIntervalMs(pose);

    this.animTimer = setInterval(() => {
      const p = SIGN_AVATAR_POSES[this.currentPoseKey];
      if (p && p.frames && p.frames.length > 0) {
        this.frameIndex = (this.frameIndex + 1) % p.frames.length;
        if (this.onFrameChange) {
          this.onFrameChange(this.frameIndex, p.frames[this.frameIndex]);
        }
        this.render();
      }
    }, stepInterval);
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
    return this.playbackSpeed;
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
    return this.mirrorMode;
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
    if (!key) return null;
    if (SIGN_AVATAR_POSES[key]) return key;
    // Phase 2 fix: giu token fingerspelling letter_* nhu ban engine Three, khong tra null lam mat chu cai.
    const rawLower = String(key).toLowerCase().trim();
    if (rawLower.startsWith('letter_') || rawLower.startsWith('chu_')) {
      const char = rawLower.replace(/^(?:letter_|chu_)/, '').trim().toLowerCase();
      if (char) return `letter_${char}`;
    }

    // Bo dau tieng Viet truoc khi so sanh: 'cam on' -> 'cam_on', 'doi bung' -> 'doi_bung'.
    // Day la diem khac voi ban Three (da co normalize NFD) khien test cu xanh gia.
    const lower = String(key)
      .toLowerCase()
      .trim()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9\s_]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const underscored = lower.replace(/ /g, '_');
    if (SIGN_AVATAR_POSES[underscored]) return underscored;
    // Alias dictionary
    const aliases = {
      'ok': 'tuyet_voi',
      'tuyet_voi': 'tuyet_voi',
      'thumb_up': 'dong_y',
      'dong_y': 'dong_y',
      'like': 'dong_y',
      'thumb_down': 'khong_dong_y',
      'khong_dong_y': 'khong_dong_y',
      'iloveyou': 'yeu_thuong',
      'ily': 'yeu_thuong',
      'yeu_thuong': 'yeu_thuong',
    'yeu_ban': 'yeu_thuong',
    'toi_yeu_ban': 'yeu_thuong',
      'call_me': 'khoe_khong',
      'can_nuoc': 'uong_nuoc',
      'uong_nuoc': 'uong_nuoc',
      'doi_bung': 'doi_bung',
      'an_com': 'doi_bung',
      'muon_an': 'doi_bung',
      'xin_chao': 'chao_ban',
      'hello': 'chao_ban',
      'chao_ban': 'chao_ban',
      'cam_on': 'cam_on',
      'thank_you': 'cam_on',
      'thanks': 'cam_on',
      'xin_loi': 'xin_loi',
      'sorry': 'xin_loi',
      'tam_biet': 'tam_biet',
      'goodbye': 'tam_biet',
      'bye': 'tam_biet',
      'khoe_khong': 'khoe_khong',
      'ten_gi': 'ten_gi',
      'rat_vui': 'rat_vui',
      've_sinh': 've_sinh',
      'toilet': 've_sinh',
      'wc': 've_sinh',
      'nghi_ngoi': 'nghi_ngoi',
      'di_ngu': 'nghi_ngoi',
      'sleep': 'nghi_ngoi',
      'troi_nong': 'troi_nong',
      'hot': 'troi_nong',
      'troi_lanh': 'troi_lanh',
      'cold': 'troi_lanh',
      'giup_do': 'giup_do',
      'help': 'giup_do',
      'cuu_toi': 'cuu_toi',
      'sos': 'cuu_toi',
      'dau_met': 'dau_met',
      'dau_dau': 'dau_met',
      'sick': 'dau_met',
      'uong_thuoc': 'uong_thuoc',
      'medicine': 'uong_thuoc',
      'di_benh_vien': 'di_benh_vien',
      'hospital': 'di_benh_vien',
      'o_dau': 'o_dau',
      'where': 'o_dau',
      'bao_nhieu_tien': 'bao_nhieu_tien',
      'price': 'bao_nhieu_tien',
      'dung_lai': 'dung_lai',
      'stop': 'dung_lai',
      'co_len': 'co_len',
      'fighting': 'co_len',
      'binh_tinh': 'binh_tinh',
      'calm': 'binh_tinh',
      'bo_oi': 'bo_oi'
    };

    if (aliases[underscored]) return aliases[underscored];
    if (aliases[lower]) return aliases[lower];

    // Fuzzy keyword search in Vietnamese text — Phase 2: chỉ khớp theo ranh giới từ, không khớp chuỗi con.
    const padded = ' ' + lower + ' ';
    for (const [alias, targetKey] of Object.entries(aliases)) {
      const aliasSpaced = alias.replace(/_/g, ' ');
      if (padded.includes(' ' + aliasSpaced + ' ') || padded.includes(' ' + alias + ' ')) {
        return targetKey;
      }
    }

    return null;
  }

  playSign(phraseKey) {
    const resolvedKey = this._resolvePoseKey(phraseKey);
    if (!resolvedKey) { this.currentPoseKey = null; this.isPlaying = false; if (this.vrmEngine) this.vrmEngine.stop(); this.renderRest(); return; }
    this.currentPoseKey = resolvedKey;
    this.isPlaying = true;

    if (this.vrmEngine) {
      this.vrmEngine.playSign(resolvedKey);
      return;
    }
    // VRM chưa nạp xong: chạy ngay ngã rẽ 2D đồng bộ để giữ hợp đồng sync cũ,
    // _loadVRMEngine() vẫn chạy nền và sẽ tiếp quản + phát lại pose khi xong.
    this._loadVRMEngine();

    const pose = SIGN_AVATAR_POSES[resolvedKey] || SIGN_AVATAR_POSES['chao_ban'];
    this.frameIndex = 0;

    this._startAnimTimer(pose);

    this.render();
  }

  playSequence(tokens, onWordChange, onComplete) {
    this.isPlaying = true;
    if (this._sequenceTimer) {
      clearTimeout(this._sequenceTimer);
      this._sequenceTimer = null;
    }
    if (this.vrmEngine && typeof this.vrmEngine.playSequence === 'function') {
      const syncOnWordChange = (poseKey, idx, total) => {
        this.currentPoseKey = poseKey;
        if (onWordChange) onWordChange(poseKey, idx, total);
      };
      if (tokens && tokens.length > 0) this.currentPoseKey = this._resolvePoseKey(tokens[0]);
      return this.vrmEngine.playSequence(tokens, syncOnWordChange, onComplete);
    }
    // Chưa có VRM: chạy ngay ngã rẽ 2D đồng bộ, không chờ promise.
    // _loadVRMEngine() chạy nền, khi xong sẽ tiếp quản pose hiện tại.
    this._loadVRMEngine();
    if (!tokens || tokens.length === 0) {
      if (onComplete) onComplete();
      return;
    }
    let idx = 0;
    const playNext = () => {
      if (idx >= tokens.length) {
        this._sequenceTimer = null;
        if (onComplete) onComplete();
        return;
      }
      const token = tokens[idx];
      this.playSign(token);
      if (onWordChange) onWordChange(token, idx, tokens.length);
      idx++;
      this._sequenceTimer = setTimeout(playNext, Math.round(1800 / this.playbackSpeed));
    };
    playNext();
  }

  stepForward() {
    if (this.vrmEngine) {
      this.vrmEngine.stepForward();
      return;
    }
    const p = SIGN_AVATAR_POSES[this.currentPoseKey];
    if (!p || !p.frames) return;
    this.pause();
    this.frameIndex = (this.frameIndex + 1) % p.frames.length;
    if (this.onFrameChange) this.onFrameChange(this.frameIndex, p.frames[this.frameIndex]);
    this.render();
  }

  stepBackward() {
    if (this.vrmEngine) {
      this.vrmEngine.stepBackward();
      return;
    }
    const p = SIGN_AVATAR_POSES[this.currentPoseKey];
    if (!p || !p.frames) return;
    this.pause();
    this.frameIndex = (this.frameIndex - 1 + p.frames.length) % p.frames.length;
    if (this.onFrameChange) this.onFrameChange(this.frameIndex, p.frames[this.frameIndex]);
    this.render();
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
    if (this.vrmEngine || !this.ctx || !this.canvas) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2 - 6;

    this._drawBackgroundGrid(w, h);
    ctx.save();
    if (this.mirrorMode) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    this._drawBody(cx, cy);
    this._drawArm(cx - 52, cy - 8, cx - 74, cy + 74, '#38BDF8', HandShapes.REST, 0, false);
    this._drawArm(cx + 52, cy - 8, cx + 74, cy + 74, '#A855F7', HandShapes.REST, 0, true);
    ctx.restore();
  }

  render() {
    if (this.vrmEngine || !this.ctx || !this.canvas) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2 - 6;

    this._drawBackgroundGrid(w, h);

    const poseData = SIGN_AVATAR_POSES[this.currentPoseKey];
    const frame = poseData && poseData.frames
      ? (poseData.frames[this.frameIndex] || poseData.frames[0])
      : null;

    ctx.save();
    if (this.mirrorMode) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    this._drawBody(cx, cy);

    if (!frame) {
      ctx.restore();
      return;
    }

    // Tọa độ tay trái
    const lx = cx + (frame.lHand.x * w * 0.48);
    const ly = cy + (frame.lHand.y * h * 0.48);
    this._drawArm(cx - 52, cy - 8, lx, ly, '#38BDF8', frame.lHand.shape || HandShapes.REST, frame.lHand.angle || 0, false);

    // Tọa độ tay phải (chủ đạo)
    const rx = cx + (frame.rHand.x * w * 0.48);
    const ry = cy + (frame.rHand.y * h * 0.48);
    this._drawArm(cx + 52, cy - 8, rx, ry, '#A855F7', frame.rHand.shape || HandShapes.OPEN, frame.rHand.angle || 0, true);

    // Quỹ đạo chuyển động
    if (this.showTrajectory && poseData.frames.length > 1) {
      this._drawMotionArrow(poseData.frames, cx, cy, w, h);
    }
    ctx.restore();

    // Gợi ý động tác (vẽ ngoài phép lật gương để chữ không bị ngược)
    if (frame.hint) {
      this._drawHintBanner(frame.hint, w, h);
    }
  }

  _drawBackgroundGrid(w, h) {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 20; x < w; x += 30) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 20; y < h; y += 30) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Vẽ đầu và thân hình dày dặn, có da thịt (Volumetric Fleshy Humanoid Companion)
   */
  _drawBody(cx, cy, scaleFactor = 1.0) {
    const ctx = this.ctx;
    ctx.save();

    // 1. CỔ DÀY DẶN (Warm Flesh Neck)
    ctx.beginPath();
    ctx.roundRect(cx - 16 * scaleFactor, cy - 44 * scaleFactor, 32 * scaleFactor, 22 * scaleFactor, 8 * scaleFactor);
    const neckGrad = ctx.createLinearGradient(cx - 16, cy - 44, cx + 16, cy - 22);
    neckGrad.addColorStop(0, '#FDBA74');
    neckGrad.addColorStop(1, '#FED7AA');
    ctx.fillStyle = neckGrad;
    ctx.fill();
    ctx.lineWidth = 2 * scaleFactor;
    ctx.strokeStyle = '#EA580C';
    ctx.stroke();

    // 2. THÂN HÌNH ÁO HOODIE DÀY DẶN (Cozy Volumetric Indigo Hoodie)
    ctx.beginPath();
    ctx.roundRect(cx - 56 * scaleFactor, cy - 28 * scaleFactor, 112 * scaleFactor, 105 * scaleFactor, 24 * scaleFactor);
    const bodyGrad = ctx.createLinearGradient(cx - 56 * scaleFactor, cy - 28 * scaleFactor, cx + 56 * scaleFactor, cy + 77 * scaleFactor);
    bodyGrad.addColorStop(0, '#4338CA'); // Indigo ấm áp
    bodyGrad.addColorStop(0.5, '#3730A3');
    bodyGrad.addColorStop(1, '#1E1B4B');
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.lineWidth = 2.5 * scaleFactor;
    ctx.strokeStyle = '#6366F1';
    ctx.stroke();

    // Cổ áo hoodie dày dặn (Hoodie Collar Fold)
    ctx.beginPath();
    ctx.ellipse(cx, cy - 26 * scaleFactor, 28 * scaleFactor, 12 * scaleFactor, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#312E81';
    ctx.fill();
    ctx.lineWidth = 2 * scaleFactor;
    ctx.strokeStyle = '#818CF8';
    ctx.stroke();

    // Dây rút áo hoodie (White Drawstrings with Beads)
    ctx.strokeStyle = '#F1F5F9';
    ctx.lineWidth = 2.5 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(cx - 10 * scaleFactor, cy - 20 * scaleFactor);
    ctx.quadraticCurveTo(cx - 14 * scaleFactor, cy + 2 * scaleFactor, cx - 11 * scaleFactor, cy + 18 * scaleFactor);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + 10 * scaleFactor, cy - 20 * scaleFactor);
    ctx.quadraticCurveTo(cx + 14 * scaleFactor, cy + 2 * scaleFactor, cx + 11 * scaleFactor, cy + 18 * scaleFactor);
    ctx.stroke();

    // Hạt dây rút
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(cx - 11 * scaleFactor, cy + 19 * scaleFactor, 3.5 * scaleFactor, 0, Math.PI * 2);
    ctx.arc(cx + 11 * scaleFactor, cy + 19 * scaleFactor, 3.5 * scaleFactor, 0, Math.PI * 2);
    ctx.fill();

    // Huy hiệu trái tim / bàn tay SignCam trên ngực áo
    ctx.beginPath();
    ctx.arc(cx - 26 * scaleFactor, cy + 6 * scaleFactor, 9 * scaleFactor, 0, Math.PI * 2);
    ctx.fillStyle = '#38BDF8';
    ctx.shadowColor = '#38BDF8';
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    // Khớp vai tròn dày dặn (Broad Rounded Shoulders)
    ctx.beginPath();
    ctx.arc(cx - 52 * scaleFactor, cy - 8 * scaleFactor, 16 * scaleFactor, 0, Math.PI * 2);
    ctx.arc(cx + 52 * scaleFactor, cy - 8 * scaleFactor, 16 * scaleFactor, 0, Math.PI * 2);
    ctx.fillStyle = '#4F46E5';
    ctx.fill();
    ctx.lineWidth = 2 * scaleFactor;
    ctx.strokeStyle = '#818CF8';
    ctx.stroke();

    // 3. ĐẦU VÀ KHUÔN MẶT CÓ DA THỊT (Fleshy Expressive Head & Face)
    // Tóc / mũ phong cách hiện đại
    ctx.beginPath();
    ctx.arc(cx, cy - 78 * scaleFactor, 36 * scaleFactor, Math.PI * 0.8, Math.PI * 2.2);
    ctx.fillStyle = '#1E293B';
    ctx.fill();

    // Khuôn mặt bầu bĩnh, mềm mại (Soft Peach Face)
    ctx.beginPath();
    ctx.arc(cx, cy - 72 * scaleFactor, 33 * scaleFactor, 0, Math.PI * 2);
    const faceGrad = ctx.createRadialGradient(
      cx - 6 * scaleFactor, cy - 80 * scaleFactor, 4 * scaleFactor,
      cx, cy - 72 * scaleFactor, 33 * scaleFactor
    );
    faceGrad.addColorStop(0, '#FFF7ED'); // Ánh sáng ấm
    faceGrad.addColorStop(0.5, '#FED7AA'); // Da hồng tự nhiên
    faceGrad.addColorStop(1, '#FDBA74'); // Đổ bóng nhẹ
    ctx.fillStyle = faceGrad;
    ctx.fill();
    ctx.lineWidth = 2.5 * scaleFactor;
    ctx.strokeStyle = '#EA580C';
    ctx.stroke();

    // Tai hai bên mũm mĩm
    ctx.beginPath();
    ctx.arc(cx - 33 * scaleFactor, cy - 72 * scaleFactor, 7 * scaleFactor, 0, Math.PI * 2);
    ctx.arc(cx + 33 * scaleFactor, cy - 72 * scaleFactor, 7 * scaleFactor, 0, Math.PI * 2);
    ctx.fillStyle = '#FED7AA';
    ctx.fill();
    ctx.lineWidth = 2 * scaleFactor;
    ctx.strokeStyle = '#EA580C';
    ctx.stroke();

    // Má hồng phấn (Soft Rosy Blush Chunks)
    ctx.fillStyle = 'rgba(244, 63, 94, 0.45)';
    ctx.beginPath();
    ctx.ellipse(cx - 18 * scaleFactor, cy - 65 * scaleFactor, 8 * scaleFactor, 4.5 * scaleFactor, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 18 * scaleFactor, cy - 65 * scaleFactor, 8 * scaleFactor, 4.5 * scaleFactor, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lông mày biểu cảm (Expressive Arched Eyebrows)
    ctx.strokeStyle = '#431407';
    ctx.lineWidth = 2.2 * scaleFactor;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 20 * scaleFactor, cy - 84 * scaleFactor);
    ctx.quadraticCurveTo(cx - 13 * scaleFactor, cy - 88 * scaleFactor, cx - 6 * scaleFactor, cy - 84 * scaleFactor);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + 6 * scaleFactor, cy - 84 * scaleFactor);
    ctx.quadraticCurveTo(cx + 13 * scaleFactor, cy - 88 * scaleFactor, cx + 20 * scaleFactor, cy - 84 * scaleFactor);
    ctx.stroke();

    // Đôi mắt to tròn long lanh có hồn (Big Sparkling Anime Eyes)
    const eyeY = cy - 74 * scaleFactor;

    // Tròng mắt trái
    ctx.beginPath();
    ctx.ellipse(cx - 12 * scaleFactor, eyeY, 6.5 * scaleFactor, 8.5 * scaleFactor, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#0F172A';
    ctx.fill();
    // Mống mắt màu biển sâu
    ctx.beginPath();
    ctx.arc(cx - 12 * scaleFactor, eyeY + 2 * scaleFactor, 4.5 * scaleFactor, 0, Math.PI * 2);
    ctx.fillStyle = '#2563EB';
    ctx.fill();
    // Điểm phản chiếu ánh sáng (Twinkle stars)
    ctx.beginPath();
    ctx.arc(cx - 14 * scaleFactor, eyeY - 2 * scaleFactor, 2.5 * scaleFactor, 0, Math.PI * 2);
    ctx.arc(cx - 10 * scaleFactor, eyeY + 4 * scaleFactor, 1.2 * scaleFactor, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Tròng mắt phải
    ctx.beginPath();
    ctx.ellipse(cx + 12 * scaleFactor, eyeY, 6.5 * scaleFactor, 8.5 * scaleFactor, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#0F172A';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 12 * scaleFactor, eyeY + 2 * scaleFactor, 4.5 * scaleFactor, 0, Math.PI * 2);
    ctx.fillStyle = '#2563EB';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 10 * scaleFactor, eyeY - 2 * scaleFactor, 2.5 * scaleFactor, 0, Math.PI * 2);
    ctx.arc(cx + 14 * scaleFactor, eyeY + 4 * scaleFactor, 1.2 * scaleFactor, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Chóp mũi nhỏ nhắn đáng yêu
    ctx.beginPath();
    ctx.arc(cx, cy - 67 * scaleFactor, 2 * scaleFactor, 0, Math.PI * 2);
    ctx.fillStyle = '#F97316';
    ctx.fill();

    // Nụ cười rạng rỡ, thân thiện (Warm Smiling Mouth)
    ctx.beginPath();
    ctx.arc(cx, cy - 58 * scaleFactor, 8.5 * scaleFactor, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.fillStyle = '#BE123C';
    ctx.fill();
    ctx.lineWidth = 2 * scaleFactor;
    ctx.strokeStyle = '#881337';
    ctx.stroke();

    // Răng trắng nhỏ khi cười
    ctx.beginPath();
    ctx.arc(cx, cy - 58 * scaleFactor, 5 * scaleFactor, 0.25 * Math.PI, 0.75 * Math.PI);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    ctx.restore();
  }

  /**
   * Vẽ cánh tay dày dặn, có da thịt mềm mại và tay áo ấm áp
   */
  _drawArm(shoulderX, shoulderY, handX, handY, color, handShape, wristAngle, isRightHand) {
    const ctx = this.ctx;
    ctx.save();

    const dx = handX - shoulderX;
    const dy = handY - shoulderY;
    const armLen = Math.hypot(dx, dy);

    const bendSign = isRightHand ? 1 : -1;
    const midX = (shoulderX + handX) / 2;
    const midY = (shoulderY + handY) / 2;
    const elbowOffset = Math.max(18, Math.min(38, 48 - armLen * 0.16));

    const elbowX = midX + (bendSign * elbowOffset);
    const elbowY = midY + 12;

    // 1. CÁNH TAY TRÊN: Tay áo hoodie phồng dày dặn (26px)
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(elbowX, elbowY);
    ctx.lineWidth = 26;
    ctx.strokeStyle = '#4338CA';
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.lineWidth = 20;
    ctx.strokeStyle = '#4F46E5';
    ctx.stroke();

    // Bo chun tay áo (Hoodie Sleeve Cuff)
    ctx.beginPath();
    ctx.arc(elbowX, elbowY, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#312E81';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#818CF8';
    ctx.stroke();

    // 2. CẲNG TAY: Cánh tay da thịt hồng hào tự nhiên (22px)
    ctx.beginPath();
    ctx.moveTo(elbowX, elbowY);
    ctx.lineTo(handX, handY);
    ctx.lineWidth = 22;
    ctx.strokeStyle = '#EA580C'; // Viền da ấm
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.lineWidth = 18;
    ctx.strokeStyle = '#FED7AA'; // Màu da ấm peach
    ctx.stroke();

    // Đánh dấu cổ tay avatar (Wrist marker indicator, chỉ là điểm vẽ canvas, không phải phần cứng)
    ctx.beginPath();
    ctx.arc(handX, handY, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#1E293B';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = color;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(handX, handY, 5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    // 3. VẼ BÀN TAY VÀ 5 NGÓN TAY CÓ DA THỊT, MŨM MĨM, RÕ RÀNG
    this._drawDetailedHand(handX, handY, handShape, wristAngle, isRightHand, color);

    ctx.restore();
  }

  /**
   * Bộ render 5 ngón tay dày dặn, da thịt ấm áp, khớp rõ nét
   */
  _drawDetailedHand(hx, hy, shape, angle, isRightHand, accentColor) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(angle);

    const scale = isRightHand ? 1 : -1;
    ctx.scale(scale, 1);

    // 1. Lòng bàn tay da thịt đầy đặn (Fleshy Palm: 36px x 42px)
    ctx.beginPath();
    ctx.roundRect(-18, -20, 36, 42, 12);
    const palmGrad = ctx.createLinearGradient(-18, -20, 18, 22);
    palmGrad.addColorStop(0, '#FFF7ED');
    palmGrad.addColorStop(0.5, '#FED7AA');
    palmGrad.addColorStop(1, '#FDBA74');
    ctx.fillStyle = palmGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#EA580C';
    ctx.stroke();

    // Đường chỉ tay mềm mại
    ctx.beginPath();
    ctx.moveTo(-10, 4);
    ctx.quadraticCurveTo(-2, -2, 10, -6);
    ctx.strokeStyle = 'rgba(234, 88, 12, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 2. Vẽ 5 ngón tay dày dặn theo tư thế
    switch (shape) {
      case HandShapes.OPEN:
      case HandShapes.WAVE:
        // Xòe cả 5 ngón tay mũm mĩm, rõ ràng
        this._drawFleshyFinger(ctx, -14, -6, -0.62, 24, 'thumb', accentColor);
        this._drawFleshyFinger(ctx, -8, -20, -0.22, 30, 'index', accentColor);
        this._drawFleshyFinger(ctx, 0, -22, 0.0, 33, 'middle', accentColor);
        this._drawFleshyFinger(ctx, 8, -20, 0.20, 28, 'ring', accentColor);
        this._drawFleshyFinger(ctx, 15, -16, 0.42, 24, 'pinky', accentColor);
        break;

      case HandShapes.THUMB_UP:
        // Ngón cái giơ cao, 4 ngón gập lại
        this._drawFleshyFinger(ctx, -13, -8, -1.25, 32, 'thumb', '#16A34A');
        this._drawCurledFleshyFinger(ctx, -6, -14, 12);
        this._drawCurledFleshyFinger(ctx, 0, -14, 12);
        this._drawCurledFleshyFinger(ctx, 6, -14, 12);
        this._drawCurledFleshyFinger(ctx, 13, -12, 11);
        break;

      case HandShapes.OK:
        // Chạm đầu ngón cái và ngón trỏ thành vòng tròn
        ctx.beginPath();
        ctx.arc(-8, -14, 11, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(254, 215, 170, 0.9)';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#16A34A';
        ctx.stroke();

        this._drawFleshyFinger(ctx, 1, -22, 0.05, 32, 'middle', accentColor);
        this._drawFleshyFinger(ctx, 8, -20, 0.22, 28, 'ring', accentColor);
        this._drawFleshyFinger(ctx, 15, -16, 0.40, 24, 'pinky', accentColor);
        break;

      case HandShapes.PEACE:
        // Chữ V chiến thắng: Ngón trỏ và giữa giơ cao
        this._drawCurledFleshyFinger(ctx, -10, -6, 11);
        this._drawFleshyFinger(ctx, -6, -20, -0.28, 31, 'index', '#38BDF8');
        this._drawFleshyFinger(ctx, 6, -20, 0.28, 31, 'middle', '#38BDF8');
        this._drawCurledFleshyFinger(ctx, 8, -14, 11);
        this._drawCurledFleshyFinger(ctx, 14, -12, 10);
        break;

      case HandShapes.ILY:
        // Ký hiệu I-Love-You: Ngón cái, trỏ, út giơ
        this._drawFleshyFinger(ctx, -14, -6, -0.85, 26, 'thumb', '#F59E0B');
        this._drawFleshyFinger(ctx, -6, -20, -0.05, 32, 'index', '#F59E0B');
        this._drawCurledFleshyFinger(ctx, 1, -14, 12);
        this._drawCurledFleshyFinger(ctx, 7, -14, 12);
        this._drawFleshyFinger(ctx, 15, -16, 0.25, 27, 'pinky', '#F59E0B');
        break;

      case HandShapes.POINTING:
        // Chỉ ngón trỏ
        this._drawCurledFleshyFinger(ctx, -10, -6, 11);
        this._drawFleshyFinger(ctx, -2, -20, 0.0, 34, 'index', '#38BDF8');
        this._drawCurledFleshyFinger(ctx, 4, -14, 12);
        this._drawCurledFleshyFinger(ctx, 9, -14, 12);
        this._drawCurledFleshyFinger(ctx, 14, -12, 11);
        break;

      case HandShapes.CUP:
        // Khum tay hình chữ C
        ctx.beginPath();
        ctx.arc(0, -12, 18, Math.PI * 0.2, Math.PI * 1.6);
        ctx.lineWidth = 10;
        ctx.strokeStyle = '#FED7AA';
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#EA580C';
        ctx.stroke();

        this._drawFleshyFinger(ctx, -12, -6, -0.3, 20, 'thumb', '#38BDF8');
        break;

      case HandShapes.FLAT:
      case HandShapes.PALM_UP:
        // Khép các ngón phẳng
        this._drawFleshyFinger(ctx, -12, -8, -0.4, 22, 'thumb', accentColor);
        this._drawFleshyFinger(ctx, -6, -20, -0.05, 30, 'index', accentColor);
        this._drawFleshyFinger(ctx, 0, -22, 0.0, 32, 'middle', accentColor);
        this._drawFleshyFinger(ctx, 6, -20, 0.05, 28, 'ring', accentColor);
        this._drawFleshyFinger(ctx, 12, -18, 0.1, 24, 'pinky', accentColor);
        break;

      case HandShapes.FIST:
      default:
        // Nắm đấm dày dặn
        this._drawCurledFleshyFinger(ctx, -10, -6, 12);
        this._drawCurledFleshyFinger(ctx, -5, -15, 12);
        this._drawCurledFleshyFinger(ctx, 1, -15, 12);
        this._drawCurledFleshyFinger(ctx, 7, -15, 12);
        this._drawCurledFleshyFinger(ctx, 13, -13, 11);
        break;
    }

    ctx.restore();
  }

  /**
   * Vẽ ngón tay dày dặn, da thịt hồng hào tự nhiên, có móng tay và ngấn khớp
   */
  _drawFleshyFinger(ctx, rootX, rootY, fingerAngle, length, type, accentColor) {
    ctx.save();
    ctx.translate(rootX, rootY);
    ctx.rotate(fingerAngle);

    const seg1 = length * 0.55;
    const seg2 = length * 0.45;

    // Đốt 1: Dày dặn 11px
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -seg1);
    ctx.lineWidth = 11;
    ctx.strokeStyle = '#EA580C'; // Viền da
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.lineWidth = 8.5;
    ctx.strokeStyle = '#FED7AA'; // Thịt peach
    ctx.stroke();

    // Khớp ngón tay (Knuckle crease)
    ctx.beginPath();
    ctx.arc(0, -seg1, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#FDBA74';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#EA580C';
    ctx.stroke();

    // Đốt 2 & Đầu ngón tay tròn đầy: Dày dặn 9.5px
    ctx.beginPath();
    ctx.moveTo(0, -seg1);
    ctx.lineTo(0, -(seg1 + seg2));
    ctx.lineWidth = 9.5;
    ctx.strokeStyle = '#EA580C';
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.lineWidth = 7.5;
    ctx.strokeStyle = '#FED7AA';
    ctx.stroke();

    // Móng tay nhỏ nhắn hồng nhạt
    ctx.beginPath();
    ctx.ellipse(0, -(seg1 + seg2) + 2, 2.5, 3.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FECDD3';
    ctx.fill();

    ctx.restore();
  }

  /**
   * Vẽ ngón tay gập tròn dày dặn (Curled Fleshy Knuckle)
   */
  _drawCurledFleshyFinger(ctx, rootX, rootY, radius) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(rootX, rootY, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#FED7AA';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#EA580C';
    ctx.stroke();

    // Nếp gấp đốt ngón tay khi cuộn
    ctx.beginPath();
    ctx.arc(rootX, rootY, radius * 0.6, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.strokeStyle = '#FDBA74';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  _drawMotionArrow(frames, cx, cy, w, h) {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 5]);

    ctx.beginPath();
    frames.forEach((f, idx) => {
      const rx = cx + (f.rHand.x * w * 0.48);
      const ry = cy + (f.rHand.y * h * 0.48);
      if (idx === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  _drawHintBanner(hintText, w, h) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = '700 12px "Be Vietnam Pro", sans-serif';
    const textWidth = ctx.measureText(hintText).width;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.roundRect((w - textWidth - 28) / 2, h - 28, textWidth + 28, 24, 12);
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#38BDF8';
    ctx.textAlign = 'center';
    ctx.fillText(hintText, w / 2, h - 12);
    ctx.restore();
  }
}
