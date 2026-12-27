/**
 * Chức năng duy nhất: Bộ điều phối trung tâm (`BlindMobilityAssistant`) quản lý trạng thái, cấu hình môi trường/Focus Mode, vòng đời Radar/Camera và ủy quyền xử lý thị giác, phát giọng nói, kết xuất HUD 2D/DOM cho các mô-đun con dưới `src/blind/`.
 * Đầu vào: Bộ phát giọng nói (`speaker` hoặc `BlindSpeechQueue`), đối tượng phần cứng `deviceHub`, khung hình video/canvas, danh sách detections và các lệnh điều khiển (môi trường, tìm đồ, tiền tệ, qua đường, biển báo, SOS).
 * Đầu ra: API công khai `MobilityMode` và `BlindMobilityAssistant` tương thích ngược 100%, trạng thái dẫn đường thời gian thực và kết quả phân tích/cảnh báo an toàn.
 * Phụ thuộc: `./hapticFeedback.js`, `./vision/InfraredVisionProcessor.js`, `./detector/InfraredObjectDetector.js`, `./avoidance/ObstacleAvoidanceSystem.js`, `./voiceObjectFinder.js`, `./spatialSonarRadar.js`, `./opticalExpansion.js`, `./currencyDetector.js`, `./binauralHrtfSonar.js`, `./crosswalkNavigator.js`, `./lightweightSignageReader.js`, `./environmentProfiles.js`, `./speechQueue.js`, `./ux/index.js`, `./pipeline/*`, `./voice/*`, `./hud/*`.
 */

import { HapticFeedback } from './hapticFeedback.js';
import { InfraredVisionProcessor } from './vision/InfraredVisionProcessor.js';
import { InfraredObjectDetector } from './detector/InfraredObjectDetector.js';
import { ObstacleAvoidanceSystem } from './avoidance/ObstacleAvoidanceSystem.js';
import { VoiceObjectFinder } from './voiceObjectFinder.js';
import { SpatialSonarRadar } from './spatialSonarRadar.js';
import { OpticalExpansionTracker } from './opticalExpansion.js';
import { VietnameseCurrencyDetector } from './currencyDetector.js';
import { BinauralHrtfSonar } from './binauralHrtfSonar.js';
import { CrosswalkNavigator } from './crosswalkNavigator.js';
import { LightweightSignageReader } from './lightweightSignageReader.js';
import { EnvironmentDetectorScheduler, FOCUS_MODES, createAnnouncementState } from './environmentProfiles.js';
import { BlindSpeechQueue, SpeechPriority } from './speechQueue.js';
import { AdaptiveFrameGuard, OrientationCompanion } from './ux/index.js';
import {
  buildEnvironmentScheduleSnapshot,
  buildFocusStateSnapshot,
  createSimulatedDetections,
  enrichDetectionsWithDistance,
  normalizeSafetyStatusForCompanion,
  resetSimulatedMotionState,
  sampleFrameBrightness
} from './pipeline/frameSamplingHelpers.js';
import {
  applyAdaptiveFrameGuard,
  processDetectionsFramePipeline,
  processLiveVisionStep,
  startRadarLoop,
  stopRadarLoop
} from './pipeline/visionFusionPipeline.js';
import {
  announceSingleObstacle,
  announceSpaceSummaryService,
  announceThreeZoneScanService,
  createSubmoduleSpeaker,
  identifyCurrencyService,
  navigateCrosswalkService,
  readEnvironmentSummaryService,
  readSignageService,
  speakBlindAnnouncement,
  triggerEmergencySosService
} from './voice/blindAnnouncementService.js';
import { applyBlindViewMode, updateBlindDomWarning, updateBlindFinderDom } from './hud/blindDomAdapter.js';
import { renderBlindRadarHud } from './hud/radarHudRenderer.js';
import { renderBlindTrackingHud } from './hud/trackingHudRenderer.js';

export const MobilityMode = {
  DAY_VISION: 'DAY',      // Ban ngày: Phân tích RGB, mặt đường và người đi bộ
  NIGHT_VISION: 'NIGHT'   // Ban đêm: Kích hoạt đèn hồng ngoại 850nm & CLAHE Contrast Boost
};

