/**
 * AppRouter: History API router cho SignCam.
 * - navigate(mode): pushState sang URL cua mode, Back/Forward dung duoc qua popstate.
 * - syncFromLocation(): deep-link va reload giu dung route.
 * Router khong tu so huu tai nguyen: onNavigate phai unmount route cu
 * (dispose qua ResourceRegistry) truoc khi mount route moi.
 */
import { modeForPath, pathForMode } from './routes.js';
export class AppRouter {
  constructor(options) {
    const o = options || {};
    this.onNavigate = o.onNavigate || function () {};
    this.win = o.win || (typeof window !== 'undefined' ? window : null);
    this.currentMode = null;
    this.currentPath = null;
    this._started = false;
    this._onPopState = () => { this.syncFromLocation('popstate'); };
  }
  start() {
    if (!this._started && this.win && typeof this.win.addEventListener === 'function') { this.win.addEventListener('popstate', this._onPopState); this._started = true; }
    return this.syncFromLocation('start');
  }
  stop() {
    if (this._started && this.win && typeof this.win.removeEventListener === 'function') { this.win.removeEventListener('popstate', this._onPopState); }
    this._started = false;
  }
  syncFromLocation(source) {
    if (!this.win || !this.win.location) { return null; }
    const path = this.win.location.pathname || '/';
    const mode = modeForPath(path);
    if (!mode) { this.currentPath = path; return null; }
    const prev = this.currentMode;
    this.currentMode = mode; this.currentPath = path;
    this.onNavigate(mode, { path: path, previousMode: prev, source: source || 'location' });
    return mode;
  }
  navigate(mode, options) {
    const o = options || {};
    const path = pathForMode(mode);
    const prev = this.currentMode;
    if (this.win && this.win.history) {
      if (o.replace && typeof this.win.history.replaceState === 'function') { this.win.history.replaceState({}, '', path); }
      else if (typeof this.win.history.pushState === 'function') { this.win.history.pushState({}, '', path); }
    }
    if (this.win && this.win.location) { try { this.win.location.pathname = path; } catch (e) {} }
    this.currentMode = mode; this.currentPath = path;
    this.onNavigate(mode, { path: path, previousMode: prev, source: 'navigate' });
    return path;
  }
  destroy() { this.stop(); this.currentMode = null; this.currentPath = null; }
}
export default AppRouter;
