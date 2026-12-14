import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  SpeechPriority,
  BlindVoiceGovernor,
  normalizeSpeechText
} from '@/blind/speech/voiceGovernor.js';
import {
  SpeechPriority as IndexSpeechPriority,
  BlindVoiceGovernor as IndexBlindVoiceGovernor,
  BlindSpeechQueue as IndexBlindSpeechQueue
} from '@/blind/speech/index.js';
import { BlindSpeechQueue } from '@/blind/speechQueue.js';
import { TextToSpeechEngine } from '@/audio/tts.js';

describe('SpeechPriority & barrel exports', () => {
  it('exports expected priority hierarchy and re-exports from src/blind/speech/index.js', () => {
    expect(SpeechPriority).toEqual({
      SCENE_INFO: 0,
      OBSTACLE_WARNING: 1,
      SYSTEM_FEEDBACK: 2,
      FIND_OBJECT: 3,
      EMERGENCY: 4
    });
    expect(IndexSpeechPriority).toBe(SpeechPriority);
    expect(IndexBlindVoiceGovernor).toBe(BlindVoiceGovernor);
    expect(IndexBlindSpeechQueue).toBe(BlindSpeechQueue);
  });

  it('normalizes Vietnamese speech text by stripping punctuation, casing, and extra spaces', () => {
    expect(normalizeSpeechText('  Phía trước, có GHẾ!  ')).toBe('phía trước có ghế');
    expect(normalizeSpeechText('Phía   trước có ghế...')).toBe('phía trước có ghế');
    expect(normalizeSpeechText('   ...   ')).toBe('');
  });
});

