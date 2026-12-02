/**
 * SharedAudioContextManager
 * Quản lý tập trung tài nguyên Web Audio API (Centralized Web Audio Bus & Lifecycle Manager)
 * 
 * Giải quyết các vấn đề cốt lõi về hiệu năng & xung đột tài nguyên:
 * 1. Khắc phục triệt để giới hạn AudioContext của trình duyệt (Browser quota limit: tối đa 4-6 contexts).
 *    Tất cả các module (Binaural Sonar, Spatial Radar, TTS Speaker, Tone Generator, Hearing DSP) 
 *    đều dùng chung 1 AudioContext duy nhất, triệt tiêu tình trạng lag, trễ âm và crash do tràn quota.
 * 2. Phân nhánh đồ thị âm thanh (Gain Sub-buses):
 *    - 'master': Kênh tổng xuất ra loa / tai nghe
 *    - 'speech': Kênh đọc lời thoại & TTS
 *    - 'sonar': Kênh radar âm học 3D & HRTF của người khiếm thị
 *    - 'guardian': Kênh cảnh báo âm học môi trường & tiếng khóc
 *    - 'tones': Kênh âm báo thao tác (beep, success, record)
 *    - 'dsp': Kênh trợ thính lọc ồn thích nghi
 * 3. Chống dội âm & Xung đột phản hồi âm học (Acoustic Echo Prevention & Priority Ducking):
 *    - Khi hệ thống đang phát âm tiếng nói (TTS / SpeechSpeaker active), tự động nén (duck) âm lượng sonar xuống 25%
 *      và tạm khóa (suppress) AcousticGuardian để micro không tự nhận diện nhầm tiếng nói của máy là tiếng hét/tiếng khóc.
 *    - Khi có chuông báo cháy hoặc khẩn cấp, tự động nén toàn bộ âm thanh nền để ưu tiên cảnh báo sinh mạng.
 * 4. Mở khóa tương tác tức thì (Zero-Lag User Gesture Unlocker):
 *    Tự động gắn listener mở khóa 'suspended' context ngay khi chạm màn hình, click hoặc nhấn phím đầu tiên.
 * 5. Tương thích môi trường kiểm thử (Headless & Node.js Test Safe Fallback).
 */

class MockAudioParam {
  constructor(defaultValue = 1) {
    this.value = defaultValue;
  }
  setValueAtTime(val) {
    this.value = val;
    return this;
  }
  linearRampToValueAtTime(val) {
    this.value = val;
    return this;
  }
  exponentialRampToValueAtTime(val) {
    this.value = Math.max(0.0001, val);
    return this;
  }
}

class MockAudioNode {
  constructor() {
    this.gain = new MockAudioParam(1);
    this.frequency = new MockAudioParam(440);
    this.delayTime = new MockAudioParam(0);
    this.Q = new MockAudioParam(1);
    this.pan = new MockAudioParam(0);
  }
  connect(dest) {
    return dest;
  }
  disconnect() {}
  start() {}
  stop() {}
}

class MockAudioContext {
  constructor() {
    this.currentTime = 0;
    this.state = 'running';
    this.destination = new MockAudioNode();
  }
  createGain() {
    return new MockAudioNode();
  }
  createOscillator() {
    return new MockAudioNode();
  }
  createDelay() {
    return new MockAudioNode();
  }
  createBiquadFilter() {
    return new MockAudioNode();
  }
  createChannelMerger() {
    return new MockAudioNode();
  }
  createStereoPanner() {
    return new MockAudioNode();
  }
  createPanner() {
    return new MockAudioNode();
  }
  createAnalyser() {
    return {
      fftSize: 2048,
      frequencyBinCount: 1024,
      getFloatTimeDomainData: () => {},
      getByteFrequencyData: () => {},
      connect: () => {}
    };
  }
  async resume() {
    this.state = 'running';
  }
  async suspend() {
    this.state = 'suspended';
  }
}

export class SharedAudioContextManager {
  constructor() {
    this.ctx = null;
    this.buses = new Map();
    this.registeredGuardians = new Set();
    this.isSpeechActive = false;
    this.isEmergencyActive = false;
    this.isUnlocked = false;
    this._unlockHandler = null;
  }

  /**
   * Lấy AudioContext duy nhất của toàn bộ ứng dụng
   * @returns {AudioContext|MockAudioContext}
   */
  getContext() {
    if (!this.ctx) {
      this._initContext();
    }
    return this.ctx;
  }

  _initContext() {
    if (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      try {
        this.ctx = new AudioCtxClass();
      } catch (err) {
        console.warn('[AudioContextManager] Không thể tạo AudioContext native, dùng mock fallback:', err);
        this.ctx = new MockAudioContext();
      }
    } else {
      this.ctx = new MockAudioContext();
    }

    // Xây dựng cây Bus âm thanh (Gain Sub-buses)
    try {
      const master = this.ctx.createGain();
      // Mặc định triệt tiêu 100% loa máy tính - âm thanh chỉ xuất qua Loa MAX98357A của ESP32-S3
      master.gain.setValueAtTime(0.0, this.ctx.currentTime || 0);
      this.buses.set('master', master);

      const subBuses = ['speech', 'sonar', 'guardian', 'tones', 'dsp'];
      for (const name of subBuses) {
        const sub = this.ctx.createGain();
        sub.gain.setValueAtTime(1.0, this.ctx.currentTime || 0);
        sub.connect(master);
        this.buses.set(name, sub);
      }
    } catch (e) {
      console.warn('[AudioContextManager] Lỗi dựng Sub-bus graph:', e);
    }

    this._bindUnlockListeners();
  }

