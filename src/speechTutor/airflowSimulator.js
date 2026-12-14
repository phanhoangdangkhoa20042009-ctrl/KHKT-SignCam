/**
 * Vocal Airflow & Phonetic Aerodynamics Simulator
 * Mô phỏng Khí động học Luồng hơi Phát âm dành cho Người Khiếm Thính (Zero-Hardware)
 * 
 * Mô hình toán học Stevens Vocal Tract Aerodynamics:
 * - Ước lượng áp suất khoang miệng P_oral(t) dựa trên RMS mic và độ nén môi
 * - Tính vận tốc hạt khí v_air(t) = sqrt(2 * P_oral / rho_air)
 * - Phân loại 5 chế độ luồng khí động học: PLOSIVE_BURST, FRICATIVE_JET, NASAL_FLOW, VOCALIC_PLUME, IDLE
 * - Hệ thống hạt Zero-GC chạy trên Float32Array đệm phẳng cố định
 */

export const AirflowRegime = {
  IDLE: 'IDLE',
  PLOSIVE_BURST: 'PLOSIVE_BURST', // Âm bật hơi mạnh: /p/, /t/, /k/, /b/, /d/
  FRICATIVE_JET: 'FRICATIVE_JET', // Âm xát tia hẹp: /s/, /x/, /f/, /v/
  NASAL_FLOW: 'NASAL_FLOW',       // Âm mũi thoát cánh mũi: /m/, /n/, /ng/
  VOCALIC_PLUME: 'VOCALIC_PLUME'  // Luồng khí hình nón mở rộng: /a/, /o/, /u/, /e/, /i/
};

const AIR_DENSITY = 1.225; // kg/m^3 (Mật độ không khí tiêu chuẩn)
const MAX_PARTICLES = 120; // Số hạt khí động học tối đa trong hệ thống
const STRIDE = 6;          // Mỗi hạt chiếm 6 float: [x, y, vx, vy, life, maxLife]

export class AirflowSimulator {
  constructor(options = {}) {
    this.maxParticles = options.maxParticles || MAX_PARTICLES;
    
    // Bộ nhớ đệm hạt phẳng cố định Zero-GC (Flat TypedArray Buffer)
    // Cấu trúc: [x, y, vx, vy, life, maxLife]
    this.particles = new Float32Array(this.maxParticles * STRIDE);
    this.activeParticleCount = 0;

    // Trạng thái khí động học
    this.currentRegime = AirflowRegime.IDLE;
    this.oralPressure = 0; // Pascal
    this.airVelocity = 0;  // m/s
    this.turbulence = 0;

    // Bộ nhớ đệm phát hiện nén áp suất âm bật (Plosive compression tracking)
    this.wasMouthClosed = false;
    this.closedDurationMs = 0;
    this.lastTimestamp = 0;

    // Tọa độ nguồn phát luồng khí (gốc miệng và cánh mũi)
    this.sourceOrigin = { x: 0.5, y: 0.65 };
    this.nasalOriginLeft = { x: 0.48, y: 0.58 };
    this.nasalOriginRight = { x: 0.52, y: 0.58 };
  }

  /**
   * Tính toán các chỉ số âm học từ buffer thời gian thực của microphone
   * @param {Float32Array} audioBuffer - Mảng mẫu PCM float [-1.0, 1.0]
   * @returns {{ rms: number, zcr: number }}
   */
  static analyzeAudioMetrics(audioBuffer) {
    if (!audioBuffer || audioBuffer.length === 0) {
      return { rms: 0, zcr: 0 };
    }

    let sumSquare = 0;
    let zeroCrossings = 0;
    const len = audioBuffer.length;

    for (let i = 0; i < len; i++) {
      const val = audioBuffer[i];
      sumSquare += val * val;
      if (i > 0 && ((audioBuffer[i] >= 0 && audioBuffer[i - 1] < 0) || (audioBuffer[i] < 0 && audioBuffer[i - 1] >= 0))) {
        zeroCrossings++;
      }
    }

    const rms = Math.sqrt(sumSquare / len);
    const zcr = zeroCrossings / len;

    return {
      rms: Number.isFinite(rms) ? rms : 0,
      zcr: Number.isFinite(zcr) ? zcr : 0
    };
  }

