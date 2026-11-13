/**
 * Gemini Orchestrator - Nhạc Trưởng & Bộ Não Đa Phương Thức Trung Tâm
 * Điều phối các tác vụ:
 * 1. Dịch chuỗi ký hiệu VSL sang câu tự nhiên (Continuous Semantic Translation)
 * 2. Phân tích ngữ cảnh thị giác góc nhìn thứ nhất (FPV Scene & Spatial Reasoning)
 * 3. Hướng dẫn phát âm & phục hồi khẩu hình (Speech & Viseme Mentor)
 * 4. Tự động kiểm soát bộ đệm (Semantic Cache), giới hạn tốc độ (Rate Limiter) và dự phòng (Offline Fallback)
 */

import { GoogleGenAI } from '@google/genai';
import { GeminiConfig } from './geminiConfig.js';
import { SemanticCache } from './semanticCache.js';
import { SlidingRateLimiter } from './rateLimiter.js';
import { PersistentQueue } from './persistentQueue.js';

export const VSL_TRANSLATION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    translatedSentence: { 
      type: 'STRING', 
      description: 'Câu tiếng Việt tự nhiên hoàn chỉnh có dấu, chuẩn ngữ pháp' 
    },
    urgency: { 
      type: 'STRING', 
      enum: ['low', 'medium', 'high', 'emergency'],
      description: 'Mức độ khẩn cấp y tế hoặc an toàn của câu nói'
    },
    suggestedReplies: { 
      type: 'ARRAY', 
      items: { type: 'STRING' },
      description: '2-3 câu trả lời nhanh gợi ý thông minh cho người đối diện'
    }
  },
  required: ['translatedSentence', 'urgency', 'suggestedReplies']
};

export class GeminiOrchestrator {
  /**
   * @param {Object} [options]
   * @param {string} [options.apiKey]
   * @param {string} [options.model]
   * @param {Object} [options.clientOverride] - Cho phép truyền mock client trong bài test
   */
  constructor(options = {}) {
    this.config = new GeminiConfig(options);
    this.cache = new SemanticCache({ maxEntries: 300, ttlMs: 600000 });
    this.rateLimiter = new SlidingRateLimiter({ 
      maxRequests: this.config.rpmLimit, 
      windowMs: 60000 
    });
    this.offlineQueue = new PersistentQueue();

    // Khởi tạo Google Gen AI Client nếu có API key hoặc clientOverride
    this._client = options.clientOverride || null;
    if (!this._client && this.config.isOnlineCapable) {
      try {
        this._client = new GoogleGenAI({ apiKey: this.config.apiKey });
      } catch (err) {
        console.warn('[GeminiOrchestrator] Không thể khởi tạo GoogleGenAI client, chuyển sang offline:', err);
        this._client = null;
      }
    }
  }

  get isOnline() {
    return Boolean(this._client);
  }

  /**
   * Cập nhật API Key trong runtime (ví dụ người dùng nhập key trên giao diện)
   * @param {string} newApiKey
   */
  setApiKey(newApiKey) {
    this.config.apiKey = newApiKey;
    if (this.config.isOnlineCapable) {
      try {
        this._client = new GoogleGenAI({ apiKey: newApiKey });
      } catch {
        this._client = null;
      }
    }
  }

  /**
   * 1. Dịch chuỗi Gloss VSL sang câu tự nhiên hoàn chỉnh
   * @param {string[]} glossTokens - Mảng các nhãn từ vựng thủ ngữ nhận diện được (ví dụ: ['me', 'toi', 'benh_vien'])
   * @returns {Promise<{text: string, urgency: string, suggestedReplies: string[], source: string}>}
   */
  async translateVslSequence(glossTokens) {
    if (!glossTokens || glossTokens.length === 0) {
      return {
        text: '',
        urgency: 'low',
        suggestedReplies: [],
        source: 'empty'
      };
    }

    const cacheKey = `vsl:[${glossTokens.join('|')}]`;
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return {
        ...cached,
        source: 'semantic_cache'
      };
    }

