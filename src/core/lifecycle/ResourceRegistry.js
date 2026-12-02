/**
 * ResourceRegistry: chu so huu duy nhat cua tai nguyen nang.
 * Moi route/mode dang ky camera track, RAF, timer, AudioContext, mic,
 * MediaPipe landmarker, ONNX session, Three.js renderer va WebSocket tai day.
 * Khi roi route, Router chi goi disposeScope/disposeAll la tat sach, khong con chay ngam.
 */
export class ResourceRegistry {
  constructor() { this._entries = new Map(); this._seq = 0; }
  register(name, dispose, scope) {
    const s = scope || 'global';
    if (typeof dispose !== 'function') { throw new TypeError('ResourceRegistry.register: dispose must be a function'); }
    const id = s + ':' + name + ':' + (++this._seq);
    this._entries.set(id, { id: id, name: name, scope: s, dispose: dispose });
    return () => { this._entries.delete(id); };
  }
  registerDisposable(name, target, scope, method) {
    if (!target) { return () => {}; }
    const m = method || 'dispose';
    let fn = null;
    if (typeof target[m] === 'function') { fn = () => target[m](); }
    else if (typeof target.dispose === 'function') { fn = () => target.dispose(); }
    else if (typeof target.destroy === 'function') { fn = () => target.destroy(); }
    else if (typeof target.close === 'function') { fn = () => target.close(); }
    else if (typeof target.stop === 'function') { fn = () => target.stop(); }
    if (!fn) { throw new TypeError('ResourceRegistry: ' + name + ' has no dispose/destroy/close/stop'); }
    return this.register(name, fn, scope);
  }
  registerRaf(name, rafId, scope) { return this.register(name, () => { if (typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(rafId); } }, scope); }
  registerInterval(name, timerId, scope) { return this.register(name, () => clearInterval(timerId), scope); }
  registerTimeout(name, timerId, scope) { return this.register(name, () => clearTimeout(timerId), scope); }
  registerStream(name, stream, scope) {
    return this.register(name, () => {
      if (stream && typeof stream.getTracks === 'function') { stream.getTracks().forEach((t) => { try { t.stop(); } catch (e) {} }); }
    }, scope);
  }
  registerEventListener(name, target, type, handler, options, scope) {
    if (!target || typeof target.addEventListener !== 'function') { return () => {}; }
    target.addEventListener(type, handler, options);
    return this.register(name, () => { if (typeof target.removeEventListener === 'function') { target.removeEventListener(type, handler, options); } }, scope);
  }
  registerVideoElement(name, video, scope) {
    return this.register(name, () => { if (video) { try { video.pause(); } catch (e) {} video.srcObject = null; } }, scope);
  }
  async disposeScope(scope) {
    const entries = Array.from(this._entries.values()).filter((e) => e.scope === scope).reverse();
    let disposed = 0;
    for (const entry of entries) { this._entries.delete(entry.id); try { await entry.dispose(); disposed++; } catch (e) { console.warn('ResourceRegistry dispose failed:', entry.name, e); } }
    return disposed;
  }
  async disposeAll() {
    const entries = Array.from(this._entries.values()).reverse();
    let disposed = 0;
    for (const entry of entries) { this._entries.delete(entry.id); try { await entry.dispose(); disposed++; } catch (e) { console.warn('ResourceRegistry dispose failed:', entry.name, e); } }
    return disposed;
  }
  list(scope) { return Array.from(this._entries.values()).filter((e) => !scope || e.scope === scope).map((e) => ({ name: e.name, scope: e.scope })); }
  stats() { const byScope = {}; this._entries.forEach((e) => { byScope[e.scope] = (byScope[e.scope] || 0) + 1; }); return { total: this._entries.size, byScope: byScope }; }
  get size() { return this._entries.size; }
}
export const resourceRegistry = new ResourceRegistry();
export default ResourceRegistry;
