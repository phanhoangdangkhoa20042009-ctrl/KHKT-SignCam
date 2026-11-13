/**
 * MediaPipe Offline / Local WASM Loader
 * Nạp WASM trực tiếp từ /wasm nội bộ của dự án thay vì gọi CDN jsDelivr.
 * Khởi động tức thì (< 1-2 giây) và hoạt động 100% offline không cần Internet.
 */

import { FilesetResolver } from '@mediapipe/tasks-vision';
import { PATHS } from '../config/constants.js';

let cachedWasmFileset = null;

export async function getWasmFileset(onProgress = () => {}) {
  if (cachedWasmFileset) {
    return cachedWasmFileset;
  }

  onProgress('Đang nạp bộ tăng tốc WebGL/SIMD (Local WASM)...');
  try {
    // Ưu tiên nạp WASM local
    cachedWasmFileset = await FilesetResolver.forVisionTasks(PATHS.WASM);
  } catch (err) {
    console.error('Loi nap local WASM, KHONG fallback CDN (offline-first):', err);
    throw err;
  }

  return cachedWasmFileset;
}
