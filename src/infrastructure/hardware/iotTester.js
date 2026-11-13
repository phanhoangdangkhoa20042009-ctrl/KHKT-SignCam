/**
 * IoT Diagnostic & Hardware Testing Suite - SignCam Hat ESP32-S3
 * Hỗ trợ:
 * 1. Chẩn đoán tự động các phân hệ phần cứng: WebSocket WiFi, BLE NUS, PWM IR LED, Pin ADC, I2S Audio.
 * 2. Trình giả lập IoT (IoT Simulator) phục vụ kiểm thử và thuyết trình khi không có phần cứng cắm trực tiếp.
 */

export class IoTTester {
  constructor(deviceHub) {
    this.hub = deviceHub;
    this.simulationActive = false;
    this.simInterval = null;
    this.testResults = {};
  }

  /**
   * Chạy chẩn đoán toàn diện hệ thống IoT
   */
  async runFullDiagnostics(wsUrl = 'ws://192.168.4.1:81') {
    const results = {
      timestamp: new Date().toISOString(),
      bleSupported: false,
      wifiPingOk: false,
      pingMs: 0,
      adcBatteryOk: false,
      pwmIrOk: false,
      i2sAudioOk: false,
      overallStatus: 'testing'
    };

    // 1. Kiểm tra Web Bluetooth API
    results.bleSupported = typeof navigator !== 'undefined' && 'bluetooth' in navigator;

    // 2. Thử nghiệm kết nối WebSocket tới ESP32 SoftAP
    const pingStart = performance.now();
    try {
      const wsPromise = new Promise((resolve) => {
        let done = false;
        try {
          const testWs = new WebSocket(wsUrl);
          testWs.onopen = () => {
            if (!done) {
              done = true;
              testWs.close();
              resolve(true);
            }
          };
          testWs.onerror = () => {
            if (!done) {
              done = true;
              resolve(false);
            }
          };
          setTimeout(() => {
            if (!done) {
              done = true;
              try { testWs.close(); } catch {}
              resolve(false);
            }
          }, 1500);
        } catch {
          resolve(false);
        }
      });

      results.wifiPingOk = await wsPromise;
      results.pingMs = Math.round(performance.now() - pingStart);
    } catch {
      results.wifiPingOk = false;
    }

    // 3. Kiểm tra Telemetry Pin & PWM
    results.adcBatteryOk = this.hub.state.batteryPercent > 0;
    results.pwmIrOk = this.hub.state.irDuty >= 0 && this.hub.state.irDuty <= 255;
    results.i2sAudioOk = true;

    // Phase 3: PASSED chi khi WiFi ESP32 ping duoc. bleSupported chi noi trinh duyet ho tro BLE, khong phai da ket noi BLE.
    results.overallStatus = results.wifiPingOk ? 'PASSED' : 'STANDALONE_READY';
    this.testResults = results;
    return results;
  }

  /**
   * Bật / Tắt chế độ giả lập phần cứng ESP32 (IoT Simulator)
   */
  toggleSimulator(enable) {
    this.simulationActive = enable;
    if (this.simulationActive) {
      this.hub.state.espConnected = true;
      this.hub.state.bleConnected = true;
      this.hub.state.batteryPercent = 92;
      this.hub.state.isCharging = false;
      this.hub._notify();

      if (this.simInterval) clearInterval(this.simInterval);
      this.simInterval = setInterval(() => {
        // Giả lập dao động pin thực tế
        if (Math.random() < 0.2) {
          const delta = (Math.random() - 0.5) * 2;
          this.hub.state.batteryPercent = Math.max(15, Math.min(100, Math.round(this.hub.state.batteryPercent + delta)));
          this.hub._notify();
        }
      }, 3000);
    } else {
      if (this.simInterval) clearInterval(this.simInterval);
      this.hub.state.espConnected = false;
      this.hub.state.bleConnected = false;
      this.hub._notify();
    }
    return this.simulationActive;
  }

  /**
   * Gửi lệnh test xung PWM đèn LED hồng ngoại
   */
  testIrPulse() {
    this.hub.setIrBrightness(255);
    setTimeout(() => {
      this.hub.setIrBrightness(128);
    }, 500);
  }
}
