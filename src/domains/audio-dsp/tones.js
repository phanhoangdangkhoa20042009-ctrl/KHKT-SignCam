/**
 * Audio Tones: Tạo âm thanh báo hiệu (Beep, Record, Success) qua Web Audio API
 */

import { getSharedAudioContext, getAudioSubBus } from './audioContextManager.js';

export class ToneGenerator {
  constructor(options = {}) {
    this.ctx = options.audioCtx || null;
  }

  _ensureContext() {
    if (!this.ctx) {
      this.ctx = getSharedAudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        this.ctx.resume();
      } catch {}
    }
  }

  playTone(type) {
    try {
      this._ensureContext();
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const bus = getAudioSubBus('tones') || this.ctx.destination;
      osc.connect(gain);
      gain.connect(bus);

      const now = this.ctx.currentTime;

      if (type === 'beep') {
        osc.frequency.setValueAtTime(660, now);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (type === 'record') {
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(1320, now + 0.2);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.2);
      } else if (type === 'success') {
        osc.frequency.setValueAtTime(523.25, now); // C5
        osc.frequency.setValueAtTime(659.25, now + 0.1); // E5
        osc.frequency.setValueAtTime(783.99, now + 0.2); // G5
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.35);
      }
    } catch {}
  }
}
