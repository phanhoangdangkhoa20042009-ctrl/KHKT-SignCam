/**
 * Chức năng duy nhất: Quản lý hiển thị HUD hội thoại và phản hồi nhanh trên giao diện (Toast, nhãn theo dõi bàn tay theo thời gian thực, chip phản hồi nhanh tùy chỉnh, luồng hội thoại, gợi ý từ tiếp theo, cảnh báo âm thanh môi trường và danh sách giọng đọc).
 * Đầu vào: Instance `app` (SignCamApp) chứa `dom`, `tts`, `deviceHub`, `sentenceBuilder`, `settingsCtrl` và trạng thái chế độ hiện hành.
 * Đầu ra: Class `ConversationHudService` cung cấp `showToast`, `ensureHandTrackingHudBadge`, `updateHandTrackingHud`, `populateVoiceSelect`, `getCustomChips`, `saveCustomChip`, `renderQuickChips`, `addDialogueItem`, `onNaturalSentenceReady`, `handleAcousticAlert` và `updatePredictions`.
 * Phụ thuộc: `src/config/modes.js`, `src/data/vocabulary.js`, `src/i18n/index.js`, `src/conversation/predictor.js`.
 */

import { UserModes } from '../../config/modes.js';
import { VOCABULARY } from '../../data/vocabulary.js';
import { getLanguage } from '../../i18n/index.js';
import { ConversationalPredictor } from '../../conversation/predictor.js';

export class ConversationHudService {
  constructor(app) {
    this.app = app;
  }

  showToast(message, duration = 3000) {
    const app = this.app;
    if (!app.dom.appToast || !app.dom.appToastText) return;
    app.dom.appToastText.textContent = message;
    app.dom.appToast.classList.add('show');
    if (app.activeToastTimer) clearTimeout(app.activeToastTimer);
    app.activeToastTimer = setTimeout(() => {
      app.dom.appToast.classList.remove('show');
    }, duration);
  }

  ensureHandTrackingHudBadge() {
    const app = this.app;
    if (app._handTrackingHudTextEl) return app._handTrackingHudTextEl;
    if (typeof document === 'undefined') return null;
    const existing = document.getElementById('handTrackingHudBadge');
    if (existing) {
      app._handTrackingHudEl = existing;
      app._handTrackingHudTextEl = existing.querySelector('#handTrackingHudText') || existing;
      app._handTrackingHudDotEl = existing.querySelector('#handTrackingHudDot');
      return app._handTrackingHudTextEl;
    }
    const hudTop = document.querySelector('#workspaceTranslate .camera-hud-top') || document.querySelector('.camera-hud-top');
    if (!hudTop) return null;

    const badge = document.createElement('div');
    badge.id = 'handTrackingHudBadge';
    badge.className = 'hud-badge';
    badge.setAttribute('role', 'status');
    badge.setAttribute('aria-live', 'polite');

    const dot = document.createElement('span');
    dot.id = 'handTrackingHudDot';
    dot.style.width = '7px';
    dot.style.height = '7px';
    dot.style.borderRadius = '50%';
    dot.style.display = 'inline-block';
    dot.style.flexShrink = '0';
    dot.style.background = '#94A3B8';

    const label = document.createElement('span');
    label.id = 'handTrackingHudText';
    label.textContent = 'Đưa tay vào khung · -- ms';

    badge.appendChild(dot);
    badge.appendChild(label);
    hudTop.appendChild(badge);

    app._handTrackingHudEl = badge;
    app._handTrackingHudDotEl = dot;
    app._handTrackingHudTextEl = label;
    return label;
  }