  /**
   * Cập nhật mô hình khí động học từ dữ liệu thị giác và âm thanh
   * @param {Object} mouthMetrics - Chỉ số khẩu hình từ mouthAnalyzer { openRatio, isMouthClosed, jawOpening, lipStretch }
   * @param {{ rms: number, zcr: number }} audioMetrics - Chỉ số âm thanh micro
   * @param {Object|null} landmarks - Danh sách mốc FaceMesh chuẩn hóa
   * @param {number} timestamp - Thời gian hiện tại (ms)
   */
  update(mouthMetrics, audioMetrics, landmarks = null, timestamp = 0) {
    const dt = this.lastTimestamp > 0 ? Math.min(66, Math.max(1, timestamp - this.lastTimestamp)) : 16.6;
    this.lastTimestamp = timestamp;

    const rms = (audioMetrics && Number.isFinite(audioMetrics.rms)) ? audioMetrics.rms : 0;
    const zcr = (audioMetrics && Number.isFinite(audioMetrics.zcr)) ? audioMetrics.zcr : 0;
    const openRatio = (mouthMetrics && Number.isFinite(mouthMetrics.openRatio)) ? mouthMetrics.openRatio : 0;
    const isMouthClosed = mouthMetrics ? Boolean(mouthMetrics.isMouthClosed) : (openRatio < 0.08);
    const lipStretch = (mouthMetrics && Number.isFinite(mouthMetrics.lipStretch)) ? mouthMetrics.lipStretch : 0;

    // Cập nhật vị trí nguồn phát khí từ FaceMesh
    if (landmarks && landmarks.length >= 300) {
      const upper = landmarks[13];
      const lower = landmarks[14];
      if (upper && lower && upper.x !== undefined && lower.x !== undefined) {
        this.sourceOrigin.x = (upper.x + lower.x) * 0.5;
        this.sourceOrigin.y = (upper.y + lower.y) * 0.5;
      }
      const noseL = landmarks[48] || landmarks[102];
      const noseR = landmarks[278] || landmarks[331];
      if (noseL && noseR && noseL.x !== undefined && noseR.x !== undefined) {
        this.nasalOriginLeft.x = noseL.x;
        this.nasalOriginLeft.y = noseL.y;
        this.nasalOriginRight.x = noseR.x;
        this.nasalOriginRight.y = noseR.y;
      }
    }

    // 1. Phân loại chế độ khí động học (Aerodynamic Regime Classification)
    if (rms < 0.012) {
      this.currentRegime = AirflowRegime.IDLE;
      this.oralPressure = 0;
      this.airVelocity = 0;
    } else if (isMouthClosed) {
      // Môi khép kín nhưng có âm thanh rung thanh quản -> Âm mũi (/m/, /n/)
      this.currentRegime = AirflowRegime.NASAL_FLOW;
      this.oralPressure = Math.min(180, rms * 800);
      this.closedDurationMs += dt;
    } else {
      // Miệng mở và có âm thanh
      if (this.wasMouthClosed && this.closedDurationMs >= 60 && rms > 0.04) {
        // Nén môi rồi bật mở mạnh -> Âm nổ Plosive Burst (/p/, /t/, /b/)
        this.currentRegime = AirflowRegime.PLOSIVE_BURST;
        this.oralPressure = Math.min(450, rms * 2200 + 120);
        this.closedDurationMs = 0;
      } else if (openRatio <= 0.35 && (zcr > 0.18 || lipStretch > 0.35)) {
        // Khẩu hình dẹt hẹp và tần số xát cao -> Âm xát Fricative Jet (/s/, /x/, /f/)
        this.currentRegime = AirflowRegime.FRICATIVE_JET;
        this.oralPressure = Math.min(260, rms * 1100);
        this.closedDurationMs = 0;
      } else {
        // Miệng mở tự nhiên -> Luồng khí nguyên âm Vocalic Plume (/a/, /o/, /u/)
        this.currentRegime = AirflowRegime.VOCALIC_PLUME;
        this.oralPressure = Math.min(190, rms * 850);
        this.closedDurationMs = 0;
      }
    }

    this.wasMouthClosed = isMouthClosed;
    if (!isMouthClosed && this.currentRegime !== AirflowRegime.PLOSIVE_BURST) {
      this.closedDurationMs = Math.max(0, this.closedDurationMs - dt * 2);
    }

    // 2. Tính vận tốc dòng khí theo Bernoulli: v = sqrt(2 * P_oral / rho)
    const rawVel = Math.sqrt((2 * Math.max(0, this.oralPressure)) / AIR_DENSITY);
    this.airVelocity = Number.isFinite(rawVel) ? rawVel : 0;

    // 3. Cập nhật vị trí các hạt khí động học hiện có (Zero-GC Physics Step)
    const dtSeconds = dt / 1000;
    let aliveCount = 0;

    for (let i = 0; i < this.activeParticleCount; i++) {
      const idx = i * STRIDE;
      const life = this.particles[idx + 4] - dt;

      if (life > 0) {
        // Hạt còn sống -> cập nhật tọa độ
        this.particles[idx] += this.particles[idx + 2] * dtSeconds; // x += vx * dt
        this.particles[idx + 1] += this.particles[idx + 3] * dtSeconds; // y += vy * dt
        this.particles[idx + 4] = life;

        // Nếu cần dồn hạt để giữ mảng liên tục
        if (aliveCount !== i) {
          const targetIdx = aliveCount * STRIDE;
          for (let k = 0; k < STRIDE; k++) {
            this.particles[targetIdx + k] = this.particles[idx + k];
          }
        }
        aliveCount++;
      }
    }
    this.activeParticleCount = aliveCount;

    // 4. Sinh hạt mới (Particle Emission) tương ứng với chế độ khí động học
    if (this.currentRegime !== AirflowRegime.IDLE && this.airVelocity > 1.0) {
      this._emitParticles(this.currentRegime, this.airVelocity);
    }

    return {
      regime: this.currentRegime,
      oralPressure: this.oralPressure,
      airVelocity: this.airVelocity,
      particleCount: this.activeParticleCount
    };
  }

