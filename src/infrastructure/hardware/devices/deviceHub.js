/**
 * Device Hub: Trung tâm quản lý trạng thái phần cứng và thiết bị ngoại vi
 * - Theo dõi mức pin (Battery %) từ nguồn Powerbank USB-C (không có Li-Po/TP4056)
 * - Quản lý kết nối BLE và WiFi ESP32
 * - Điều khiển cường độ sáng đèn hồng ngoại (IR LED)
 */

import { WebSocketTransport } from '../transports/wsTransport.js';
import { BleTransport } from '../transports/bleTransport.js';
import { CmdType } from '../protocol.js';

export class DeviceHub {
  constructor() {
    this.wsTransport = new WebSocketTransport();
    this.bleTransport = new BleTransport();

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
      this.state.batteryPercent = parseInt(parts[0], 10) || 85;
      this.state.isCharging = (parts[1] === '1');
      this.state.lastTelemetryTime = Date.now();
      this._notify();
    }
  }

  setIrBrightness(duty) {
    this.state.irDuty = Math.max(0, Math.min(255, duty));
    if (this.state.espConnected) {
      this.wsTransport.send(CmdType.SET_IR, this.state.irDuty.toString());
    }
    if (this.state.bleConnected) {
      this.bleTransport.send(`ir:${this.state.irDuty}`);
    }
    this._notify();
  }

  async connectEsp32(url = 'ws://192.168.4.1:81') {
    const wsUrl = (url && String(url).trim()) || 'ws://192.168.4.1:81';
    try {
      if (this.wsTransport) this.wsTransport.close();
      this.wsTransport = new WebSocketTransport(wsUrl);
      const connected = await new Promise((resolve) => {
        let settled = false;
        const done = (ok) => { if (!settled) { settled = true; resolve(ok); } };
        this.wsTransport.connect(null, (status) => {
          if (status === 'connected') {
            this.state.espConnected = true;
            this._notify();
            done(true);
          } else if (status === 'error' || status === 'disconnected') {
            this.state.espConnected = false;
            this._notify();
            done(false);
          }
        });
        setTimeout(() => done(false), 5000);
      });
      return connected;
    } catch (err) {
      this.state.espConnected = false;
      this._notify();
      return false;
    }
  }

  sendSpeakerCommand(phraseId) {
    if (this.state.espConnected) {
      this.wsTransport.send(CmdType.PLAY_SPEECH, phraseId);
    }
    if (this.state.bleConnected) {
      this.bleTransport.send(`play:${phraseId}`);
    }
  }
}
