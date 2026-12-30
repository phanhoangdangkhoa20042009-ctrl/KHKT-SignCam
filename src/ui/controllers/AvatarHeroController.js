/**
 * AvatarHeroController - Điều khiển không gian làm việc Robot Avatar 3D (Three.js WebGL)
 * Hỗ trợ dịch văn bản/giọng nói sang thủ ngữ VSL trực quan và tra cứu từ vựng cử chỉ
 */

import { ThreeAvatarRenderer } from '../../avatar/threeAvatarRenderer.js';
import { getMotionVerificationStatus } from '../../avatar/motion/vslMotionLibrary.js';
import { getLanguage } from '../../core/i18n/index.js';
import { parseVietnameseToSignGloss, getTokenDisplayLabel } from '../../conversation/vietnameseToSignParser.js';

const TOKEN_DISPLAY_LABELS = {
  chao_ban: 'Xin chào',
  cam_on: 'Cảm ơn',
  xin_loi: 'Xin lỗi',
  tam_biet: 'Tạm biệt',
  khoe_khong: 'Khỏe không?',
  ten_gi: 'Tên gì?',
  rat_vui: 'Rất vui',
  doi_bung: 'Đói bụng',
  uong_nuoc: 'Uống nước',
  can_nuoc: 'Uống nước',
  ve_sinh: 'Vệ sinh',
  nha_ve_sinh: 'Vệ sinh',
  nghi_ngoi: 'Nghỉ ngơi',
  troi_nong: 'Trời nóng',
  troi_lanh: 'Trời lạnh',
  giup_do: 'Giúp đỡ',
  giup_toi: 'Giúp tôi',
  cuu_toi: 'Cứu tôi',
  dau_met: 'Đau / Mệt',
  uong_thuoc: 'Uống thuốc',
  di_benh_vien: 'Đi bệnh viện',
  kham_benh: 'Khám bệnh',
  yeu_thuong: 'Yêu thương',
  dong_y: 'Đồng ý',
  khong_dong_y: 'Không',
  tuyet_voi: 'Tuyệt vời',
  co_len: 'Cố lên',
  binh_tinh: 'Bình tĩnh',
  o_dau: 'Ở đâu?',
  bao_nhieu_tien: 'Bao nhiêu tiền?',
  dung_lai: 'Dừng lại',
  toi: 'Tôi',
  ban: 'Bạn',
  muon: 'Muốn',
  an: 'Ăn',
  hieu_khong: 'Hiểu không?',
  thich_khong: 'Thích không?',
  hom_nay: 'Hôm nay',
  ngay_mai: 'Ngày mai',
  hom_qua: 'Hôm qua',
  me_oi: 'Mẹ',
  bo_oi: 'Bố',
  ban_be: 'Bạn bè',
  di_dau: 'Đi đâu?'
};

function formatTokenChipLabel(token) {
  if (!token) return '';
  const key = String(token).toLowerCase().trim();
  if (TOKEN_DISPLAY_LABELS[key]) return TOKEN_DISPLAY_LABELS[key];
  if (key.startsWith('letter_')) {
    return key.slice(7).toUpperCase();
  }
  const vocabHit = AVATAR_VOCAB_LIST.find((v) => v.id === key);
  if (vocabHit) return vocabHit.vi;
  return getTokenDisplayLabel(key);
}

