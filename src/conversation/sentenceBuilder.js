/**
 * Advanced Conversational Engine - Bộ Ghép Câu Hội Thoại Tự Nhiên Tiếng Việt
 * Chuyển đổi chuỗi ký hiệu thủ ngữ (VSL telegraphic tokens) thành câu nói tiếng Việt hoàn chỉnh,
 * chuẩn ngữ pháp, tự nhiên, giàu sắc thái biểu cảm và phát âm tròn vành rõ chữ.
 *
 * Façade bảo toàn 100% public API (`TOKEN_VIETNAMESE_MAP`, `GRAMMAR_RULES`, `SentenceBuilder`)
 * và các phương thức `_` trên prototype; phần bảng từ điển, quy tắc ngữ pháp, bộ lắp ráp mệnh đề
 * và trợ giúp Beam Search được tách mô-đun trong `src/conversation/sentence/`.
 */

import { parseSignGlossToVietnamese } from './vietnameseToSignParser.js';
import { VslDialectAdapter } from '../recognition/vslDialectAdapter.js';
import { SpatialLocusTracker } from '../recognition/features/spatialLocusTracker.js';
import { VslBeamSearchDecoder } from '../recognition/vslBeamSearchDecoder.js';
import { TOKEN_VIETNAMESE_MAP } from './sentence/tokenVietnameseMap.js';
import { GRAMMAR_RULES } from './sentence/grammarRulesCatalog.js';
import {
  normalizeGrammaticalMarker,
  canonicalizeToken,
  matchBestMultiTokenRule,
  matchSingleTokenRule,
  buildFallbackSentence,
  assembleMultiWordClause,
  inferClauseUrgency,
  applyNonManualModulation,
  registerOpenVocabLabels
} from './sentence/clauseAssembler.js';
import {
  getNowTimestamp,
  resolveBeamStepArgs,
  normalizeBeamCandidates,
  syncBeamHypothesisTokens,
  buildCommittedClauseRecord
} from './sentence/beamStepHelper.js';
// GeminiOrchestrator nạp lười qua dynamic import() trong synthesizeWithGemini(),
// để vendor-genai không bị kéo vào main chunk lúc mở app.

export { TOKEN_VIETNAMESE_MAP, GRAMMAR_RULES, registerOpenVocabLabels };

export class SentenceBuilder {
  constructor(options = {}) {
    this.bufferWindowMs = options.bufferWindowMs || 3200;
    this.clauseSilenceMs = options.clauseSilenceMs || this.bufferWindowMs;
    this.recentTokens = [];
    this.committedClauses = [];
    this._lastBeamTimestamp = 0;
    this._lastActivityTimestamp = 0;
    this.politeMode = options.politeMode !== undefined ? options.politeMode : true;
    this.onSentenceReady = options.onSentenceReady || null;
    this.onClauseCommitted = options.onClauseCommitted || null;
    this.dialectAdapter = options.dialectAdapter || new VslDialectAdapter();
    this.locusTracker = options.locusTracker || new SpatialLocusTracker();
    this.beamDecoder = options.beamDecoder || new VslBeamSearchDecoder();
    this.geminiOrchestrator = options.geminiOrchestrator || null;
  }

  _normalizeGrammaticalMarker(markerOrNmm) {
    return normalizeGrammaticalMarker(markerOrNmm);
  }

  _canonicalizeToken(rawToken) {
    return canonicalizeToken(rawToken, this.dialectAdapter);
  }

  /**
   * Kết thúc mệnh đề hiện tại, lưu vào lịch sử câu đã hoàn tất với dấu câu chuẩn và reset cho mệnh đề tiếp theo.
   * @param {Object} [options={}]
   */
  commitClause(options = {}) {
    if (this.recentTokens.length === 0) {
      if (this.beamDecoder) this.beamDecoder.reset();
      this._lastBeamTimestamp = 0;
      return null;
    }

    const result = this.synthesizeSentence(options);
    const finalizedHyp = this.beamDecoder ? this.beamDecoder.finalize() : null;
    const commitTs = typeof options.timestamp === 'number' && Number.isFinite(options.timestamp)
      ? options.timestamp
      : (this._lastBeamTimestamp || getNowTimestamp());

    const committed = buildCommittedClauseRecord(result, finalizedHyp, commitTs);

    if (committed) {
      this.committedClauses.push(committed);
      if (this.committedClauses.length > 25) {
        this.committedClauses.shift();
      }
      if (this.onClauseCommitted) {
        this.onClauseCommitted(committed);
      }
    }

    this.recentTokens = [];
    this._lastBeamTimestamp = 0;
    return committed;
  }

