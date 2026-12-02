/**
 * EnvironmentMonitor: gop nhan dien moi truong thich nghi.
 * Vat the (InfraredObjectDetector) + am thanh (AcousticGuardian, dB RMS)
 * + anh sang (do sang trung binh, CLAHE/Retinex) + ngan sach khung hinh.
 * Chi tra ve khuyen nghi, khong tu bat/tat thiet bi. Route Blind/POV doc
 * ket qua nay de quyet dinh bat Retinex, giam FPS hay canh bao nguy hiem.
 */
export function estimateBrightness(imageData) {
  if (!imageData || !imageData.data || imageData.data.length === 0) return { mean: 0, level: 'unknown' };
  const d = imageData.data; let sum = 0; const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
  const mean = sum / n;
  return { mean: Math.round(mean * 100) / 100, level: mean < 30 ? 'dark' : mean < 90 ? 'dim' : mean > 220 ? 'bright' : 'normal' };
}
export function classifyNoise(rmsDb) {
  if (typeof rmsDb !== 'number' || Number.isNaN(rmsDb)) return { level: 'unknown', db: null };
  return { db: rmsDb, level: rmsDb < 40 ? 'quiet' : rmsDb < 65 ? 'normal' : rmsDb < 85 ? 'noisy' : 'loud' };
}
export function summarizeObjects(detections = []) {
  const items = (detections || []).filter(Boolean);
  const maxDanger = items.reduce((m, x) => Math.max(m, x.dangerWeight || x.danger || 0), 0);
  const nearest = items.slice().sort((a, b) => (a.distance ?? 999) - (b.distance ?? 999))[0] || null;
  return { count: items.length, maxDanger, nearest, urgent: maxDanger >= 1.8 || (nearest && (nearest.distance ?? 999) < 0.8) };
}
export class EnvironmentMonitor {
  analyze({ imageData, rmsDb, detections } = {}) {
    const light = estimateBrightness(imageData);
    const noise = classifyNoise(rmsDb);
    const objects = summarizeObjects(detections);
    const needRetinex = light.level === 'dark' || light.level === 'dim';
    const needClahe = needRetinex;
    const throttle = noise.level === 'loud' || objects.count > 6;
    return { light, noise, objects, needRetinex, needClahe, throttle, alert: objects.urgent ? 'Canh bao: co vat can nguy hiem phia truoc.' : null, timestamp: Date.now() };
  }
}
export default EnvironmentMonitor;
