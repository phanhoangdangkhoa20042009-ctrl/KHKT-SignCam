/**
 * Learn-to-Translation Bridge:
 * Tự động đồng bộ mẫu cử chỉ thật khi người dùng hoàn thành bài học ở chế độ Học Ký Hiệu (LEARN)
 * sang kho mẫu DTW của Dịch Thủ Ngữ (POV_SPEAK) và Quan Sát (OBSERVER), giúp mọi ký hiệu vừa
 * học xong đều được nhận diện và ghép câu ngay khi chuyển sang chế độ Dịch.
 */

import { resampleSequence } from '../recognition/resampler.js';
import { extractPovFrameVector } from '../recognition/features/povFeatures.js';
import { extractObserverFrameVector } from '../recognition/features/observerFeatures.js';

const MAX_CAPTURE_FRAMES = 45;
const MIN_CAPTURE_FRAMES = 6;
const TARGET_SEQ_LEN = 35;

/**
 * Chuẩn hóa nhãn token từ lesson để khớp với Vocabulary / SentenceBuilder.
 */
export function resolveLessonToken(lesson) {
  if (!lesson || typeof lesson !== 'object') return null;
  const raw = lesson.signKey || lesson.poseKey || lesson.id || '';
  const cleaned = String(raw).trim().replace(/^lesson_/, '');
  return cleaned || null;
}

/**
 * Ghi nhận khung hình bàn tay sạch trong lúc đang luyện tập ở tab Học Ký Hiệu.
 */
export function pushTutorHandFrame(app, frame = {}) {
  if (!app) return;
  const { leftHand, rightHand, poseLandmarks = null, timestampMs = 0, qualityBlocked = false } = frame;
  if (qualityBlocked || (!leftHand && !rightHand)) return;

  if (!Array.isArray(app._learnCaptureFrames)) {
    app._learnCaptureFrames = [];
  }
  const buf = app._learnCaptureFrames;
  const last = buf[buf.length - 1];
  if (last && timestampMs > 0 && last.timestampMs > 0 && (timestampMs - last.timestampMs) > 2000) {
    buf.length = 0;
  }

  buf.push({
    leftHand: leftHand || null,
    rightHand: rightHand || null,
    poseLandmarks: poseLandmarks || null,
    timestampMs
  });
  if (buf.length > MAX_CAPTURE_FRAMES) {
    buf.shift();
  }
}

/**
 * Xóa bộ đệm ghi hình khi đổi bài học mới.
 */
export function resetTutorHandCapture(app) {
  if (!app) return;
  app._learnCaptureFrames = [];
}

/**
 * Khi học viên đạt bài học (onSuccess), tự động trích xuất chuỗi 35x162 cho cả POV và Observer
 * rồi nạp vào DatasetStore (kèm 6 biến thể tăng cường tốc độ/tỷ lệ) và làm mới bộ phân loại.
 */
export function enrollLearnedSignToTranslation(app, lesson) {
  if (!app || !lesson) return { enrolled: false, reason: 'missing_app_or_lesson' };
  const token = resolveLessonToken(lesson);
  if (!token) return { enrolled: false, reason: 'missing_token' };

  const frames = Array.isArray(app._learnCaptureFrames) ? app._learnCaptureFrames : [];
  if (frames.length < MIN_CAPTURE_FRAMES) {
    return { enrolled: false, reason: 'insufficient_frames', count: frames.length };
  }

  if (!app._learnedEnrolledLessons) {
    app._learnedEnrolledLessons = new Set();
  }
  const sessionKey = `${lesson.id || token}`;
  if (app._learnedEnrolledLessons.has(sessionKey)) {
    return { enrolled: false, reason: 'already_enrolled', token };
  }

  const isLeftHanded = Boolean(app.isLeftHanded);
  const titleVi = lesson.title || token;
  const timestamps = frames.map((f, idx) => (f.timestampMs > 0 ? f.timestampMs : idx * 33.333));

  let enrolledPov = false;
  let enrolledObs = false;

  if (app.povDatasetStore && typeof app.povDatasetStore.addSampleWithAugmentation === 'function') {
    const povVectors = frames.map((f) => extractPovFrameVector(f.leftHand, f.rightHand, { isLeftHanded }));
    const povSeq = resampleSequence(povVectors, timestamps, TARGET_SEQ_LEN);
    if (povSeq && povSeq.length === TARGET_SEQ_LEN) {
      app.povDatasetStore.addSampleWithAugmentation(token, titleVi, povSeq, { spokenVi: titleVi });
      app.povPipeline?.refresh?.();
      enrolledPov = true;
    }
  }

  if (app.obsDatasetStore && typeof app.obsDatasetStore.addSampleWithAugmentation === 'function') {
    const obsVectors = frames.map((f) => extractObserverFrameVector(f.poseLandmarks, f.leftHand, f.rightHand, { isLeftHanded }));
    const obsSeq = resampleSequence(obsVectors, timestamps, TARGET_SEQ_LEN);
    if (obsSeq && obsSeq.length === TARGET_SEQ_LEN) {
      app.obsDatasetStore.addSampleWithAugmentation(token, titleVi, obsSeq, { spokenVi: titleVi });
      app.observerPipeline?.refresh?.();
      enrolledObs = true;
    }
  }

  if (enrolledPov || enrolledObs) {
    app._learnedEnrolledLessons.add(sessionKey);
    return { enrolled: true, token, titleVi, enrolledPov, enrolledObs };
  }
  return { enrolled: false, reason: 'no_dataset_store' };
}