describe('BlindVoiceGovernor', () => {
  let governor;

  beforeEach(() => {
    governor = new BlindVoiceGovernor();
  });

  it('rejects empty or whitespace-only text', () => {
    const res = governor.evaluate({ text: '   ', priority: SpeechPriority.EMERGENCY, now: 1000 });
    expect(res).toEqual({ allowed: false, reason: 'empty_text', normalizedKey: '' });
  });

  describe('Focus Mode (object_finding vs normal)', () => {
    it('blocks SCENE_INFO and OBSTACLE_WARNING when in object_finding mode', () => {
      governor.setFocusMode('object_finding');

      const sceneRes = governor.evaluate({
        text: 'Trong phòng có bàn làm việc',
        priority: SpeechPriority.SCENE_INFO,
        categoryKey: 'scene:room',
        now: 1000
      });
      expect(sceneRes.allowed).toBe(false);
      expect(sceneRes.reason).toBe('focus_mode_suppressed');

      const obstacleRes = governor.evaluate({
        text: 'Có người đi ngang phía trước',
        priority: SpeechPriority.OBSTACLE_WARNING,
        categoryKey: 'obstacle:person',
        now: 1500
      });
      expect(obstacleRes.allowed).toBe(false);
      expect(obstacleRes.reason).toBe('focus_mode_suppressed');
    });

    it('allows SYSTEM_FEEDBACK, FIND_OBJECT, and EMERGENCY in object_finding mode', () => {
      governor.setFocusMode('object_finding');

      const sysRes = governor.evaluate({
        text: 'Đang tìm chai nước',
        priority: SpeechPriority.SYSTEM_FEEDBACK,
        categoryKey: 'sys:find_start',
        now: 1000
      });
      expect(sysRes.allowed).toBe(true);

      const findRes = governor.evaluate({
        text: 'Thấy chai nước bên phải cách 1 mét',
        priority: SpeechPriority.FIND_OBJECT,
        categoryKey: 'find:bottle',
        now: 1500
      });
      expect(findRes.allowed).toBe(true);

      const emergencyRes = governor.evaluate({
        text: 'Nguy hiểm! Xe máy lao tới ngay trước mặt!',
        priority: SpeechPriority.EMERGENCY,
        categoryKey: 'looming:motorbike',
        now: 2000
      });
      expect(emergencyRes.allowed).toBe(true);
    });

    it('re-enables SCENE_INFO and OBSTACLE_WARNING when returning to normal mode', () => {
      governor.setFocusMode('object_finding');
      expect(
        governor.evaluate({
          text: 'Phía trước có ghế',
          priority: SpeechPriority.OBSTACLE_WARNING,
          now: 1000
        }).allowed
      ).toBe(false);

      governor.setFocusMode('normal');
      expect(
        governor.evaluate({
          text: 'Phía trước có ghế',
          priority: SpeechPriority.OBSTACLE_WARNING,
          now: 2000
        }).allowed
      ).toBe(true);
    });
  });

  describe('External Voice Active (Gemini Live Audio sync)', () => {
    it('blocks all priorities below EMERGENCY when external voice is active', () => {
      governor.setExternalVoiceActive(true);

      for (const [label, priority] of [
        ['scene', SpeechPriority.SCENE_INFO],
        ['obstacle', SpeechPriority.OBSTACLE_WARNING],
        ['system', SpeechPriority.SYSTEM_FEEDBACK],
        ['find', SpeechPriority.FIND_OBJECT]
      ]) {
        const res = governor.evaluate({
          text: `Thông báo ${label}`,
          priority,
          categoryKey: `test:${label}`,
          now: 1000
        });
        expect(res.allowed).toBe(false);
        expect(res.reason).toBe('external_voice_active');
      }
    });

    it('still allows EMERGENCY alerts when external voice is active', () => {
      governor.setExternalVoiceActive(true);

      const res = governor.evaluate({
        text: 'Dừng lại ngay! Có ô tô đang lao tới!',
        priority: SpeechPriority.EMERGENCY,
        categoryKey: 'looming:car',
        now: 1000
      });
      expect(res.allowed).toBe(true);
      expect(res.reason).toBe('allowed');
    });

    it('resumes allowing normal TTS once external voice becomes inactive', () => {
      governor.setExternalVoiceActive(true);
      expect(
        governor.evaluate({
          text: 'Đang tìm chìa khóa',
          priority: SpeechPriority.FIND_OBJECT,
          now: 1000
        }).allowed
      ).toBe(false);

      governor.setExternalVoiceActive(false);
      expect(
        governor.evaluate({
          text: 'Đang tìm chìa khóa',
          priority: SpeechPriority.FIND_OBJECT,
          now: 2000
        }).allowed
      ).toBe(true);
    });
  });

  describe('Anti-spam: duplicate normalization, category cooldown, and 10s normal budget', () => {
    it('blocks duplicate sentences differing only in punctuation, case, or whitespace', () => {
      const r1 = governor.evaluate({
        text: 'Phía trước có ghế gỗ!',
        priority: SpeechPriority.OBSTACLE_WARNING,
        now: 1000
      });
      expect(r1.allowed).toBe(true);
      expect(r1.normalizedKey).toBe('phía trước có ghế gỗ');

      const r2 = governor.evaluate({
        text: '  phía   trước, có ghế gỗ... ',
        priority: SpeechPriority.OBSTACLE_WARNING,
        now: 2500
      });
      expect(r2.allowed).toBe(false);
      expect(r2.reason).toBe('duplicate_text');
      expect(r2.normalizedKey).toBe('phía trước có ghế gỗ');

      // Allowed after duplicate cooldown expires
      const r3 = governor.evaluate({
        text: 'Phía trước có ghế gỗ',
        priority: SpeechPriority.OBSTACLE_WARNING,
        now: 5000
      });
      expect(r3.allowed).toBe(true);
    });

    it('blocks near-identical normal sentences while allowing distinct directional warnings', () => {
      const gov = new BlindVoiceGovernor({ maxNormalPer10s: 5 });

      expect(
        gov.evaluate({
          text: 'Chú ý phía trước có người đi bộ ở gần',
          priority: SpeechPriority.OBSTACLE_WARNING,
          now: 1000
        }).allowed
      ).toBe(true);

      const nearDup = gov.evaluate({
        text: 'Chú ý phía trước có người đi bộ ở gần đây',
        priority: SpeechPriority.OBSTACLE_WARNING,
        now: 2000
      });
      expect(nearDup.allowed).toBe(false);
      expect(nearDup.reason).toBe('similar_text');

      // Distinct direction should NOT be blocked
      const leftRes = gov.evaluate({
        text: 'Có vật cản lớn bên trái',
        priority: SpeechPriority.OBSTACLE_WARNING,
        now: 2200
      });
      const rightRes = gov.evaluate({
        text: 'Có vật cản lớn bên phải',
        priority: SpeechPriority.OBSTACLE_WARNING,
        now: 2500
      });
      expect(leftRes.allowed).toBe(true);
      expect(rightRes.allowed).toBe(true);
    });

    it('enforces categoryKey cooldown (4500ms for normal, 1200ms for emergency)', () => {
      const gov = new BlindVoiceGovernor({ maxNormalPer10s: 10 });

      // Normal category cooldown = 4500ms
      expect(
        gov.evaluate({
          text: 'Có người cách 3 mét',
          priority: SpeechPriority.OBSTACLE_WARNING,
          categoryKey: 'obstacle:person',
          now: 1000
        }).allowed
      ).toBe(true);

      const blockedNormalCat = gov.evaluate({
        text: 'Có người cách 2 mét',
        priority: SpeechPriority.OBSTACLE_WARNING,
        categoryKey: 'obstacle:person',
        now: 5000 // +4000ms < 4500ms
      });
      expect(blockedNormalCat.allowed).toBe(false);
      expect(blockedNormalCat.reason).toBe('category_cooldown');

      // Different category is unaffected
      expect(
        gov.evaluate({
          text: 'Có cái bàn bên phải',
          priority: SpeechPriority.OBSTACLE_WARNING,
          categoryKey: 'obstacle:table',
          now: 5100
        }).allowed
      ).toBe(true);

      // Same category allowed after 4500ms
      expect(
        gov.evaluate({
          text: 'Có người cách 1 mét',
          priority: SpeechPriority.OBSTACLE_WARNING,
          categoryKey: 'obstacle:person',
          now: 5600 // +4600ms >= 4500ms
        }).allowed
      ).toBe(true);

      // Emergency category cooldown = 1200ms
      expect(
        gov.evaluate({
          text: 'Nguy hiểm ô tô lao tới!',
          priority: SpeechPriority.EMERGENCY,
          categoryKey: 'looming:car',
          now: 10000
        }).allowed
      ).toBe(true);

      const blockedEmergencyCat = gov.evaluate({
        text: 'Dừng lại ngay có xe!',
        priority: SpeechPriority.EMERGENCY,
        categoryKey: 'looming:car',
        now: 11000 // +1000ms < 1200ms
      });
      expect(blockedEmergencyCat.allowed).toBe(false);
      expect(blockedEmergencyCat.reason).toBe('category_cooldown');

      expect(
        gov.evaluate({
          text: 'Dừng lại ngay có xe!',
          priority: SpeechPriority.EMERGENCY,
          categoryKey: 'looming:car',
          now: 11300 // +1300ms >= 1200ms
        }).allowed
      ).toBe(true);
    });

    it('enforces maxNormalPer10s = 2 for SCENE_INFO and OBSTACLE_WARNING without blocking higher priorities', () => {
      expect(
        governor.evaluate({
          text: 'Có ghế phía trước',
          priority: SpeechPriority.OBSTACLE_WARNING,
          categoryKey: 'obstacle:chair',
          now: 1000
        }).allowed
      ).toBe(true);

      expect(
        governor.evaluate({
          text: 'Cửa ra vào bên trái',
          priority: SpeechPriority.SCENE_INFO,
          categoryKey: 'scene:door',
          now: 3000
        }).allowed
      ).toBe(true);

      // 3rd normal message within 10s must be blocked
      const thirdNormal = governor.evaluate({
        text: 'Có bàn bên phải',
        priority: SpeechPriority.OBSTACLE_WARNING,
        categoryKey: 'obstacle:table',
        now: 5000
      });
      expect(thirdNormal.allowed).toBe(false);
      expect(thirdNormal.reason).toBe('budget_exceeded');

      // Higher priorities (SYSTEM_FEEDBACK, FIND_OBJECT, EMERGENCY) are NOT blocked by normal budget
      expect(
        governor.evaluate({
          text: 'Đã chuyển chế độ ban đêm',
          priority: SpeechPriority.SYSTEM_FEEDBACK,
          categoryKey: 'env:switch',
          now: 5500
        }).allowed
      ).toBe(true);

      expect(
        governor.evaluate({
          text: 'Thấy điện thoại ở chính giữa',
          priority: SpeechPriority.FIND_OBJECT,
          categoryKey: 'find:phone',
          now: 6000
        }).allowed
      ).toBe(true);

      expect(
        governor.evaluate({
          text: 'Dừng lại! Cầu thang ngay dưới chân!',
          priority: SpeechPriority.EMERGENCY,
          categoryKey: 'looming:stairs',
          now: 6500
        }).allowed
      ).toBe(true);

      // After 10s window passes from the 1st message (1000 + 10000 = 11000), budget opens up again
      expect(
        governor.evaluate({
          text: 'Có bàn bên phải',
          priority: SpeechPriority.OBSTACLE_WARNING,
          categoryKey: 'obstacle:table',
          now: 11100
        }).allowed
      ).toBe(true);

      const stats = governor.getStats();
      expect(stats.allowed).toBe(6);
      expect(stats.blocked).toBe(1);
      expect(stats.blockedByBudget).toBe(1);
    });
  });
});