export class BlindMobilityAssistant {
  constructor(speaker, deviceHub) {
    // Hợp nhất toàn bộ lời gọi đọc về 1 Single Speech Queue duy nhất, chống đọc đè & spam
    this._rawSpeaker = speaker;
    this.speechQueue = speaker instanceof BlindSpeechQueue ? speaker : new BlindSpeechQueue(speaker);
    this.speaker = this.speechQueue;
    this.deviceHub = deviceHub;
    this.currentMode = MobilityMode.DAY_VISION;
    this.isActive = false;
    this.environmentProfile = 'street';
    this.announcementState = createAnnouncementState();
    this.detectorScheduler = new EnvironmentDetectorScheduler({ profileId: this.environmentProfile });
    this.adaptiveFrameGuard = new AdaptiveFrameGuard();
    this.orientationCompanion = new OrientationCompanion();
    this.isPowerSaving = false;
    this.recommendedIntervalMs = this.detectorScheduler.getEffectiveVisionIntervalMs();
    this._lastAdaptiveFrameEval = null;
    this._brightnessCanvas = null;
    this._brightnessCtx = null;
    this.lastMotionAnalysis = null;
    this.lastFilteredState = null;
    this._onFocusOrEnvChange = null;

    // Các thành phần xử lý AI (dùng chung 1 speechQueue duy nhất)
    this.visionProcessor = new InfraredVisionProcessor();
    this.objectDetector = new InfraredObjectDetector();
    this.objectDetector.configureFilter(this.detectorScheduler.getDetectorFilterConfig());
    this.avoidanceSystem = new ObstacleAvoidanceSystem({
      speaker: this.speechQueue,
      audioSpeechEnabled: false,
      hapticEnabled: false
    });
    this.objectFinder = new VoiceObjectFinder(this.speechQueue);
    this.sonarRadar = new SpatialSonarRadar();
    this.binauralSonar = new BinauralHrtfSonar();
    this.opticalExpansion = new OpticalExpansionTracker();
    this.currencyDetector = new VietnameseCurrencyDetector();
    this.crosswalkNavigator = new CrosswalkNavigator({
      speaker: this._createSubmoduleSpeaker('mobility:crosswalk', SpeechPriority.OBSTACLE_WARNING),
      hapticFeedback: HapticFeedback
    });
    this.signageReader = new LightweightSignageReader({
      speaker: this._createSubmoduleSpeaker('mobility:signage', SpeechPriority.SCENE_INFO)
    });

    // Lazy-init: không tải EfficientDet Lite0 ở constructor, chỉ khởi tạo khi vào mode Blind (startRadar)
    this._objectDetectorInitStarted = false;

    // Trạng thái chướng ngại vật: khởi tạo RỖNG / UNKNOWN, không hardcode khoảng cách mô phỏng
    this.radarObstacles = [];
    this.nearestDistance = null;
    this.safetyStatus = 'UNKNOWN';
    this.isSimulated = true;
    this.lastSpokenTime = 0;
    this._lastSpokenByLabel = {};
    this.sweepAngle = 0;
    this.radarTimer = null;
    this.isIrLampOn = false;
    this.videoElement = null;
    this.trackingCanvas = null;
    this.trackingVideoElement = null;
    this.viewMode = 'camera';
    this.latestDetections = [];
    this.simulatedDetections = createSimulatedDetections();
    this.lastDetectionTime = 0;
  }

  _createSubmoduleSpeaker(categoryKey, defaultPriority) {
    return createSubmoduleSpeaker(this, categoryKey, defaultPriority);
  }

  setStatusChangeListener(listener) {
    this._onFocusOrEnvChange = typeof listener === 'function' ? listener : null;
  }

  _notifyStatusChange() {
    if (typeof this._onFocusOrEnvChange === 'function') {
      try {
        this._onFocusOrEnvChange(this.getFocusState());
      } catch {}
    }
  }

  setEnvironmentProfile(profileId) {
    const profile = this.detectorScheduler.setProfile(profileId);
    this.environmentProfile = profile.id;
    if (this.objectDetector && typeof this.objectDetector.configureFilter === 'function') {
      this.objectDetector.configureFilter(this.detectorScheduler.getDetectorFilterConfig());
    }
    this.announcementState = createAnnouncementState();
    this.detectorScheduler.resetThrottle();
    if (!this.detectorScheduler.isDetectorEnabled('sonar')) {
      this.sonarRadar.updateTarget(null);
      this.binauralSonar.updateTarget(null);
    }
    this._notifyStatusChange();
    return profile;
  }