  updateHandTrackingHud(hasHand, latencyMs, detectedWord = null) {
    const app = this.app;
    const labelEl = this.ensureHandTrackingHudBadge();
    if (!labelEl) return;
    const now = performance.now();
    if (detectedWord) {
      app._lastHudDetectedWord = detectedWord;
      app._lastHudDetectedAt = now;
    }
    const showDetected = Boolean(app._lastHudDetectedWord) && (now - app._lastHudDetectedAt < 2200);
    const msText = Number.isFinite(latencyMs) && latencyMs > 0 ? `${Math.round(latencyMs)} ms` : '-- ms';
    const stateKey = showDetected ? `det:${app._lastHudDetectedWord}` : (hasHand ? 'track' : 'idle');

    if (stateKey === app._lastHudStateKey && (now - app._lastHudUpdateMs) < 150) {
      return;
    }
    app._lastHudStateKey = stateKey;
    app._lastHudUpdateMs = now;

    if (showDetected) {
      labelEl.textContent = `Đã nhận: ${app._lastHudDetectedWord} · ${msText}`;
      if (app._handTrackingHudDotEl) app._handTrackingHudDotEl.style.background = '#10B981';
    } else if (hasHand) {
      labelEl.textContent = `Đang theo dõi tay · ${msText}`;
      if (app._handTrackingHudDotEl) app._handTrackingHudDotEl.style.background = '#22C55E';
    } else {
      labelEl.textContent = `Đưa tay vào khung · ${msText}`;
      if (app._handTrackingHudDotEl) app._handTrackingHudDotEl.style.background = '#F59E0B';
    }
  }

