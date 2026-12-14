/**
 * Chức năng duy nhất: Khởi tạo, cấu hình và giải phóng bối cảnh Three.js WebGL (Scene, Camera, Renderer, 3-point Portrait Lighting, phát hiện software renderer và resize).
 * Đầu vào: Phần tử HTMLCanvasElement và kích thước khung nhìn tùy chọn (width, height).
 * Đầu ra: Các hàm tiện ích `detectSoftwareRenderer`, `createThreeSceneContext`, `resizeThreeViewport`, `renderThreeFrame`, `disposeThreeRenderer`.
 * Phụ thuộc: `three`.
 */

import * as THREE from 'three';

/**
 * Phát hiện ngữ cảnh WebGL đang chạy bằng software renderer (SwiftShader/llvmpipe/Mesa)
 * để hạ pixelRatio về 1 nhằm giữ mượt FPS trên môi trường không có GPU phần cứng.
 * @param {THREE.WebGLRenderer | null} renderer
 * @returns {boolean}
 */
export function detectSoftwareRenderer(renderer) {
  try {
    const gl = renderer?.getContext?.();
    if (!gl || typeof gl.getParameter !== 'function') return true;
    const dbg = typeof gl.getExtension === 'function' ? gl.getExtension('WEBGL_debug_renderer_info') : null;
    const rendererStr = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    return /swiftshader|llvmpipe|software|mesa offscreen/i.test(rendererStr);
  } catch {
    return true;
  }
}

/**
 * Khởi tạo Scene, PerspectiveCamera chuẩn khung hình Humanoid, WebGLRenderer và hệ đèn chân dung 3 điểm.
 * @param {HTMLCanvasElement} canvas
 * @param {(renderer: THREE.WebGLRenderer) => boolean} [detectSoftwareFn]
 * @returns {{ scene: THREE.Scene, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer }}
 */
export function createThreeSceneContext(canvas, detectSoftwareFn = detectSoftwareRenderer) {
  const width = canvas.clientWidth || canvas.width || 480;
  const height = canvas.clientHeight || canvas.height || 360;

  const scene = new THREE.Scene();

  // Camera phối cảnh chuẩn hóa theo World Box3 thực tế của Humanoid (minY=-0.318..maxY=+0.997 ở scale=1.16):
  // Tạo khoảng thoáng đỉnh đầu ~13.5%, khoảng thoáng đáy ~14.1% (không chạm speed pills mobile), lấp đầy ~72.4% khung hình.
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
  camera.position.set(0, 0.39, 2.66);
  camera.lookAt(0, 0.34, 0);

  // WebGL Renderer sắc nét (pixelRatio <= 2 trên GPU thật, tự động hạ về 1 khi SwiftShader/headless)
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setSize(width, height, false);
  const isSoftware = detectSoftwareFn(renderer);
  const dpr = typeof window !== 'undefined' && window.devicePixelRatio ? window.devicePixelRatio : 1;
  renderer.setPixelRatio(isSoftware ? 1 : Math.min(dpr, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  // Ánh sáng chân dung Studio dịu ấm (Soft Portrait Lighting) tôn da người, đường nét khuôn mặt & 5 ngón tay
  const hemiLight = new THREE.HemisphereLight(0xfffaf3, 0xdbeafe, 1.15);
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(0xfff8f0, 0.36);
  scene.add(ambientLight);

  // 1. Key Light nắng ấm mềm mại từ trên-phải
  const keyLight = new THREE.DirectionalLight(0xfff5e8, 1.88);
  keyLight.position.set(1.65, 2.55, 2.45);
  scene.add(keyLight);

  // 2. Fill Light ánh đào dịu giúp bóng trên da và lòng bàn tay mềm mại tự nhiên
  const fillLight = new THREE.DirectionalLight(0xffe4d6, 0.85);
  fillLight.position.set(-2.1, 1.25, 1.9);
  scene.add(fillLight);

  // 3. Rim Light trắng-trời nhẹ tách viền tóc, vai áo và đầu ngón tay rõ nét
  const rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.95);
  rimLight.position.set(0, 2.75, -2.5);
  scene.add(rimLight);

  return { scene, camera, renderer };
}

/**
 * Cập nhật tỷ lệ khung hình Camera và kích thước Renderer khi thay đổi viewport.
 */
export function resizeThreeViewport(renderer, camera, canvas, w, h) {
  if (!renderer || !camera) return;
  const width = w || canvas?.clientWidth || 480;
  const height = h || canvas?.clientHeight || 360;
  if (width <= 0 || height <= 0) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}

/**
 * Vẽ một khung hình đơn lên WebGL canvas.
 */
export function renderThreeFrame(renderer, scene, camera) {
  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }
}

/**
 * Giải phóng tài nguyên WebGLRenderer an toàn.
 */
export function disposeThreeRenderer(renderer) {
  if (renderer) {
    renderer.dispose();
  }
}

/**
 * Lên lịch một khung hình `requestAnimationFrame` tương thích trình duyệt và môi trường test.
 */
export function scheduleAnimationFrame(callback) {
  if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(callback);
  if (typeof globalThis !== 'undefined' && typeof globalThis.requestAnimationFrame === 'function') {
    return globalThis.requestAnimationFrame(callback);
  }
  return null;
}

/**
 * Hủy khung hình `requestAnimationFrame` an toàn trên trình duyệt và môi trường test.
 */
export function cancelAnimationFrameSafe(rafId) {
  if (!rafId) return;
  if (typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(rafId);
  } else if (typeof globalThis !== 'undefined' && typeof globalThis.cancelAnimationFrame === 'function') {
    globalThis.cancelAnimationFrame(rafId);
  }
}
