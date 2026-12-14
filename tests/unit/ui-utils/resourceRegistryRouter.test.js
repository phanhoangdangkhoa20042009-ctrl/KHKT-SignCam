import { describe, it, expect, vi } from 'vitest';
import { ResourceRegistry } from '@/core/lifecycle/ResourceRegistry.js';
import { AppRouter } from '@/router/appRouter.js';
import { modeForPath, pathForMode, normalizePath } from '@/router/routes.js';
import { UserModes } from '@/config/modes.js';
describe('ResourceRegistry (Task 1: Lifecycle)', () => {
  it('disposeAll goi dung thu tu nguoc va xoa sach registry', async () => {
    const r = new ResourceRegistry(); const order = [];
    r.register('camera', () => order.push('camera'), 'pov-speak');
    r.register('hand', () => order.push('hand'), 'pov-speak');
    expect(r.size).toBe(2);
    const n = await r.disposeAll();
    expect(n).toBe(2); expect(order).toEqual(['hand', 'camera']); expect(r.size).toBe(0);
  });
  it('disposeScope chi tat tai nguyen cua scope do', async () => {
    const r = new ResourceRegistry(); const a = vi.fn(); const b = vi.fn();
    r.register('a', a, 'learn'); r.register('b', b, 'blind');
    await r.disposeScope('learn');
    expect(a).toHaveBeenCalledTimes(1); expect(b).not.toHaveBeenCalled(); expect(r.size).toBe(1);
  });
  it('registerStream dung tat ca track cua camera', async () => {
    const r = new ResourceRegistry(); const t1 = { stop: vi.fn() }; const t2 = { stop: vi.fn() };
    r.registerStream('camera', { getTracks: () => [t1, t2] }, 'pov-speak');
    await r.disposeAll(); expect(t1.stop).toHaveBeenCalledTimes(1); expect(t2.stop).toHaveBeenCalledTimes(1);
  });
  it('mo-dong 1 mode 10 lan khong ro ri tai nguyen', async () => {
    const r = new ResourceRegistry();
    for (let i = 0; i < 10; i++) { r.register('raf', () => {}, 'observer'); r.register('model', () => {}, 'observer'); await r.disposeScope('observer'); expect(r.size).toBe(0); }
  });
});
describe('AppRouter (Task 2: Router rieng)', () => {
  it('8 mode co 8 route rieng biet', () => {
    const paths = Object.values(UserModes).map((m) => pathForMode(m));
    expect(new Set(paths).size).toBe(8);
    expect(pathForMode(UserModes.POV_SPEAK)).toBe('/app/dich-pov');
    expect(pathForMode(UserModes.BLIND)).toBe('/app/dan-duong-khiem-thi');
  });
  it('deep-link va legacy path phan giai dung mode', () => {
    expect(modeForPath('/app/luyen-phat-am')).toBe(UserModes.SPEECH_TUTOR);
    expect(modeForPath('/app/hoc-ky-hieu/')).toBe(UserModes.LEARN);
    expect(modeForPath('/app')).toBe(UserModes.POV_SPEAK);
    expect(modeForPath('/spa')).toBe(UserModes.POV_SPEAK);
    expect(modeForPath('/')).toBeNull();
    expect(normalizePath('/app/cai-dat?x=1')).toBe('/app/cai-dat');
  });
  it('navigate pushState, doi URL va bao onNavigate', () => {
    const listeners = {}; const win = { location: { pathname: '/' }, history: { pushState: vi.fn((s, t, url) => { win.location.pathname = url; }), replaceState: vi.fn() }, addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener: (type) => { delete listeners[type]; } };
    const onNavigate = vi.fn(); const router = new AppRouter({ win: win, onNavigate: onNavigate });
    router.start();
    const path = router.navigate(UserModes.LEARN);
    expect(path).toBe('/app/hoc-ky-hieu'); expect(win.history.pushState).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith(UserModes.LEARN, expect.objectContaining({ path: '/app/hoc-ky-hieu', source: 'navigate' }));
    win.location.pathname = '/app/tro-thinh'; listeners.popstate();
    expect(onNavigate).toHaveBeenLastCalledWith(UserModes.HEARING, expect.objectContaining({ source: 'popstate' }));
    router.destroy(); expect(listeners.popstate).toBeUndefined();
  });
  it('navigate chi dung history.pushState, TUYET DOI khong gan win.location.pathname (khong reload trang)', () => {
    let directLocationWrite = false;
    let currentPathname = '/app/dich-pov';
    const win = {
      location: {
        get pathname() { return currentPathname; },
        set pathname(_val) { directLocationWrite = true; }
      },
      history: {
        pushState: vi.fn((_s, _t, url) => { currentPathname = url; }),
        replaceState: vi.fn((_s, _t, url) => { currentPathname = url; })
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    };
    const onNavigate = vi.fn();
    const router = new AppRouter({ win, onNavigate });
    router.start();
    const nextPath = router.navigate(UserModes.SETTINGS);
    expect(nextPath).toBe('/app/cai-dat');
    expect(win.history.pushState).toHaveBeenCalledWith({}, '', '/app/cai-dat');
    expect(directLocationWrite).toBe(false);
    expect(onNavigate).toHaveBeenLastCalledWith(UserModes.SETTINGS, expect.objectContaining({ path: '/app/cai-dat', source: 'navigate' }));
    router.destroy();
  });
});