  populateVoiceSelect() {
    const app = this.app;
    if (app.settingsCtrl && typeof app.settingsCtrl.populateVoiceSelect === 'function') {
      app.settingsCtrl.populateVoiceSelect();
      return;
    }
    // Dự phòng an toàn khi settingsCtrl chưa sẵn sàng
    if (!app.dom?.selectVoice || !app.tts) return;
    const voices = app.tts.availableVoices || [];
    app.dom.selectVoice.innerHTML = '';
    voices.forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v.voiceURI;
      opt.textContent = `${v.name} (${v.lang})`;
      app.dom.selectVoice.appendChild(opt);
    });
    if (!app._voiceSelectFallbackBound) {
      app._voiceSelectFallbackBound = true;
      app.dom.selectVoice.addEventListener('change', () => {
        app.tts.setVoice(app.dom.selectVoice.value);
      });
    }
  }

  getCustomChips() {
    try {
      return JSON.parse(localStorage.getItem('signcam_custom_chips') || '[]');
    } catch {
      return [];
    }
  }

  saveCustomChip() {
    const app = this.app;
    const text = app.dom.customChipInput ? app.dom.customChipInput.value.trim() : '';
    if (!text) {
      this.showToast('Vui lòng nhập nội dung cụm từ!');
      return;
    }
    const custom = this.getCustomChips();
    custom.push({
      id: 'custom_' + Date.now(),
      vi: text,
      en: text
    });
    try {
      localStorage.setItem('signcam_custom_chips', JSON.stringify(custom));
    } catch (e) {
      console.warn('Lỗi lưu custom chips:', e);
    }
    if (app.dom.customChipModal) app.dom.customChipModal.classList.remove('active');
    this.renderQuickChips();
    this.showToast(`✓ Đã thêm phản hồi nhanh: "${text}"`);
  }

  renderQuickChips() {
    const app = this.app;
    if (!app.dom.quickChipsRow) return;
    const quickList = VOCABULARY.slice(0, 10);
    const customList = this.getCustomChips();
    const allChips = [
      ...quickList.map(v => ({ id: v.id, vi: v.vi, en: v.en })),
      ...(Array.isArray(customList) ? customList : [])
    ];

    const isEn = getLanguage() === 'en';
    const row = app.dom.quickChipsRow;
    row.textContent = '';

    allChips.forEach(v => {
      if (!v || typeof v !== 'object') return;
      const viText = String(v.vi ?? '');
      const enText = String(v.en || viText);
      const chipId = String(v.id ?? '');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'phrase-chip-btn';
      btn.dataset.id = chipId;
      btn.dataset.vi = viText;
      btn.dataset.en = enText;
      btn.textContent = isEn ? enText : viText;
      btn.addEventListener('click', () => {
        const isEnglish = getLanguage() === 'en';
        const textToSay = isEnglish ? (btn.dataset.en || btn.dataset.vi) : btn.dataset.vi;
        const id = btn.dataset.id;
        if (textToSay) {
          app.tts.speak(textToSay, getLanguage(), true);
          app.deviceHub.sendSpeakerCommand(id);
          this.addDialogueItem(isEnglish ? 'Deaf User (You)' : 'Người khiếm thính (Bạn)', textToSay, true);
          if (app.currentMode === UserModes.POV_AVATAR) {
            if (app.heroAvatarRenderer) app.heroAvatarRenderer.playSign(id);
            if (app.avatarRenderer) app.avatarRenderer.playSign(id);
          }
        }
      });
      row.appendChild(btn);
    });

    const btnAdd = document.createElement('button');
    btnAdd.type = 'button';
    btnAdd.className = 'phrase-chip-btn';
    btnAdd.id = 'btnAddCustomChip';
    btnAdd.style.borderColor = 'var(--primary-cyan)';
    btnAdd.style.color = 'var(--primary-cyan)';
    btnAdd.textContent = `+ ${isEn ? 'Add' : 'Thêm'}`;
    btnAdd.addEventListener('click', () => {
      if (app.dom.customChipModal) {
        app.dom.customChipModal.classList.add('active');
        if (app.dom.customChipInput) {
          app.dom.customChipInput.value = '';
          app.dom.customChipInput.focus();
        }
      }
    });
    row.appendChild(btnAdd);
  }

  addDialogueItem(sender, text, isSigner = true) {
    const app = this.app;
    if (!app.dom.dialogueList) return;
    const item = document.createElement('div');
    item.className = `dialogue-bubble ${isSigner ? 'signer' : 'hearing'}`;
    const timeStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    // Dựng DOM an toàn bằng textContent để chống XSS từ bản ghi STT/nhận diện thủ ngữ
    const textDiv = document.createElement('div');
    textDiv.textContent = text;

    const metaDiv = document.createElement('div');
    metaDiv.className = 'bubble-meta';

    const senderSpan = document.createElement('span');
    senderSpan.textContent = sender;

    const timeSpan = document.createElement('span');
    timeSpan.textContent = timeStr;

    metaDiv.appendChild(senderSpan);
    metaDiv.appendChild(timeSpan);
    item.appendChild(textDiv);
    item.appendChild(metaDiv);

    app.dom.dialogueList.appendChild(item);
    app.dom.dialogueList.scrollTop = app.dom.dialogueList.scrollHeight;
  }

  onNaturalSentenceReady(res) {
    const app = this.app;
    if (!res || !app.dom.sentenceFullText) return;
    app.dom.sentenceFullText.textContent = `"${res.text}"`;
    if (app.dom.sentenceUrgencyBadge) {
      if (res.urgency === 'high') {
        app.dom.sentenceUrgencyBadge.textContent = 'KHẨN CẤP';
        app.dom.sentenceUrgencyBadge.style.color = 'var(--accent-rose)';
      } else if (res.urgency === 'medium') {
        app.dom.sentenceUrgencyBadge.textContent = 'QUAN TRỌNG';
        app.dom.sentenceUrgencyBadge.style.color = 'var(--accent-amber)';
      } else {
        app.dom.sentenceUrgencyBadge.textContent = 'TỰ NHIÊN';
        app.dom.sentenceUrgencyBadge.style.color = 'var(--accent-green)';
      }
    }
  }

  handleAcousticAlert(alert) {
    const app = this.app;
    if (!alert) return;
    const msg = `${alert.icon || '⚠️'} ${alert.label}`;
    this.showToast(msg);
    if (app.dom.detectedText) {
      app.dom.detectedText.textContent = msg;
    }
  }

  updatePredictions(lastToken) {
    const app = this.app;
    if (!app.dom.predictChipsRow) return;
    const suggestions = ConversationalPredictor.getSuggestions(lastToken);
    const row = app.dom.predictChipsRow;
    row.textContent = '';

    suggestions.forEach(s => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'predict-chip';
      btn.dataset.token = String(s.token ?? '');
      btn.dataset.text = String(s.text ?? '');
      const span = document.createElement('span');
      span.textContent = String(s.text ?? '');
      btn.appendChild(span);
      btn.addEventListener('click', () => {
        const text = btn.dataset.text;
        const token = btn.dataset.token;
        app.tts.speak(text, getLanguage(), true);
        this.addDialogueItem('Người khiếm thính (Bạn)', text, true);
        app.sentenceBuilder.addToken(token);
        this.updatePredictions(token);
      });
      row.appendChild(btn);
    });
  }
}
