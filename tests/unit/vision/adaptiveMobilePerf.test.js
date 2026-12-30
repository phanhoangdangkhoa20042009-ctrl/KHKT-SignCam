import { describe, it, expect, vi } from 'vitest';
import { FrameSource, getAdaptiveResolutionForBudget } from '../../../src/vision/frameSource.js';
import { InferenceLoopController } from '../../../src/app/loop/inferenceLoopController.js';
import { BudgetState } from '../../../src/utils/adaptiveBudgetController.js';

describe('Phase 1 — Mobile 60Hz/30fps Adaptive Resolution & Delegate Policy', () => {
  it('maps BudgetState to expected adaptive resolutions', () => {
    expect(getAdaptiveResolutionForBudget(BudgetState.OPTIMAL)).toEqual({ width: 480, height: 360 });
    expect(getAdaptiveResolutionForBudget(BudgetState.THROTTLED)).toEqual({ width: 320, height: 240 });
    expect(getAdaptiveResolutionForBudget(BudgetState.CRITICAL_CONSERVE)).toEqual({ width: 256, height: 192 });
    expect(getAdaptiveResolutionForBudget('UNKNOWN')).toEqual({ width: 480, height: 360 });
  });

  it('FrameSource.setTargetResolution only resizes when dimensions actually change', () => {
    const fs = new FrameSource(480, 360);
    expect(fs.getTargetResolution()).toEqual({ width: 480, height: 360 });
    expect(fs.setTargetResolution(480, 360)).toBe(false);
    expect(fs.setTargetResolution(320, 240)).toBe(true);
    expect(fs.getTargetResolution()).toEqual({ width: 320, height: 240 });
  });

  it('warns once on CPU delegate fallback and applies hysteresis before downgrading resolution', () => {
    const showToast = vi.fn();
    const setTargetResolution = vi.fn(() => true);
    const app = {
      handEngine: { getActiveDelegate: () => 'CPU' },
      budgetController: { currentState: BudgetState.THROTTLED },
      frameSource: { setTargetResolution },
      showToast
    };

    const controller = new InferenceLoopController(app);

    // First 7 frames in THROTTLED: CPU warning fires once, resolution does NOT downgrade yet
    for (let i = 0; i < 7; i++) {
      controller.applyAdaptiveMobilePolicy(1000 + i * 33);
    }
    expect(showToast).toHaveBeenCalledTimes(1);
    expect(showToast.mock.calls[0][0]).toContain('CPU');
    expect(setTargetResolution).not.toHaveBeenCalled();
    expect(controller.maxMediaPipeWidth).toBe(480);

    // 8th consecutive frame in THROTTLED triggers downgrade + user notification
    controller.applyAdaptiveMobilePolicy(10000);
    expect(setTargetResolution).toHaveBeenCalledWith(320, 240);
    expect(controller.maxMediaPipeWidth).toBe(320);
    expect(controller.maxMediaPipeHeight).toBe(240);
    expect(showToast).toHaveBeenCalledTimes(2);
    expect(showToast.mock.calls[1][0]).toContain('320×240');

    // Immediate CRITICAL_CONSERVE within cooldown should still downgrade after 8 frames without spamming toast
    app.budgetController.currentState = BudgetState.CRITICAL_CONSERVE;
    for (let i = 0; i < 8; i++) {
      controller.applyAdaptiveMobilePolicy(11000 + i * 33);
    }
    expect(setTargetResolution).toHaveBeenCalledWith(256, 192);
    expect(showToast).toHaveBeenCalledTimes(2);
  });
});
