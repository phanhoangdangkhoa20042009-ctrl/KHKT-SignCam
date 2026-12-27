/**
 * Chức năng duy nhất: Thực thi luồng hợp nhất thị giác 8 bước (Tìm đồ vật, EgoMotionGuard, lọc môi trường/Focus Mode, đánh giá tránh va chạm, cảnh báo khẩn cấp, Sonar/Binaural, AdaptiveFrameGuard và OrientationCompanion) cùng nhịp lấy khung hình camera trực tiếp.
 * Đầu vào: Thực thể điều phối `assistant`, danh sách `detections`, mốc thời gian `now`, kích thước khung hình (`frameWidth`, `frameHeight`), `options` (gồm `avgBrightness`, `sceneDelta`) và cờ chế độ ngày/đêm.
 * Đầu ra: Đối tượng kết quả khung hình (`detections`, `filtered`, `evalResult`, `motionAnalysis`, `loomingAlerts`, `finderResult`, `activeModules`, `adaptiveFrame`, `clearPathReassurance`) và cập nhật trạng thái an toàn/radar.
 * Phụ thuộc: `../hapticFeedback.js`, `../environmentProfiles.js`, `../speechQueue.js`, `./frameSamplingHelpers.js`.
 */

import { HapticFeedback } from '../hapticFeedback.js';
import { getEnvironmentProfile } from '../environmentProfiles.js';
import { SpeechPriority } from '../speechQueue.js';
import { normalizeSafetyStatusForCompanion } from './frameSamplingHelpers.js';

export function applyAdaptiveFrameGuard(assistant, detections, now, baseIntervalMs, options = {}, dayModeValue = 'DAY') {
  if (!assistant.adaptiveFrameGuard) return null;
  const prevPowerSaving = assistant.isPowerSaving;
  const adaptiveFrame = assistant.adaptiveFrameGuard.evaluateFrame({
    detections,
    avgBrightness: options && options.avgBrightness !== undefined ? options.avgBrightness : null,
    now,
    baseIntervalMs,
    sceneDelta: options && options.sceneDelta !== undefined ? options.sceneDelta : null
  });
  assistant._lastAdaptiveFrameEval = adaptiveFrame;
  assistant.isPowerSaving = Boolean(adaptiveFrame.isPowerSaving);
  assistant.recommendedIntervalMs = adaptiveFrame.recommendedIntervalMs;

  if (prevPowerSaving !== assistant.isPowerSaving) {
    assistant._notifyStatusChange();
  }

  if (
    adaptiveFrame.suggestNightVision &&
    adaptiveFrame.nightVisionHint &&
    assistant.currentMode === dayModeValue
  ) {
    assistant.speechQueue.speak(adaptiveFrame.nightVisionHint, {
      priority: SpeechPriority.SYSTEM_FEEDBACK,
      categoryKey: 'env:low_light'
    });
  }

  return adaptiveFrame;
}

