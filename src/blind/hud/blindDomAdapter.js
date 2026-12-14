/**
 * Chức năng duy nhất: Đồng bộ trạng thái giao diện DOM của Trợ lý Khiếm thị, bao gồm chuyển đổi chế độ hiển thị `camera`/`radar`/`split` (hợp nhất duy nhất, loại bỏ trùng lặp), cập nhật banner cảnh báo khoảng cách/an toàn và thanh trạng thái tìm đồ vật.
 * Đầu vào: Chế độ hiển thị (`'camera' | 'radar' | 'split'`), thông điệp cảnh báo `msg`, trạng thái `status`, trạng thái khoảng cách/mô phỏng (`nearestDistance`, `isSimulated`) hoặc kết quả tìm đồ `finderResult`.
 * Đầu ra: Cập nhật trực tiếp các phần tử DOM (`blindCameraStageContainer`, `blindRadarStageContainer`, `blindDisplayWrapper`, `blindVoiceTranscript`, `radarNearestDist`, `radarSafetyStatus`, `finderLiveBanner`, `finderLiveGuidance`, `finderLiveDist`, `finderTargetBadge`) một cách an toàn khi không có `document`.
 * Phụ thuộc: DOM chuẩn của trình duyệt (`document.getElementById`).
 */

export function applyBlindViewMode(mode = 'camera') {
  const normalizedMode = mode || 'camera';
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') {
    return normalizedMode;
  }

  const camContainer = document.getElementById('blindCameraStageContainer');
  const radarContainer = document.getElementById('blindRadarStageContainer');
  const wrapper = document.getElementById('blindDisplayWrapper');

  if (!camContainer || !radarContainer) return normalizedMode;

  if (normalizedMode === 'camera') {
    camContainer.style.display = 'flex';
    camContainer.style.width = '100%';
    camContainer.style.height = '340px';
    radarContainer.style.display = 'none';
    if (wrapper) {
      wrapper.style.display = 'block';
    }
  } else if (normalizedMode === 'radar') {
    camContainer.style.display = 'none';
    radarContainer.style.display = 'flex';
    radarContainer.style.width = '100%';
    radarContainer.style.height = '340px';
    if (wrapper) {
      wrapper.style.display = 'block';
    }
  } else if (normalizedMode === 'split') {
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

  return normalizedMode;
}

export function updateBlindDomWarning(msg, status, { isSimulated = false, nearestDistance = null } = {}) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;

  const banner = document.getElementById('blindVoiceTranscript');
  if (banner) {
    banner.textContent = msg;
  }
  const distEl = document.getElementById('radarNearestDist');
  if (distEl) {
    distEl.textContent = (status === 'UNKNOWN' || isSimulated) ? '--' : `${nearestDistance}m`;
  }
  const statusPill = document.getElementById('radarSafetyStatus');
  if (statusPill) {
    statusPill.textContent = status === 'DANGER'
      ? 'NGUY CẤP'
      : (status === 'WARNING' || status === 'CAUTION'
        ? 'CHÚ Ý'
        : (status === 'UNKNOWN' ? 'MÔ PHỎNG — CHƯA CÓ DỮ LIỆU THẬT' : 'AN TOÀN'));
    statusPill.className = `badge ${status === 'DANGER' ? 'chip-danger' : (status === 'WARNING' || status === 'CAUTION' || status === 'UNKNOWN' ? 'chip-warning' : 'chip-success')}`;
  }
}

export function updateBlindFinderDom(res) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;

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
