/**
 * Chức năng duy nhất: Tập trung hóa toàn bộ dịch vụ phát giọng nói, tạo bộ bọc loa cho mô-đun con qua `BlindSpeechQueue`, đọc tóm tắt không gian/môi trường/quét 3 hướng, kích hoạt SOS và điều phối lệnh nhận diện tiền/qua đường/biển báo.
 * Đầu vào: Thực thể điều phối `assistant`, văn bản thông báo, tùy chọn ưu tiên (`SpeechPriority`), đối tượng chướng ngại vật, dữ liệu khung hình/mệnh giá/biển báo hoặc mốc thời gian `now`.
 * Đầu ra: Bộ bọc speaker an toàn cho mô-đun con, kết quả boolean gửi vào `BlindSpeechQueue`, chuỗi tóm tắt tiếng Việt, kết quả tiền tệ/qua đường/biển báo và tín hiệu rung Haptic/SOS đồng bộ.
 * Phụ thuộc: `../hapticFeedback.js`, `../environmentProfiles.js`, `../speechQueue.js`, `../crosswalkNavigator.js`, `../lightweightSignageReader.js`.
 */

import { HapticFeedback } from '../hapticFeedback.js';
import { FOCUS_MODES, summarizeForSpacePress } from '../environmentProfiles.js';
import { BlindSpeechQueue, SpeechPriority } from '../speechQueue.js';
import { CrosswalkNavigator } from '../crosswalkNavigator.js';
import { LightweightSignageReader } from '../lightweightSignageReader.js';

export function createSubmoduleSpeaker(assistant, categoryKey, defaultPriority) {
  const rawSpeaker = assistant._rawSpeaker;
  if (rawSpeaker instanceof BlindSpeechQueue) {
    return {
      speak: (text, langOrOptions, force) => {
        const isObj = Boolean(langOrOptions && typeof langOrOptions === 'object');
        const isForce = Boolean(force || (isObj && langOrOptions.force));
        return assistant.speechQueue.speak(text, {
          ...(isObj ? langOrOptions : {}),
          priority: isForce ? SpeechPriority.EMERGENCY : defaultPriority,
          categoryKey,
          force: isForce
        });
      }
    };
  }

  return {
    speak: (text, ...rest) => {
      if (!text || !rawSpeaker || typeof rawSpeaker.speak !== 'function') return false;
      const firstOpt = rest[0];
      const isObj = Boolean(firstOpt && typeof firstOpt === 'object');
      const isForce = Boolean(rest[1] || (isObj && firstOpt.force));
      const decision = assistant.speechQueue.governor.evaluate({
        text: String(text).trim(),
        priority: isForce ? SpeechPriority.EMERGENCY : defaultPriority,
        categoryKey,
        now: Date.now(),
        commit: true
      });
      if (!decision.allowed) return false;
      return rawSpeaker.speak(text, ...rest);
    }
  };
}

export function speakBlindAnnouncement(assistant, text, optionsOrCritical = false) {
  if (!text) return false;
  if (assistant.speechQueue && typeof assistant.speechQueue.speak === 'function') {
    if (optionsOrCritical && typeof optionsOrCritical === 'object') {
      return assistant.speechQueue.speak(text, optionsOrCritical);
    }
    const isCritical = Boolean(optionsOrCritical);
    return assistant.speechQueue.speak(text, {
      priority: isCritical ? SpeechPriority.EMERGENCY : SpeechPriority.SYSTEM_FEEDBACK,
      categoryKey: isCritical ? 'mobility:emergency' : 'mobility:announcement',
      force: isCritical
    });
  }
  return false;
}

