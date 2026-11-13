/**
 * 3D Spatial Locus & Directional Verb Agreement Engine for VSL
 * 
 * Bộ Định vị Không gian Ký hiệu 3D & Phân giải Ngữ pháp Động từ Chuyển hướng
 * Cơ sở ngôn ngữ học & toán học (Zero-Hardware, On-Device):
 * - Trong Ngôn ngữ Ký hiệu Việt Nam (VSL) và quốc tế, không gian 3D trước ngực người ký (Sign Space)
 *   được chia thành các Điểm mốc Không gian (Spatial Loci):
 *   + LOCUS_SELF: Bản thân người ký (Ngôi 1 - Tôi / Mình / Em)
 *   + LOCUS_FRONT: Đối phương trực diện (Ngôi 2 - Bạn / Anh / Chị)
 *   + LOCUS_LEFT: Thực thể bên trái (Ngôi 3 - Người A / Bác sĩ / Mẹ)
 *   + LOCUS_RIGHT: Thực thể bên phải (Ngôi 3 - Người B / Bạn Nam / Bạn Hà)
 * 
 * - Cơ chế gán thực thể (Locus Binding):
 *   Khi người dùng chỉ trỏ (Deictic pointing) vào một Locus, thực thể vừa được nhắc tới sẽ được neo (anchor) vào Locus đó.
 * 
 * - Phân giải động từ chuyển hướng (Directional / Agreement Verbs):
 *   Các động từ như 'cho' (give), 'hoi' (ask), 'giup' (help), 'tham' (visit), 'noi_voi' (tell)
 *   có vector chuyển động v = p_end - p_start.
 *   + Subject (Chủ ngữ) = Locus gần p_start nhất
 *   + Object (Tân ngữ) = Locus gần p_end nhất
 *   + Câu hoàn chỉnh: [Chủ ngữ] + [Động từ] + [Tân ngữ]
 * 
 * Thiết kế Zero-GC: Lưu trữ Loci trên Float32Array cố định, tính toán vector khoảng cách Euclidean 3D tối ưu.
 */

export const LocusIds = {
  SELF: 'SELF',       // Ngôi 1 (Ngực người ký)
  FRONT: 'FRONT',     // Ngôi 2 (Đối diện trước mặt)
  LEFT: 'LEFT',       // Ngôi 3 Bên trái
  RIGHT: 'RIGHT'      // Ngôi 3 Bên phải
};

export const DIRECTIONAL_VERBS = new Set([
  'cho',        // Cho / Tặng / Gửi
  'hoi',        // Hỏi
  'giup',       // Giúp đỡ
  'tham',       // Thăm viếng
  'nhin',       // Nhìn / Trông
  'noi_voi',    // Nói với / Bảo
  'day',        // Dạy học
  'moi'         // Mời
]);

export class SpatialLocusTracker {
  /**
   * @param {Object} options
   * @param {number} [options.locusExpiryMs=15000] - Thời gian giải phóng mốc không gian nếu không nhắc lại (15s)
   */
  constructor(options = {}) {
    this.locusExpiryMs = options.locusExpiryMs || 15000;

    // Tọa độ chuẩn 3D của các Loci tương đối so với tâm ngực (mặc định)
    // [x, y, z] trong hệ tọa độ chuẩn hóa (x: sang phải dương, y: xuống dưới dương, z: ra xa dương)
    this.locusCoordinates = {
      [LocusIds.SELF]: new Float32Array([0.0, 0.0, 0.05]),
      [LocusIds.FRONT]: new Float32Array([0.0, 0.0, 0.35]),
      [LocusIds.LEFT]: new Float32Array([-0.25, 0.0, 0.25]),
      [LocusIds.RIGHT]: new Float32Array([0.25, 0.0, 0.25])
    };

    // Bảng neo thực thể: LocusId -> { entityId: string, label: string, timestamp: number }
    this.boundEntities = new Map();

    // Mặc định gán SELF và FRONT cho ngôi 1 và ngôi 2
    this.bindEntity(LocusIds.SELF, 'toi', 'Tôi', 0);
    this.bindEntity(LocusIds.FRONT, 'ban', 'Bạn', 0);
  }

