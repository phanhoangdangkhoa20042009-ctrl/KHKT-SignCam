/**
 * OffscreenCanvas Render Worker Pipeline
 * Tách biệt hoàn toàn luồng vẽ đồ họa 60 FPS (Skeleton Canvas, Radar Sonar) ra khỏi Main UI Thread.
 * Hỗ trợ giao thức Transferable Objects (OffscreenCanvas) để không gây block Main Thread khi nhận diện cử chỉ.
 */

export function createRenderWorkerMessageHandler() {
  let canvas = null;
  let ctx = null;

  return function handleMessage(event) {
    const { type, payload } = event.data || {};

    if (type === 'INIT_CANVAS') {
      canvas = event.data.canvas;
      if (canvas && typeof canvas.getContext === 'function') {
        ctx = canvas.getContext('2d');
      }
      return { status: 'INITIALIZED' };
    }

    if (type === 'RENDER_SKELETON') {
      if (!ctx || !canvas) {
        return { status: 'NO_CONTEXT' };
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();

      const hand = payload ? payload.hand : null;
      if (Array.isArray(hand) && hand.length > 0) {
        ctx.beginPath();
        const startX = hand[0].x * canvas.width;
        const startY = hand[0].y * canvas.height;
        ctx.moveTo(startX, startY);

        for (let i = 1; i < hand.length; i++) {
          const pt = hand[i];
          const px = pt.x * canvas.width;
          const py = pt.y * canvas.height;
          ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Vẽ các điểm mốc khớp xương
        for (let i = 0; i < hand.length; i++) {
          const pt = hand[i];
          ctx.beginPath();
          ctx.arc(pt.x * canvas.width, pt.y * canvas.height, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
      return { status: 'RENDERED' };
    }

    return { status: 'UNKNOWN_TYPE' };
  };
}

// Nếu chạy trong ngữ cảnh Web Worker độc lập
if (typeof self !== 'undefined' && typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  const handler = createRenderWorkerMessageHandler();
  self.onmessage = (event) => {
    const res = handler(event);
    if (self.postMessage) {
      self.postMessage(res);
    }
  };
}