export function processDetectionsFramePipeline(
  assistant,
  detections,
  now = performance.now(),
  frameWidth = 640,
  frameHeight = 480,
  options = {}
) {
  const activeModules = assistant.detectorScheduler.getActiveModules();
  const profile = getEnvironmentProfile(assistant.environmentProfile);

  // 1. Xử lý chế độ Tìm Đồ Vật bằng giọng nói nếu đang kích hoạt và scheduler cho phép
  let finderResult = null;
  if (
    activeModules.modules.objectFinder &&
    assistant.objectFinder &&
    assistant.objectFinder.isSearching &&
    assistant.detectorScheduler.shouldRunDetector('objectFinder', now)
  ) {
    finderResult = assistant.objectFinder.processFrame(detections || []);
    if (finderResult) {
      assistant._updateFinderDOM(finderResult);
    }
  }

  if (!Array.isArray(detections) || detections.length === 0) {
    assistant.latestDetections = [];
    assistant.isSimulated = true;
    assistant.lastMotionAnalysis = null;
    assistant.lastFilteredState = null;
    assistant.sonarRadar.updateTarget(null);
    assistant.binauralSonar.updateTarget(null);
    assistant._updateSimulatedMotion();
    const adaptiveFrame = assistant._applyAdaptiveFrameGuard([], now, activeModules.visionIntervalMs, options);
    return {
      detections: [],
      filtered: null,
      evalResult: null,
      motionAnalysis: null,
      finderResult,
      activeModules,
      adaptiveFrame,
      clearPathReassurance: null
    };
  }

  assistant.isSimulated = false;
  const enrichedDetections = assistant._enrichDetectionsWithDistance(detections, frameHeight);

  // 2. Phân tích chuyển động người dùng vs vật thể lao tới thật bằng EgoMotionGuard
  let motionAnalysis = null;
  if (
    activeModules.modules.opticalExpansion &&
    assistant.detectorScheduler.shouldRunDetector('opticalExpansion', now)
  ) {
    motionAnalysis = assistant.opticalExpansion.updateFrame(enrichedDetections, now);
    assistant.lastMotionAnalysis = motionAnalysis;
  } else {
    assistant.lastMotionAnalysis = null;
  }

  // 3. Lọc detections theo môi trường & Focus Mode (chống spam người/vật nền khi tìm đồ)
  const filtered = assistant.detectorScheduler.filterDetectionsForState(
    enrichedDetections,
    assistant.announcementState,
    now
  );
  assistant.lastFilteredState = filtered;
  assistant.latestDetections = filtered.detections;

  // 4. Đánh giá chướng ngại vật trên danh sách đã lọc (không tự phát loa/rung chưa qua EgoMotionGuard)
  const evalResult = assistant.avoidanceSystem.evaluateObstacles(
    filtered.detections,
    frameWidth,
    frameHeight,
    now
  );

  if (evalResult && evalResult.blips.length > 0) {
    assistant.radarObstacles = evalResult.blips.map((b) => ({
      id: b.id,
      sector: b.sector,
      distanceMeters: b.distanceM,
      type: b.label,
      label: b.rawLabel,
      vietnameseName: b.label,
      riskLevel: b.riskLevel,
      icon: b.icon,
      severity: b.riskLevel === 'DANGER' ? 'high' : (b.riskLevel === 'WARNING' ? 'medium' : 'safe'),
      angle: b.angleDeg
    }));
  } else {
    assistant.radarObstacles = [];
  }

  // 5. Kiểm tra cảnh báo lao tới thật (CHỈ khi EgoMotionGuard xác nhận shouldAlertLooming === true)
  const maxLoomingDist = typeof profile.opticalExpansionMaxDistanceM === 'number'
    ? profile.opticalExpansionMaxDistanceM
    : null;
  const loomingAlerts = (motionAnalysis && Array.isArray(motionAnalysis.loomingAlerts))
    ? motionAnalysis.loomingAlerts.filter((alert) => (
        alert.shouldAlertLooming === true &&
        (maxLoomingDist === null || alert.distanceMeters === null || alert.distanceMeters <= maxLoomingDist)
      ))
    : [];

  if (loomingAlerts.length > 0) {
    const primaryLooming = loomingAlerts[0];
    const alertLabel = primaryLooming.label || 'obstacle';
    const matchedDet = enrichedDetections.find((d) =>
      (d.trackId !== undefined && d.trackId === primaryLooming.trackId) ||
      (d.id !== undefined && d.id === primaryLooming.trackId) ||
      d.label === alertLabel
    );
    const vnName = (matchedDet && matchedDet.vietnameseName) || alertLabel;
    const loomingMsg = `Nguy cấp! ${vnName} đang lao tới rất nhanh phía trước, dừng lại ngay!`;
    assistant.safetyStatus = 'DANGER';
    if (evalResult && evalResult.primaryThreat) {
      assistant.nearestDistance = evalResult.primaryThreat.distanceM;
    } else if (typeof primaryLooming.distanceMeters === 'number') {
      assistant.nearestDistance = primaryLooming.distanceMeters;
    }
    HapticFeedback.triggerCollisionDanger();
    assistant.speechQueue.speak(loomingMsg, {
      priority: SpeechPriority.EMERGENCY,
      categoryKey: `looming:${alertLabel}`,
      force: true
    });
    assistant._updateDOMWarning(loomingMsg, 'DANGER');
  } else {
    // Không có vật lao tới thật (người dùng tự đi bộ hoặc lia camera) -> tuyệt đối không phát cảnh báo "lao tới"
    if (evalResult && evalResult.primaryThreat) {
      const primary = evalResult.primaryThreat;
      assistant.nearestDistance = primary.distanceM;
      const suppressedFalseLooming = Boolean(
        primary.isImminentCollision && primary.distanceM > assistant.avoidanceSystem.criticalDistance
      );
      assistant.safetyStatus = suppressedFalseLooming
        ? (primary.distanceM <= assistant.avoidanceSystem.warningDistance ? 'CAUTION' : 'CLEAR')
        : evalResult.safetyStatus;

      const safeDisplayAction = suppressedFalseLooming
        ? `Chú ý: ${primary.label} cách ${primary.distanceM}m.`
        : evalResult.recommendedAction;

      assistant._updateDOMWarning(safeDisplayAction, assistant.safetyStatus);
    } else {
      assistant.nearestDistance = null;
      assistant.safetyStatus = 'CLEAR';
    }

    // Phát các cảnh báo đã qua EnvironmentDetectorScheduler + BlindVoiceGovernor
    const emergencyDist = activeModules.emergencyDistanceM ?? 0.85;
    const nowSpeak = Date.now();
    const debounceMs = 3000; // chống spam: cùng loại chướng ngại vật chỉ báo 1 lần / 3s
    for (const item of filtered.spoken || []) {
      const speakKey = `${item.label}:${item.sector || 'CENTER'}`;
      const lastSpoken = assistant._lastSpokenByLabel[speakKey] || 0;
      if (nowSpeak - lastSpoken < debounceMs) continue;
      assistant._lastSpokenByLabel[speakKey] = nowSpeak;

      const isEmergency = Boolean(item.isEmergency || item.distanceMeters <= emergencyDist);
      if (isEmergency) {
        assistant.safetyStatus = 'DANGER';
        HapticFeedback.triggerCollisionDanger();
        assistant.speechQueue.speak(item.text, {
          priority: SpeechPriority.EMERGENCY,
          categoryKey: `emergency:${item.label}`,
          force: true
        });
        assistant._updateDOMWarning(item.text, 'DANGER');
        continue;
      }

      // Nếu VoiceObjectFinder đang chạy thì nó tự hướng dẫn mục tiêu, tránh đọc trùng
      if (item.isTargetMatch && assistant.objectFinder && assistant.objectFinder.isSearching) {
        continue;
      }

      const priority = item.isTargetMatch
        ? SpeechPriority.FIND_OBJECT
        : (item.riskLevel === 'DANGER' || item.distanceMeters <= 1.5
          ? SpeechPriority.OBSTACLE_WARNING
          : SpeechPriority.SCENE_INFO);
      const categoryPrefix = item.isTargetMatch ? 'target' : 'obstacle';
      assistant.speechQueue.speak(item.text, {
        priority,
        categoryKey: `${categoryPrefix}:${item.label}:${item.sector || 'CENTER'}`
      });
    }
  }

  // 6. Điều phối Sonar & Binaural theo cấu hình module đang bật
  if (
    activeModules.modules.sonar &&
    evalResult &&
    evalResult.primaryThreat &&
    assistant.detectorScheduler.shouldRunDetector('sonar', now)
  ) {
    assistant.sonarRadar.updateTarget(evalResult.primaryThreat);
    assistant.binauralSonar.updateTarget(evalResult.primaryThreat);
  } else if (!activeModules.modules.sonar || !evalResult || !evalResult.primaryThreat) {
    assistant.sonarRadar.updateTarget(null);
    assistant.binauralSonar.updateTarget(null);
  }

  // 7. AdaptiveFrameGuard (Stillness throttling + Low-light hint)
  const adaptiveFrame = assistant._applyAdaptiveFrameGuard(
    enrichedDetections,
    now,
    activeModules.visionIntervalMs,
    options
  );

  // 8. OrientationCompanion (Clear-path reassurance khi chuyển từ DANGER/WARNING -> SAFE ổn định)
  let clearPathReassurance = null;
  if (assistant.orientationCompanion) {
    clearPathReassurance = assistant.orientationCompanion.evaluateClearPathReassurance({
      safetyStatus: normalizeSafetyStatusForCompanion(assistant.safetyStatus),
      now
    });
    if (clearPathReassurance.shouldAnnounce && clearPathReassurance.text) {
      assistant.orientationCompanion.triggerStandardHaptic('CLEAR_PATH');
      assistant.speechQueue.speak(clearPathReassurance.text, {
        priority: SpeechPriority.SYSTEM_FEEDBACK,
        categoryKey: 'env:clear_path'
      });
    }
  }

  return {
    detections: filtered.detections,
    filtered,
    evalResult,
    motionAnalysis,
    loomingAlerts,
    finderResult,
    activeModules,
    adaptiveFrame,
    clearPathReassurance
  };
}