export const AVATAR_VOCAB_LIST = [
  // 1. Xã giao
  { id: 'chao_ban', vi: 'Xin chào', cat: 'xa_giao' },
  { id: 'cam_on', vi: 'Cảm ơn', cat: 'xa_giao' },
  { id: 'xin_loi', vi: 'Xin lỗi', cat: 'xa_giao' },
  { id: 'tam_biet', vi: 'Tạm biệt', cat: 'xa_giao' },
  { id: 'khoe_khong', vi: 'Bạn khỏe không?', cat: 'xa_giao' },
  { id: 'ten_gi', vi: 'Bạn tên gì?', cat: 'xa_giao' },
  { id: 'rat_vui', vi: 'Rất vui được gặp', cat: 'xa_giao' },
  // 2. Sinh hoạt
  { id: 'doi_bung', vi: 'Đói bụng / Muốn ăn', cat: 'sinh_hoat' },
  { id: 'uong_nuoc', vi: 'Muốn uống nước', cat: 'sinh_hoat' },
  { id: 've_sinh', vi: 'Đi vệ sinh (WC)', cat: 'sinh_hoat' },
  { id: 'nghi_ngoi', vi: 'Muốn nghỉ ngơi', cat: 'sinh_hoat' },
  { id: 'troi_nong', vi: 'Trời nóng quá', cat: 'sinh_hoat' },
  { id: 'troi_lanh', vi: 'Trời lạnh quá', cat: 'sinh_hoat' },
  // 3. Y tế & SOS
  { id: 'giup_do', vi: 'Cần giúp đỡ', cat: 'y_te' },
  { id: 'cuu_toi', vi: 'Cứu tôi với (SOS)', cat: 'y_te' },
  { id: 'dau_met', vi: 'Bị đau / Mệt mỏi', cat: 'y_te' },
  { id: 'uong_thuoc', vi: 'Cần uống thuốc', cat: 'y_te' },
  { id: 'di_benh_vien', vi: 'Đi bệnh viện', cat: 'y_te' },
  // 4. Cảm xúc & Ý kiến
  { id: 'yeu_thuong', vi: 'Tôi yêu bạn (ILY)', cat: 'cam_xuc' },
  { id: 'dong_y', vi: 'Đồng ý / Like', cat: 'cam_xuc' },
  { id: 'khong_dong_y', vi: 'Không đồng ý / Dislike', cat: 'cam_xuc' },
  { id: 'tuyet_voi', vi: 'Tuyệt vời / OK', cat: 'cam_xuc' },
  { id: 'co_len', vi: 'Cố lên!', cat: 'cam_xuc' },
  { id: 'binh_tinh', vi: 'Bình tĩnh', cat: 'cam_xuc' },
  // 5. Hỏi đáp & Chỉ đường
  { id: 'o_dau', vi: 'Ở đâu?', cat: 'hoi_dap' },
  { id: 'bao_nhieu_tien', vi: 'Bao nhiêu tiền?', cat: 'hoi_dap' },
  { id: 'dung_lai', vi: 'Dừng lại / Stop', cat: 'hoi_dap' }
];

export class AvatarHeroController {
  constructor(app) {
    this.app = app;
    this.dom = app.dom || {};
    this.heroAvatarRenderer = null;
    this._heroVocabInitialized = false;
    this.lastSentenceTokens = [];
    this.lastSentenceClauses = [];
    this.lastSentenceDisplay = '';
    this.lastSentenceNmm = 'neutral';
    this.lastSentenceLoopSingle = false;
    this._chipStripEl = null;
  }

  _getActiveRenderer() {
    const active = this.app?.heroAvatarRenderer || this.heroAvatarRenderer || null;
    if (active && this.heroAvatarRenderer !== active) {
      this.heroAvatarRenderer = active;
    }
    return active;
  }

  _guardManualPlayback(tokenCount = 1) {
    if (!this.app) return;
    const now = typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
    const holdMs = Math.max(8000, Math.max(1, tokenCount) * 2200);
    this.app._manualAvatarActiveUntil = now + holdMs;
  }

