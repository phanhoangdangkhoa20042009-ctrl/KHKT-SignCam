import { describe, it, expect, vi } from 'vitest';
import {
  runPostTutorFrameTasks,
  handleSignDetected,
  trySignNetFallback
} from '../../../src/app/loop/signDetectionDispatcher.js';
import { SentenceBuilder } from '../../../src/conversation/sentenceBuilder.js';
import { GestureSpamGuard } from '../../../src/utils/gestureSpamGuard.js';
import { DecisionGate } from '../../../src/recognition/decisionGate.js';
import { REAL_VSL_GATE_THRESHOLDS } from '../../../src/recognition/pipelines/observerPipeline.js';
import { UserModes } from '../../../src/config/modes.js';

describe('Full-sentence capture regression (POV & Observer)', () => {
  it('does not reset active sentence via checkSilenceTimeout while user is gesturing Word 2', () => {
    const onSentenceReady = vi.fn();
    const onClauseCommitted = vi.fn();
    const sb = new SentenceBuilder({
      bufferWindowMs: 6500,
      clauseSilenceMs: 6500,
      onSentenceReady,
      onClauseCommitted
    });

    sb.addBeamStep([{ token: 'toi', confidence: 0.9 }], { timestamp: 1000 });

    const fakeApp = {
      currentMode: UserModes.OBSERVER,
      isTranslating: true,
      isLeftHanded: false,
      sentenceBuilder: sb,
      gestureSpamGuard: new GestureSpamGuard(),
      observerPipeline: {
        processFrame: () => null,
        takeCompletedSequence: () => null,
        segmenter: { isGesturing: () => true }
      }
    };

    // At t=8000 (>6500ms after Word 1), user is actively gesturing Word 2 -> MUST NOT commit/clear Word 1
    runPostTutorFrameTasks(fakeApp, {
      timestamp: 8000,
      poseLandmarks: null,
      leftSmoothed: null,
      rightSmoothed: [{ x: 0.5, y: 0.5, z: 0 }],
      qualityBlocked: false
    });

    expect(onClauseCommitted).not.toHaveBeenCalled();
    expect(sb.recentTokens.map(t => t.token)).toEqual(['toi']);

    // Word 2 completes -> full 2-word sentence is assembled!
    const res = sb.addBeamStep([{ token: 'khoe', confidence: 0.9 }], { timestamp: 8200 });
    expect(res.tokens).toEqual(['toi', 'khoe']);
    expect(res.text.toLowerCase()).toContain('tôi');
    expect(res.text.toLowerCase()).toContain('khỏe');
  });

  it('still commits sentence on silence timeout when user stops gesturing', () => {
    const onClauseCommitted = vi.fn();
    const sb = new SentenceBuilder({
      bufferWindowMs: 6500,
      clauseSilenceMs: 6500,
      onClauseCommitted
    });
    sb.addBeamStep([{ token: 'toi', confidence: 0.9 }], { timestamp: 1000 });
    sb.addBeamStep([{ token: 'khoe', confidence: 0.9 }], { timestamp: 2200 });

    const fakeApp = {
      currentMode: UserModes.POV_SPEAK,
      isTranslating: true,
      isLeftHanded: false,
      sentenceBuilder: sb,
      gestureSpamGuard: new GestureSpamGuard(),
      povPipeline: {
        processFrame: () => null,
        takeCompletedSequence: () => null,
        segmenter: { isGesturing: () => false }
      }
    };

    runPostTutorFrameTasks(fakeApp, {
      timestamp: 9000,
      poseLandmarks: null,
      leftSmoothed: null,
      rightSmoothed: null,
      qualityBlocked: false
    });

    expect(onClauseCommitted).toHaveBeenCalledTimes(1);
    expect(sb.recentTokens).toEqual([]);
  });

  it('adds rapid consecutive tokens to SentenceBuilder even when GestureSpamGuard suppresses duplicate TTS', () => {
    const sb = new SentenceBuilder({ bufferWindowMs: 6500, clauseSilenceMs: 6500 });
    const spamGuard = new GestureSpamGuard({ transitionCooldownMs: 300, minConfirmFrames: 1 });

    const fakeApp = {
      currentMode: UserModes.POV_SPEAK,
      dom: {},
      smoothedLatency: 12,
      sentenceBuilder: sb,
      gestureSpamGuard: spamGuard,
      tts: { speak: vi.fn() },
      deviceHub: { sendSpeakerCommand: vi.fn() },
      _updateHandTrackingHud: vi.fn(),
      _addDialogueItem: vi.fn(),
      _updatePredictions: vi.fn()
    };
    const controller = {
      app: fakeApp,
      _extractBeamCandidates: (_det, tok) => [{ token: tok, confidence: 0.9 }]
    };

    handleSignDetected(controller, { label: 'toi', confidence: 0.9, timestamp: 1000 });
    // Second token arrives only 120ms later (<300ms transitionCooldownMs): TTS is suppressed, SentenceBuilder MUST still receive it
    handleSignDetected(controller, { label: 'khoe', confidence: 0.9, timestamp: 1120 });

    expect(sb.recentTokens.map(t => t.token)).toEqual(['toi', 'khoe']);
  });

  it('allows real VSL fallback predictions >= 0.24 through DecisionGate instead of dropping at 0.65', async () => {
    const handleSignDetectedSpy = vi.fn();
    const controller = {
      app: {
        _signNetBusy: false,
        signNetInference: { isReady: () => true }
      },
      updateSignNetStatus: vi.fn(),
      handleSignDetected: handleSignDetectedSpy
    };
    const gate = new DecisionGate({
      minConfidence: 0.65,
      minMargin: 0.012,
      sourceThresholds: REAL_VSL_GATE_THRESHOLDS
    });
    const pipeline = { gate };

    await trySignNetFallback(
      controller,
      [[0]],
      pipeline,
      1000,
      async () => ({
        label: 'giup_do',
        confidence: 0.38,
        margin: 0.08,
        topCandidates: [{ label: 'giup_do', confidence: 0.38 }]
      })
    );

    expect(handleSignDetectedSpy).toHaveBeenCalledTimes(1);
    expect(handleSignDetectedSpy.mock.calls[0][0].label).toBe('giup_do');
  });

  it('merges consecutive single-letter fingerspelling tokens into words inside a sentence', () => {
    const sb = new SentenceBuilder({ bufferWindowMs: 6500 });
    sb.addToken('toi', 1000);
    sb.addToken('n', 1400);
    sb.addToken('a', 1800);
    const res = sb.addToken('m', 2200);
    expect(res.text).toContain('Tôi nam');
  });
});