  /**
   * Tính tọa độ tương đối của một điểm so với tâm ngực (Midpoint của 2 vai)
   * @param {{x: number, y: number, z?: number}} point
   * @param {Array<{x: number, y: number, z?: number}>} poseLandmarks
   * @returns {{x: number, y: number, z: number}}
   */
  getChestRelativeCoords(point, poseLandmarks) {
    if (!point) return { x: 0, y: 0, z: 0 };

    let chestX = 0.5;
    let chestY = 0.5;
    let chestZ = 0.0;

    if (poseLandmarks && poseLandmarks.length >= 13) {
      // 11: Left Shoulder, 12: Right Shoulder
      const ls = poseLandmarks[11];
      const rs = poseLandmarks[12];
      if (ls && rs) {
        chestX = (ls.x + rs.x) * 0.5;
        chestY = (ls.y + rs.y) * 0.5;
        chestZ = ((ls.z || 0) + (rs.z || 0)) * 0.5;
      }
    }

    return {
      x: point.x - chestX,
      y: point.y - chestY,
      z: (point.z || 0) - chestZ
    };
  }

  /**
   * Neo một thực thể danh từ vào một mốc không gian
   * @param {string} locusId - SELF, FRONT, LEFT, RIGHT
   * @param {string} entityId - Mã token thực thể (ví dụ: 'nam', 'ha', 'bac_si')
   * @param {string} label - Tên hiển thị (ví dụ: 'Anh Nam', 'Chị Hà')
   * @param {number} timestamp - Thời gian thực hiện cử chỉ
   */
  bindEntity(locusId, entityId, label, timestamp = performance.now()) {
    if (!Object.values(LocusIds).includes(locusId) || !entityId) return;

    this.boundEntities.set(locusId, {
      entityId: entityId.toLowerCase().trim(),
      label: label || entityId,
      timestamp
    });
  }

  /**
   * Lấy thông tin thực thể đang neo tại một Locus
   * @param {string} locusId
   * @param {number} currentTime
   * @returns {{ entityId: string, label: string }|null}
   */
  getEntityAtLocus(locusId, currentTime = performance.now()) {
    const entry = this.boundEntities.get(locusId);
    if (!entry) return null;

    // SELF và FRONT không bao giờ hết hạn
    if (locusId === LocusIds.SELF || locusId === LocusIds.FRONT) {
      return { entityId: entry.entityId, label: entry.label };
    }

    // Các Locus ngôi 3 (LEFT, RIGHT) tự động hết hạn sau locusExpiryMs nếu không dùng
    if (currentTime - entry.timestamp > this.locusExpiryMs) {
      this.boundEntities.delete(locusId);
      return null;
    }

    return { entityId: entry.entityId, label: entry.label };
  }

  /**
   * Tìm Locus không gian gần nhất với một tọa độ 3D
   * @param {{x: number, y: number, z: number}} relCoords - Tọa độ tương đối so với ngực
   * @returns {string} LocusId
   */
  findNearestLocus(relCoords) {
    let nearestLocus = LocusIds.FRONT;
    let minDistance = Infinity;

    for (const [locusId, coords] of Object.entries(this.locusCoordinates)) {
      const dx = relCoords.x - coords[0];
      const dy = relCoords.y - coords[1];
      const dz = relCoords.z - coords[2];
      const dist = Math.hypot(dx, dy, dz);

      if (dist < minDistance) {
        minDistance = dist;
        nearestLocus = locusId;
      }
    }

    return nearestLocus;
  }

  /**
   * Tự động xác định Locus mục tiêu khi người dùng làm cử chỉ chỉ trỏ (Pointing / Deictic)
   * @param {{x: number, y: number, z?: number}} indexFingerTip - Mốc đầu ngón trỏ (Mốc số 8 của bàn tay)
   * @param {Array<{x: number, y: number, z?: number}>} poseLandmarks
   * @returns {string} LocusId
   */
  detectPointingLocus(indexFingerTip, poseLandmarks) {
    const rel = this.getChestRelativeCoords(indexFingerTip, poseLandmarks);
    return this.findNearestLocus(rel);
  }

