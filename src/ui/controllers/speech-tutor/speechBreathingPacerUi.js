/**
 * Visual breathing pacer UI synchronization and controls for SpeechTutorController.
 */

const PACER_PHASE_COLORS = Object.freeze({
  inhale: '#38BDF8',
  hold: '#F59E0B',
  exhale_speak: '#10B981',
  rest: '#94A3B8'
});

export function syncPacerToggleUi(ctrl) {
  const running = Boolean(ctrl.breathingPacer?.isRunning());
  if (ctrl.dom.btnSpeechPacerToggle) {
    ctrl.dom.btnSpeechPacerToggle.textContent = running
      ? '⏹ Dừng Nhịp Thở'
      : '🌬️ Bật Nhịp Thở Trực Quan';
    ctrl.dom.btnSpeechPacerToggle.setAttribute?.('aria-pressed', String(running));
    ctrl.dom.btnSpeechPacerToggle.classList?.toggle('active', running);
  }
  if (!running && ctrl.dom.speechPacerOrb) {
    if (ctrl.dom.speechPacerOrb.style) {
      ctrl.dom.speechPacerOrb.style.transform = 'scale(0.65)';
    }
    if (ctrl.dom.speechPacerOrb.dataset) {
      ctrl.dom.speechPacerOrb.dataset.phase = 'idle';
    }
  }
}

export function handlePacerTick(ctrl, snapshot) {
  if (!snapshot) return;
  if (ctrl.dom.speechPacerOrb?.style) {
    ctrl.dom.speechPacerOrb.style.transform = `scale(${snapshot.visualScale})`;
  }
  if (ctrl.dom.speechPacerPhaseLabel && snapshot.labelVi) {
    ctrl.dom.speechPacerPhaseLabel.textContent = snapshot.labelVi;
  }
  if (ctrl.dom.speechPacerCueText && snapshot.cueVi) {
    ctrl.dom.speechPacerCueText.textContent = snapshot.cueVi;
  }
}

export function handlePacerPhaseChange(ctrl, snapshot) {
  if (!snapshot) return;
  if (ctrl.dom.speechPacerOrb) {
    if (ctrl.dom.speechPacerOrb.dataset) {
      ctrl.dom.speechPacerOrb.dataset.phase = snapshot.phase;
    }
    if (ctrl.dom.speechPacerOrb.style) {
      ctrl.dom.speechPacerOrb.style.borderColor = PACER_PHASE_COLORS[snapshot.phase] || '#38BDF8';
    }
  }
  if (snapshot.hapticMs > 0) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(snapshot.hapticMs);
      }
    } catch {}
  }
}

export function startBreathingPacer(ctrl) {
  if (!ctrl.breathingPacer) return null;
  if (ctrl.dom.selectSpeechPacerPreset?.value) {
    ctrl.breathingPacer.setPreset(ctrl.dom.selectSpeechPacerPreset.value);
  }
  const snap = ctrl.breathingPacer.start();
  ctrl._syncPacerToggleUi();
  return snap;
}

export function stopBreathingPacer(ctrl) {
  if (!ctrl.breathingPacer) return null;
  const state = ctrl.breathingPacer.stop();
  ctrl._syncPacerToggleUi();
  return state;
}

export function toggleBreathingPacer(ctrl) {
  if (ctrl.breathingPacer?.isRunning()) {
    return ctrl.stopBreathingPacer();
  }
  return ctrl.startBreathingPacer();
}

export function setBreathingPacerPreset(ctrl, preset) {
  if (!ctrl.breathingPacer) return null;
  const state = ctrl.breathingPacer.setPreset(preset);
  if (ctrl.dom.selectSpeechPacerPreset && state?.preset) {
    ctrl.dom.selectSpeechPacerPreset.value = state.preset;
  }
  return state;
}