  /**
   * Gia hạn đồng hồ im lặng khi người dùng vẫn đang chủ động thực hiện cử chỉ tiếp theo,
   * tránh ngắt dở câu nhiều từ khi một cử chỉ động kéo dài.
   * @param {number} [nowTimestamp=performance.now()]
   */
  touchActivity(nowTimestamp = getNowTimestamp()) {
    if (this.recentTokens.length > 0 && typeof nowTimestamp === 'number' && Number.isFinite(nowTimestamp)) {
      if (nowTimestamp > this._lastActivityTimestamp) {
        this._lastActivityTimestamp = nowTimestamp;
      }
    }
  }

  /**
   * Kiểm tra khoảng lặng giữa các câu để tự động chốt mệnh đề trước và sẵn sàng cho câu mới liền mạch.
   * @param {number} [nowTimestamp=performance.now()]
   */
  checkSilenceTimeout(nowTimestamp = getNowTimestamp()) {
    if (this.recentTokens.length === 0 || this._lastBeamTimestamp <= 0) return null;
    const lastActive = Math.max(this._lastBeamTimestamp, this._lastActivityTimestamp || 0);
    if ((nowTimestamp - lastActive) > this.clauseSilenceMs) {
      return this.commitClause({ timestamp: nowTimestamp });
    }
    return null;
  }

  /**
   * Lấy toàn bộ văn bản nhiều mệnh đề đã chốt + mệnh đề đang ghép hiện tại.
   */
  getFullTranscript() {
    const parts = this.committedClauses.map(c => c.text).filter(Boolean);
    if (this.recentTokens.length > 0) {
      const active = this.synthesizeSentence();
      if (active && active.text) parts.push(active.text);
    }
    return parts.join(' ');
  }

  /**
   * Dịch chuỗi token hiện tại bằng Gemini 3.8 Flash Multimodal Brain
   * Thay thế hoàn toàn bảng tra cứu tĩnh, cho ra câu tự nhiên hoàn chỉnh kèm gợi ý phản hồi
   * @param {Object} [options={}]
   * @returns {Promise<{text: string, urgency: string, suggestedReplies: string[], source: string}>}
   */
  async synthesizeWithGemini(options = {}) {
    if (!this.geminiOrchestrator) {
      const { GeminiOrchestrator } = await import('../infrastructure/gemini/geminiOrchestrator.js');
      this.geminiOrchestrator = new GeminiOrchestrator(options.geminiOptions || {});
    }
    const currentTokenList = this.recentTokens.map(t => t.token);
    if (currentTokenList.length === 0) return null;
    return await this.geminiOrchestrator.translateVslSequence(currentTokenList);
  }

  /**
   * Tiếp nhận danh sách ứng viên cử chỉ từ bộ phân loại DTW / SignNet Ensemble qua thuật toán giải mã Beam Search.
   * Hỗ trợ cả 2 chữ ký:
   *   - addBeamStep(candidates, timestamp, options)
   *   - addBeamStep(candidates, { nmm, grammaticalMarker, directionalAgreement, timestamp })
   * Tự động chốt mệnh đề cũ khi vượt quá `clauseSilenceMs` và đồng bộ hồi tố (retroactive revision) toàn bộ chuỗi giả thuyết tốt nhất.
   * @param {Array<{token?: string, label?: string, distance?: number, confidence?: number, prob?: number}>} candidates
   * @param {number|Object} [timestampOrOptions]
   * @param {Object} [maybeOptions]
   */
  addBeamStep(candidates, timestampOrOptions = getNowTimestamp(), maybeOptions = {}) {
    if (!this.beamDecoder) {
      this.beamDecoder = new VslBeamSearchDecoder();
    }

    const { timestamp, options } = resolveBeamStepArgs(timestampOrOptions, maybeOptions);
    const normalizedCandidates = normalizeBeamCandidates(candidates, (rawTok) => this._canonicalizeToken(rawTok));
    if (normalizedCandidates.length === 0) {
      return null;
    }

    // Chốt mệnh đề trước một cách mượt mà nếu người dùng ngừng tay vượt quá ngưỡng khoảng lặng
    let committedPrevious = null;
    const lastActive = Math.max(this._lastBeamTimestamp, this._lastActivityTimestamp || 0);
    if (this.recentTokens.length > 0 && this._lastBeamTimestamp > 0 && (timestamp - lastActive) > this.clauseSilenceMs) {
      committedPrevious = this.commitClause({ timestamp: this._lastBeamTimestamp });
    }

    const bestHyp = this.beamDecoder.step(normalizedCandidates, timestamp);
    if (!bestHyp || !bestHyp.tokens || bestHyp.tokens.length === 0) {
      return null;
    }

    const marker = this._normalizeGrammaticalMarker(options.grammaticalMarker || options.nmm || options.marker);
    const directionalAgreement = options.directionalAgreement || null;

    this.recentTokens = syncBeamHypothesisTokens(bestHyp.tokens, this.recentTokens, {
      timestamp,
      marker,
      directionalAgreement
    });
    this._lastBeamTimestamp = timestamp;
    this._lastActivityTimestamp = timestamp;

    const sentenceResult = this.synthesizeSentence({
      ...options,
      grammaticalMarker: marker,
      directionalAgreement
    });

    if (sentenceResult) {
      sentenceResult.beamTokens = bestHyp.tokens.slice();
      sentenceResult.beamScore = bestHyp.score;
      sentenceResult.clauseIndex = this.committedClauses.length;
      if (committedPrevious) {
        sentenceResult.committedPrevious = committedPrevious;
      }
      if (this.onSentenceReady) {
        this.onSentenceReady(sentenceResult);
      }
    }

    return sentenceResult;
  }