  /**
   * Sinh các hạt khí động học vào mảng Zero-GC
   */
  _emitParticles(regime, velocity) {
    let spawnCount = 2;
    let baseSpeed = velocity * 0.04;
    let spreadAngle = 0.35; // radians
    let lifetimeMs = 450;
    let originX = this.sourceOrigin.x;
    let originY = this.sourceOrigin.y;

    if (regime === AirflowRegime.PLOSIVE_BURST) {
      spawnCount = 7;
      baseSpeed = velocity * 0.08;
      spreadAngle = 0.75;
      lifetimeMs = 600;
    } else if (regime === AirflowRegime.FRICATIVE_JET) {
      spawnCount = 4;
      baseSpeed = velocity * 0.06;
      spreadAngle = 0.15; // Tia hẹp tập trung
      lifetimeMs = 500;
    } else if (regime === AirflowRegime.NASAL_FLOW) {
      spawnCount = 2;
      baseSpeed = velocity * 0.025;
      spreadAngle = 0.4;
      lifetimeMs = 380;
    }

    const availableSlots = this.maxParticles - this.activeParticleCount;
    const toSpawn = Math.min(spawnCount, availableSlots);

    for (let i = 0; i < toSpawn; i++) {
      const idx = (this.activeParticleCount + i) * STRIDE;
      
      // Chọn nguồn phát hạt (miệng hoặc mũi)
      if (regime === AirflowRegime.NASAL_FLOW) {
        const useLeft = (i % 2 === 0);
        originX = useLeft ? this.nasalOriginLeft.x : this.nasalOriginRight.x;
        originY = useLeft ? this.nasalOriginLeft.y : this.nasalOriginRight.y;
      }

      // Góc phụt: hướng ra phía trước và hơi chếch xuống
      const angle = (Math.PI / 2) + (Math.random() - 0.5) * spreadAngle;
      const speed = baseSpeed * (0.8 + Math.random() * 0.4);

      this.particles[idx] = originX + (Math.random() - 0.5) * 0.02; // x
      this.particles[idx + 1] = originY;                            // y
      this.particles[idx + 2] = Math.cos(angle) * speed;            // vx
      this.particles[idx + 3] = Math.sin(angle) * speed;            // vy
      this.particles[idx + 4] = lifetimeMs;                         // life
      this.particles[idx + 5] = lifetimeMs;                         // maxLife
    }

    this.activeParticleCount += toSpawn;
  }

  /**
   * Reset hệ thống hạt về trạng thái tĩnh
   */
  reset() {
    this.activeParticleCount = 0;
    this.currentRegime = AirflowRegime.IDLE;
    this.oralPressure = 0;
    this.airVelocity = 0;
    this.closedDurationMs = 0;
    this.wasMouthClosed = false;
  }
}
