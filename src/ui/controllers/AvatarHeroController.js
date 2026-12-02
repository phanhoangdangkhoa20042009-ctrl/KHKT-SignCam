/**
 * AvatarHeroController - Điều khiển không gian làm việc Robot Avatar 3D (Three.js WebGL)
 * Hỗ trợ dịch văn bản/giọng nói sang thủ ngữ VSL trực quan và tra cứu từ vựng cử chỉ
 */

import { SignAvatarRenderer } from '../render/signAvatar.js';
import { getLanguage } from '../../core/i18n/index.js';
import { parseVietnameseToSignGloss } from '../../conversation/vietnameseToSignParser.js';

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
    this.dom = app.dom;
    this.heroAvatarRenderer = null;
    this._heroVocabInitialized = false;
  }

  initWorkspace() {
    if (!this.heroAvatarRenderer && this.dom.heroAvatarCanvas) {
      // Phase 6: dung lai renderer main.js da tao o _initRenderers, tranh 2 wrapper/2 engine Three tren cung 1 canvas.
      this.heroAvatarRenderer = this.app.heroAvatarRenderer || new SignAvatarRenderer(this.dom.heroAvatarCanvas);
      this.app.heroAvatarRenderer = this.heroAvatarRenderer;
    }
    if (this.dom.heroVocabGrid && !this._heroVocabInitialized) {
      this._heroVocabInitialized = true;

      const renderChips = (category = 'all') => {
        const filtered = category === 'all' ? AVATAR_VOCAB_LIST : AVATAR_VOCAB_LIST.filter(item => item.cat === category);
        this.dom.heroVocabGrid.innerHTML = filtered.map(v => `
          <button class="hero-ctrl-btn hero-vocab-btn" data-id="${v.id}" data-vi="${v.vi}">
            <span>${v.vi}</span>
          </button>
        `).join('');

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

  executeAvatarSign(keyOrSentence, displayText) {
    if (!keyOrSentence) return;
    if (this.dom.iconHeroPlay) this.dom.iconHeroPlay.textContent = 'pause';
    if (this.dom.textHeroPlay) this.dom.textHeroPlay.textContent = 'Tạm Dừng';
    if (this.heroAvatarRenderer) {
      this.heroAvatarRenderer.resume();
      // Dung parser da co san thay vi playSign ca cau: tach cau thanh token VSL roi phat chuoi.
      // Vocab chip truyen id nhu 'chao_ban' -> parser tra [] -> fallback [id] van chay dung.
      const parsed = parseVietnameseToSignGloss(keyOrSentence);
      const rawTokens = (parsed && parsed.tokens && parsed.tokens.length > 0) ? parsed.tokens : [keyOrSentence];
      const resolve = (t) => (typeof this.heroAvatarRenderer._resolvePoseKey === 'function' ? this.heroAvatarRenderer._resolvePoseKey(t) : t);
      const tokenList = rawTokens.map(resolve).filter(Boolean);
      if (tokenList.length === 0) {
        if (this.dom.heroAvatarCurrentPose) this.dom.heroAvatarCurrentPose.textContent = `Chưa có cử chỉ cho: "${displayText || keyOrSentence}"`;
        if (this.dom.heroPhraseHintText) this.dom.heroPhraseHintText.textContent = 'Chưa có cử chỉ cho câu này — thử từ trong danh sách từ vựng.';
        if (this.dom.iconHeroPlay) this.dom.iconHeroPlay.textContent = 'play_arrow';
        if (this.dom.textHeroPlay) this.dom.textHeroPlay.textContent = 'Phát';
      } else {
        const onStep = (poseKey, idx, total) => {
          if (this.dom.heroAvatarCurrentPose) {
            this.dom.heroAvatarCurrentPose.textContent = poseKey ? `${displayText || keyOrSentence} [${idx + 1}/${total}]` : `Chưa có cử chỉ cho: "${displayText || keyOrSentence}"`;
          }
          if (this.dom.heroPhraseHintText) {
            this.dom.heroPhraseHintText.textContent = poseKey ? `Đang thực hiện cử chỉ: "${poseKey}" (${idx + 1}/${total})` : 'Chưa có cử chỉ cho từ này.';
          }
        };
        this.heroAvatarRenderer.playSequence(tokenList, onStep);
        if (this.dom.heroAvatarCurrentPose && !this.dom.heroAvatarCurrentPose.textContent.includes('[') && !this.dom.heroAvatarCurrentPose.textContent.includes('Chưa có cử chỉ')) {
          this.dom.heroAvatarCurrentPose.textContent = `${displayText || keyOrSentence} [1/${tokenList.length}]`;
        }
      }
    }
    if (this.app.tts) {
      this.app.tts.speak(displayText || keyOrSentence, getLanguage(), true);
    }
  }
}
