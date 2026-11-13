/**
 * Web Bluetooth Transport (Nordic UART Service - NUS)
 * Kết nối không dây trực tiếp từ điện thoại / máy tính tới ESP32-S3 qua BLE:
 * - Truyền nhận dữ liệu pin (battery %) từ nguồn Powerbank USB-C (không có Li-Po/TP4056)
 * - Gửi lệnh phát âm qua loa I2S
 * - Nhận tín hiệu điều khiển cảm biến cử chỉ
 */

const NUS_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const NUS_RX_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9e'; // Write
const NUS_TX_UUID = '6e400003-b5a3-f393-e0a9-e50e24dcca9e'; // Notify

export class BleTransport {
  constructor() {
    this.device = null;
    this.server = null;
    this.rxChar = null;
    this.txChar = null;
    this.isConnected = false;
    this.onDataCallback = null;
    this.onStatusCallback = null;
  }

  isSupported() {
    return Boolean(navigator.bluetooth);
  }

  async connect(onData, onStatus) {
    if (!this.isSupported()) {
      throw new Error('Trình duyệt hiện tại không hỗ trợ Web Bluetooth API.');
    }

    this.onDataCallback = onData;
    this.onStatusCallback = onStatus;

    try {
      this.device = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: 'SignCam' }, { namePrefix: 'ESP32' }],
        optionalServices: [NUS_SERVICE_UUID, 'battery_service']
      });

      this.device.addEventListener('gattserverdisconnected', () => {
        this.isConnected = false;
        if (this.onStatusCallback) this.onStatusCallback('disconnected');
      });

      this.server = await this.device.gatt.connect();
      const service = await this.server.getPrimaryService(NUS_SERVICE_UUID);

      this.rxChar = await service.getCharacteristic(NUS_RX_UUID);
      this.txChar = await service.getCharacteristic(NUS_TX_UUID);

      await this.txChar.startNotifications();
      this.txChar.addEventListener('characteristicvaluechanged', (event) => {
        const val = event.target.value;
        const text = new TextDecoder().decode(val);
        if (this.onDataCallback) this.onDataCallback(text);
      });

      this.isConnected = true;
      if (this.onStatusCallback) this.onStatusCallback('connected');
      return true;
    } catch (err) {
      this.isConnected = false;
      if (this.onStatusCallback) this.onStatusCallback('error');
      throw err;
    }
  }

  async send(text) {
    if (!this.isConnected || !this.rxChar) return;
    try {
      const data = new TextEncoder().encode(text + '\n');
      await this.rxChar.writeValue(data);
    } catch (e) {
      console.warn('Lỗi gửi lệnh qua BLE:', e);
    }
  }

  disconnect() {
    if (this.device && this.device.gatt.connected) {
      this.device.gatt.disconnect();
    }
    this.isConnected = false;
  }
}