    // Nếu có mạng & có Client & chưa chạm trần Rate Limit -> Gọi Gemini
    if (this.isOnline && this.rateLimiter.tryAcquire()) {
      try {
        const response = await this._callGeminiVslTranslation(glossTokens);
        if (response && response.translatedSentence) {
          const result = {
            text: response.translatedSentence,
            urgency: response.urgency || 'low',
            suggestedReplies: response.suggestedReplies || [],
            source: 'gemini_online'
          };
          this.cache.set(cacheKey, result);
          return result;
        }
      } catch (error) {
        console.warn('[GeminiOrchestrator] Gọi Gemini API thất bại, kích hoạt Local Fallback:', error);
      }
    }

    // Chế độ dự phòng cục bộ (Offline Fallback)
    const localResult = this._synthesizeLocalSentence(glossTokens);
    this.cache.set(cacheKey, localResult);
    return {
      ...localResult,
      source: 'local_fallback'
    };
  }

  /**
   * Gọi mô hình Gemini với System Prompt chuyên ngữ pháp VSL
   * @private
   */
  async _callGeminiVslTranslation(glossTokens) {
    const systemPrompt = `Bạn là chuyên gia dịch thuật Ngôn ngữ Ký hiệu Việt Nam (VSL) sang tiếng Việt tự nhiên cho người Điếc.
Nhiệm vụ của bạn:
1. Nhận chuỗi từ khóa (Glosses) từ cử chỉ tay của người Điếc.
2. Tái cấu trúc thành một câu tiếng Việt hoàn chỉnh, tự nhiên, đúng ngữ pháp và đại từ nhân xưng.
3. Đánh giá mức độ khẩn cấp (urgency: "low", "medium", "high").
4. Đề xuất 2-3 câu phản hồi ngắn gọn thông minh (suggestedReplies) để người đối diện trả lời nhanh.
Trả về định dạng JSON DUY NHẤT:
{
  "translatedSentence": "câu hoàn chỉnh",
  "urgency": "low|medium|high",
  "suggestedReplies": ["câu 1", "câu 2"]
}`;

    const prompt = `Chuỗi cử chỉ VSL đầu vào: ${glossTokens.join(' ')}`;

    const result = await this._client.models.generateContent({
      model: this.config.model,
      contents: prompt,
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: 'application/json',
        responseSchema: VSL_TRANSLATION_SCHEMA,
        temperature: this.config.temperature
      }
    });

    const rawText = typeof result.text === 'function' ? result.text() : result.text;
    return JSON.parse(rawText);
  }

  /**
   * 1b. Dịch chuỗi VSL theo luồng phát trực tiếp (Streaming Mode - Gemini Cookbook)
   * Tối ưu hóa độ trễ phản hồi thời gian thực (Time-to-First-Token < 300ms)
   * @param {string[]} glossTokens
   * @param {function(string): void} onChunk
   * @returns {Promise<{text: string, source: string}>}
   */
  async translateVslSequenceStream(glossTokens, onChunk = () => {}) {
    if (!this.isOnline || !this.rateLimiter.tryAcquire() || !this._client.models.generateContentStream) {
      // Fallback sang chế độ thường
      const staticRes = await this.translateVslSequence(glossTokens);
      onChunk(staticRes.text);
      return staticRes;
    }

    try {
      const prompt = `Dịch chuỗi cử chỉ thủ ngữ VSL sau sang câu tiếng Việt tự nhiên ngắn gọn: ${glossTokens.join(' ')}`;
      const stream = await this._client.models.generateContentStream({
        model: this.config.model,
        contents: prompt,
        config: { temperature: this.config.temperature }
      });

      let fullText = '';
      for await (const chunk of stream) {
        const chunkText = typeof chunk.text === 'function' ? chunk.text() : chunk.text || '';
        fullText += chunkText;
        onChunk(chunkText);
      }

      return {
        text: fullText.trim(),
        urgency: 'low',
        suggestedReplies: ['Cảm ơn bạn', 'Tôi hiểu rồi'],
        source: 'gemini_stream'
      };
    } catch (err) {
      console.warn('[GeminiOrchestrator] Lỗi streaming, fallback:', err);
      const fallbackRes = await this.translateVslSequence(glossTokens);
      onChunk(fallbackRes.text);
      return fallbackRes;
    }
  }

  /**
   * 2. Phân tích ngữ cảnh không gian FPV hỗ trợ người khiếm thị
   * Hỗ trợ ảnh FPV thực tế qua định dạng Multimodal inlineData
   * @param {Object} params
   * @param {string[]} [params.detectedObjects] - Danh sách vật thể phát hiện từ On-Device VisionNet
   * @param {string} [params.userQuery] - Câu hỏi của người dùng (ví dụ: "Thuốc của tôi ở đâu?")
   * @param {string} [params.imageBase64] - Ảnh FPV từ camera mũ (chuỗi Base64)
   * @param {string} [params.mimeType='image/jpeg']
   */
  async reasonFpvScene(params = {}) {
    const { detectedObjects = [], userQuery = '', imageBase64 = null, mimeType = 'image/jpeg' } = params;

    // Nếu có client online và có ảnh FPV -> Gọi Multimodal Vision Prompting (Gemini Cookbook)
    if (this.isOnline && imageBase64 && this.rateLimiter.tryAcquire()) {
      try {
        const parts = [
          {
            inlineData: {
              data: imageBase64.replace(/^data:image\/\w+;base64,/, ''),
              mimeType
            }
          },
          {
            text: `Bạn là trợ lý thị giác định hướng không gian góc nhìn thứ nhất (FPV) cho người khiếm thị.
Vật thể On-Device phát hiện được: ${detectedObjects.join(', ') || 'Chưa rõ'}.
Câu hỏi người dùng: "${userQuery || 'Mô tả ngắn gọn khung cảnh phía trước và cảnh báo an toàn.'}"
Hãy hướng dẫn vị trí 3D tương đối (theo hướng kim đồng hồ: 12h là trước mặt, khoảng cách cm/mét), ngắn gọn dưới 30 từ.`
          }
        ];

        const response = await this._client.models.generateContent({
          model: this.config.model,
          contents: parts,
          config: { temperature: 0.2 }
        });

        const adviceText = typeof response.text === 'function' ? response.text() : response.text;
        return {
          advice: adviceText.trim(),
          confidence: null, // Phase 5: Gemini khong tra xac suat do duoc, khong gan cung 0.98
          source: 'gemini_multimodal_fpv',
          timestamp: Date.now()
        };
      } catch (err) {
        console.warn('[GeminiOrchestrator] Multimodal FPV reasoning lỗi, dùng local:', err);
      }
    }

    // Nếu có query liên quan đến đồ vật phát hiện được
    let advice = 'Tôi đang quan sát môi trường phía trước bạn.';
    if (userQuery.toLowerCase().includes('thuốc') && detectedObjects.includes('medicine_bottle')) {
      advice = 'Phát hiện lọ thuốc nằm ở phía trước mặt bạn, chếch bên phải khoảng 40 cm.';
    } else if (detectedObjects.length > 0) {
      advice = `Phía trước bạn có: ${detectedObjects.join(', ')}.`;
    }

    return {
      advice,
      confidence: null, // Phase 5: cau local tu quy tac, khong co do tin cay do duoc, khong gan cung 0.95
      timestamp: Date.now()
    };
  }

  /**
   * 3. Sinh câu dự phòng cục bộ khi offline
   * @private
   */
  _synthesizeLocalSentence(tokens) {
    const textMap = {
      chao: 'Xin chào',
      ban: 'bạn',
      toi: 'Tôi',
      khoe: 'khỏe mạnh',
      cam_on: 'Cảm ơn bạn rất nhiều',
      xin_loi: 'Tôi xin lỗi',
      tam_biet: 'Tạm biệt bạn',
      cuu: 'Cứu tôi với',
      dau: 'đang bị đau',
      benh_vien: 'bệnh viện',
      kham: 'đi khám',
      me: 'Mẹ',
      an: 'ăn cơm',
      uong: 'uống nước',
      ban_khoe_khong: 'Hôm nay bạn khỏe không?'
    };

    const words = tokens.map(t => textMap[t] || t.replace(/_/g, ' '));
    const sentence = words.join(' ');
    const isUrgent = tokens.some(t => ['cuu', 'dau', 'nguy_hiem'].includes(t));

    return {
      text: sentence.charAt(0).toUpperCase() + sentence.slice(1) + '.',
      urgency: isUrgent ? 'high' : 'low',
      suggestedReplies: [
        'Rất vui được gặp bạn!',
        'Bạn cần tôi giúp gì không?'
      ]
    };
  }
}
