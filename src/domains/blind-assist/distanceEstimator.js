/**
 * distanceEstimator.js - Uoc luong khoang cach that cho Dan duong Khiem thi.
 * Chinh: mat dat Z = h_c / tan(phi), phi = pitch + atan((yBottom-cy)/fy).
 * Phu: kich thuoc Z = f_px * H_real / h_px.
 * Nguon that: ObstacleAvoidanceSystem D = H_real*520/h_px (focal 520 chua hieu chuan),
 * LensUndistortionCalibrator fy = (H/2)*focalScale, CameraManager 640x480.
 * Chua co HFOV / chieu cao / pitch that - mac dinh chi la diem khoi dong,
 * phai thay bang hieu chuan 1.0m/2.0m. Khong doan hang so.
 */
export const DISTANCE_STORAGE_KEY = 'signcam_distance_calibration';
export const REAL_HEIGHTS_M = { person: 1.7, car: 1.5, chair: 0.85, stairs: 0.9, pole: 3.0 };
export function getRealHeightM(label) { return REAL_HEIGHTS_M[label] || 0.8; }
export function focalPxFromHfov(frameWidth, hfovDeg) {
  if (!frameWidth || !hfovDeg || hfovDeg <= 0 || hfovDeg >= 180) return null;
  return (frameWidth / 2) / Math.tan((hfovDeg * Math.PI / 180) / 2);
}
export function estimateSizeDistance(realHeightM, pixelHeight, focalPx) {
  if (!realHeightM || !pixelHeight || pixelHeight <= 0 || !focalPx || focalPx <= 0) return null;
  const d = (realHeightM * focalPx) / pixelHeight;
  return d >= 0.4 && d <= 8.0 ? d : null;
}
export function estimateGroundDistance(bottomYNorm, frameHeight, cameraHeightM, pitchDeg, focalPx) {
  if (bottomYNorm === undefined || bottomYNorm === null) return null;
  if (!frameHeight || !cameraHeightM || cameraHeightM <= 0 || !focalPx || focalPx <= 0) return null;
  const yPx = bottomYNorm * frameHeight;
  const cy = frameHeight / 2;
  const alphaDeg = Math.atan((yPx - cy) / focalPx) * 180 / Math.PI;
  const phiDeg = (pitchDeg || 0) + alphaDeg;
  if (phiDeg <= 2) return null;
  const d = cameraHeightM / Math.tan(phiDeg * Math.PI / 180);
  return d >= 0.4 && d <= 8.0 ? d : null;
}
export function distanceToZone(d) {
  if (d === null || d === undefined) return 'unknown';
  if (d <= 1.1) return 'near';
  if (d <= 2.6) return 'medium';
  return 'far';
}
export function fuseDistances(sizeD, groundD) {
  if (sizeD !== null && sizeD !== undefined && groundD !== null && groundD !== undefined) {
    if (Math.abs(sizeD - groundD) > 0.5) {
      const avg = (sizeD + groundD) / 2;
      return { distanceM: avg, method: 'zone', zone: distanceToZone(avg), disagreement: true, sizeD, groundD };
    }
    const fused = groundD * 0.6 + sizeD * 0.4;
    return { distanceM: fused, method: 'fused', zone: distanceToZone(fused), disagreement: false, sizeD, groundD };
  }
  const d = groundD !== null && groundD !== undefined ? groundD : sizeD;
  if (d === null || d === undefined) return { distanceM: null, method: 'none', zone: 'unknown', disagreement: false, sizeD, groundD };
  return { distanceM: d, method: groundD !== null && groundD !== undefined ? 'ground' : 'size', zone: distanceToZone(d), disagreement: false, sizeD, groundD };
}
export function medianOf(values) {
  if (!values || values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export function createDistanceSmoother(windowSize) {
  const size = windowSize || 11;
  const buffers = new Map();
  return {
    push(key, value) {
      if (value === null || value === undefined || !isFinite(value)) return null;
      const b = buffers.get(key) || [];
      b.push(value);
      if (b.length > size) b.shift();
      buffers.set(key, b);
      return medianOf(b);
    },
    reset(key) { if (key) buffers.delete(key); else buffers.clear(); }
  };
}
export function calibrateFocalPx(sample) {
  if (!sample || !sample.distanceM || !sample.realHeightM || !sample.pixelHeight) return null;
  return sample.distanceM * sample.pixelHeight / sample.realHeightM;
}
export function estimateForDetection(det, frameHeight, calib) {
  const c = calib || {};
  const focalPx = c.focalPx || 520;
  const box = det.box || {};
  const pixelHeight = Math.max(12, (box.h || 0) * frameHeight);
  const sizeD = estimateSizeDistance(getRealHeightM(det.label), pixelHeight, focalPx);
  const bottomY = box.y !== undefined && box.h !== undefined ? box.y + box.h : undefined;
  const groundD = estimateGroundDistance(bottomY, frameHeight, c.cameraHeightM, c.pitchDeg || 0, focalPx);
  return fuseDistances(sizeD, groundD);
}

