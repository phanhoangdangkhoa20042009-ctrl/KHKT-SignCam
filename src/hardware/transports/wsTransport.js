/**
 * WebSocket Transport: Kết nối truyền luồng ảnh và lệnh điều khiển với ESP32-S3 qua WiFi SoftAP
 */

import { encodeCommand, CmdType } from '../protocol.js';

export class WebSocketTransport {
  constructor(url = 'ws://192.168.4.1:81') {
    this.url = url;
    this.ws = null;
    this.isConnected = false;
    this.onFrameCallback = null;
    this.onStatusCallback = null;
  }

  connect(onFrame, onStatus) {
    this.onFrameCallback = onFrame;
    this.onStatusCallback = onStatus;

    try {
      this.ws = new WebSocket(this.url);
      this.ws.binaryType = 'blob';

      this.ws.onopen = () => {
        this.isConnected = true;
        if (this.onStatusCallback) this.onStatusCallback('connected');
        // Chỉ yêu cầu khung hình JPEG khi thực sự có onFrameCallback (chế độ stream camera)
        if (typeof this.onFrameCallback === 'function') {
          this.send(CmdType.PULL_FRAME);
        }
      };

      this.ws.onmessage = async (ev) => {
        if (typeof ev.data !== 'string') {
          if (typeof this.onFrameCallback === 'function') {
            this.onFrameCallback(ev.data);
            // Chỉ kéo frame tiếp theo sau khi nhận binary JPEG hợp lệ và onFrame còn hoạt động
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
              this.send(CmdType.PULL_FRAME);
            }
          }
          return;
        }

        // Tin nhắn văn bản (bot:ack:*, PONG, OK, status:*, bat:*) KHÔNG BAO GIỜ kích hoạt kéo frame 'f'
        if (this.onStatusCallback) {
          this.onStatusCallback(ev.data);
        }
      };

      this.ws.onerror = (err) => {
        this.isConnected = false;
        if (this.onStatusCallback) this.onStatusCallback('error');
      };

      this.ws.onclose = () => {
        this.isConnected = false;
        if (this.onStatusCallback) this.onStatusCallback('disconnected');
      };
    } catch (err) {
      if (this.onStatusCallback) this.onStatusCallback('error');
    }
  }

  send(cmd, payload = '') {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(encodeCommand(cmd, payload));
    }
  }

  close() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.isConnected = false;
  }
}