  /**
   * Phân giải Chủ ngữ - Động từ - Tân ngữ từ quỹ đạo cử chỉ động từ chuyển hướng
   * @param {string} verbToken - Mã động từ (ví dụ 'cho', 'hoi', 'giup')
   * @param {{x: number, y: number, z?: number}} startPoint - Tọa độ bắt đầu vung tay
   * @param {{x: number, y: number, z?: number}} endPoint - Tọa độ kết thúc vung tay
   * @param {Array<{x: number, y: number, z?: number}>} poseLandmarks
   * @param {number} timestamp
   * @returns {{
   *   isDirectional: boolean,
   *   verb: string,
   *   subjectLocus: string,
   *   objectLocus: string,
   *   subject: { entityId: string, label: string },
   *   object: { entityId: string, label: string },
   *   synthesizedSentence: string
   * }}
   */
  resolveDirectionalAgreement(verbToken, startPoint, endPoint, poseLandmarks, timestamp = performance.now()) {
    const cleanVerb = verbToken ? verbToken.toLowerCase().trim() : '';

    if (!DIRECTIONAL_VERBS.has(cleanVerb) || !startPoint || !endPoint) {
      return {
        isDirectional: false,
        verb: cleanVerb,
        subjectLocus: LocusIds.SELF,
        objectLocus: LocusIds.FRONT,
        subject: { entityId: 'toi', label: 'Tôi' },
        object: { entityId: 'ban', label: 'Bạn' },
        synthesizedSentence: ''
      };
    }

    // Tọa độ tương đối điểm bắt đầu và kết thúc
    const relStart = this.getChestRelativeCoords(startPoint, poseLandmarks);
    const relEnd = this.getChestRelativeCoords(endPoint, poseLandmarks);

    // Xác định Locus xuất phát (Chủ ngữ) và Locus kết thúc (Tân ngữ)
    let subjectLocus = this.findNearestLocus(relStart);
    let objectLocus = this.findNearestLocus(relEnd);

    // Tránh trường hợp chủ ngữ trùng tân ngữ do sai số nhỏ:
    // Nếu trùng, dựa vào vector chuyển động dz hoặc dx để phân định
    if (subjectLocus === objectLocus) {
      if (relEnd.z > relStart.z + 0.10) {
        subjectLocus = LocusIds.SELF;
        objectLocus = LocusIds.FRONT;
      } else if (relStart.z > relEnd.z + 0.10) {
        subjectLocus = LocusIds.FRONT;
        objectLocus = LocusIds.SELF;
      } else if (relEnd.x > relStart.x + 0.10) {
        subjectLocus = LocusIds.LEFT;
        objectLocus = LocusIds.RIGHT;
      } else if (relStart.x > relEnd.x + 0.10) {
        subjectLocus = LocusIds.RIGHT;
        objectLocus = LocusIds.LEFT;
      }
    }

    // Lấy tên thực thể được neo
    const subjEntity = this.getEntityAtLocus(subjectLocus, timestamp) || { entityId: 'toi', label: 'Tôi' };
    const objEntity = this.getEntityAtLocus(objectLocus, timestamp) || { entityId: 'ban', label: 'Bạn' };

    // Sinh câu tiếng Việt hoàn chỉnh có đầy đủ Chủ ngữ - Vị ngữ - Tân ngữ
    const verbSpokenMap = {
      cho: 'cho',
      hoi: 'hỏi',
      giup: 'giúp đỡ',
      tham: 'đến thăm',
      nhin: 'nhìn',
      noi_voi: 'nói với',
      day: 'dạy học cho',
      moi: 'mời'
    };
    const verbSpoken = verbSpokenMap[cleanVerb] || cleanVerb;
    const sentence = `${subjEntity.label} ${verbSpoken} ${objEntity.label}!`;

    return {
      isDirectional: true,
      verb: cleanVerb,
      subjectLocus,
      objectLocus,
      subject: subjEntity,
      object: objEntity,
      synthesizedSentence: sentence
    };
  }

  /**
   * Xóa sạch các thực thể đã neo
   */
  clear() {
    this.boundEntities.clear();
    this.bindEntity(LocusIds.SELF, 'toi', 'Tôi', 0);
    this.bindEntity(LocusIds.FRONT, 'ban', 'Bạn', 0);
  }
}