export function processLiveVisionStep(assistant, nowOverride, nightModeValue = 'NIGHT') {
  const now = typeof nowOverride === 'number' ? nowOverride : performance.now();
  if (
    assistant.isPowerSaving &&
    assistant.lastDetectionTime > 0 &&
    assistant.recommendedIntervalMs > 0 &&
    (now - assistant.lastDetectionTime) < assistant.recommendedIntervalMs
  ) {
    return;
  }
  if (!assistant.detectorScheduler.shouldRunDetector('objectDetector', now)) return;
  assistant.lastDetectionTime = now;

  if (assistant.videoElement && assistant.videoElement.readyState >= 2) {
    let inputSource = assistant.videoElement;

    if (assistant.currentMode === nightModeValue) {
      assistant.visionProcessor.processFrame(assistant.videoElement, 320, 240);
      inputSource = assistant.visionProcessor.getProcessedCanvas();
    }

    if (assistant.objectDetector.isReady) {
      const avgBrightness = assistant._sampleFrameBrightness(inputSource);
      const detections = assistant.objectDetector.detectObjects(inputSource, now);
      assistant.processDetectionsFrame(
        detections,
        now,
        assistant.videoElement.videoWidth || 640,
        assistant.videoElement.videoHeight || 480,
        { avgBrightness }
      );
      return;
    }
  } else {
    assistant.latestDetections = [];
    assistant.isSimulated = true;
  }

  assistant._updateSimulatedMotion();
}

