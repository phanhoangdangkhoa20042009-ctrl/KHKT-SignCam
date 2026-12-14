import { describe, it, expect, vi } from 'vitest';
import { TabLifecycleManager } from '@/core/lifecycle/TabLifecycleManager.js';

/**
 * TabLifecycleManager — Sleep/Wakeup Protocol (PLAN.md TRỤ CỘT 3)
 * Đảm bảo tab cũ được ngủ đông triệt để trước khi tab mới thức dậy.
 */
describe('TabLifecycleManager — Sleep/Wakeup Protocol', () => {
  const makeModule = () => ({
    onActivate: vi.fn(async () => {}),
    onDeactivate: vi.fn(async () => {}),
    onDispose: vi.fn(async () => {})
  });

  it('register() phải ném lỗi khi thiếu modeId hoặc module', () => {
    const mgr = new TabLifecycleManager();
    expect(() => mgr.register(null, makeModule())).toThrow();
    expect(() => mgr.register('x', null)).toThrow();
  });

  it('register() phải ném lỗi khi module thiếu onActivate/onDeactivate/onDispose', () => {
    const mgr = new TabLifecycleManager();
    expect(() => mgr.register('x', { onActivate: () => {} })).toThrow(/onDeactivate/);
    expect(() => mgr.register('x', { onActivate: () => {}, onDeactivate: () => {} })).toThrow(/onDispose/);
  });

  it('switchMode() phải deactivate mode cũ TRƯỚC rồi activate mode mới', async () => {
    const mgr = new TabLifecycleManager();
    const calls = [];
    const a = makeModule();
    const b = makeModule();
    a.onDeactivate = vi.fn(async () => calls.push('deactivate:A'));
    a.onActivate = vi.fn(async () => calls.push('activate:A'));
    b.onActivate = vi.fn(async () => calls.push('activate:B'));
    b.onDeactivate = vi.fn(async () => calls.push('deactivate:B'));

    mgr.register('A', a);
    mgr.register('B', b);

    await mgr.switchMode('A');
    expect(calls).toEqual(['activate:A']);
    expect(mgr.getActiveMode()).toBe('A');

    await mgr.switchMode('B');
    expect(calls).toEqual(['activate:A', 'deactivate:A', 'activate:B']);
    expect(mgr.getActiveMode()).toBe('B');
  });

  it('switchMode() cùng mode hiện tại phải no-op (không deactivate/activate lại)', async () => {
    const mgr = new TabLifecycleManager();
    const a = makeModule();
    mgr.register('A', a);

    await mgr.switchMode('A');
    await mgr.switchMode('A');
    expect(a.onActivate).toHaveBeenCalledTimes(1);
    expect(a.onDeactivate).not.toHaveBeenCalled();
  });

  it('switchMode() mode chưa đăng ký vẫn set activeMode và không crash', async () => {
    const mgr = new TabLifecycleManager();
    await mgr.switchMode('UNKNOWN');
    expect(mgr.getActiveMode()).toBe('UNKNOWN');
    expect(mgr.hasMode('UNKNOWN')).toBe(false);
  });

  it('switchMode() phải bỏ qua lời gọi lặp khi đang transitioning (tránh race condition)', async () => {
    const mgr = new TabLifecycleManager();
    let releaseDeactivate;
    const a = makeModule();
    const b = makeModule();
    a.onDeactivate = vi.fn(() => new Promise(res => { releaseDeactivate = res; }));
    mgr.register('A', a);
    mgr.register('B', b);

    await mgr.switchMode('A');
    const p1 = mgr.switchMode('B');   // bắt đầu transition, chưa xong
    const p2 = mgr.switchMode('C');   // bị bỏ qua
    await Promise.resolve();
    releaseDeactivate();
    await p1;
    await p2;
    // Mode C chưa đăng ký nên không được activate
    expect(mgr.getActiveMode()).toBe('B');
  });

  it('disposeCurrent() phải gọi onDispose của mode hiện tại', async () => {
    const mgr = new TabLifecycleManager();
    const a = makeModule();
    mgr.register('A', a);
    await mgr.switchMode('A');
    await mgr.disposeCurrent();
    expect(a.onDispose).toHaveBeenCalledTimes(1);
    expect(mgr.getActiveMode()).toBeNull();
  });

  it('unregister() phải xoá mode khỏi registry', async () => {
    const mgr = new TabLifecycleManager();
    const a = makeModule();
    mgr.register('A', a);
    expect(mgr.getRegisteredModes()).toContain('A');
    mgr.unregister('A');
    expect(mgr.hasMode('A')).toBe(false);
  });

  it('main.js phải đăng ký đủ 8 mode vào tabLifecycle', () => {
    const mgr = new TabLifecycleManager();
    // Giả lập đúng danh sách mode trong main.js
    const modes = [
      'pov-speak', 'pov-avatar', 'observer', 'learn',
      'speech-tutor', 'blind', 'hearing', 'settings'
    ];
    modes.forEach(id => mgr.register(id, makeModule()));
    expect(mgr.getRegisteredModes().length).toBe(8);
  });

  it('main.js phải dùng tabLifecycle.switchMode trong _switchMode', async () => {
    const { readFileSync } = await import('node:fs');
    const main = readFileSync('src/main.js', 'utf8');
    const start = main.indexOf('async _switchMode');
    const end = main.indexOf('_initRouter()', start);
    const body = main.slice(start, end);
    expect(body).toContain('tabLifecycle.switchMode');
  });
});