describe('BlindSpeechQueue with integrated BlindVoiceGovernor', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-12T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('maintains 100% backward compatibility with legacy speak() signatures and always uses unified "vi" lang', () => {
    const mockSpeaker = { speak: vi.fn(), stop: vi.fn(), isSpeaking: false };
    const queue = new BlindSpeechQueue(mockSpeaker);

    // 1. Legacy speak(text)
    expect(queue.speak('Phía trước có bàn')).toBe(true);
    expect(mockSpeaker.speak).toHaveBeenLastCalledWith('Phía trước có bàn', 'vi', false);

    // 2. Legacy speak(text, { priority: true, lang: 'vi-VN' })
    expect(queue.speak('Người đối diện ra hiệu xin chào', { priority: true, lang: 'vi-VN' })).toBe(true);
    expect(mockSpeaker.speak).toHaveBeenLastCalledWith('Người đối diện ra hiệu xin chào', 'vi', true);

    // 3. Legacy speak(text, 'vi', true)
    expect(queue.speak('Nguy hiểm dừng lại!', 'vi', true)).toBe(true);
    expect(mockSpeaker.speak).toHaveBeenLastCalledWith('Nguy hiểm dừng lại!', 'vi', true);

    // 4. Legacy speak(text, { force: true })
    expect(queue.speak('Đèn đỏ người đi bộ!', { force: true })).toBe(true);
    expect(mockSpeaker.speak).toHaveBeenLastCalledWith('Đèn đỏ người đi bộ!', 'vi', true);
  });

  it('coordinates focus mode and external voice active through setFocusMode / setExternalVoiceActive / getStats', () => {
    const mockSpeaker = { speak: vi.fn(), stop: vi.fn(), isSpeaking: false };
    const queue = new BlindSpeechQueue(mockSpeaker);

    queue.setFocusMode('object_finding');
    expect(
      queue.speak('Có người đi qua', {
        priority: SpeechPriority.OBSTACLE_WARNING,
        categoryKey: 'obstacle:person'
      })
    ).toBe(false);
    expect(mockSpeaker.speak).not.toHaveBeenCalled();

    expect(
      queue.speak('Thấy chai nước bên trái', {
        priority: SpeechPriority.FIND_OBJECT,
        categoryKey: 'find:bottle'
      })
    ).toBe(true);
    expect(mockSpeaker.speak).toHaveBeenLastCalledWith('Thấy chai nước bên trái', 'vi', false);

    // Gemini Live starts speaking -> stops local TTS & blocks non-emergency
    queue.setExternalVoiceActive(true);
    expect(mockSpeaker.stop).toHaveBeenCalledTimes(1);

    expect(
      queue.speak('Tiếp tục lia camera sang phải', {
        priority: SpeechPriority.FIND_OBJECT,
        categoryKey: 'find:hint'
      })
    ).toBe(false);

    // Emergency still gets through even when Gemini Live is active
    expect(
      queue.speak('Dừng lại ngay! Xe lao tới!', {
        priority: SpeechPriority.EMERGENCY,
        categoryKey: 'looming:car'
      })
    ).toBe(true);
    expect(mockSpeaker.speak).toHaveBeenLastCalledWith('Dừng lại ngay! Xe lao tới!', 'vi', true);

    const stats = queue.getStats();
    expect(stats.focusMode).toBe('object_finding');
    expect(stats.externalVoiceActive).toBe(true);
    expect(stats.allowed).toBe(2);
    expect(stats.blockedByFocusMode).toBe(1);
    expect(stats.blockedByExternalVoice).toBe(1);
  });

  it('queues pendingNormal during minIntervalMs and re-validates via governor on drain', () => {
    const mockSpeaker = { speak: vi.fn(), stop: vi.fn(), isSpeaking: false };
    const queue = new BlindSpeechQueue(mockSpeaker, { minIntervalMs: 1400 });

    expect(
      queue.speak('Có ghế bên trái', {
        priority: SpeechPriority.OBSTACLE_WARNING,
        categoryKey: 'obstacle:chair'
      })
    ).toBe(true);
    expect(mockSpeaker.speak).toHaveBeenCalledTimes(1);

    // 300ms later -> busy, gets queued as pendingNormal
    vi.advanceTimersByTime(300);
    expect(
      queue.speak('Có bàn bên phải', {
        priority: SpeechPriority.OBSTACLE_WARNING,
        categoryKey: 'obstacle:table'
      })
    ).toBe(false);
    expect(mockSpeaker.speak).toHaveBeenCalledTimes(1);

    // After minIntervalMs passes, drain timer dispatches it
    vi.advanceTimersByTime(1200);
    expect(mockSpeaker.speak).toHaveBeenCalledTimes(2);
    expect(mockSpeaker.speak).toHaveBeenLastCalledWith('Có bàn bên phải', 'vi', false);
  });
  it('clears queued pendingNormal when switching to object_finding focus mode', () => {
    const mockSpeaker = { speak: vi.fn(), stop: vi.fn(), isSpeaking: false };
    const queue = new BlindSpeechQueue(mockSpeaker, { minIntervalMs: 1400 });

    expect(queue.speak('Có ghế bên trái', { priority: SpeechPriority.OBSTACLE_WARNING })).toBe(true);
    vi.advanceTimersByTime(300);
    expect(queue.speak('Có bàn bên phải', { priority: SpeechPriority.OBSTACLE_WARNING })).toBe(false);
    expect(queue.getStats().hasPendingNormal).toBe(true);

    // Switching to object_finding clears stale pendingNormal so it never leaks on drain
    queue.setFocusMode('object_finding');
    expect(queue.getStats().hasPendingNormal).toBe(false);

    vi.advanceTimersByTime(2000);
    expect(mockSpeaker.speak).toHaveBeenCalledTimes(1);
  });
});