export function announceSingleObstacle(assistant, obs) {
  let sectorText = 'phía trước';
  if (obs.sector === 'LEFT') sectorText = 'bên trái';
  if (obs.sector === 'RIGHT') sectorText = 'bên phải';

  let msg = '';
  let isEmergency = false;
  if (obs.distanceMeters < 1.0) {
    msg = `Cực kỳ nguy hiểm! ${obs.type} cách bạn ${obs.distanceMeters} mét ${sectorText}. Dừng lại ngay!`;
    HapticFeedback.trigger('error');
    isEmergency = true;
  } else if (obs.distanceMeters < 2.5) {
    msg = `Cảnh báo: Có ${obs.type} cách ${obs.distanceMeters} mét ${sectorText}. Chú ý bước đi.`;
    HapticFeedback.trigger('warning');
  }

  if (msg) {
    const labelKey = obs.label || obs.type || 'obstacle';
    assistant.speakAnnouncement(msg, {
      priority: isEmergency ? SpeechPriority.EMERGENCY : SpeechPriority.OBSTACLE_WARNING,
      categoryKey: `${isEmergency ? 'emergency' : 'obstacle'}:${labelKey}`,
      force: isEmergency
    });
    assistant._updateDOMWarning(msg, assistant.safetyStatus);
  }
}

export function announceSpaceSummaryService(assistant, now) {
  if (assistant.isSimulated) {
    const simText = 'Đang ở chế độ mô phỏng — chưa có dữ liệu camera thật. Không dùng để dẫn đường.';
    assistant.speakAnnouncement(simText, { priority: SpeechPriority.SYSTEM_FEEDBACK, categoryKey: 'mobility:space_sim' });
    assistant._updateDOMWarning(simText, 'UNKNOWN');
    return { summary: simText, isSimulated: true };
  }
  const stamp = typeof now === 'number' ? now : Date.now();
  const fromRadar = (assistant.radarObstacles || []).map((o) => ({
    label: o.label || o.rawLabel || 'obstacle',
    vietnameseName: o.vietnameseName || o.type || 'Vật cản',
    distanceMeters: o.distanceMeters,
    sector: o.sector,
    riskLevel: o.riskLevel || (o.severity === 'high' ? 'DANGER' : o.severity === 'medium' ? 'WARNING' : 'SAFE'),
    box: { centerX: o.sector === 'LEFT' ? 0.25 : o.sector === 'RIGHT' ? 0.75 : 0.5 }
  }));
  const source = fromRadar.length > 0 ? fromRadar : (assistant.latestDetections || []);
  const result = summarizeForSpacePress(source, assistant.environmentProfile, assistant.announcementState, stamp);
  assistant.speakAnnouncement(result.summary, { priority: SpeechPriority.SYSTEM_FEEDBACK, categoryKey: 'mobility:space_summary' });
  assistant._updateDOMWarning(result.summary, assistant.safetyStatus);
  return result;
}

export function announceThreeZoneScanService(assistant) {
  const summary = assistant.orientationCompanion
    ? assistant.orientationCompanion.buildThreeZoneSummary(assistant.latestDetections)
    : 'Cả ba hướng trước mặt đều thông thoáng.';
  if (assistant.orientationCompanion) {
    assistant.orientationCompanion.triggerStandardHaptic('CONFIRM');
  }
  assistant.speechQueue.speak(summary, {
    priority: SpeechPriority.SYSTEM_FEEDBACK,
    categoryKey: 'scan:three_zone'
  });
  assistant._updateDOMWarning(summary, assistant.safetyStatus);
  return summary;
}

