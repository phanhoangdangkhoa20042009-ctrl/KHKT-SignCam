/**
 * Speech Speaker: Bộ phát âm thanh & Giọng nói tiếng Việt (Text-to-Speech)
 * Tích hợp Web Speech API (vi-VN) + Web Audio API Synthesizer (chuông phản hồi)
 */

import { getSharedAudioContext, getAudioSubBus, setSpeechActive } from './audioContextManager.js';

export class SpeechSpeaker {
  constructor() {
    this.synth = (typeof window !== 'undefined' && window.speechSynthesis) ? window.speechSynthesis : null;
    this.vietnameseVoice = null;
    this.rate = 1.0;
    this.pitch = 1.0;
    this.volume = 1.0;
    this.audioCtx = null;
    this.isMuted = false;
    this.muteComputerSpeaker = true; // Ưu tiên phát qua Loa ESP32-S3 MAX98357A, tắt loa laptop
    this.lastSpokenText = '';
    this.lastSpokenTime = 0;
    this.debounceMs = 1200; // Không đọc lặp lại cùng 1 từ trong 1.2s

    this._initAudioContext();
    this._initVoices();
  }

  _initAudioContext() {
    try {
      this.audioCtx = getSharedAudioContext();
    } catch (e) {
      console.warn('AudioContext không hỗ trợ:', e);
    }
  }

  _initVoices() {
    if (!this.synth) return;

    const findVoice = () => {
      const voices = this.synth.getVoices();
      // Ưu tiên giọng tiếng Việt
      this.vietnameseVoice = voices.find(v => 
        v.lang.toLowerCase().replace('_', '-').startsWith('vi')
      ) || null;
    };

    findVoice();
    if (this.synth.onvoiceschanged !== undefined) {
      this.synth.onvoiceschanged = findVoice;
    }
  }

  /**
   * Mở khóa AudioContext và SpeechSynthesis khi người dùng tương tác lần đầu
   */
  unlock() {
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    if (this.synth) {
      const dummy = new SpeechSynthesisUtterance('');
      this.synth.speak(dummy);
    }
  }

  /**
   * Phát âm thanh chuông phản hồi tổng hợp (không cần tải file ngoài)
   * @param {'success' | 'record' | 'beep'} type
   */
  playTone(type = 'success') {
    if (this.isMuted) return;
    if (this.muteComputerSpeaker) {
      try {
        fetch('http://127.0.0.1:5000/beep').catch(() => {});
      } catch (_) {}
      return;
    }
    if (!this.audioCtx) return;
    try {
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume();

      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      const bus = getAudioSubBus('tones') || this.audioCtx.destination;
      osc.connect(gain);
      gain.connect(bus);

      if (type === 'success') {
        // Âm đôi thanh thoát (C5 -> E5)
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.12);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.28);
        osc.start(now);
        osc.stop(now + 0.28);
      } else if (type === 'beep') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(880, now);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
      } else if (type === 'record') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.linearRampToValueAtTime(587.33, now + 0.15);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
        osc.start(now);
        osc.stop(now + 0.25);
      }
    } catch (e) {
      // Bỏ qua lỗi audio context
    }
  }

  /**
   * Đọc to câu/từ tiếng Việt với sắc thái cảm xúc (Prosody)
   * @param {string} text Nội dung cần đọc
   * @param {boolean} force Bỏ qua debounce nếu là nút bấm trực tiếp
   * @param {Object|string|null} prosody Tùy chỉnh sắc thái { rate, pitch, emotion }
   */
  speak(text, force = false, prosody = null) {
    if (!text || this.isMuted) return;

    const now = Date.now();
    if (!force && text === this.lastSpokenText && now - this.lastSpokenTime < this.debounceMs) {
      return; // Chống nói lặp lại liên tục
    }

    this.lastSpokenText = text;
    this.lastSpokenTime = now;

    // Phát chuông báo nhận diện thành công trước
    this.playTone('success');

    // Ưu tiên phát qua Loa phần cứng ESP32-S3
    try {
      fetch(`http://127.0.0.1:5000/speak?text=${encodeURIComponent(text)}`).catch(() => {});
    } catch (_) {}

    if (this.muteComputerSpeaker) {
      return; // Chặn triệt để loa laptop kêu đè lên loa ESP32
    }

    if (!this.synth) return;

    // Hủy câu đang nói dở để nói câu mới ngay lập tức
    this.synth.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'vi-VN';

    // Điều chỉnh tốc độ và cao độ theo cảm xúc cử chỉ (Task 3.4 - Ý tưởng 14)
    let targetRate = this.rate;
    let targetPitch = this.pitch;
    if (prosody) {
      if (typeof prosody === 'object') {
        if (prosody.rate !== undefined) targetRate = prosody.rate;
        if (prosody.pitch !== undefined) targetPitch = prosody.pitch;
      } else if (prosody === 'urgent') {
        targetRate = 1.25;
        targetPitch = 1.20;
      } else if (prosody === 'calm') {
        targetRate = 0.85;
        targetPitch = 0.90;
      }
    }

    utterance.rate = targetRate;
    utterance.pitch = targetPitch;
    utterance.volume = this.volume;

    if (this.vietnameseVoice) {
      utterance.voice = this.vietnameseVoice;
    }

    utterance.onstart = () => {
      setSpeechActive(true);
    };
    utterance.onend = () => {
      setSpeechActive(false);
    };
    utterance.onerror = () => {
      setSpeechActive(false);
    };

    try {
      this.synth.speak(utterance);
    } catch {
      setSpeechActive(false);
    }
  }

  setMuted(muted) {
    this.isMuted = Boolean(muted);
    if (this.isMuted && this.synth) {
      this.synth.cancel();
    }
  }
}

