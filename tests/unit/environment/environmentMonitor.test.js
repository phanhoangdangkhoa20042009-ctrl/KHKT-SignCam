import { describe, it, expect } from 'vitest';
import { estimateBrightness, classifyNoise, summarizeObjects, EnvironmentMonitor } from '@/environment/environmentMonitor.js';

describe('EnvironmentMonitor', () => {
  it('estimateBrightness phan loai toi/dim/normal', () => {
    const dark = { data: new Uint8ClampedArray([10, 10, 10, 255, 12, 12, 12, 255]) };
    expect(estimateBrightness(dark).level).toBe('dark');
    const bright = { data: new Uint8ClampedArray([230, 230, 230, 255, 240, 240, 240, 255]) };
    expect(estimateBrightness(bright).level).toBe('bright');
  });
  it('classifyNoise phan loai theo dB', () => {
    expect(classifyNoise(30).level).toBe('quiet');
    expect(classifyNoise(70).level).toBe('noisy');
    expect(classifyNoise(90).level).toBe('loud');
  });
  it('summarizeObjects canh bao vat can gan/nguy hiem', () => {
    const s = summarizeObjects([{ label: 'chair', distance: 0.5, dangerWeight: 2 }]);
    expect(s.count).toBe(1);
    expect(s.urgent).toBe(true);
  });
  it('analyze bat Retinex khi toi va tra alert khi nguy hiem', () => {
    const m = new EnvironmentMonitor();
    const dark = { data: new Uint8ClampedArray([10, 10, 10, 255]) };
    const r = m.analyze({ imageData: dark, rmsDb: 50, detections: [{ label: 'wall', distance: 0.4, dangerWeight: 2 }] });
    expect(r.needRetinex).toBe(true);
    expect(r.alert).toBeTruthy();
  });
});
