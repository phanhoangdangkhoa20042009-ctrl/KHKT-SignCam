/**
 * AppState: Trung tâm quản lý trạng thái phản ứng (Reactive Store)
 */

import { UserModes, MODE_CONFIGS } from '../config/modes.js';
import { getLanguage } from '../i18n/index.js';

class Store {
  constructor() {
    this.state = {
      mode: UserModes.POV_SPEAK,
      modeConfig: MODE_CONFIGS[UserModes.POV_SPEAK],
      lang: getLanguage(),
      isTranslating: true,
      fps: 0,
      latencyMs: 0,
      battery: 85,
      isMuted: false,
      cameraType: 'webcam_user',
      isMirrored: true,

      // Recognition state
      currentDetection: null,
      recognizedPhrase: null,
      confidence: 0,
      margin: 0,

      // Conversation log
      dialogue: [],

      // Learning state
      activeViseme: null,
      currentPitch: 0,
      pitchScore: 0,

      // Studio
      isRecording: false
    };

    this.subscribers = new Set();
  }

  get() {
    return this.state;
  }

  set(partial) {
    this.state = { ...this.state, ...partial };
    this.subscribers.forEach(fn => fn(this.state));
  }

  subscribe(fn) {
    this.subscribers.add(fn);
    fn(this.state);
    return () => this.subscribers.delete(fn);
  }

  addDialogueItem(item) {
    const dialogue = [item, ...this.state.dialogue].slice(0, 50);
    this.set({ dialogue });
  }

  clearDialogue() {
    this.set({ dialogue: [] });
  }
}

export const appStore = new Store();