/**
 * Task 3.4 (Ý tưởng 14): Ước tính cảm xúc và sắc thái cử chỉ (Sign Prosody Estimation)
 * Phân tích tốc độ và biên độ không gian của động tác để ước tính cảm xúc:
 * - 'urgent' (khẩn cấp / hào hứng): rate = 1.25, pitch = 1.20
 * - 'calm' (trầm tĩnh / mệt mỏi): rate = 0.85, pitch = 0.90
 * - 'neutral' (bình thường): rate = 1.0, pitch = 1.0
 * 
 * @param {Array<Array<number>>} sequence - Chuỗi 35 timesteps x 162 chiều
 * @returns {{ emotion: 'urgent' | 'calm' | 'neutral', rate: number, pitch: number, energy: number, span: number }}
 */
export function estimateSignProsody(sequence) {
  if (!Array.isArray(sequence) || sequence.length < 2) {
    return { emotion: 'neutral', rate: 1.0, pitch: 1.0, energy: 0.5, span: 0.5 };
  }

  let totalDelta = 0;
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;

  for (let t = 1; t < sequence.length; t++) {
    const curr = sequence[t];
    const prev = sequence[t - 1];

    const diffs = [];
    const checkDims = Math.min(curr.length, 60);
    for (let d = 0; d < checkDims; d++) {
      const diff = Math.abs(curr[d] - prev[d]);
      if (diff > 0.001) diffs.push(diff);
      if (d === 1 || d === 11) {
        if (curr[d] < minX) minX = curr[d];
        if (curr[d] > maxX) maxX = curr[d];
      }
      if (d === 2 || d === 12) {
        if (curr[d] < minY) minY = curr[d];
        if (curr[d] > maxY) maxY = curr[d];
      }
    }
    diffs.sort((a, b) => b - a);
    const k = Math.min(5, diffs.length);
    let topSum = 0;
    for (let i = 0; i < k; i++) topSum += diffs[i];
    const frameEnergy = k > 0 ? topSum / k : 0;
    totalDelta += frameEnergy;
  }

  const avgEnergy = totalDelta / (sequence.length - 1);
  const span = Math.max(0.1, (maxX - minX) + (maxY - minY));

  // Phân loại sắc thái theo năng lượng
  if (avgEnergy > 0.04) {
    return {
      emotion: 'urgent',
      rate: 1.25,
      pitch: 1.20,
      energy: parseFloat((avgEnergy * 10).toFixed(2)),
      span: parseFloat(span.toFixed(2))
    };
  } else if (avgEnergy < 0.015) {
    return {
      emotion: 'calm',
      rate: 0.85,
      pitch: 0.90,
      energy: parseFloat((avgEnergy * 10).toFixed(2)),
      span: parseFloat(span.toFixed(2))
    };
  }

  return {
    emotion: 'neutral',
    rate: 1.0,
    pitch: 1.0,
    energy: parseFloat((avgEnergy * 10).toFixed(2)),
    span: parseFloat(span.toFixed(2))
  };
}