  /**
   * Thêm một token vừa được nhận diện từ cử chỉ kèm ngữ cảnh phi thủ thế (Non-manual markers)
   * @param {string} token
   * @param {number} [timestamp=performance.now()]
   * @param {Object} [options={}]
   * @param {string} [options.grammaticalMarker] - POLAR_QUESTION, WH_QUESTION, NEGATION, AFFIRMATION, CONDITIONAL_TOPIC
   * @param {Object} [options.directionalAgreement] - Kết quả từ SpatialLocusTracker.resolveDirectionalAgreement
   */
  addToken(token, timestamp = performance.now(), options = {}) {
    if (!token || token === 'none' || token === 'unknown') return null;

    // Chuẩn hóa key và giải mã biến thể phương ngữ Bắc/Trung/Nam về mã chuẩn
    const rawKey = token.toLowerCase().trim();
    const normalizedKey = this.dialectAdapter ? this.dialectAdapter.resolveCanonicalToken(rawKey) : rawKey;

    // Dọn dẹp token đã quá thời gian trượt (Sliding buffer)
    this.recentTokens = this.recentTokens.filter(t => (timestamp - t.timestamp) <= this.bufferWindowMs);

    // Tránh thêm cùng 1 token trùng lặp liên tục khi người dùng đang giữ nguyên cử chỉ
    const last = this.recentTokens[this.recentTokens.length - 1];
    if (last && last.token === normalizedKey) {
      return null;
    }

    const marker = options.grammaticalMarker || options.marker || null;
    const directionalAgreement = options.directionalAgreement || null;
    this.recentTokens.push({ token: normalizedKey, timestamp, marker, directionalAgreement });

    // Phân tích và sinh câu hoàn chỉnh
    const sentenceResult = this.synthesizeSentence(options);
    if (sentenceResult && this.onSentenceReady) {
      this.onSentenceReady(sentenceResult);
    }
    return sentenceResult;
  }