  /**
   * Lấy nhánh Gain Sub-bus theo tên
   * @param {'master'|'speech'|'sonar'|'guardian'|'tones'|'dsp'} busName
   * @returns {GainNode}
   */
  getSubBus(busName = 'master') {
    this.getContext();
    if (!this.buses.has(busName)) {
      const newBus = this.ctx.createGain();
      const master = this.buses.get('master') || this.ctx.destination;
      newBus.connect(master);
      this.buses.set(busName, newBus);
    }
    return this.buses.get(busName);
  }

  /**
   * Tự động đăng ký mở khóa Web Audio qua cử chỉ tương tác đầu tiên của người dùng
   */
  _bindUnlockListeners() {
    if (typeof window === 'undefined' || this.isUnlocked) return;

    this._unlockHandler = () => {
      this.unlock().then(() => {
        ['click', 'pointerdown', 'keydown', 'touchstart'].forEach(evt => {
          window.removeEventListener(evt, this._unlockHandler);
        });
      }).catch(() => {});
    };

    ['click', 'pointerdown', 'keydown', 'touchstart'].forEach(evt => {
      window.addEventListener(evt, this._unlockHandler, { once: true, passive: true });
    });
  }

  /**
   * Mở khóa AudioContext khi có tương tác người dùng
   */
  async unlock() {
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
        this.isUnlocked = true;
      } catch (err) {
        console.warn('[AudioContextManager] Unlock resume thất bại:', err);
      }
    } else {
      this.isUnlocked = true;
    }
  }

  /**
   * Đăng ký thể hiện AcousticGuardian để quản lý chống dội âm (Echo feedback suppression)
   * @param {Object} guardian
   */
  registerGuardian(guardian) {
    if (guardian && typeof guardian.setSuppressed === 'function') {
      this.registeredGuardians.add(guardian);
    }
  }

  /**
   * Hủy đăng ký AcousticGuardian
   * @param {Object} guardian
   */
  unregisterGuardian(guardian) {
    this.registeredGuardians.delete(guardian);
  }

  /**
   * Thông báo trạng thái phát âm giọng nói (TTS / SpeechSpeaker active)
   * Tự động duck âm lượng sonar và tạm khóa micro AcousticGuardian tránh nhận nhầm tiếng máy
   * @param {boolean} active
   */
  setSpeechActive(active) {
    this.isSpeechActive = Boolean(active);
    const now = this.ctx ? (this.ctx.currentTime || 0) : 0;

    // 1. Duck hoặc khôi phục âm lượng kênh sonar
    const sonarBus = this.buses.get('sonar');
    if (sonarBus && sonarBus.gain) {
      const targetGain = this.isSpeechActive ? 0.25 : 1.0;
      try {
        if (typeof sonarBus.gain.linearRampToValueAtTime === 'function') {
          sonarBus.gain.setValueAtTime(sonarBus.gain.value, now);
          sonarBus.gain.linearRampToValueAtTime(targetGain, now + 0.08);
        } else {
          sonarBus.gain.value = targetGain;
        }
      } catch {
        sonarBus.gain.value = targetGain;
      }
    }

    // 2. Chống dội âm micro: Tạm khóa cảnh báo Acoustic Guardian trong lúc máy đang nói
    for (const guardian of this.registeredGuardians) {
      try {
        guardian.setSuppressed(this.isSpeechActive);
      } catch (err) {
        console.warn('[AudioContextManager] Không thể cập nhật suppression cho guardian:', err);
      }
    }
  }

  /**
   * Thông báo chuông báo khẩn cấp (Fire Alarm, Baby Cry SOS)
   * Nén toàn bộ âm thanh nền để người dùng tập trung nghe rõ cảnh báo
   * @param {boolean} active
   */
  setEmergencyAlertActive(active) {
    this.isEmergencyActive = Boolean(active);
    const now = this.ctx ? (this.ctx.currentTime || 0) : 0;

    const backgroundBuses = ['sonar', 'dsp', 'tones'];
    const targetGain = this.isEmergencyActive ? 0.15 : 1.0;

    for (const name of backgroundBuses) {
      const bus = this.buses.get(name);
      if (bus && bus.gain) {
        try {
          if (typeof bus.gain.linearRampToValueAtTime === 'function') {
            bus.gain.setValueAtTime(bus.gain.value, now);
            bus.gain.linearRampToValueAtTime(targetGain, now + 0.05);
          } else {
            bus.gain.value = targetGain;
          }
        } catch {
          bus.gain.value = targetGain;
        }
      }
    }
  }

  /**
   * Đặt lại trạng thái phục vụ kiểm thử đơn vị
   */
  resetForTesting() {
    this.ctx = null;
    this.buses.clear();
    this.registeredGuardians.clear();
    this.isSpeechActive = false;
    this.isEmergencyActive = false;
    this.isUnlocked = false;
    this._unlockHandler = null;
  }
}

// Singleton duy nhất cho toàn hệ thống SignCam
export const audioContextManager = new SharedAudioContextManager();

export function getSharedAudioContext() {
  return audioContextManager.getContext();
}

export function getAudioSubBus(busName) {
  return audioContextManager.getSubBus(busName);
}

export function setSpeechActive(active) {
  audioContextManager.setSpeechActive(active);
}

export function setEmergencyAlertActive(active) {
  audioContextManager.setEmergencyAlertActive(active);
}

export function unlockAudioContext() {
  return audioContextManager.unlock();
}
