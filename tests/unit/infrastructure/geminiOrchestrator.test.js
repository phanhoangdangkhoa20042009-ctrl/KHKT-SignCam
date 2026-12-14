import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { GeminiConfig } from '@/infrastructure/gemini/geminiConfig.js';
import { SemanticCache } from '@/infrastructure/gemini/semanticCache.js';
import { SlidingRateLimiter } from '@/infrastructure/gemini/rateLimiter.js';
import { GeminiOrchestrator } from '@/infrastructure/gemini/geminiOrchestrator.js';

describe('Gemini Infrastructure & Multimodal Brain Core', () => {
  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('VITE_GEMINI_API_KEY', '');
    vi.stubEnv('GOOGLE_API_KEY', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('GeminiConfig', () => {
    it('khởi tạo với các giá trị mặc định chuẩn xác', () => {
      const config = new GeminiConfig();
      expect(config.model).toBe('gemini-2.5-flash');
      expect(config.timeoutMs).toBe(25000);
      expect(config.maxRetries).toBe(3);
      expect(config.isOnlineCapable).toBe(false); // Chưa có API key -> offline capable
    });

    it('cho phép tùy biến model sang gemini-3.8-flash hoặc các phiên bản tương lai', () => {
      const config = new GeminiConfig({ model: 'gemini-3.8-flash', apiKey: 'TEST_KEY_123' });
      expect(config.model).toBe('gemini-3.8-flash');
      expect(config.apiKey).toBe('TEST_KEY_123');
      expect(config.isOnlineCapable).toBe(true);
    });

    it('ẩn API key khi xuất cấu hình để chống rò rỉ bảo mật', () => {
      const config = new GeminiConfig({ apiKey: 'AIzaSySecretKey' });
      const safe = config.toSafeJSON();
      expect(safe.apiKeyMasked).toBe('AIza...tKey');
      expect(safe.apiKey).toBeUndefined();
    });
  });

  describe('SemanticCache', () => {
    let cache;
    beforeEach(() => {
      cache = new SemanticCache({ maxEntries: 100, ttlMs: 60000 });
    });

    it('lưu và truy xuất dữ liệu đệm thành công theo khóa ngữ nghĩa', () => {
      cache.set('vsl:toi_di_hoc', { sentence: 'Tôi đi học mỗi ngày', replies: ['Học vui không?'] });
      const cached = cache.get('vsl:toi_di_hoc');
      expect(cached).not.toBeNull();
      expect(cached.sentence).toBe('Tôi đi học mỗi ngày');
    });

    it('tính toán tỷ lệ hit/miss chính xác', () => {
      cache.set('key1', 'val1');
      cache.get('key1'); // hit
      cache.get('key2'); // miss
      const stats = cache.getStats();
      expect(stats.hits).toBe(1);
      expect(stats.misses).toBe(1);
      expect(stats.hitRatio).toBe(0.5);
    });

    it('tự động dọn dẹp theo chính sách LRU khi vượt quá maxEntries', () => {
      const smallCache = new SemanticCache({ maxEntries: 2 });
      smallCache.set('k1', 'v1');
      smallCache.set('k2', 'v2');
      smallCache.get('k1'); // k1 vừa dùng, k2 cũ hơn
      smallCache.set('k3', 'v3'); // Phải loại k2
      expect(smallCache.has('k1')).toBe(true);
      expect(smallCache.has('k2')).toBe(false);
      expect(smallCache.has('k3')).toBe(true);
    });
  });

  describe('SlidingRateLimiter', () => {
    it('cho phép request khi còn dung lượng trong khung thời gian', () => {
      const limiter = new SlidingRateLimiter({ maxRequests: 5, windowMs: 1000 });
      for (let i = 0; i < 5; i++) {
        expect(limiter.tryAcquire()).toBe(true);
      }
      expect(limiter.tryAcquire()).toBe(false); // Vượt quá 5 requests/giây
    });

    it('báo cáo thời gian phải chờ chính xác khi bị giới hạn tốc độ', () => {
      const limiter = new SlidingRateLimiter({ maxRequests: 1, windowMs: 500 });
      limiter.tryAcquire();
      const waitMs = limiter.getWaitTimeMs();
      expect(waitMs).toBeGreaterThan(0);
      expect(waitMs).toBeLessThanOrEqual(500);
    });
  });

  describe('GeminiOrchestrator', () => {
    it('khởi tạo thành công ở chế độ Offline Fallback khi không có API key', async () => {
      const orchestrator = new GeminiOrchestrator();
      expect(orchestrator.isOnline).toBe(false);

      // Thử dịch chuỗi gloss bằng bộ dịch dự phòng cục bộ
      const result = await orchestrator.translateVslSequence(['chao', 'ban']);
      expect(result).toBeDefined();
      expect(result.text).toBeDefined();
      expect(result.source).toBe('local_fallback');
      expect(result.text.toLowerCase()).toContain('chào');
    });

    it('sử dụng Semantic Cache khi có cùng chuỗi gloss lặp lại', async () => {
      const orchestrator = new GeminiOrchestrator();
      const res1 = await orchestrator.translateVslSequence(['cam_on']);
      const res2 = await orchestrator.translateVslSequence(['cam_on']);

      expect(res1.text).toBe(res2.text);
      expect(res2.source).toBe('semantic_cache');
    });

    it('tạo gợi ý phản hồi thông minh (quick replies) phù hợp ngữ cảnh', async () => {
      const orchestrator = new GeminiOrchestrator();
      const res = await orchestrator.translateVslSequence(['ban_khoe_khong']);
      expect(Array.isArray(res.suggestedReplies)).toBe(true);
      expect(res.suggestedReplies.length).toBeGreaterThan(0);
    });

    it('xử lý chuỗi FPV Scene reasoning mượt mà với bộ phân tích thị giác', async () => {
      const orchestrator = new GeminiOrchestrator();
      const res = await orchestrator.reasonFpvScene({
        detectedObjects: ['cup', 'medicine_bottle'],
        userQuery: 'Thuốc của tôi ở đâu?'
      });
      expect(res).toBeDefined();
      expect(res.advice).toBeDefined();
      expect(res.advice.toLowerCase()).toContain('thuốc');
    });

    it('hỗ trợ chế độ Mock API để kiểm thử luồng Gemini 3.8 Flash online', async () => {
      const mockGenAiClient = {
        models: {
          generateContent: vi.fn().mockResolvedValue({
            text: JSON.stringify({
              translatedSentence: 'Mẹ tôi đang đi khám bệnh tại bệnh viện.',
              urgency: 'medium',
              suggestedReplies: ['Chúc bác mau khỏe nhé', 'Bác khám ở bệnh viện nào?']
            })
          })
        }
      };

      const orchestrator = new GeminiOrchestrator({
        apiKey: 'TEST_VALID_KEY',
        model: 'gemini-3.8-flash',
        clientOverride: mockGenAiClient
      });

      expect(orchestrator.isOnline).toBe(true);
      const res = await orchestrator.translateVslSequence(['me', 'toi', 'benh_vien', 'kham']);
      expect(res.source).toBe('gemini_online');
      expect(res.text).toBe('Mẹ tôi đang đi khám bệnh tại bệnh viện.');
      expect(res.suggestedReplies.length).toBe(2);
      expect(mockGenAiClient.models.generateContent).toHaveBeenCalled();
    });

    it('hỗ trợ Streaming Mode theo chuẩn Gemini Cookbook (Time-to-First-Token)', async () => {
      async function* mockStreamGenerator() {
        yield { text: 'Tôi ' };
        yield { text: 'muốn ' };
        yield { text: 'ăn cơm.' };
      }

      const mockGenAiClient = {
        models: {
          generateContentStream: vi.fn().mockResolvedValue(mockStreamGenerator())
        }
      };

      const orchestrator = new GeminiOrchestrator({
        apiKey: 'TEST_KEY',
        clientOverride: mockGenAiClient
      });

      const chunks = [];
      const res = await orchestrator.translateVslSequenceStream(['an'], (chunk) => {
        chunks.push(chunk);
      });

      expect(chunks).toEqual(['Tôi ', 'muốn ', 'ăn cơm.']);
      expect(res.text).toBe('Tôi muốn ăn cơm.');
      expect(res.source).toBe('gemini_stream');
    });

    it('hỗ trợ Multimodal FPV Image Reasoning phân tích ảnh từ camera mũ', async () => {
      const mockGenAiClient = {
        models: {
          generateContent: vi.fn().mockResolvedValue({
            text: 'Lọ thuốc ở vị trí 2 giờ, cách tay phải bạn 35 cm.'
          })
        }
      };

      const orchestrator = new GeminiOrchestrator({
        apiKey: 'TEST_KEY',
        clientOverride: mockGenAiClient
      });

      const res = await orchestrator.reasonFpvScene({
        imageBase64: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
        detectedObjects: ['medicine_bottle'],
        userQuery: 'Thuốc của tôi ở đâu?'
      });

      expect(res.source).toBe('gemini_multimodal_fpv');
      expect(res.advice).toContain('Lọ thuốc');
      expect(mockGenAiClient.models.generateContent).toHaveBeenCalled();
    });
  });
});
