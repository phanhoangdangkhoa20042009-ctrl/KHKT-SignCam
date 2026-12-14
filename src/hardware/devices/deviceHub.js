/**
 * Device Hub: Trung tâm quản lý trạng thái phần cứng và thiết bị ngoại vi
 * - Theo dõi mức pin (Battery %) từ nguồn Powerbank USB-C (không có Li-Po/TP4056)
 * - Quản lý kết nối BLE và WiFi ESP32
 * - Điều khiển cường độ sáng đèn hồng ngoại (IR LED)
 */

import { WebSocketTransport } from '../transports/wsTransport.js';
import { BleTransport } from '../transports/bleTransport.js';
import { CmdType, encodeCommand } from '../protocol.js';

export class DeviceHub {
  constructor(options = {}) {
    this.wsTransport = new WebSocketTransport();
    this.bleTransport = new BleTransport();
    this._sharedCameraMgr = options.cameraManager || null;
    this._unsubscribeSharedWsText = null;

    this.state = {
      batteryPercent: 85,
      isCharging: false,
      irDuty: 128,
      espConnected: false,
      bleConnected: false,
      lastTelemetryTime: 0
    };

    this.listeners = new Set();
  }

  /**
   * Gắn CameraManager dùng chung 1 kết nối WebSocket cổng 81 duy nhất (D4),
   * tránh mở thêm socket thứ 2 kéo thừa JPEG trên ESP32.
   */
  attachCameraManager(cameraManager) {
    if (this._unsubscribeSharedWsText) {
      this._unsubscribeSharedWsText();
      this._unsubscribeSharedWsText = null;
    }
    this._sharedCameraMgr = cameraManager || null;
    if (this._sharedCameraMgr && typeof this._sharedCameraMgr.addWsTextListener === 'function') {
      this._unsubscribeSharedWsText = this._sharedCameraMgr.addWsTextListener((msg) => {
        this._handleEspTextMessage(msg);
      });
    }
    if (this._sharedCameraMgr && typeof this._sharedCameraMgr.isEsp32WsConnected === 'function' && this._sharedCameraMgr.isEsp32WsConnected()) {
      this.state.espConnected = true;
      this._notify();
    }
  }

  _handleEspTextMessage(msg) {
    if (typeof msg !== 'string') return;
    if (msg.startsWith('bat:')) {
      this._handleBleMessage(msg);
    }
  }

  _sendEspCommand(cmd, payload = '') {
    if (this._sharedCameraMgr && typeof this._sharedCameraMgr.isEsp32WsConnected === 'function' && this._sharedCameraMgr.isEsp32WsConnected()) {
      return this._sharedCameraMgr.sendWsText(encodeCommand(cmd, payload));
    }
    if (this.state.espConnected && this.wsTransport && this.wsTransport.isConnected) {
      this.wsTransport.send(cmd, payload);
      return true;
    }
    return false;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify() {
    this.listeners.forEach(fn => fn(this.state));
  }

  async connectBle() {
    const success = await this.bleTransport.connect(
      (data) => this._handleBleMessage(data),
      (status) => {
        this.state.bleConnected = (status === 'connected');
        this._notify();
      }
    );
    return success;
  }

  _handleBleMessage(msg) {
    if (msg.startsWith('bat:')) {
      const parts = msg.slice(4).split(',');
      const parsed = parseInt(parts[0], 10);
      this.state.batteryPercent = Number.isFinite(parsed) ? parsed : 85;
      this.state.isCharging = (parts[1] === '1');
      this.state.lastTelemetryTime = Date.now();
      this._notify();
    }
  }

  setIrBrightness(duty) {
    this.state.irDuty = Math.max(0, Math.min(255, duty));
    if (this.state.espConnected || this._sharedCameraMgr?.isEsp32WsConnected?.()) {
      this._sendEspCommand(CmdType.SET_IR, this.state.irDuty.toString());
    }
    if (this.state.bleConnected) {
      this.bleTransport.send(`ir:${this.state.irDuty}`);
    }
    this._notify();
  }

  async connectEsp32(url = 'ws://192.168.4.1:81', options = {}) {
    const wsUrl = (url && String(url).trim()) || 'ws://192.168.4.1:81';
    const onFrame = typeof options.onFrame === 'function' ? options.onFrame : null;

    if (options.cameraManager) {
      this.attachCameraManager(options.cameraManager);
    }

    // D4 / E8: Nếu CameraManager đã mở sẵn WS cổng 81, tái sử dụng trực tiếp — KHÔNG mở socket thứ 2!
    if (
      !onFrame &&
      this._sharedCameraMgr &&
      typeof this._sharedCameraMgr.isEsp32WsConnected === 'function' &&
      this._sharedCameraMgr.isEsp32WsConnected()
    ) {
      this.state.espConnected = true;
      this._notify();
      return true;
    }

    // E8: Khi không có callback nhận ảnh (onFrame === null), KHÔNG mở luồng thứ 2 kéo JPEG ('f')
    // Nếu caller muốn kênh điều khiển thuần (allowControlOnlyWs !== false), wsTransport sẽ chạy chế độ control-only không gửi 'f'.
    if (!onFrame && options.allowControlOnlyWs === false) {
      return false;
    }

    try {
      if (this.wsTransport) this.wsTransport.close();
      this.wsTransport = new WebSocketTransport(wsUrl);
      const connected = await new Promise((resolve) => {
        let settled = false;
        let timeoutId = null;
        const done = (ok) => {
          if (!settled) {
            settled = true;
            if (timeoutId !== null) {
              clearTimeout(timeoutId);
              timeoutId = null;
            }
            resolve(ok);
          }
        };
        this.wsTransport.connect(onFrame, (status) => {
          if (status === 'connected') {
            this.state.espConnected = true;
            this._notify();
            done(true);
          } else if (status === 'error' || status === 'disconnected') {
            this.state.espConnected = false;
            this._notify();
            done(false);
          } else {
            this._handleEspTextMessage(status);
          }
        });
        timeoutId = setTimeout(() => {
          timeoutId = null;
          if (!settled) {
            this.wsTransport?.close();
            this.state.espConnected = false;
            this._notify();
            done(false);
          }
        }, 5000);
      });
      return connected;
    } catch (err) {
      this.state.espConnected = false;
      this._notify();
      return false;
    }
  }

  sendSpeakerCommand(phraseId) {
    if (this.state.espConnected || this._sharedCameraMgr?.isEsp32WsConnected?.()) {
      this._sendEspCommand(CmdType.PLAY_SPEECH, phraseId);
    }
    if (this.state.bleConnected) {
      this.bleTransport.send(`play:${phraseId}`);
    }
  }
}
