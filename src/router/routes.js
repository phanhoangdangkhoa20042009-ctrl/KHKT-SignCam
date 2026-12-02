/**
 * Bang route duy nhat cua SignCam Web App.
 * Moi UserMode co 1 URL rieng: mo route nay thi route kia phai unmount.
 * Landing '/' la trang tinh nhe, khong nap model/camera.
 */
import { UserModes } from '../config/modes.js';
export const LANDING_PATH = '/';
export const MODE_ROUTES = {
  [UserModes.POV_SPEAK]: '/app/dich-pov',
  [UserModes.POV_AVATAR]: '/app/robot-avatar',
  [UserModes.OBSERVER]: '/app/quan-sat-doi-dien',
  [UserModes.LEARN]: '/app/hoc-ky-hieu',
  [UserModes.SPEECH_TUTOR]: '/app/luyen-phat-am',
  [UserModes.BLIND]: '/app/dan-duong-khiem-thi',
  [UserModes.HEARING]: '/app/tro-thinh',
  [UserModes.SETTINGS]: '/app/cai-dat'
};
export const PATH_TO_MODE = Object.fromEntries(Object.entries(MODE_ROUTES).map(([mode, path]) => [path, mode]));
export function normalizePath(path) {
  if (!path) { return '/'; }
  let p = String(path).split('?')[0].split('#')[0];
  if (p.length > 1 && p.endsWith('/')) { p = p.slice(0, -1); }
  return p || '/';
}
export function pathForMode(mode) { const p = MODE_ROUTES[mode]; if (!p) { throw new Error('Unknown mode: ' + mode); } return p; }
export function isLegacyPath(path) { const p = normalizePath(path); return p === '/app' || p === '/spa'; }
export function modeForPath(path) {
  const p = normalizePath(path);
  if (p === '/') { return null; }
  if (isLegacyPath(p)) { return UserModes.POV_SPEAK; }
  return PATH_TO_MODE[p] || null;
}