export function readEnvironmentSummaryService(assistant) {
  if (assistant.isSimulated || assistant.safetyStatus === 'UNKNOWN') {
    const simText = 'Đang ở chế độ mô phỏng — chưa có dữ liệu camera thật. Không dùng để dẫn đường.';
    assistant.speakAnnouncement(simText, { priority: SpeechPriority.SYSTEM_FEEDBACK, categoryKey: 'mobility:env_sim' });
    assistant._updateDOMWarning(simText, 'UNKNOWN');
    return simText;
  }
  const safeStr = assistant.safetyStatus === 'DANGER'
    ? 'Nguy hiểm'
    : (assistant.safetyStatus === 'WARNING' || assistant.safetyStatus === 'CAUTION' ? 'Cần chú ý' : 'An toàn');

  const closest = assistant.radarObstacles && assistant.radarObstacles.length > 0
    ? assistant.radarObstacles.reduce((min, o) => (o.distanceMeters < min.distanceMeters ? o : min), assistant.radarObstacles[0])
    : null;

  let closestText = '';
  if (closest) {
    let dir = 'chính diện';
    if (closest.sector === 'LEFT') dir = 'bên trái';
    if (closest.sector === 'RIGHT') dir = 'bên phải';
    closestText = `Vật cản gần nhất là ${closest.type}, cách ${Number(closest.distanceMeters).toFixed(1)} mét ở ${dir}.`;
  }

  const summaryText = `Báo cáo môi trường xung quanh: Tình trạng ${safeStr}. ${closestText} Đường đi phía trước ${assistant.safetyStatus === 'SAFE' ? 'thông thoáng' : 'có chướng ngại vật'}.`;

  assistant.speakAnnouncement(summaryText, { priority: SpeechPriority.SYSTEM_FEEDBACK, categoryKey: 'mobility:env_summary' });
  HapticFeedback.trigger('warning');
  assistant._updateDOMWarning(summaryText, assistant.safetyStatus);
  return summaryText;
}

export function triggerEmergencySosService(assistant) {
  const sosMsg = 'CẢNH BÁO KHẨN CẤP! Người khiếm thị đang cần trợ giúp khẩn cấp tại vị trí này!';
  assistant.speakAnnouncement(sosMsg, { priority: SpeechPriority.EMERGENCY, categoryKey: 'mobility:sos', force: true });
  HapticFeedback.trigger('emergency');
  if (assistant.deviceHub && typeof assistant.deviceHub.sendEmergencyAlert === 'function') {
    assistant.deviceHub.sendEmergencyAlert();
  }
  assistant._updateDOMWarning(sosMsg, 'DANGER');
}

export function identifyCurrencyService(assistant, dimensions, color, options = {}) {
  const timestamp = typeof options.timestamp === 'number' ? options.timestamp : Date.now();
  if (options.scheduled || assistant.detectorScheduler.focusMode === FOCUS_MODES.OBJECT_FINDING) {
    if (!assistant.detectorScheduler.shouldRunDetector('currency', timestamp)) {
      return {
        detected: false,
        skipped: true,
        reason: assistant.detectorScheduler.isDetectorEnabled('currency') ? 'throttled' : 'disabled_by_profile'
      };
    }
  }
  const res = assistant.currencyDetector.detectCurrency(dimensions, color);
  if (res.detected && assistant.speaker) {
    assistant.speakAnnouncement(`Mệnh giá tiền: ${res.spokenText}`, {
      priority: SpeechPriority.SYSTEM_FEEDBACK,
      categoryKey: 'mobility:currency'
    });
  }
  return res;
}

export function navigateCrosswalkService(assistant, imageData, timestamp = Date.now()) {
  if (!assistant.detectorScheduler.shouldRunDetector('crosswalk', timestamp)) {
    return {
      skipped: true,
      reason: assistant.detectorScheduler.isDetectorEnabled('crosswalk') ? 'throttled' : 'disabled_by_profile'
    };
  }
  if (!assistant.crosswalkNavigator) {
    assistant.crosswalkNavigator = new CrosswalkNavigator({
      speaker: assistant._createSubmoduleSpeaker('mobility:crosswalk', SpeechPriority.OBSTACLE_WARNING),
      hapticFeedback: HapticFeedback
    });
  }
  return assistant.crosswalkNavigator.processFrame(imageData, timestamp);
}

export function readSignageService(assistant, rawString, distanceM = 1.5, timestamp = Date.now()) {
  if (!assistant.detectorScheduler.shouldRunDetector('signage', timestamp)) {
    return {
      skipped: true,
      reason: assistant.detectorScheduler.isDetectorEnabled('signage') ? 'throttled' : 'disabled_by_profile'
    };
  }
  if (!assistant.signageReader) {
    assistant.signageReader = new LightweightSignageReader({
      speaker: assistant._createSubmoduleSpeaker('mobility:signage', SpeechPriority.SCENE_INFO)
    });
  }
  return assistant.signageReader.processSign(rawString, distanceM, timestamp);
}