describe('TextToSpeechEngine - Single Locked Vietnamese Voice', () => {
  const originalWindow = globalThis.window;
  const originalUtterance = globalThis.SpeechSynthesisUtterance;
  const originalFetch = globalThis.fetch;
  const originalLocalStorage = globalThis.localStorage;

  let mockSynth;
  let spokenUtterances;
  let currentVoices;

  const voiceHoaiMy = {
    name: 'Microsoft HoaiMy Online (Natural) - Vietnamese (Vietnam)',
    lang: 'vi-VN',
    voiceURI: 'Microsoft HoaiMy Online (Natural) - Vietnamese (Vietnam)'
  };
  const voiceNamMinh = {
    name: 'Microsoft NamMinh Online (Natural) - Vietnamese (Vietnam)',
    lang: 'vi-VN',
    voiceURI: 'Microsoft NamMinh Online (Natural) - Vietnamese (Vietnam)'
  };
  const voiceGoogleVi = {
    name: 'Google Tiếng Việt',
    lang: 'vi-VN',
    voiceURI: 'Google Tiếng Việt'
  };
  const voiceEnglish = {
    name: 'Microsoft Zira - English (United States)',
    lang: 'en-US',
    voiceURI: 'Microsoft Zira - English (United States)'
  };

  beforeEach(() => {
    spokenUtterances = [];
    currentVoices = [voiceEnglish, voiceGoogleVi, voiceHoaiMy];

    mockSynth = {
      getVoices: vi.fn(() => currentVoices),
      speak: vi.fn((utter) => {
        if (utter && utter.text) spokenUtterances.push(utter);
      }),
      cancel: vi.fn(),
      onvoiceschanged: null
    };

    globalThis.SpeechSynthesisUtterance = class MockSpeechSynthesisUtterance {
      constructor(text) {
        this.text = text;
        this.voice = null;
        this.lang = '';
        this.rate = 1;
        this.pitch = 1;
        this.volume = 1;
        this.onstart = null;
        this.onend = null;
        this.onerror = null;
      }
    };

    globalThis.window = {
      speechSynthesis: mockSynth,
      location: { hostname: 'localhost' }
    };

    globalThis.localStorage = {
      getItem: () => null,
      setItem: () => {}
    };

    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false });
  });

  afterEach(() => {
    globalThis.window = originalWindow;
    globalThis.SpeechSynthesisUtterance = originalUtterance;
    globalThis.fetch = originalFetch;
    globalThis.localStorage = originalLocalStorage;
    vi.restoreAllMocks();
  });

  it('locks the best Vietnamese voice and never switches even when onvoiceschanged fires repeatedly with reordered voices', async () => {
    const tts = new TextToSpeechEngine();

    expect(tts.lockedVoiceURI).toBe(voiceHoaiMy.voiceURI);
    expect(tts.getLockedVoiceName()).toBe(voiceHoaiMy.name);
    expect(tts.currentVoice).toBe(voiceHoaiMy);

    // Simulate Chrome/Android firing onvoiceschanged with NamMinh + Google first
    currentVoices = [voiceNamMinh, voiceGoogleVi, voiceHoaiMy, voiceEnglish];
    mockSynth.onvoiceschanged();

    expect(tts.lockedVoiceURI).toBe(voiceHoaiMy.voiceURI);
    expect(tts.getLockedVoiceName()).toBe(voiceHoaiMy.name);
    expect(tts.currentVoice).toBe(voiceHoaiMy);

    // Speak multiple times -> every utterance must use the exact locked voice
    await tts.speak('Xin chào bạn', 'vi', true);

    // Another onvoiceschanged reorder between utterances
    currentVoices = [voiceGoogleVi, voiceNamMinh, voiceHoaiMy];
    mockSynth.onvoiceschanged();

    await tts.speak('Phía trước có cầu thang', 'vi', true);

    expect(spokenUtterances).toHaveLength(2);
    expect(spokenUtterances[0].voice).toBe(voiceHoaiMy);
    expect(spokenUtterances[0].lang).toBe('vi-VN');
    expect(spokenUtterances[1].voice).toBe(voiceHoaiMy);
    expect(spokenUtterances[1].lang).toBe('vi-VN');
  });

  it('locks lazily when voices arrive asynchronously on first onvoiceschanged', () => {
    currentVoices = [voiceEnglish];
    const tts = new TextToSpeechEngine();

    expect(tts.lockedVoiceURI).toBeNull();
    expect(tts.getLockedVoiceName()).toBeNull();

    // First async load brings Google Tiếng Việt
    currentVoices = [voiceEnglish, voiceGoogleVi];
    mockSynth.onvoiceschanged();

    expect(tts.lockedVoiceURI).toBe(voiceGoogleVi.voiceURI);
    expect(tts.getLockedVoiceName()).toBe(voiceGoogleVi.name);

    // Subsequent onvoiceschanged adds NamMinh -> stays locked to Google Tiếng Việt for session consistency
    currentVoices = [voiceNamMinh, voiceGoogleVi];
    mockSynth.onvoiceschanged();

    expect(tts.lockedVoiceURI).toBe(voiceGoogleVi.voiceURI);
    expect(tts.getLockedVoiceName()).toBe(voiceGoogleVi.name);
  });

  it('updates locked voice when user explicitly calls setVoice()', () => {
    currentVoices = [voiceHoaiMy, voiceGoogleVi];
    const tts = new TextToSpeechEngine();
    expect(tts.getLockedVoiceName()).toBe(voiceHoaiMy.name);

    tts.setVoice(voiceGoogleVi.voiceURI);
    expect(tts.lockedVoiceURI).toBe(voiceGoogleVi.voiceURI);
    expect(tts.getLockedVoiceName()).toBe(voiceGoogleVi.name);

    // Remains locked to user-selected voice after onvoiceschanged
    currentVoices = [voiceHoaiMy, voiceNamMinh, voiceGoogleVi];
    mockSynth.onvoiceschanged();
    expect(tts.lockedVoiceURI).toBe(voiceGoogleVi.voiceURI);
    expect(tts.getLockedVoiceName()).toBe(voiceGoogleVi.name);
  });
});
