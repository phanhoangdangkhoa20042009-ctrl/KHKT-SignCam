/**
 * Blind Mobility Assistant (Hệ Thống Dẫn Đường & Định Vị Không Gian Cho Người Khiếm Thị)
 * Hỗ trợ di chuyển cả BAN NGÀY (RGB) và BAN ĐÊM (Hồng Ngoại NoIR 850nm + CLAHE)
 * Tích hợp Radar quét 180° thời gian thực, bộ nhận diện vật thể hồng ngoại (Người, Xe cộ, Động vật, Vật cản),
 * ước lượng khoảng cách Pinhole, hệ thống tránh né va chạm chủ động, phát cảnh báo âm thanh không gian (Spatial TTS) và rung Haptic.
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
import { filterAnnouncements, createAnnouncementState, getEnvironmentProfile, getInferenceSchedule, summarizeForSpacePress } from './environmentProfiles.js';

export const MobilityMode = {
  DAY_VISION: 'DAY',      // Ban ngày: Phân tích RGB, mặt đường và người đi bộ
  NIGHT_VISION: 'NIGHT'   // Ban đêm: Kích hoạt đèn hồng ngoại 850nm & CLAHE Contrast Boost
};

export class BlindMobilityAssistant {
  constructor(speaker, deviceHub) {
    this.speaker = speaker;
    this.deviceHub = deviceHub;
    this.currentMode = MobilityMode.DAY_VISION;
    this.isActive = false;
    this.environmentProfile = 'street';
    this.announcementState = createAnnouncementState();

    // Các thành phần xử lý AI
    this.visionProcessor = new InfraredVisionProcessor();
    this.objectDetector = new InfraredObjectDetector();
    this.avoidanceSystem = new ObstacleAvoidanceSystem({ speaker: this.speaker });
    this.objectFinder = new VoiceObjectFinder(speaker);
    this.sonarRadar = new SpatialSonarRadar();
    this.binauralSonar = new BinauralHrtfSonar();
    this.opticalExpansion = new OpticalExpansionTracker();
    this.currencyDetector = new VietnameseCurrencyDetector();
    this.crosswalkNavigator = new CrosswalkNavigator({ speaker: this.speaker, hapticFeedback: HapticFeedback });
    this.signageReader = new LightweightSignageReader({ speaker: this.speaker });

    // Phase 3 lazy-init: khong tai EfficientDet Lite0 o constructor. Chi init khi vao mode Blind (startRadar).
    this._objectDetectorInitStarted = false;

    // Trang thai chuong ngai vat: khoi tao RONG / UNKNOWN, khong hardcode khoang cach mo phong.
    this.radarObstacles = [];

    this.nearestDistance = null;
    this.safetyStatus = 'UNKNOWN'; // SAFE, WARNING, DANGER, UNKNOWN (chua co du lieu that)
    this.isSimulated = true; // Phase 1: radar ban dau la mo phong, khong dung de canh bao an toan
    this.lastSpokenTime = 0;
    this.sweepAngle = 0;
    this.radarTimer = null;
    this.isIrLampOn = false;
    this.videoElement = null;
    this.trackingCanvas = null;
    this.trackingVideoElement = null;
    this.viewMode = 'camera'; // 'camera', 'radar', 'split'
    this.latestDetections = [];
    this.simulatedDetections = [
      { label: 'bottle', vietnameseName: 'Chai nước', icon: '🍾', categoryType: 'item', score: 96, box: { x: 0.62, y: 0.52, w: 0.14, h: 0.32, centerX: 0.69, centerY: 0.68 } },
      { label: 'cup', vietnameseName: 'Cốc nước / Ly', icon: '🥛', categoryType: 'item', score: 94, box: { x: 0.52, y: 0.58, w: 0.12, h: 0.22, centerX: 0.58, centerY: 0.69 } },
      { label: 'phone', vietnameseName: 'Điện thoại di động', icon: '📱', categoryType: 'item', score: 95, box: { x: 0.44, y: 0.65, w: 0.10, h: 0.18, centerX: 0.49, centerY: 0.74 } },
      { label: 'chair', vietnameseName: 'Ghế ngồi', icon: '🪑', categoryType: 'obstacle', score: 90, box: { x: 0.14, y: 0.40, w: 0.24, h: 0.44, centerX: 0.26, centerY: 0.62 } },
      { label: 'table', vietnameseName: 'Bàn làm việc', icon: '🪵', categoryType: 'obstacle', score: 91, box: { x: 0.30, y: 0.54, w: 0.48, h: 0.36, centerX: 0.54, centerY: 0.72 } },
      { label: 'person', vietnameseName: 'Người đi bộ', icon: '🚶', categoryType: 'human', score: 93, box: { x: 0.38, y: 0.18, w: 0.18, h: 0.62, centerX: 0.47, centerY: 0.49 } },
      { label: 'keys', vietnameseName: 'Chùm chìa khóa', icon: '🔑', categoryType: 'item', score: 89, box: { x: 0.68, y: 0.70, w: 0.09, h: 0.12, centerX: 0.725, centerY: 0.76 } },
      { label: 'wallet', vietnameseName: 'Ví tiền / Bóp', icon: '👛', categoryType: 'item', score: 92, box: { x: 0.32, y: 0.66, w: 0.11, h: 0.15, centerX: 0.375, centerY: 0.735 } },
      { label: 'backpack', vietnameseName: 'Balo / Cặp sách', icon: '🎒', categoryType: 'item', score: 94, box: { x: 0.72, y: 0.45, w: 0.20, h: 0.35, centerX: 0.82, centerY: 0.625 } },
      { label: 'cane', vietnameseName: 'Gậy dẫn đường', icon: '🦯', categoryType: 'item', score: 91, box: { x: 0.22, y: 0.50, w: 0.08, h: 0.45, centerX: 0.26, centerY: 0.725 } },
      { label: 'glasses', vietnameseName: 'Kính mắt / Kiếng', icon: '👓', categoryType: 'item', score: 90, box: { x: 0.48, y: 0.60, w: 0.12, h: 0.08, centerX: 0.54, centerY: 0.64 } },
      { label: 'laptop', vietnameseName: 'Máy tính xách tay', icon: '💻', categoryType: 'item', score: 95, box: { x: 0.36, y: 0.48, w: 0.28, h: 0.24, centerX: 0.50, centerY: 0.60 } },
      { label: 'spoon', vietnameseName: 'Thìa ăn / Muỗng', icon: '🥄', categoryType: 'item', score: 88, box: { x: 0.58, y: 0.68, w: 0.06, h: 0.16, centerX: 0.61, centerY: 0.76 } },
      { label: 'bowl', vietnameseName: 'Bát ăn / Chén', icon: '🥣', categoryType: 'item', score: 92, box: { x: 0.42, y: 0.58, w: 0.14, h: 0.16, centerX: 0.49, centerY: 0.66 } },
      { label: 'plate', vietnameseName: 'Đĩa ăn / Dĩa', icon: '🍽️', categoryType: 'item', score: 90, box: { x: 0.56, y: 0.62, w: 0.18, h: 0.14, centerX: 0.65, centerY: 0.69 } },
      { label: 'door', vietnameseName: 'Cửa ra vào', icon: '🚪', categoryType: 'feature', score: 96, box: { x: 0.78, y: 0.15, w: 0.20, h: 0.75, centerX: 0.88, centerY: 0.525 } },
      { label: 'stairs', vietnameseName: 'Bậc cầu thang', icon: '🪜', categoryType: 'obstacle', score: 89, box: { x: 0.20, y: 0.65, w: 0.60, h: 0.30, centerX: 0.50, centerY: 0.80 } },
      { label: 'watch', vietnameseName: 'Đồng hồ đeo tay', icon: '⌚', categoryType: 'item', score: 91, box: { x: 0.46, y: 0.72, w: 0.08, h: 0.12, centerX: 0.50, centerY: 0.78 } },
      { label: 'remote', vietnameseName: 'Điều khiển Remote', icon: '📺', categoryType: 'item', score: 93, box: { x: 0.64, y: 0.62, w: 0.08, h: 0.18, centerX: 0.68, centerY: 0.71 } },
      { label: 'medicine', vietnameseName: 'Hộp thuốc uống', icon: '💊', categoryType: 'item', score: 92, box: { x: 0.38, y: 0.68, w: 0.10, h: 0.12, centerX: 0.43, centerY: 0.74 } }
    ];
    this.lastDetectionTime = 0;
  }

  setEnvironmentProfile(profileId) {
    const profile = getEnvironmentProfile(profileId);
    this.environmentProfile = profile.id;
    this.announcementState = createAnnouncementState();
    return profile;
  }

  getEnvironmentSchedule() {
    return getInferenceSchedule(this.environmentProfile);
  }

  setMode(mode) {
    this.currentMode = mode;
    if (mode === MobilityMode.NIGHT_VISION) {
      this.isIrLampOn = true;
      if (this.deviceHub) {
        this.deviceHub.setIrBrightness(220); // Bật LED hồng ngoại ESP32 850nm
      }
      this.speakAnnouncement('Đã kích hoạt chế độ Dẫn đường Ban đêm. Đèn hồng ngoại NoIR 850nm đang chiếu sáng đường đi.');
    } else {
      this.isIrLampOn = false;
      if (this.deviceHub) {
        this.deviceHub.setIrBrightness(0);
      }
      this.speakAnnouncement('Đã chuyển sang chế độ Dẫn đường Ban ngày.');
    }
  }

  toggleDayNight() {
    const next = this.currentMode === MobilityMode.DAY_VISION ? MobilityMode.NIGHT_VISION : MobilityMode.DAY_VISION;
    this.setMode(next);
    return next;
  }

  setVideoSource(video) {
    this.videoElement = video;
  }

  setTrackingCanvas(canvas) {
    this.trackingCanvas = canvas;
  }

  setTrackingVideo(video) {
    this.trackingVideoElement = video;
  }

  setViewMode(mode) {
    this.viewMode = mode;
    const wrapper = document.getElementById('blindDisplayWrapper');
    const camContainer = document.getElementById('blindCameraStageContainer');
    const radarContainer = document.getElementById('blindRadarStageContainer');

    if (!wrapper || !camContainer || !radarContainer) return;

    if (mode === 'camera') {
      camContainer.style.display = 'flex';
      camContainer.style.width = '100%';
      radarContainer.style.display = 'none';
      wrapper.style.display = 'block';
    } else if (mode === 'radar') {
      camContainer.style.display = 'none';
      radarContainer.style.display = 'flex';
      radarContainer.style.width = '100%';
      wrapper.style.display = 'block';
    } else if (mode === 'split') {
      camContainer.style.display = 'flex';
      radarContainer.style.display = 'flex';
      wrapper.style.display = 'grid';
      wrapper.style.gridTemplateColumns = '1fr 1fr';
      wrapper.style.gap = '1rem';
      camContainer.style.width = '100%';
      radarContainer.style.width = '100%';
    }
  }

  startRadar(radarCanvas, trackingCanvas) {
    this.isActive = true;
    // Phase 3 lazy-init: chi tai detector khi radar bat dau chay.
    if (this.objectDetector && !this.objectDetector.isReady && !this.objectDetector.isLoading && !this._objectDetectorInitStarted) {
      this._objectDetectorInitStarted = true;
      this.objectDetector.init().catch(err => {
        console.warn('[BlindMobilityAssistant] Chạy detector chế độ dự phòng:', err.message);
        this._objectDetectorInitStarted = false;
      });
    }
    this.sonarRadar.start();
    if (trackingCanvas) this.trackingCanvas = trackingCanvas;
    if (this.radarTimer) cancelAnimationFrame(this.radarTimer);

    const renderLoop = () => {
      if (!this.isActive) return;
      this.sweepAngle = (this.sweepAngle + 0.04) % (Math.PI * 2);

      // Phân tích vật thể thực tế từ camera nếu có
      this._processLiveVision();

      if (radarCanvas && (this.viewMode === 'radar' || this.viewMode === 'split')) {
        this.renderRadarHUD(radarCanvas);
      }
      if (this.trackingCanvas && (this.viewMode === 'camera' || this.viewMode === 'split')) {
        this.renderTrackingHUD(this.trackingCanvas, this.latestDetections);
      }
      this.radarTimer = requestAnimationFrame(renderLoop);
    };

    this.radarTimer = requestAnimationFrame(renderLoop);
  }

  stopRadar() {
    this.isActive = false;
    this.sonarRadar.stop();
    this.sonarRadar.updateTarget(null);
    if (this.radarTimer) {
      cancelAnimationFrame(this.radarTimer);
      this.radarTimer = null;
    }
  }

  /**
   * Xử lý hình ảnh camera trực tiếp bằng InfraredVisionProcessor và InfraredObjectDetector
   */
  _processLiveVision() {
    const now = performance.now();
    const schedule = getInferenceSchedule(this.environmentProfile);
    // Giới hạn tần số nhận diện AI theo hồ sơ môi trường (STREET 100ms, HOME 150ms, PUBLIC 120ms, QUIET 125ms)
    if (now - this.lastDetectionTime < schedule.visionIntervalMs) return;
    this.lastDetectionTime = now;

    if (this.videoElement && this.videoElement.readyState >= 2) {
      let inputSource = this.videoElement;

      // Nếu đang bật chế độ ban đêm, tăng cường độ tương phản hồng ngoại NoIR trước khi nhận diện
      if (this.currentMode === MobilityMode.NIGHT_VISION) {
        this.visionProcessor.processFrame(this.videoElement, 320, 240);
        inputSource = this.visionProcessor.getProcessedCanvas();
      }

      if (this.objectDetector.isReady) {
        const detections = this.objectDetector.detectObjects(inputSource, now);

        // Xử lý chế độ Tìm Đồ Vật bằng giọng nói nếu đang kích hoạt và hồ sơ cho phép (chỉ HOME)
        if (this.objectFinder && this.objectFinder.isSearching && schedule.enableObjectFinder) {
          const finderRes = this.objectFinder.processFrame(detections);
          if (finderRes) {
            this._updateFinderDOM(finderRes);
          }
        }

        if (detections && detections.length > 0) {
          this.latestDetections = detections;
          this.isSimulated = false;
          const profile = getEnvironmentProfile(this.environmentProfile);
          const allowedDetections = detections.filter((d) => profile.allowedLabels.has(d.label));
          const evalResult = this.avoidanceSystem.evaluateObstacles(
            allowedDetections,
            this.videoElement.videoWidth || 640,
            this.videoElement.videoHeight || 480
          );

          if (evalResult && evalResult.blips.length > 0) {
            this.radarObstacles = evalResult.blips.map(b => ({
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

            if (evalResult.primaryThreat) {
              this.nearestDistance = evalResult.primaryThreat.distanceM;
              this.safetyStatus = evalResult.safetyStatus;

              // Đánh giá tốc độ giãn nở quang học Time-To-Collision (TTC)
              if (evalResult.primaryThreat.box) {
                const looming = this.opticalExpansion.updateTrack(
                  evalResult.primaryThreat.id || 'primary_threat',
                  evalResult.primaryThreat.box,
                  now
                );
                if (looming.isLooming && looming.threatLevel === 'CRITICAL') {
                  this.safetyStatus = 'DANGER';
                  HapticFeedback.warningPattern();
                }
              }

              this.sonarRadar.updateTarget(evalResult.primaryThreat);
              this.binauralSonar.updateTarget(evalResult.primaryThreat);
              this._updateDOMWarning(evalResult.recommendedAction, this.safetyStatus);
            } else {
              this.sonarRadar.updateTarget(null);
              this.binauralSonar.updateTarget(null);
            }
            return;
          }
        } else {
          this.latestDetections = [];
          this.isSimulated = true;
        }
      }
    } else {
      this.latestDetections = [];
      this.isSimulated = true;
    }

    // Nếu chưa có camera thực, cập nhật mô phỏng
    this._updateSimulatedMotion();
  }

  /**
   * Cập nhật chuyển động nhẹ nhàng của chướng ngại vật khi người di chuyển (mô phỏng)
   */
  _updateSimulatedMotion() {
    this.radarObstacles = [];
    this.nearestDistance = null;
    this.safetyStatus = 'UNKNOWN';
    // 0 blip => UNKNOWN, khong dao dong khoang cach mo phong.
  }

  _announceObstacle(obs) {
    let sectorText = 'phía trước';
    if (obs.sector === 'LEFT') sectorText = 'bên trái';
    if (obs.sector === 'RIGHT') sectorText = 'bên phải';

    let msg = '';
    if (obs.distanceMeters < 1.0) {
      msg = `Cực kỳ nguy hiểm! ${obs.type} cách bạn ${obs.distanceMeters} mét ${sectorText}. Dừng lại ngay!`;
      HapticFeedback.trigger('error');
    } else if (obs.distanceMeters < 2.5) {
      msg = `Cảnh báo: Có ${obs.type} cách ${obs.distanceMeters} mét ${sectorText}. Chú ý bước đi.`;
      HapticFeedback.trigger('warning');
    }

    if (msg) {
      this.speakAnnouncement(msg);
      this._updateDOMWarning(msg, this.safetyStatus);
    }
  }

  _updateDOMWarning(msg, status) {
    const banner = document.getElementById('blindVoiceTranscript');
    if (banner) {
      banner.textContent = msg;
    }
    const distEl = document.getElementById('radarNearestDist');
    if (distEl) {
      distEl.textContent = (status === 'UNKNOWN' || this.isSimulated) ? '--' : `${this.nearestDistance}m`;
    }
    const statusPill = document.getElementById('radarSafetyStatus');
    if (statusPill) {
      statusPill.textContent = status === 'DANGER' ? 'NGUY CẤP' : (status === 'WARNING' || status === 'CAUTION' ? 'CHÚ Ý' : (status === 'UNKNOWN' ? 'MÔ PHỎNG — CHƯA CÓ DỮ LIỆU THẬT' : 'AN TOÀN'));
      statusPill.className = `badge ${status === 'DANGER' ? 'chip-danger' : (status === 'WARNING' || status === 'CAUTION' || status === 'UNKNOWN' ? 'chip-warning' : 'chip-success')}`;
    }
  }

  startFinding(objectName) {
    if (this.objectFinder) {
      this.objectFinder.startSearch(objectName);
      this._updateFinderDOM({
        found: false,
        targetName: objectName,
        guidance: `Đang tìm "${objectName}"... Lia camera xung quanh.`
      });
    }
  }

  speakAnnouncement(text) {
    if (!text) return;
    if (this.speaker && typeof this.speaker.speak === 'function') {
      this.speaker.speak(text);
    } else {
      // Ưu tiên phát qua Loa ESP32-S3 MAX98357A, tuyệt đối không dùng loa máy tính
      try {
        fetch(`http://127.0.0.1:5000/speak?text=${encodeURIComponent(text)}`).catch(() => {});
      } catch (_) {}
    }
  }

  announceSpaceSummary(now) {
    if (this.isSimulated) {
      const simText = 'Đang ở chế độ mô phỏng — chưa có dữ liệu camera thật. Không dùng để dẫn đường.';
      this.speakAnnouncement(simText);
      this._updateDOMWarning(simText, 'UNKNOWN');
      return { summary: simText, isSimulated: true };
    }
    const stamp = typeof now === 'number' ? now : Date.now();
    const fromRadar = (this.radarObstacles || []).map((o) => ({ label: o.label || o.rawLabel || 'obstacle', vietnameseName: o.vietnameseName || o.type || 'Vật cản', distanceMeters: o.distanceMeters, sector: o.sector, riskLevel: o.riskLevel || (o.severity === 'high' ? 'DANGER' : o.severity === 'medium' ? 'WARNING' : 'SAFE'), box: { centerX: o.sector === 'LEFT' ? 0.25 : o.sector === 'RIGHT' ? 0.75 : 0.5 } }));
    const source = fromRadar.length > 0 ? fromRadar : (this.latestDetections || []);
    const result = summarizeForSpacePress(source, this.environmentProfile, this.announcementState, stamp);
    this.speakAnnouncement(result.summary);
    this._updateDOMWarning(result.summary, this.safetyStatus);
    return result;
  }

  readEnvironmentSummary() {
    if (this.isSimulated || this.safetyStatus === 'UNKNOWN') {
      const simText = 'Đang ở chế độ mô phỏng — chưa có dữ liệu camera thật. Không dùng để dẫn đường.';
      this.speakAnnouncement(simText);
      this._updateDOMWarning(simText, 'UNKNOWN');
      return simText;
    }
    let summaryText = '';
    const safeStr = this.safetyStatus === 'DANGER' ? 'Nguy hiểm' : (this.safetyStatus === 'WARNING' || this.safetyStatus === 'CAUTION' ? 'Cần chú ý' : 'An toàn');
    
    const closest = this.radarObstacles && this.radarObstacles.length > 0 
      ? this.radarObstacles.reduce((min, o) => o.distanceMeters < min.distanceMeters ? o : min, this.radarObstacles[0])
      : null;
      
    let closestText = '';
    if (closest) {
      let dir = 'chính diện';
      if (closest.sector === 'LEFT') dir = 'bên trái';
      if (closest.sector === 'RIGHT') dir = 'bên phải';
      closestText = `Vật cản gần nhất là ${closest.type}, cách ${Number(closest.distanceMeters).toFixed(1)} mét ở ${dir}.`;
    }

    summaryText = `Báo cáo môi trường xung quanh: Tình trạng ${safeStr}. ${closestText} Đường đi phía trước ${this.safetyStatus === 'SAFE' ? 'thông thoáng' : 'có chướng ngại vật'}.`;
    
    this.speakAnnouncement(summaryText);
    HapticFeedback.trigger('warning');
    this._updateDOMWarning(summaryText, this.safetyStatus);
    return summaryText;
  }

  triggerEmergencySos() {
    const sosMsg = 'CẢNH BÁO KHẨN CẤP! Người khiếm thị đang cần trợ giúp khẩn cấp tại vị trí này!';
    this.speakAnnouncement(sosMsg);
    HapticFeedback.trigger('emergency');
    if (this.deviceHub && typeof this.deviceHub.sendEmergencyAlert === 'function') {
      this.deviceHub.sendEmergencyAlert();
    }
    this._updateDOMWarning(sosMsg, 'DANGER');
  }

  stopFinding() {
    if (this.objectFinder) {
      this.objectFinder.stopSearch();
      this._updateFinderDOM(null);
    }
  }

  _updateFinderDOM(res) {
    const banner = document.getElementById('finderLiveBanner');
    const textEl = document.getElementById('finderLiveGuidance');
    const distEl = document.getElementById('finderLiveDist');
    const badgeEl = document.getElementById('finderTargetBadge');

    if (!res) {
      if (banner) banner.style.display = 'none';
      return;
    }

    if (banner) banner.style.display = 'block';
    if (badgeEl) badgeEl.textContent = res.targetName || 'Đang tìm';
    if (textEl) textEl.textContent = res.guidance || '';
    if (distEl) {
      distEl.textContent = res.found ? `${res.distanceM}m (${res.clockText})` : 'Chưa thấy';
      distEl.style.color = res.found ? 'var(--primary-cyan)' : 'var(--text-muted)';
    }
  }

  /**
   * Thay đổi chế độ hiển thị Dẫn Đường Khiếm Thị: Camera Tracking, Radar 180° hoặc Xem Kép
   */
  setViewMode(mode = 'camera') {
    this.viewMode = mode; // 'camera' | 'radar' | 'split'
    const camContainer = document.getElementById('blindCameraStageContainer');
    const radarContainer = document.getElementById('blindRadarStageContainer');
    const wrapper = document.getElementById('blindDisplayWrapper');

    if (!camContainer || !radarContainer) return;

    if (mode === 'camera') {
      camContainer.style.display = 'flex';
      camContainer.style.width = '100%';
      camContainer.style.height = '340px';
      radarContainer.style.display = 'none';
      if (wrapper) {
        wrapper.style.display = 'block';
      }
    } else if (mode === 'radar') {
      camContainer.style.display = 'none';
      radarContainer.style.display = 'flex';
      radarContainer.style.width = '100%';
      radarContainer.style.height = '340px';
      if (wrapper) {
        wrapper.style.display = 'block';
      }
    } else if (mode === 'split') {
      camContainer.style.display = 'flex';
      camContainer.style.width = '50%';
      camContainer.style.height = '340px';
      radarContainer.style.display = 'flex';
      radarContainer.style.width = '50%';
      radarContainer.style.height = '340px';
      if (wrapper) {
        wrapper.style.display = 'flex';
        wrapper.style.gap = '1rem';
      }
    }
  }

  speakAnnouncement(text) {
    if (this.speaker && typeof this.speaker.speak === 'function') {
      this.speaker.speak(text, 'vi', true);
    }
  }

  /**
   * Vẽ Radar Không Gian 180° lên Canvas (Hỗ trợ cả Bright Theme & Night Vision)
   */
  renderRadarHUD(canvas) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const isNight = this.currentMode === MobilityMode.NIGHT_VISION;
    const isBrightTheme = document.body.classList.contains('theme-bright') && !isNight;

    // Màu sắc thích ứng theo chế độ
    const radarColor = isNight ? '#10B981' : (isBrightTheme ? '#0EA5E9' : '#22D3EE');
    const bgTint = isNight 
      ? 'rgba(6, 78, 59, 0.25)' 
      : (isBrightTheme ? 'rgba(241, 245, 249, 0.75)' : 'rgba(15, 23, 42, 0.5)');
    const gridLineColor = isNight
      ? 'rgba(16, 185, 129, 0.28)'
      : (isBrightTheme ? 'rgba(148, 163, 184, 0.35)' : 'rgba(34, 211, 238, 0.2)');
    const textColor = isNight
      ? 'rgba(16, 185, 129, 0.85)'
      : (isBrightTheme ? '#475569' : 'rgba(255, 255, 255, 0.6)');

    const cx = w / 2;
    const cy = h - 18;
    const maxRadius = Math.min(w * 0.48, h - 28);

    // 1. Vòm Radar nền
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, maxRadius, 0, Math.PI, true);
    ctx.fillStyle = bgTint;
    ctx.fill();

    // 2. Các vòng tròn đồng mức khoảng cách (1m, 2m, 3m, 4m)
    const rings = [0.25, 0.5, 0.75, 1.0];
    const distances = ['1m', '2m', '3m', '4m'];

    rings.forEach((r, idx) => {
      ctx.beginPath();
      ctx.arc(cx, cy, maxRadius * r, 0, Math.PI, true);
      ctx.lineWidth = 1;
      ctx.strokeStyle = gridLineColor;
      ctx.stroke();

      // Nhãn khoảng cách
      ctx.font = '700 11px "Be Vietnam Pro", sans-serif';
      ctx.fillStyle = textColor;
      ctx.fillText(distances[idx], cx + maxRadius * r - 20, cy - 4);
    });

    // 3. Các tia quét phương vị (-45°, 0° chính diện, +45°)
    const angles = [-Math.PI * 0.75, -Math.PI * 0.5, -Math.PI * 0.25];
    angles.forEach(ang => {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * maxRadius, cy + Math.sin(ang) * maxRadius);
      ctx.strokeStyle = isBrightTheme ? 'rgba(148, 163, 184, 0.4)' : 'rgba(255, 255, 255, 0.15)';
      ctx.setLineDash([3, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    // Nhãn khu vực
    ctx.font = '700 10px "Be Vietnam Pro", sans-serif';
    ctx.fillStyle = textColor;
    ctx.fillText('TRÁI (30°)', cx - maxRadius * 0.75, cy - maxRadius * 0.4);
    ctx.fillText('CHÍNH DIỆN', cx - 28, cy - maxRadius * 0.88);
    ctx.fillText('PHẢI (30°)', cx + maxRadius * 0.45, cy - maxRadius * 0.4);

    // 4. Tia quét Radar Sweep Line
    const sweepLineAngle = -Math.PI + (this.sweepAngle % Math.PI);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweepLineAngle) * maxRadius, cy + Math.sin(sweepLineAngle) * maxRadius);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = radarColor;
    ctx.shadowColor = radarColor;
    ctx.shadowBlur = isBrightTheme ? 6 : 10;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Vạt sáng nan quạt theo sau tia quét
    const sweepGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, maxRadius);
    sweepGrad.addColorStop(0, 'transparent');
    sweepGrad.addColorStop(1, isNight ? 'rgba(16, 185, 129, 0.18)' : (isBrightTheme ? 'rgba(14, 165, 233, 0.15)' : 'rgba(34, 211, 238, 0.15)'));
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, maxRadius, sweepLineAngle - 0.35, sweepLineAngle, false);
    ctx.closePath();
    ctx.fillStyle = sweepGrad;
    ctx.fill();

    // 5. Vẽ các điểm chướng ngại vật (Obstacle Blips) kèm biểu tượng
    this.radarObstacles.forEach(obs => {
      const radDist = (obs.distanceMeters / 4.5) * maxRadius;
      const radAngle = -Math.PI / 2 + (obs.angle * Math.PI / 180);

      const ox = cx + Math.cos(radAngle) * radDist;
      const oy = cy + Math.sin(radAngle) * radDist;

      let blipColor = '#10B981'; // Xanh an toàn
      if (obs.distanceMeters < 1.1) blipColor = '#EF4444'; // Đỏ nguy hiểm
      else if (obs.distanceMeters < 2.6) blipColor = '#F59E0B'; // Vàng chú ý

      // Vòng tròn phát xung cảnh báo
      ctx.beginPath();
      ctx.arc(ox, oy, 7, 0, Math.PI * 2);
      ctx.fillStyle = blipColor;
      ctx.shadowColor = blipColor;
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;

      // Tâm điểm trắng
      ctx.beginPath();
      ctx.arc(ox, oy, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      // Icon và nhãn vật cản
      ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
      ctx.fillStyle = isBrightTheme ? '#0F172A' : '#F1F5F9';
      const icon = obs.icon || '⚠️';
      ctx.fillText(`${icon} ${obs.type} (${obs.distanceMeters}m)`, ox + 9, oy - 2);
    });

    // 6. Điểm vị trí người dùng ở gốc tâm
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = radarColor;
    ctx.lineWidth = 2.5;
    ctx.fill();
    ctx.stroke();

    if (this.isSimulated) {
      ctx.font = '700 12px "Be Vietnam Pro", sans-serif';
      ctx.fillStyle = '#F59E0B';
      ctx.fillText('MÔ PHỎNG — CHƯA CÓ DỮ LIỆU THẬT', cx - 120, 20);
    }

    ctx.restore();
  }

  /**
   * Vẽ Bounding Boxes AI Tracking các đồ vật & con người lên Canvas Camera Khiếm Thị
   * Kèm chỉ dẫn khoảng cách mét, góc đồng hồ và vector chỉ dẫn đưa tay lấy đồ
   */
  renderTrackingHUD(canvas, detections) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const isNight = this.currentMode === MobilityMode.NIGHT_VISION;

    // 0. Đồng bộ vẽ khung hình video thực tế nếu có nguồn video camera
    const vSource = this.videoElement || this.trackingVideoElement;
    if (vSource && (vSource.videoWidth > 0 || vSource.width > 0)) {
      ctx.save();
      if (isNight) {
        ctx.filter = 'grayscale(80%) brightness(1.2) contrast(1.3) sepia(40%) hue-rotate(90deg)';
      }
      ctx.drawImage(vSource, 0, 0, w, h);
      ctx.restore();
    } else {
      ctx.clearRect(0, 0, w, h);
    }

    const list = (detections && detections.length > 0) ? detections : [];

    // Cập nhật số lượng đồ vật đang theo dõi lên DOM
    const countEl = document.getElementById('blindTrackedCountText');
    if (countEl) {
      countEl.textContent = this.isSimulated ? 'Mô phỏng — 0 đồ vật thật' : `${list.length} đồ vật / người`;
    }

    const searchingQuery = (this.objectFinder && this.objectFinder.isSearching) 
      ? (this.objectFinder.targetQuery || '').toLowerCase() 
      : '';

    let closestObj = null;
    let closestDist = 999;
    let targetObjDetected = null;

    list.forEach(det => {
      const box = det.box || { x: 0.3, y: 0.3, w: 0.2, h: 0.3, centerX: 0.4, centerY: 0.45 };
      const bx = Math.round(box.x * w);
      const by = Math.round(box.y * h);
      const bw = Math.round(box.w * w);
      const bh = Math.round(box.h * h);

      // Cự ly ước tính (mét)
      const realHeight = det.categoryType === 'human' ? 1.7 : (det.categoryType === 'vehicle' ? 1.5 : (det.label === 'chair' ? 0.85 : 0.25));
      let distM = Number(((realHeight * 520) / Math.max(16, bh)).toFixed(1));
      distM = Math.max(0.3, Math.min(8.0, distM));

      if (distM < closestDist) {
        closestDist = distM;
        closestObj = { name: det.vietnameseName, dist: distM, icon: det.icon };
      }

      // Góc lệch & Hướng đồng hồ (Clock Face)
      const deg = Math.round((box.centerX - 0.5) * 90);
      let clockHour = 12;
      if (deg < -25) clockHour = 10;
      else if (deg < -8) clockHour = 11;
      else if (deg > 25) clockHour = 2;
      else if (deg > 8) clockHour = 1;

      // Kiểm tra xem có phải đồ vật người khiếm thị đang tìm để lấy không (đồng bộ từ đồng nghĩa)
      const isTarget = Boolean(
        (this.objectFinder && this.objectFinder.isSearching && this.objectFinder.isMatchingTarget(det)) ||
        (searchingQuery && (
          det.label.toLowerCase().includes(searchingQuery) ||
          det.vietnameseName.toLowerCase().includes(searchingQuery) ||
          searchingQuery.includes(det.label.toLowerCase()) ||
          searchingQuery.includes(det.vietnameseName.toLowerCase())
        ))
      );

      if (isTarget) {
        targetObjDetected = { det, distM, deg, clockHour, bx, by, bw, bh, box };
      }

      // Màu sắc viền Bounding Box
      let themeColor = '#22D3EE'; // Mặc định Cyan
      if (isTarget) themeColor = '#F59E0B'; // Vàng cam rực rỡ khi là mục tiêu cần lấy
      else if (det.categoryType === 'human') themeColor = '#10B981'; // Xanh lục con người
      else if (det.categoryType === 'obstacle' && distM < 1.2) themeColor = '#EF4444'; // Đỏ nguy hiểm
      else if (isNight) themeColor = '#34D399'; // Xanh dạ quang ban đêm NoIR

      ctx.save();
      // 1. Vẽ Hào quang phát sáng nếu là đồ vật đang tìm
      if (isTarget) {
        ctx.shadowColor = '#F59E0B';
        ctx.shadowBlur = 18;
      }

      // 2. Vẽ Reticle Corners Bounding Box (Góc bo công nghệ HUD 4 cạnh)
      ctx.strokeStyle = themeColor;
      ctx.lineWidth = isTarget ? 3.5 : 2.5;
      const cornerLen = Math.min(bw * 0.25, bh * 0.25, 20);

      // Top-Left
      ctx.beginPath();
      ctx.moveTo(bx, by + cornerLen);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx + cornerLen, by);
      ctx.stroke();

      // Top-Right
      ctx.beginPath();
      ctx.moveTo(bx + bw - cornerLen, by);
      ctx.lineTo(bx + bw, by);
      ctx.lineTo(bx + bw, by + cornerLen);
      ctx.stroke();

      // Bottom-Left
      ctx.beginPath();
      ctx.moveTo(bx, by + bh - cornerLen);
      ctx.lineTo(bx, by + bh);
      ctx.lineTo(bx + cornerLen, by + bh);
      ctx.stroke();

      // Bottom-Right
      ctx.beginPath();
      ctx.moveTo(bx + bw - cornerLen, by + bh);
      ctx.lineTo(bx + bw, by + bh);
      ctx.lineTo(bx + bw, by + bh - cornerLen);
      ctx.stroke();

      // Khung viền mỏng bao quanh
      ctx.strokeStyle = themeColor + '55';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, bw, bh);

      // 3. Tâm điểm ngắm Crosshair ở chính giữa đồ vật
      const cx = bx + bw / 2;
      const cy = by + bh / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 3, 0, Math.PI * 2);
      ctx.fillStyle = themeColor;
      ctx.fill();

      // 4. Vẽ Tag Huy Hiệu Nổi: [Icon] Tên tiếng Việt · Khoảng cách · Giờ đồng hồ
      const badgeText = `${det.icon || '📦'} ${det.vietnameseName} · ${distM}m (${clockHour}h)`;
      ctx.font = 'bold 12px "Be Vietnam Pro", sans-serif';
      const textMetrics = ctx.measureText(badgeText);
      const badgeW = textMetrics.width + 16;
      const badgeH = 22;
      const badgeY = Math.max(4, by - badgeH - 4);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath();
      ctx.rect(bx, badgeY, badgeW, badgeH);
      ctx.fill();

      ctx.strokeStyle = themeColor;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(badgeText, bx + 8, badgeY + 15);

      ctx.restore();
    });

    // 5. Nếu có Đồ vật người khiếm thị đang tìm kiếm -> Vẽ Vector Mũi Tên Hướng Dẫn Lấy Đồ
    const actionTextEl = document.getElementById('blindPickUpActionText');
    if (targetObjDetected) {
      const { det, distM, deg, clockHour, box } = targetObjDetected;
      const targetX = box.centerX * w;
      const targetY = box.centerY * h;
      const handStartX = w / 2;
      const handStartY = h - 15;

      ctx.save();
      // Vẽ đường dẫn từ tay người dùng (đáy màn hình) tới vật thể
      ctx.beginPath();
      ctx.moveTo(handStartX, handStartY);
      ctx.lineTo(targetX, targetY);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 6]);
      ctx.shadowColor = '#F59E0B';
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.setLineDash([]);

      // Vẽ đầu mũi tên chỉ hướng
      const angle = Math.atan2(targetY - handStartY, targetX - handStartX);
      const arrowLen = 14;
      ctx.beginPath();
      ctx.moveTo(targetX, targetY);
      ctx.lineTo(targetX - arrowLen * Math.cos(angle - Math.PI / 6), targetY - arrowLen * Math.sin(angle - Math.PI / 6));
      ctx.moveTo(targetX, targetY);
      ctx.lineTo(targetX - arrowLen * Math.cos(angle + Math.PI / 6), targetY - arrowLen * Math.sin(angle + Math.PI / 6));
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Điểm xuất phát của bàn tay
      ctx.beginPath();
      ctx.arc(handStartX, handStartY, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#F59E0B';
      ctx.fill();
      ctx.restore();

      // Cập nhật thông điệp hành động lấy đồ
      const sideText = deg < -8 ? 'sang bên trái' : (deg > 8 ? 'sang bên phải' : 'thẳng phía trước');
      const actionMsg = `🎯 Hướng dẫn lấy đồ: Đưa tay ${sideText} (${clockHour} giờ), tiến về phía trước ${distM}m để cầm ${det.vietnameseName}!`;
      if (actionTextEl) actionTextEl.textContent = actionMsg;
    } else if (actionTextEl) {
      actionTextEl.textContent = '🎯 Hướng dẫn lấy đồ: Đưa tay theo hướng viền sáng để cầm đồ vật';
    }

    // Cập nhật nhãn vật thể gần nhất ở đáy HUD
    const nearestLabelEl = document.getElementById('blindNearestObjectLabel');
    if (nearestLabelEl && closestObj) {
      nearestLabelEl.textContent = `Gần nhất: ${closestObj.icon} ${closestObj.name} (${closestObj.dist}m)`;
    }
  }

  /**
   * Nhận diện mệnh giá tiền Polymer Việt Nam cho người khiếm thị
   * @param {{ width: number, height: number }} dimensions
   * @param {{ r: number, g: number, b: number } | { h: number, s: number, v: number }} color
   */
  identifyCurrency(dimensions, color) {
    const res = this.currencyDetector.detectCurrency(dimensions, color);
    if (res.detected && this.speaker) {
      this.speakAnnouncement(`Mệnh giá tiền: ${res.spokenText}`);
    }
    return res;
  }

  /**
   * Hỗ trợ người khiếm thị định hướng qua đường và nhận diện đèn giao thông
   * @param {ImageData|Object} imageData
   * @param {number} [timestamp=Date.now()]
   */
  navigateCrosswalk(imageData, timestamp = Date.now()) {
    if (!this.crosswalkNavigator) {
      this.crosswalkNavigator = new CrosswalkNavigator({ speaker: this.speaker, hapticFeedback: HapticFeedback });
    }
    return this.crosswalkNavigator.processFrame(imageData, timestamp);
  }

  /**
   * Đọc to biển báo công cộng, số phòng và tuyến xe buýt cho người khiếm thị
   * @param {string} rawString
   * @param {number} [distanceM=1.5]
   * @param {number} [timestamp=Date.now()]
   */
  readSignage(rawString, distanceM = 1.5, timestamp = Date.now()) {
    if (!this.signageReader) {
      this.signageReader = new LightweightSignageReader({ speaker: this.speaker });
    }
    return this.signageReader.processSign(rawString, distanceM, timestamp);
  }
}