  /**
   * Tổng hợp chuỗi tokens thành câu nói tự nhiên tiếng Việt chuẩn
   * @param {Object} [options={}]
   */
  synthesizeSentence(options = {}) {
    if (this.recentTokens.length === 0) return null;

    const rawTokenList = this.recentTokens.map(t => t.token);
    // Gộp các chữ cái đánh vần đơn lẻ liên tiếp (ví dụ n, a, m -> nam) trước khi phân tích ngữ pháp
    const currentTokenList = [];
    for (let i = 0; i < rawTokenList.length; i++) {
      const tk = rawTokenList[i];
      if (/^[a-z]$/i.test(tk)) {
        let spelled = tk.toLowerCase();
        while (i + 1 < rawTokenList.length && /^[a-z]$/i.test(rawTokenList[i + 1])) {
          i++;
          spelled += rawTokenList[i].toLowerCase();
        }
        currentTokenList.push(spelled);
      } else {
        currentTokenList.push(tk);
      }
    }
    const lastEntry = this.recentTokens[this.recentTokens.length - 1];
    const marker = options.grammaticalMarker || (lastEntry ? lastEntry.marker : null);
    const agreement = options.directionalAgreement || (lastEntry ? lastEntry.directionalAgreement : null);

    // 0. Ưu tiên cao nhất: Động từ chuyển hướng không gian (Directional Agreement)
    if (agreement && agreement.isDirectional && agreement.synthesizedSentence) {
      return {
        text: agreement.synthesizedSentence,
        tokens: [agreement.subject.entityId, agreement.verb, agreement.object.entityId],
        urgency: 'low',
        rawTokens: [...currentTokenList],
        isDirectional: true
      };
    }

    // 1. Kiểm tra đối sánh đa token (ưu tiên quy tắc khớp nhiều token nhất trong mệnh đề hiện tại)
    const bestMultiRule = matchBestMultiTokenRule(currentTokenList);
    if (bestMultiRule) {
      const res = {
        text: bestMultiRule.output,
        tokens: bestMultiRule.tokens,
        urgency: bestMultiRule.urgency,
        rawTokens: [...currentTokenList]
      };
      return this._applyNonManualModulation(res, currentTokenList[currentTokenList.length - 1], marker);
    }

    // 1b. Khớp mô hình ngữ pháp FST VSL đa token (Ý tưởng 16: SOV, Negation, Time-First) & ghép mệnh đề đa từ
    if (currentTokenList.length > 1) {
      const fstRes = parseSignGlossToVietnamese(currentTokenList, { politeMode: this.politeMode });
      if (fstRes && fstRes.pattern && fstRes.pattern !== 'GENERAL_SYNTHESIS' && fstRes.pattern !== 'EMPTY' && fstRes.pattern !== 'SINGLE_TOKEN') {
        const res = {
          text: fstRes.text,
          tokens: fstRes.tokens,
          urgency: 'low',
          pattern: fstRes.pattern,
          rawTokens: [...currentTokenList]
        };
        return this._applyNonManualModulation(res, currentTokenList[currentTokenList.length - 1], marker);
      }

      // Ghép mệnh đề đa từ tự nhiên khi chuỗi 2-5 ký hiệu không trùng quy tắc cố định (không bỏ rơi các từ đứng trước)
      const assembledText = this._assembleMultiWordClause(currentTokenList, fstRes);
      if (assembledText) {
        const res = {
          text: assembledText,
          tokens: [...currentTokenList],
          urgency: this._inferClauseUrgency(currentTokenList),
          pattern: 'CONTINUOUS_CLAUSE',
          rawTokens: [...currentTokenList]
        };
        return this._applyNonManualModulation(res, currentTokenList[currentTokenList.length - 1], marker);
      }
    }

    // 2. Đối sánh token đơn mới nhất với bảng quy tắc chuẩn
    const lastToken = currentTokenList[currentTokenList.length - 1];
    const singleRule = matchSingleTokenRule(lastToken);
    if (singleRule) {
      const res = {
        text: singleRule.output,
        tokens: [lastToken],
        urgency: singleRule.urgency,
        rawTokens: [...currentTokenList]
      };
      return this._applyNonManualModulation(res, lastToken, marker);
    }

    // 3. Fallback thông minh: Tuyệt đối KHÔNG có "Tôi muốn nói:", không in raw key gạch dưới
    const res = {
      text: buildFallbackSentence(lastToken),
      tokens: [lastToken],
      urgency: 'low',
      rawTokens: [...currentTokenList]
    };
    return this._applyNonManualModulation(res, lastToken, marker);
  }

  /**
   * Ghép mệnh đề đa từ liên tục thành câu tiếng Việt tự nhiên, không bị lặp từ "tôi" hoặc ký tự gạch dưới.
   * @private
   */
  _assembleMultiWordClause(tokenList, fstRes = null) {
    return assembleMultiWordClause(tokenList, fstRes, { politeMode: this.politeMode });
  }

  _inferClauseUrgency(tokenList) {
    return inferClauseUrgency(tokenList);
  }

  /**
   * Biến đổi câu nói theo Ngữ pháp Phi thủ thế (Non-Manual Grammar Markers)
   * @private
   */
  _applyNonManualModulation(res, lastToken, marker) {
    return applyNonManualModulation(res, lastToken, marker);
  }

  /**
   * Xóa bộ đệm
   */
  clear() {
    this.recentTokens = [];
    this.committedClauses = [];
    this._lastBeamTimestamp = 0;
    this._lastActivityTimestamp = 0;
    if (this.beamDecoder) {
      this.beamDecoder.reset();
    }
  }
}
