import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MultimodalFusionCoordinator } from '@/infrastructure/gemini/multimodalFusionCoordinator.js';

describe('MultimodalFusionCoordinator - Gemini 3.8 Flash Multimodal Brain', () => {
  let coordinator;

  beforeEach(() => {
    coordinator = new MultimodalFusionCoordinator();
  });

  it('Khởi tạo với 4 cổng tiếp nhận tri giác và cấu hình mặc định', () => {
    expect(coordinator.perceptionState).toBeDefined();
    expect(coordinator.perceptionState.sign).toBeNull();
    expect(coordinator.perceptionState.mouth).toBeNull();
    expect(coordinator.perceptionState.audio).toBeNull();
    expect(coordinator.perceptionState.vision).toBeNull();
  });

  it('Tiếp nhận và cập nhật trạng thái tri giác đa kênh thời gian thực', () => {
    coordinator.updateSignPerception({ label: 'dia_chi_bac', confidence: 0.92 });
    coordinator.updateMouthPerception({ vowel: 'a', shape: 'OPEN_WIDE', confidence: 0.88 });
    coordinator.updateAudioPerception({ className: 'siren', isEmergency: true, confidence: 0.95 });
    coordinator.updateVisionPerception({ label: 'vnd_500k', isCurrency: true, currencyValue: 500000, confidence: 0.91 });

    const snapshot = coordinator.getPerceptionSnapshot();
    expect(snapshot.sign.label).toBe('dia_chi_bac');
    expect(snapshot.mouth.vowel).toBe('a');
    expect(snapshot.audio.isEmergency).toBe(true);
    expect(snapshot.vision.currencyValue).toBe(500000);
  });

  it('Tổng hợp ngữ cảnh đa giác quan (Multimodal Context Prompt) đầy đủ thông tin', () => {
    coordinator.updateSignPerception({ label: 'dia_chi_bac', confidence: 0.92 });
    coordinator.updateVisionPerception({ label: 'vnd_500k', isCurrency: true, currencyValue: 500000 });

    const contextPrompt = coordinator.buildContextPrompt();
    expect(contextPrompt).toContain('dia_chi_bac');
    expect(contextPrompt).toContain('500000');
  });

  it('Kích hoạt cảnh báo ưu tiên cao nhất khi phát hiện âm thanh khẩn cấp (Emergency Audio)', async () => {
    coordinator.updateAudioPerception({ className: 'fire_alarm', isEmergency: true, confidence: 0.96 });

    const alert = coordinator.checkEmergencyIntervention();
    expect(alert).toBeDefined();
    expect(alert.triggered).toBe(true);
    expect(alert.reason).toContain('fire_alarm');
  });

  it('Gọi Gemini Orchestrator tổng hợp phát biểu tự nhiên đa phương thức', async () => {
    const mockGeminiOrchestrator = {
      isOnline: vi.fn().mockReturnValue(true),
      translateVslSequence: vi.fn().mockResolvedValue({
        naturalText: 'Địa chỉ ở miền Bắc, số tiền 500.000 đồng.',
        confidence: 0.95,
        usedFallback: false,
      })
    };

    coordinator.gemini = mockGeminiOrchestrator;
    coordinator.updateSignPerception({ label: 'dia_chi_bac', confidence: 0.92 });

    const response = await coordinator.synthesizeMultimodalResponse();
    expect(response).toBeDefined();
    expect(response.naturalText).toContain('500.000');
    expect(response.confidence).toBe(0.95);
  });

  it('Chế độ Offline Fallback tạo câu chuẩn xác khi không có mạng Internet', async () => {
    coordinator.gemini = null; // Mất kết nối Gemini
    coordinator.updateSignPerception({ label: 'dia_chi_bac', confidence: 0.92 });

    const response = await coordinator.synthesizeMultimodalResponse();
    expect(response).toBeDefined();
    expect(response.usedFallback).toBe(true);
    expect(response.naturalText).toBeDefined();
  });
});