  setFocusMode(mode, targetQuery = '', opts = {}) {
    const geminiLiveActive = Boolean(opts && opts.geminiLiveActive);
    const active = this.detectorScheduler.setFocusMode(mode, targetQuery, { ...opts, geminiLiveActive });
    if (this.objectDetector && typeof this.objectDetector.configureFilter === 'function') {
      this.objectDetector.configureFilter(this.detectorScheduler.getDetectorFilterConfig());
    }
    if (this.speechQueue && typeof this.speechQueue.setFocusMode === 'function') {
      this.speechQueue.setFocusMode(active.focusMode);
    }
    if (this.speechQueue && typeof this.speechQueue.setExternalVoiceActive === 'function') {
      this.speechQueue.setExternalVoiceActive(geminiLiveActive);
    }
    this.announcementState = createAnnouncementState();
    this.detectorScheduler.resetThrottle();
    if (!active.modules.sonar) {
      this.sonarRadar.updateTarget(null);
      this.binauralSonar.updateTarget(null);
    }
    this._notifyStatusChange();
    return this.getFocusState();
  }

  getActiveModules() {
    return this.detectorScheduler.getActiveModules();
  }

  getFocusState() {
    return buildFocusStateSnapshot(this);
  }

  getEnvironmentSchedule() {
    return buildEnvironmentScheduleSnapshot(this);
  }

  setMode(mode) {
    this.currentMode = mode;
    const isNight = mode === MobilityMode.NIGHT_VISION;
    this.isIrLampOn = isNight;
    if (this.deviceHub) {
      this.deviceHub.setIrBrightness(isNight ? 220 : 0);
    }
    this.speakAnnouncement(
      isNight
        ? 'Đã kích hoạt chế độ Dẫn đường Ban đêm. Đèn hồng ngoại NoIR 850nm đang chiếu sáng đường đi.'
        : 'Đã chuyển sang chế độ Dẫn đường Ban ngày.',
      { priority: SpeechPriority.SYSTEM_FEEDBACK, categoryKey: 'mobility:vision_mode' }
    );
  }

  toggleDayNight() {
    const next = this.currentMode === MobilityMode.DAY_VISION ? MobilityMode.NIGHT_VISION : MobilityMode.DAY_VISION;
    this.setMode(next);
    return next;
  }

  setVideoSource(video) { this.videoElement = video; }
  setTrackingCanvas(canvas) { this.trackingCanvas = canvas; }
  setTrackingVideo(video) { this.trackingVideoElement = video; }
  setViewMode(mode = 'camera') { this.viewMode = applyBlindViewMode(mode); }

  startRadar(radarCanvas, trackingCanvas) {
    startRadarLoop(this, radarCanvas, trackingCanvas);
  }

  stopRadar() {
    stopRadarLoop(this);
  }

  _normalizeSafetyStatusForCompanion(status) {
    return normalizeSafetyStatusForCompanion(status);
  }

  _applyAdaptiveFrameGuard(detections, now, baseIntervalMs, options = {}) {
    return applyAdaptiveFrameGuard(this, detections, now, baseIntervalMs, options, MobilityMode.DAY_VISION);
  }

  _sampleFrameBrightness(source) {
    return sampleFrameBrightness(source, this);
  }

  _enrichDetectionsWithDistance(detections, frameHeight = 480) {
    const calib = this.avoidanceSystem ? this.avoidanceSystem.distanceCalibration : { focalPx: 520 };
    return enrichDetectionsWithDistance(detections, frameHeight, calib);
  }

  processDetectionsFrame(detections, now = performance.now(), frameWidth = 640, frameHeight = 480, options = {}) {
    return processDetectionsFramePipeline(this, detections, now, frameWidth, frameHeight, options);
  }

  _processLiveVision(nowOverride) {
    return processLiveVisionStep(this, nowOverride, MobilityMode.NIGHT_VISION);
  }

  _updateSimulatedMotion() {
    resetSimulatedMotionState(this);
  }

  _announceObstacle(obs) {
    return announceSingleObstacle(this, obs);
  }

