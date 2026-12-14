/**
 * AudioContext Unlock, Auto-Unlock Gesture Binding & Feedback Chime for TextToSpeechEngine
 */

import { audioContextManager } from '../audioContextManager.js';

export function bindAutoUnlockListeners(engine) {
  if (engine._unlockBound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') {
    return;
  }
  engine._unlockBound = true;
  const events = ['pointerdown', 'click', 'keydown'];
  const onFirstGesture = () => {
    engine.unlock({ silentUtterance: true });
    for (const evt of events) {
      try {
        document.removeEventListener(evt, onFirstGesture);
      } catch {}
    }
  };
  for (const evt of events) {
    try {
      document.addEventListener(evt, onFirstGesture, { passive: true });
    } catch {}
  }
}

export function ensureChimeContext(engine) {
  if (typeof window === 'undefined') return null;
  const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtxClass) return null;
  if (!engine._chimeCtx) {
    try {
      engine._chimeCtx = new AudioCtxClass();
    } catch {
      return null;
    }
  }
  if (engine._chimeCtx && engine._chimeCtx.state === 'suspended' && typeof engine._chimeCtx.resume === 'function') {
    try {
      engine._chimeCtx.resume().catch?.(() => {});
    } catch {}
  }
  return engine._chimeCtx;
}

export function playFeedbackChime(engine) {
  if (engine.isMuted || engine.volume <= 0) return false;
  const ctx = engine._ensureChimeContext();
  if (!ctx || typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') {
    return false;
  }
  try {
    const now = ctx.currentTime || 0;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    if (typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
    }
    const peak = Math.max(0.03, Math.min(0.28, engine.volume * 0.25));
    gain.gain.setValueAtTime(0.0001, now);
    if (typeof gain.gain.linearRampToValueAtTime === 'function') {
      gain.gain.linearRampToValueAtTime(peak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    } else {
      gain.gain.value = peak;
    }
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
    return true;
  } catch {
    return false;
  }
}

export function unlockAudioAndSynth(engine, { silentUtterance = true } = {}) {
  try {
    if (audioContextManager && typeof audioContextManager.unlock === 'function') {
      void audioContextManager.unlock();
    }
    engine._ensureChimeContext();

    if (engine.synth) {
      if (engine.synth.paused && typeof engine.synth.resume === 'function') {
        try {
          engine.synth.resume();
        } catch {}
      }
      if (
        silentUtterance &&
        !engine.isUnlocked &&
        !engine.synth.speaking &&
        !engine.synth.pending &&
        typeof SpeechSynthesisUtterance !== 'undefined'
      ) {
        const silent = new SpeechSynthesisUtterance('');
        silent.volume = 0;
        engine.synth.speak(silent);
      }
    }
    engine.isUnlocked = true;
  } catch {
    engine.isUnlocked = true;
  }
}