export function startRadarLoop(assistant, radarCanvas, trackingCanvas) {
  assistant.isActive = true;
  if (
    assistant.objectDetector &&
    !assistant.objectDetector.isReady &&
    !assistant.objectDetector.isLoading &&
    !assistant._objectDetectorInitStarted
  ) {
    assistant._objectDetectorInitStarted = true;
    assistant.objectDetector.init().catch((err) => {
      console.warn('[BlindMobilityAssistant] Chạy detector chế độ dự phòng:', err.message);
      assistant._objectDetectorInitStarted = false;
    });
  }
  assistant.sonarRadar.start();
  if (trackingCanvas) assistant.trackingCanvas = trackingCanvas;
  if (assistant.radarTimer) cancelAnimationFrame(assistant.radarTimer);

  const renderLoop = () => {
    if (!assistant.isActive) return;
    assistant.sweepAngle = (assistant.sweepAngle + 0.04) % (Math.PI * 2);
    assistant._processLiveVision();
    if (radarCanvas && (assistant.viewMode === 'radar' || assistant.viewMode === 'split')) {
      assistant.renderRadarHUD(radarCanvas);
    }
    if (assistant.trackingCanvas && (assistant.viewMode === 'camera' || assistant.viewMode === 'split')) {
      assistant.renderTrackingHUD(assistant.trackingCanvas, assistant.latestDetections);
    }
    assistant.radarTimer = requestAnimationFrame(renderLoop);
  };

  assistant.radarTimer = requestAnimationFrame(renderLoop);
}

export function stopRadarLoop(assistant) {
  assistant.isActive = false;
  assistant.sonarRadar.stop();
  assistant.sonarRadar.updateTarget(null);
  if (assistant.adaptiveFrameGuard) {
    assistant.adaptiveFrameGuard.reset();
  }
  assistant.isPowerSaving = false;
  assistant.recommendedIntervalMs = assistant.detectorScheduler.getEffectiveVisionIntervalMs();
  if (assistant.radarTimer) {
    cancelAnimationFrame(assistant.radarTimer);
    assistant.radarTimer = null;
  }
}