  initWorkspace() {
    if (!this.heroAvatarRenderer && this.dom.heroAvatarCanvas) {
      // Phase 4/6: dùng trực tiếp ThreeAvatarRenderer (không còn phụ thuộc SignAvatarRenderer 2D)
      this.heroAvatarRenderer = this.app.heroAvatarRenderer || new ThreeAvatarRenderer(this.dom.heroAvatarCanvas);
      this.app.heroAvatarRenderer = this.heroAvatarRenderer;
    }
    if (this.dom.heroVocabGrid && !this._heroVocabInitialized) {
      this._heroVocabInitialized = true;

      const renderChips = (category = 'all') => {
        const filtered = category === 'all' ? AVATAR_VOCAB_LIST : AVATAR_VOCAB_LIST.filter(item => item.cat === category);
        this.dom.heroVocabGrid.innerHTML = filtered.map(v => {
          const status = getMotionVerificationStatus(v.id);
          const isVerified = status === 'canonical';
          const badge = isVerified
            ? ''
            : ' <small aria-label="Chưa thẩm định VSL" style="opacity:0.75;font-size:0.72em;">(chưa duyệt)</small>';
          const title = isVerified
            ? 'Đã thẩm định VSL chuẩn'
            : 'Chưa thẩm định bởi người ký VSL thật — chỉ mang tính tham khảo kỹ thuật';
          return `
          <button class="hero-ctrl-btn hero-vocab-btn" data-id="${v.id}" data-vi="${v.vi}" data-verification="${status}" title="${title}">
            <span>${v.vi}${badge}</span>
          </button>
        `;
        }).join('');

        this.dom.heroVocabGrid.querySelectorAll('.hero-vocab-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            this.dom.heroVocabGrid.querySelectorAll('.hero-vocab-btn').forEach(b => b.classList.remove('primary'));
            btn.classList.add('primary');
            const id = btn.dataset.id;
            const vi = btn.dataset.vi;
            this.executeAvatarSign(id, vi);
          });
        });
      };

      renderChips('all');

      // Category tab clicks
      if (this.dom.heroCategoryTabs) {
        this.dom.heroCategoryTabs.querySelectorAll('button').forEach(tabBtn => {
          tabBtn.addEventListener('click', () => {
            this.dom.heroCategoryTabs.querySelectorAll('button').forEach(b => b.classList.remove('active'));
            tabBtn.classList.add('active');
            renderChips(tabBtn.dataset.cat || 'all');
          });
        });
      }

      // NLP Text Translation
      const triggerTextTranslation = () => {
        const query = (this.dom.inputAvatarSpeechTranslate?.value || '').trim();
        if (!query) return;
        this.executeAvatarSign(query, query);
      };

      if (this.dom.btnTranslateToAvatar) {
        this.dom.btnTranslateToAvatar.addEventListener('click', triggerTextTranslation);
      }
      if (this.dom.inputAvatarSpeechTranslate) {
        this.dom.inputAvatarSpeechTranslate.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') triggerTextTranslation();
        });
      }

      // Mic input for Avatar
      if (this.dom.btnMicAvatarTranslate) {
        let isMicListening = false;
        let avatarSpeechRec = null;

        this.dom.btnMicAvatarTranslate.addEventListener('click', () => {
          const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
          if (!SpeechRec) {
            this.app.showToast('Trình duyệt chưa hỗ trợ SpeechRecognition.');
            return;
          }

          if (isMicListening && avatarSpeechRec) {
            avatarSpeechRec.stop();
            isMicListening = false;
            if (this.dom.iconMicAvatar) this.dom.iconMicAvatar.textContent = 'mic';
            if (this.dom.textMicAvatar) this.dom.textMicAvatar.textContent = 'Nói';
            this.dom.btnMicAvatarTranslate.classList.remove('primary');
            return;
          }

          try {
            avatarSpeechRec = new SpeechRec();
            avatarSpeechRec.lang = getLanguage() === 'vi' ? 'vi-VN' : 'en-US';
            avatarSpeechRec.continuous = false;
            avatarSpeechRec.interimResults = false;
            // Phase 3 E5: theo doi onstart/onresult de phan biet headless (onstart khong bao gio fire, chi co onend) voi may that.
            let micStarted = false;
            let micGotResult = false;

            const setMicListeningUi = () => {
              isMicListening = true;
              if (this.dom.iconMicAvatar) this.dom.iconMicAvatar.textContent = 'mic_off';
              if (this.dom.textMicAvatar) this.dom.textMicAvatar.textContent = 'Đang nghe...';
              this.dom.btnMicAvatarTranslate.classList.add('primary');
            };
            const resetMicUi = () => {
              isMicListening = false;
              if (this.dom.iconMicAvatar) this.dom.iconMicAvatar.textContent = 'mic';
              if (this.dom.textMicAvatar) this.dom.textMicAvatar.textContent = 'Nói';
              this.dom.btnMicAvatarTranslate.classList.remove('primary');
            };

            avatarSpeechRec.onstart = () => {
              micStarted = true;
              setMicListeningUi();
              this.app.showToast('🎤 Đang lắng nghe giọng nói... Hãy nói một câu!');
            };

            avatarSpeechRec.onresult = (evt) => {
              micGotResult = true;
              const transcript = evt.results[0]?.[0]?.transcript || '';
              if (transcript) {
                if (this.dom.inputAvatarSpeechTranslate) {
                  this.dom.inputAvatarSpeechTranslate.value = transcript;
                }
                this.executeAvatarSign(transcript, transcript);
              }
            };

            avatarSpeechRec.onerror = (err) => {
              console.warn('Avatar speech recognition error:', err);
              resetMicUi();
              this.app.showToast('Không nhận diện được giọng nói. Vui lòng thử lại!');
            };

            avatarSpeechRec.onend = () => {
              resetMicUi();
              // Headless / khong co mic: onstart khong bao gio fire, chi co onend. Bao trung thuc thay vi im lang.
              if (!micStarted && !micGotResult) {
                this.app.showToast('⚠️ Không thể bắt đầu nhận diện giọng nói. Vui lòng kiểm tra quyền micro và thử lại.');
              }
            };

            avatarSpeechRec.start();
            // Phase 3 E5: doi UI lac quan ngay sau start(), khong cho onstart moi doi. Neu onstart khong fire thi onend/toast tren se bao loi.
            setMicListeningUi();
            this.app.showToast('🎤 Đang lắng nghe giọng nói... Hãy nói một câu!');
          } catch (err) {
            console.warn('SpeechRecognition start error:', err);
            if (this.dom.iconMicAvatar) this.dom.iconMicAvatar.textContent = 'mic';
            if (this.dom.textMicAvatar) this.dom.textMicAvatar.textContent = 'Nói';
            this.dom.btnMicAvatarTranslate.classList.remove('primary');
            this.app.showToast('⚠️ Không thể bắt đầu nhận diện giọng nói. Vui lòng kiểm tra quyền micro và thử lại.');
          }
        });
      }
    }
  }

  _ensureChipStripContainer() {
    if (typeof document === 'undefined') return null;
    if (this._chipStripEl && this._chipStripEl.isConnected) return this._chipStripEl;
    const existing = document.getElementById('heroSentenceChipStrip');
    if (existing) {
      this._chipStripEl = existing;
      return existing;
    }
    const anchor = this.dom.heroAvatarCurrentPose?.parentElement || this.dom.heroPhraseHintText || this.dom.heroAvatarCurrentPose;
    if (!anchor || !anchor.parentElement) return null;

    const strip = document.createElement('div');
    strip.id = 'heroSentenceChipStrip';
    strip.className = 'hero-sentence-chip-strip';
    strip.setAttribute('role', 'list');
    strip.setAttribute('aria-label', 'Tiến độ dịch câu sang thủ ngữ VSL');
    strip.style.cssText = [
      'display:flex',
      'flex-wrap:wrap',
      'align-items:center',
      'gap:6px',
      'margin-top:8px',
      'padding:6px 10px',
      'border-radius:12px',
      'background:rgba(15,23,42,0.88)',
      'border:1px solid rgba(56,189,248,0.35)'
    ].join(';');
    anchor.parentElement.insertBefore(strip, anchor.nextSibling);
    this._chipStripEl = strip;
    return strip;
  }

  _renderSentenceChips(tokens, activeIndex = 0) {
    const strip = this._ensureChipStripContainer();
    if (!strip || !Array.isArray(tokens) || tokens.length === 0) return;
    strip.innerHTML = '';

    tokens.forEach((tok, idx) => {
      const chip = document.createElement('span');
      const isActive = idx === activeIndex;
      const isDone = idx < activeIndex;
      chip.className = `hero-sentence-chip${isActive ? ' active' : ''}${isDone ? ' done' : ''}`;
      chip.setAttribute('role', 'listitem');
      chip.dataset.token = String(tok);
      chip.dataset.index = String(idx);
      chip.dataset.active = isActive ? 'true' : 'false';
      if (isActive) {
        chip.setAttribute('aria-current', 'step');
      }
      chip.textContent = formatTokenChipLabel(tok);
      chip.style.cssText = isActive
        ? 'padding:4px 10px;border-radius:999px;font-size:0.82rem;font-weight:700;color:#ffffff;background:linear-gradient(135deg,#06b6d4,#8b5cf6);border:1.5px solid #67e8f9;box-shadow:0 0 10px rgba(6,182,212,0.55);transition:all 0.18s ease;'
        : isDone
          ? 'padding:4px 10px;border-radius:999px;font-size:0.8rem;font-weight:600;color:#a7f3d0;background:rgba(16,185,129,0.22);border:1px solid rgba(52,211,153,0.45);transition:all 0.18s ease;'
          : 'padding:4px 10px;border-radius:999px;font-size:0.8rem;font-weight:600;color:#e2e8f0;background:rgba(51,65,85,0.75);border:1px solid rgba(148,163,184,0.35);transition:all 0.18s ease;';
      strip.appendChild(chip);

      if (idx < tokens.length - 1) {
        const arrow = document.createElement('span');
        arrow.textContent = '→';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.style.cssText = 'color:#64748b;font-size:0.78rem;font-weight:700;user-select:none;';
        strip.appendChild(arrow);
      }
    });
  }

  _playTokenSequence(rawTokens, displayLabel, nmmTag = 'neutral', options = {}) {
    const renderer = this._getActiveRenderer();
    if (!renderer || !Array.isArray(rawTokens) || rawTokens.length === 0) return false;
    if (this.dom.iconHeroPlay) this.dom.iconHeroPlay.textContent = 'pause';
    if (this.dom.textHeroPlay) this.dom.textHeroPlay.textContent = 'Tạm Dừng';

    // Nút từ vựng nhanh 1 chạm: phát lặp mượt bằng playSign() để người dùng quan sát rõ ràng (không tự tắt về rest pose sau 1.4s)
    if (options.loopSingle && rawTokens.length === 1 && typeof renderer.playSign === 'function') {
      const resolvedSingle = typeof renderer._resolvePoseKey === 'function'
        ? renderer._resolvePoseKey(rawTokens[0])
        : rawTokens[0];
      if (resolvedSingle) {
        renderer.playSign(resolvedSingle, { nmmTag });
        const stepLabel = formatTokenChipLabel(resolvedSingle);
        if (this.dom.heroAvatarCurrentPose) {
          this.dom.heroAvatarCurrentPose.textContent = `${displayLabel} [1/1]`;
        }
        if (this.dom.heroPhraseHintText) {
          this.dom.heroPhraseHintText.textContent = `Đang thực hiện cử chỉ: "${stepLabel}" (${resolvedSingle}) [1/1]`;
        }
        this._renderSentenceChips([resolvedSingle], 0);
        return true;
      }
    }

    let activeTokens = [...rawTokens];
    const clauses = Array.isArray(options.clauses) ? options.clauses : [];
    let renderedInitial = false;
    const onStep = (poseKey, idx, total) => {
      renderedInitial = true;
      if (Array.isArray(renderer.sequenceQueue) && renderer.sequenceQueue.length > 0) {
        activeTokens = [...renderer.sequenceQueue];
      }
      // Chuyển NMM theo từng mệnh đề khi phát chuỗi đa câu/câu ghép liên tục (không reset về rest pose)
      if (clauses.length > 1 && idx > 0) {
        const activeClause = clauses.find((c) => idx >= c.startIndex && idx < c.endIndex);
        if (activeClause && activeClause.nmmTag) {
          renderer.currentNmmTag = activeClause.nmmTag;
        }
      }
      const stepLabel = formatTokenChipLabel(poseKey || activeTokens[idx]);
      if (this.dom.heroAvatarCurrentPose) {
        this.dom.heroAvatarCurrentPose.textContent = `${displayLabel} [${idx + 1}/${total}]`;
      }
      if (this.dom.heroPhraseHintText) {
        this.dom.heroPhraseHintText.textContent = poseKey
          ? `Đang thực hiện cử chỉ: "${stepLabel}" (${poseKey}) [${idx + 1}/${total}]`
          : `Đang thực hiện: "${displayLabel}" [${idx + 1}/${total}]`;
      }
      this._renderSentenceChips(activeTokens, idx);
    };

    const onComplete = () => {
      if (this.dom.iconHeroPlay) this.dom.iconHeroPlay.textContent = 'play_arrow';
      if (this.dom.textHeroPlay) this.dom.textHeroPlay.textContent = 'Phát';
      if (activeTokens.length > 0) {
        this._renderSentenceChips(activeTokens, activeTokens.length);
      }
    };

    renderer.playSequence(rawTokens, onStep, onComplete, { nmmTag });
    const queued = Array.isArray(renderer.sequenceQueue) && renderer.sequenceQueue.length > 0
      ? renderer.sequenceQueue
      : rawTokens;
    if (!renderedInitial) {
      this._renderSentenceChips(queued, 0);
      if (this.dom.heroAvatarCurrentPose) {
        this.dom.heroAvatarCurrentPose.textContent = `${displayLabel} [1/${queued.length}]`;
      }
    }
    return true;
  }

  replayLastSentence() {
    const renderer = this._getActiveRenderer();
    if (!renderer) return false;
    if (!this.lastSentenceTokens || this.lastSentenceTokens.length === 0) {
      this.executeAvatarSign('chao_ban', 'Xin chào');
      return true;
    }
    this._guardManualPlayback(this.lastSentenceTokens.length);
    return this._playTokenSequence(
      this.lastSentenceTokens,
      this.lastSentenceDisplay || this.lastSentenceTokens.join(' '),
      this.lastSentenceNmm || 'neutral',
      { loopSingle: this.lastSentenceLoopSingle, clauses: this.lastSentenceClauses }
    );
  }

  executeAvatarSign(keyOrSentence, displayText) {
    if (!keyOrSentence) return;
    const trimmed = String(keyOrSentence).trim();
    if (!trimmed) return;

    const renderer = this._getActiveRenderer();
    if (this.app?.stt && typeof this.app.stt.stop === 'function') {
      this.app.stt.stop();
    }

    // Nhận diện trực tiếp mã cử chỉ đơn lẻ (vd: 'chao_ban', 'di_benh_vien', 'uong_nuoc') từ nút từ vựng
    // tránh để parser coi mã có dấu gạch dưới như từ lạ rồi đánh vần từng chữ cái.
    const isDirectPoseId = !/\s/.test(trimmed) && (
      /^[a-z0-9]+(?:_[a-z0-9]+)+$/i.test(trimmed) ||
      (renderer && typeof renderer._resolvePoseKey === 'function' &&
        renderer._resolvePoseKey(trimmed) === trimmed.toLowerCase())
    );

    let rawTokens;
    let clauses = [];
    let nmmTag = 'neutral';
    if (isDirectPoseId) {
      const directKey = trimmed.toLowerCase();
      rawTokens = [directKey];
      nmmTag = (renderer && typeof renderer._inferPoseNmmTag === 'function')
        ? renderer._inferPoseNmmTag(directKey)
        : 'neutral';
    } else {
      const parsed = parseVietnameseToSignGloss(trimmed);
      // Truyền toàn bộ rawTokens liên tục cho playSequence() (SLERP co-articulation giữa mọi mệnh đề,
      // không reset về rest pose giữa các từ), đồng thời giữ metadata mệnh đề cho NMM theo mệnh đề.
      rawTokens = (parsed && Array.isArray(parsed.tokens) && parsed.tokens.length > 0)
        ? parsed.tokens
        : [trimmed];
      clauses = (parsed && Array.isArray(parsed.clauses)) ? parsed.clauses : [];
      nmmTag = (parsed && parsed.nmmTag) || 'neutral';
    }

    const canLoopSingle = rawTokens.length === 1 && Boolean(
      isDirectPoseId ||
      (renderer && typeof renderer._resolvePoseKey === 'function' &&
        renderer._resolvePoseKey(rawTokens[0]) &&
        !String(rawTokens[0]).startsWith('letter_'))
    );

    this._guardManualPlayback(rawTokens.length);

    const displayLabel = displayText || trimmed;
    this.lastSentenceTokens = [...rawTokens];
    this.lastSentenceClauses = clauses;
    this.lastSentenceDisplay = displayLabel;
    this.lastSentenceNmm = nmmTag;
    this.lastSentenceLoopSingle = canLoopSingle;

    if (renderer) {
      this._playTokenSequence(rawTokens, displayLabel, nmmTag, { loopSingle: canLoopSingle, clauses });
    }
    if (this.app.tts) {
      this.app.tts.speak(displayLabel, getLanguage(), true);
    }
  }
}