  _updateDOMWarning(msg, status) {
    updateBlindDomWarning(msg, status, { isSimulated: this.isSimulated, nearestDistance: this.nearestDistance });
  }

  startFinding(objectName) {
    if (!this.objectFinder) return null;
    const wasGeminiLiveActive = Boolean(this.detectorScheduler?.geminiLiveActive);
    if (wasGeminiLiveActive) {
      if (this.speechQueue && typeof this.speechQueue.setExternalVoiceActive === 'function') {
        this.speechQueue.setExternalVoiceActive(false);
      }
      this.setFocusMode(FOCUS_MODES.NORMAL, '', { geminiLiveActive: false });
    }
    const res = this.objectFinder.startSearch(objectName);
    if (!res || res.supported !== false) {
      this.setFocusMode(FOCUS_MODES.OBJECT_FINDING, objectName, { geminiLiveActive: false });
    } else if (wasGeminiLiveActive) {
      this.setFocusMode(FOCUS_MODES.NORMAL, '', { geminiLiveActive: false });
    }
    this._updateFinderDOM({
      found: false,
      targetName: objectName,
      guidance: (res && res.guidance) || `Đang tìm "${objectName}"... Lia camera xung quanh.`
    });
    return res;
  }

  restoreOfflineNavigation(targetObject = '') {
    if (this.speechQueue && typeof this.speechQueue.setExternalVoiceActive === 'function') {
      this.speechQueue.setExternalVoiceActive(false);
    }
    this.setFocusMode(FOCUS_MODES.NORMAL, '', { geminiLiveActive: false });

    const cleanTarget = typeof targetObject === 'string' ? targetObject.trim() : '';
    if (!cleanTarget) {
      return {
        restored: true,
        targetObject: '',
        findingStarted: false,
        findingResult: null
      };
    }

    const findingResult = this.startFinding(cleanTarget);
    const findingStarted = Boolean(!findingResult || findingResult.supported !== false);
    if (!findingStarted) {
      this.setFocusMode(FOCUS_MODES.NORMAL, '', { geminiLiveActive: false });
    }
    return {
      restored: true,
      targetObject: cleanTarget,
      findingStarted,
      findingResult
    };
  }

  stopFinding() {
    if (this.objectFinder) {
      this.objectFinder.stopSearch();
      this._updateFinderDOM(null);
    }
    if (!this.detectorScheduler.geminiLiveActive) {
      this.setFocusMode(FOCUS_MODES.NORMAL, '', { geminiLiveActive: false });
    }
  }

  _updateFinderDOM(res) { updateBlindFinderDom(res); }
  speakAnnouncement(text, optionsOrCritical = false) { return speakBlindAnnouncement(this, text, optionsOrCritical); }
  announceSpaceSummary(now) { return announceSpaceSummaryService(this, now); }
  announceThreeZoneScan() { return announceThreeZoneScanService(this); }
  readEnvironmentSummary() { return readEnvironmentSummaryService(this); }
  triggerEmergencySos() { return triggerEmergencySosService(this); }
  shouldRunAudioDescription(timestamp = Date.now()) { return this.detectorScheduler.shouldRunDetector('audioDescription', timestamp); }

  renderRadarHUD(canvas) {
    renderBlindRadarHud(canvas, {
      isNight: this.currentMode === MobilityMode.NIGHT_VISION,
      sweepAngle: this.sweepAngle,
      radarObstacles: this.radarObstacles,
      isSimulated: this.isSimulated
    });
  }

  renderTrackingHUD(canvas, detections) {
    renderBlindTrackingHud(canvas, detections, {
      isNight: this.currentMode === MobilityMode.NIGHT_VISION,
      videoSource: this.videoElement || this.trackingVideoElement,
      isSimulated: this.isSimulated,
      objectFinder: this.objectFinder
    });
  }

  identifyCurrency(dimensions, color, options = {}) {
    return identifyCurrencyService(this, dimensions, color, options);
  }

  navigateCrosswalk(imageData, timestamp = Date.now()) {
    return navigateCrosswalkService(this, imageData, timestamp);
  }

  readSignage(rawString, distanceM = 1.5, timestamp = Date.now()) {
    return readSignageService(this, rawString, distanceM, timestamp);
  }
}
