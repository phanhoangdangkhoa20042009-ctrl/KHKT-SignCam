/**
 * Resampler Module: Chuẩn hóa chiều thời gian (Speed Invariance)
 * Đưa chuỗi chuyển động có độ dài bất kỳ (dù làm nhanh 10 frames hay chậm 70 frames)
 * về đúng 35 timesteps chuẩn hóa theo nghiên cứu Đại học Bách Khoa.
 */

import { TIME_STEPS } from '../config/constants.js';

export function resampleSequence(featureFrames, timestamps, targetLength = TIME_STEPS) {
  if (!featureFrames || featureFrames.length === 0) {
    throw new Error('resampleSequence: Chuỗi frame rỗng');
  }

  const dim = featureFrames[0].length;

  if (featureFrames.length === 1) {
    return Array.from({ length: targetLength }, () => [...featureFrames[0]]);
  }

  let times = timestamps;
  if (!times || times.length !== featureFrames.length || times[times.length - 1] <= times[0]) {
    times = featureFrames.map((_, i) => i);
  }

  const t0 = times[0];
  const t1 = times[times.length - 1];
  const duration = t1 - t0;

  const result = [];
  let searchIdx = 0;

  for (let k = 0; k < targetLength; k++) {
    const t = t0 + (duration * k) / (targetLength - 1);

    while (searchIdx < times.length - 2 && times[searchIdx + 1] < t) {
      searchIdx++;
    }

    const start = times[searchIdx];
    const end = times[searchIdx + 1];
    const dt = end - start || 1e-5;
    const ratio = Math.max(0, Math.min(1, (t - start) / dt));

    const f0 = featureFrames[searchIdx];
    const f1 = featureFrames[searchIdx + 1];

    const interpolated = new Array(dim);
    for (let d = 0; d < dim; d++) {
      interpolated[d] = f0[d] + (f1[d] - f0[d]) * ratio;
    }

    result.push(interpolated);
  }

  return result;
}
