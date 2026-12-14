/**
 * ONNX Runtime Web loader (lazy)
 * Chi nap onnxruntime-web khi engine ONNX can loadModel, khong chan startup
 * va khong pha luong DTW/MediaPipe dang chay that. Loi nap thi tra null de engine giu Fallback.
 */
let ortPromise = null;
export function loadOnnxRuntime() {
  if (typeof window !== 'undefined' && window.ort && window.ort.InferenceSession) return Promise.resolve(window.ort);
  if (!ortPromise) {
    ortPromise = import('onnxruntime-web').then((mod) => {
      const ort = mod.default || mod;
      // Chi ro thu muc wasm that: public/ort-wasm/ (copy-wasm.mjs copy tu node_modules/onnxruntime-web/dist).
      // Neu khong set, ORT tim wasm o cung thu muc bundle, dev server tra HTML fallback (text/html)
      // nen InferenceSession.create() fail 'no available backend found'.
      try {
        if (ort && ort.env && ort.env.wasm) {
          ort.env.wasm.wasmPaths = '/ort-wasm/';
          // Offload ONNX WASM inference off main thread when Web Workers are available
          if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
            ort.env.wasm.proxy = true;
          }
        }
      } catch (_) {}
      if (typeof window !== 'undefined') window.ort = ort;
      return ort;
    }).catch((err) => {
      ortPromise = null;
      console.warn('[onnxRuntime] Khong nap duoc ONNX Runtime Web, engine dung Fallback:', err);
      return null;
    });
  }
  return ortPromise;
}
export async function loadOnnxEngines(engines) {
  const ort = await loadOnnxRuntime();
  if (!ort) return false;
  const results = await Promise.allSettled((engines || []).map((engine) => engine.loadModel(engine.modelPath, ort)));
  return results.some((r) => r.status === 'fulfilled' && r.value === true);
}
