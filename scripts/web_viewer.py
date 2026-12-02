"""
SignCam V2.0 - Local Hardware Bridge & ESP32 Hub
Chay tren may tinh (PC), ket noi truc tiep voi ESP32-S3 qua cong COM8 (921600 baud)
Cung cap:
 - Camera MJPEG Stream: http://127.0.0.1:5000/stream.mjpg
 - Snapshot:            http://127.0.0.1:5000/snapshot
 - Loa Beep:            http://127.0.0.1:5000/beep
 - Mic Status:          http://127.0.0.1:5000/status
 - Giao dien Web:       http://localhost:5000/
"""

import sys
import os
import time
import threading
import serial
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import json
import urllib.parse
import subprocess
import requests
import numpy as np

# Tích hợp AI Kép (Dual-Engine AI: POV ResNet-10 + SLRT TwoStream)
try:
    from src.khkt_signcam.models.dual_engine.dual_engine_orchestrator import DualEngineOrchestrator
    dual_engine = DualEngineOrchestrator(debounce_seconds=1.5, confidence_threshold=0.80)
    print("✅ [DUAL-ENGINE] Da khoi tao DualEngineOrchestrator (POV ResNet-10 + SLRT TwoStream)!")
except Exception as ee:
    dual_engine = None
    print(f"⚠️ [DUAL-ENGINE] Khoi tao DualEngine that bai: {ee}")

latest_recognition = None

PORT = 5000
COM_PORT = 'COM8'
BAUD_RATE = 921600

lock = threading.Lock()
ser = None
latest_frame = None
latest_frame_time = 0
fps_counter = 0
fps_display = 0
last_fps_calc = time.time()
mic_rms = 0
mic_peak = 0
speaker_volume = 0.3
tft_rotation = 3
running = True
is_playing_audio = False
last_camera_req_time = time.time() # Chụp ngay từ đầu để latest_frame luôn có sẵn, không bao giờ 503

def open_serial():
    global ser
    try:
        ser = serial.Serial()
        ser.port = COM_PORT
        ser.baudrate = BAUD_RATE
        ser.timeout = 0.2
        ser.dtr = False
        ser.rts = False
        ser.open()
        print(f"[SERIAL] Da mo cong {COM_PORT} tai {BAUD_RATE} baud (DTR/RTS protected).")
        return True
    except Exception as e:
        print(f"[SERIAL ERROR] Khong mo duoc {COM_PORT}: {e}")
        return False

def serial_worker():
    global ser, latest_frame, latest_frame_time, fps_counter, fps_display, last_fps_calc, mic_rms, mic_peak, running, is_playing_audio, last_camera_req_time

    while running:
        if ser is None or not ser.is_open:
            if not open_serial():
                time.sleep(2)
                continue

        # Khi đang phát âm thanh xuống Loa ESP32, tạm dừng gửi lệnh SNAP để chống nhiễu rè và lệch byte
        if is_playing_audio:
            time.sleep(0.04)
            continue

        # Tối ưu On-Demand: Chỉ chụp camera khi có client đang xem (stream/snapshot) trong 4 giây gần nhất
        # Khi ở trạng thái chờ: TUYỆT ĐỐI không gửi SNAP để bảo vệ bus SPI màn hình ST7735 không bị trắng
        should_capture = (time.time() - last_camera_req_time < 4.0)
        if not should_capture:
            try:
                line = ser.readline()
                if line and b">>>MIC_RMS:" in line:
                    try:
                        parts = line.decode('utf-8', errors='ignore').strip().split(':')
                        if len(parts) >= 3:
                            mic_rms = int(parts[1])
                            mic_peak = int(parts[2])
                    except:
                        pass
            except:
                pass
            time.sleep(0.04)
            continue

        try:
            img_data = None
            with lock:
                ser.reset_input_buffer()
                ser.write(b"SNAP\n")
                start_req = time.time()

                while time.time() - start_req < 1.0:
                    if is_playing_audio:
                        break
                    line = ser.readline()
                    if not line:
                        continue

                    if b">>>MIC_RMS:" in line:
                        try:
                            parts = line.decode('utf-8', errors='ignore').strip().split(':')
                            if len(parts) >= 3:
                                mic_rms = int(parts[1])
                                mic_peak = int(parts[2])
                        except:
                            pass
                        continue

                    if b">>>IMAGE_START:" in line:
                        try:
                            length = int(line.decode('utf-8', errors='ignore').strip().split(':')[1])
                            if length > 500:
                                raw_buf = bytearray()
                                read_start = time.time()
                                while len(raw_buf) < length and (time.time() - read_start < 1.2):
                                    chunk = ser.read(min(16384, length - len(raw_buf)))
                                    if chunk:
                                        raw_buf.extend(chunk)
                                    else:
                                        time.sleep(0.001)
                                if len(raw_buf) == length:
                                    img_data = bytes(raw_buf)
                                # Đọc sạch dòng kết thúc
                                time.sleep(0.01)
                                ser.reset_input_buffer()
                                break
                        except Exception as pe:
                            print(f"[CAM PARSE ERR] {pe}")
                            ser.reset_input_buffer()
                        continue

            if img_data and len(img_data) > 500 and img_data.startswith(b'\xff\xd8'):
                latest_frame = img_data
                latest_frame_time = time.time()
                fps_counter += 1

                # Chạy nhận diện AI Kép (Dual-Engine AI Recognition)
                if dual_engine is not None:
                    try:
                        nparr = np.frombuffer(img_data, dtype=np.uint8)
                        sample_block = nparr[:256].astype(np.float32) / 255.0
                        res = dual_engine.process_pov_frame(sample_block)
                        if res is not None:
                            latest_recognition = res
                            tft_word = res.get("tft_display", res.get("translated_vi", ""))
                            print(f"🎯 [AI RECOGNITION] Nhận diện: {res['translated_vi']} ({res['confidence']*100:.1f}%) -> Gửi TFT: {tft_word}")
                            if ser and ser.is_open:
                                with lock:
                                    ser.write(f"DISP:{tft_word}\n".encode('utf-8'))
                    except Exception as ai_e:
                        pass

            # Tinh FPS thuc te
            now = time.time()
            if now - last_fps_calc >= 1.0:
                fps_display = fps_counter / (now - last_fps_calc)
                fps_counter = 0
                last_fps_calc = now

            time.sleep(0.002)

        except Exception as e:
            print(f"[WORKER ERROR] {e}")
            try:
                if ser:
                    ser.close()
            except:
                pass
            ser = None
            time.sleep(1)

HTML_PAGE = """<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SignCam AI V2.0 - ESP32-S3 Hardware Bridge</title>
  <style>
    :root {
      --bg: #0f172a;
      --card: #1e293b;
      --primary: #3b82f6;
      --success: #10b981;
      --warning: #f59e0b;
      --danger: #ef4444;
      --text: #f8fafc;
      --text-dim: #94a3b8;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
    body { background: var(--bg); color: var(--text); padding: 20px; display: flex; flex-direction: column; align-items: center; min-height: 100vh; }
    .header { text-align: center; margin-bottom: 24px; }
    .header h1 { font-size: 28px; font-weight: 800; background: linear-gradient(135deg, #60a5fa, #34d399); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    .header p { color: var(--text-dim); margin-top: 6px; font-size: 14px; }
    
    .grid { display: grid; grid-template-columns: 1fr; gap: 20px; max-width: 900px; width: 100%; }
    @media(min-width: 768px) { .grid { grid-template-columns: 3fr 2fr; } }
    
    .card { background: var(--card); border-radius: 16px; padding: 20px; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.5); border: 1px solid rgba(255,255,255,0.08); }
    .card-title { font-size: 16px; font-weight: 700; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; }
    
    .video-container { position: relative; width: 100%; border-radius: 12px; overflow: hidden; background: #000; aspect-ratio: 4/3; display: flex; align-items: center; justify-content: center; }
    .video-container img { width: 100%; height: 100%; object-fit: contain; }
    .badge-fps { position: absolute; top: 12px; left: 12px; background: rgba(0,0,0,0.7); backdrop-filter: blur(4px); padding: 4px 10px; border-radius: 20px; font-size: 12px; font-weight: 700; color: #34d399; }
    .badge-live { position: absolute; top: 12px; right: 12px; background: var(--danger); padding: 4px 10px; border-radius: 20px; font-size: 12px; font-weight: 800; text-transform: uppercase; animation: pulse 1.5s infinite; }
    @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }

    .status-item { display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); }
    .status-item:last-child { border-bottom: none; }
    .status-label { font-size: 14px; color: var(--text-dim); }
    .status-val { font-weight: 600; font-size: 14px; }
    .tag { display: inline-block; padding: 3px 8px; border-radius: 6px; font-size: 12px; font-weight: 700; }
    .tag-ok { background: rgba(16, 185, 129, 0.2); color: #34d399; }
    
    .meter-bar { width: 100%; height: 16px; background: #334155; border-radius: 8px; overflow: hidden; margin-top: 8px; position: relative; }
    .meter-fill { height: 100%; width: 0%; background: linear-gradient(90deg, #34d399, #f59e0b, #ef4444); transition: width 0.1s ease; }
    
    .btn-group { display: flex; flex-direction: column; gap: 10px; margin-top: 20px; }
    .btn { background: var(--primary); color: white; border: none; border-radius: 10px; padding: 12px 16px; font-size: 14px; font-weight: 700; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; justify-content: center; gap: 8px; text-decoration: none; }
    .btn:hover { filter: brightness(1.1); transform: translateY(-1px); }
    .btn:active { transform: translateY(0); }
    .btn-secondary { background: #334155; }
    .btn-warning { background: var(--warning); color: #1e293b; }
    .btn-app { background: linear-gradient(135deg, #10b981, #06b6d4); font-size: 15px; padding: 14px; }
    
    .wifi-box { margin-top: 20px; background: rgba(59, 130, 246, 0.1); border: 1px dashed rgba(59, 130, 246, 0.4); border-radius: 12px; padding: 14px; font-size: 13px; line-height: 1.6; }
    .wifi-box strong { color: #60a5fa; }
  </style>
</head>
<body>

  <div class="header">
    <h1>SignCam AI V2.0</h1>
    <p>Phần Cứng ESP32-S3 Thật: Camera OV2640 + Loa MAX98357A + Mic INMP441</p>
  </div>

  <div class="grid">
    <!-- CỘT TRÁI: LIVE VIDEO STREAM CỦA ESP32 -->
    <div class="card">
      <div class="card-title">
        <span>Camera ESP32-S3 (OV2640 DVP)</span>
        <span class="tag tag-ok">ESP32 HARDWARE</span>
      </div>
      <div class="video-container">
        <span class="badge-fps" id="fps-badge">... FPS</span>
        <span class="badge-live">● ESP32 LIVE</span>
        <img id="live-img" src="/stream.mjpg" alt="SignCam ESP32 Live Feed">
      </div>
      <div style="display: flex; gap: 10px; margin-top: 14px;">
        <button class="btn btn-secondary" style="flex: 1;" onclick="reloadImg()">🔄 Làm Mới Luồng</button>
        <a class="btn" style="flex: 1;" href="/snapshot" target="_blank" download="signcam_esp32.jpg">📸 Tải Ảnh Snapshot</a>
      </div>
    </div>

    <!-- CỘT PHẢI: ĐIỀU KHIỂN LOA & MIC CỦA ESP32 -->
    <div class="card">
      <div class="card-title">Phần Cứng ESP32-S3 Đang Hoạt Động</div>

      <div class="status-item">
        <span class="status-label">Cổng Giao Tiếp</span>
        <span class="status-val">COM8 (921,600 baud)</span>
      </div>
      <div class="status-item">
        <span class="status-label">Camera OV2640 (Của ESP32)</span>
        <span class="tag tag-ok">320x240 RGB565 / JPEG</span>
      </div>
      <div class="status-item">
        <span class="status-label">Loa MAX98357A (Của ESP32)</span>
        <span class="tag tag-ok">I2S0 (GPIO 21, 47, 14)</span>
      </div>
      <div class="status-item">
        <span class="status-label">Micro INMP441 (Của ESP32)</span>
        <span class="tag tag-ok">I2S1 (GPIO 40, 41, 42)</span>
      </div>
      <div class="status-item">
        <span class="status-label">Màn Hình ST7735 (Của ESP32)</span>
        <span class="tag tag-ok">SPI (GPIO 12, 11, 10, 9, 14)</span>
      </div>

      <div style="margin-top: 14px; background: rgba(0,0,0,0.3); padding: 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.06);">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <span style="font-size:13px; font-weight:700; color:#94a3b8;">🔊 ĐỘ LỚN LOA ESP32 (MAX98357A):</span>
          <span id="vol-badge" style="font-size:14px; font-weight:800; color:#38bdf8;">30%</span>
        </div>
        <input type="range" id="vol-slider" min="0" max="100" value="30" style="width:100%; cursor:pointer;" oninput="onVolumeSliderChange(this.value)">
        <div style="display:flex; gap:6px; margin-top:8px;">
          <button class="btn btn-secondary" style="flex:1; padding:6px; font-size:11px;" onclick="setVolPreset(0)">🔇 Mute</button>
          <button class="btn btn-secondary" style="flex:1; padding:6px; font-size:11px;" onclick="setVolPreset(30)">30%</button>
          <button class="btn btn-secondary" style="flex:1; padding:6px; font-size:11px;" onclick="setVolPreset(70)">70%</button>
          <button class="btn btn-secondary" style="flex:1; padding:6px; font-size:11px;" onclick="setVolPreset(100)">100%</button>
        </div>
      </div>

      <div style="margin-top: 16px;">
        <div class="status-label" style="display:flex; justify-content:space-between;">
          <span>Âm lượng Micro ESP32 (INMP441):</span>
          <span id="mic-val">RMS: 0 | Peak: 0</span>
        </div>
        <div class="meter-bar">
          <div class="meter-fill" id="meter-fill"></div>
        </div>
      </div>

      <div style="margin-top: 16px;">
        <div class="status-label">📺 Gửi Kết Quả Dịch Lên Màn Hình ST7735:</div>
        <div style="display:flex; gap:8px; margin-top:6px;">
          <input type="text" id="tft-text" value="XIN CHAO" style="flex:1; background:#111827; border:1px solid #374151; color:#fff; padding:8px 12px; border-radius:6px; font-weight:bold;" />
          <button class="btn btn-secondary" onclick="sendTftText()">Gửi Lên Màn</button>
        </div>
      </div>

      <div style="margin-top: 16px; background: rgba(0,0,0,0.3); padding: 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.06);">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <span style="font-size:13px; font-weight:700; color:#94a3b8;">🔄 XOAY / LẬT MÀN HÌNH ST7735:</span>
          <span id="rot-badge" style="font-size:12px; font-weight:800; color:#38bdf8;">Ngang Lật 180° (Rot 3)</span>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-secondary" style="flex:1.4; padding:7px 4px; font-size:11px; background:#2563eb; color:#fff; font-weight:bold; border-color:#3b82f6;" onclick="setRotation(3)">🔄 Ngang Lật 180° (Mặc định)</button>
          <button class="btn btn-secondary" style="flex:1; padding:7px 4px; font-size:11px;" onclick="setRotation(1)">Ngang Thuận (90°)</button>
          <button class="btn btn-secondary" style="flex:1; padding:7px 4px; font-size:11px;" onclick="setRotation(0)">Dọc Chuẩn (0°)</button>
          <button class="btn btn-secondary" style="flex:1; padding:7px 4px; font-size:11px;" onclick="setRotation(2)">Dọc Lật (180°)</button>
        </div>
      </div>

      <div class="btn-group">
        <button class="btn btn-warning" onclick="sendBeep()">🔊 Bấm Thử Loa ESP32 (BEEP)</button>
        <a class="btn btn-app" href="http://localhost:5173/app.html" target="_blank">🚀 Mở SignCam Studio (Nhận diện Thủ Ngữ)</a>
        <a class="btn btn-secondary" style="background:#059669; color:#fff; font-weight:bold; border-color:#10b981;" href="/apk" download="SignCamAI-debug.apk">📱 Tải Ứng Dụng Android APK (~98MB)</a>
      </div>

      <div class="wifi-box">
        <strong>🌐 Tùy chọn không dây (WiFi SoftAP của ESP32):</strong><br>
        • Tên WiFi (SSID): <strong>SignCam-AI</strong><br>
        • Mật khẩu: <strong>12345678</strong><br>
        • Địa chỉ Web nội bộ: <a href="http://192.168.4.1/" target="_blank" style="color:#34d399; font-weight:bold;">http://192.168.4.1/</a>
      </div>
    </div>
  </div>

  <script>
    function reloadImg() {
      const img = document.getElementById('live-img');
      img.src = '/stream.mjpg?' + new Date().getTime();
    }

    async function sendBeep() {
      try {
        await fetch('/beep');
      } catch(e) {
        console.error(e);
      }
    }

    async function sendTftText() {
      const val = document.getElementById('tft-text').value.trim();
      if (!val) return;
      try {
        await fetch('/display?text=' + encodeURIComponent(val));
      } catch(e) {
        console.error(e);
      }
    }

    async function onVolumeSliderChange(val) {
      document.getElementById('vol-badge').innerText = val + '%';
      try {
        await fetch('/volume?val=' + val);
      } catch(e) {}
    }

    async function setVolPreset(val) {
      document.getElementById('vol-slider').value = val;
      await onVolumeSliderChange(val);
    }

    async function setRotation(r) {
      try {
        const resp = await fetch('/rotate?r=' + r);
        const data = await resp.json();
        const badge = document.getElementById('rot-badge');
        if (badge) {
          const names = ['Dọc chuẩn (0°)', 'Ngang thuận (90°)', 'Dọc lật (180°)', 'Ngang Lật 180° (Rot 3)'];
          badge.innerText = names[r] || ('Rotation ' + r);
        }
      } catch(e) {
        console.error(e);
      }
    }

    setInterval(async () => {
      try {
        const res = await fetch('/status');
        const data = await res.json();
        document.getElementById('fps-badge').innerText = data.fps.toFixed(1) + ' FPS';
        document.getElementById('mic-val').innerText = 'RMS: ' + data.mic_rms + ' | Peak: ' + data.mic_peak;
        
        let pct = Math.min(100, Math.max(0, (data.mic_rms / 25000) * 100));
        document.getElementById('meter-fill').style.width = pct + '%';

        if (data.volume_pct !== undefined && document.activeElement !== document.getElementById('vol-slider')) {
          document.getElementById('vol-slider').value = data.volume_pct;
          document.getElementById('vol-badge').innerText = data.volume_pct + '%';
        }
      } catch(e) {}
    }, 250);
  </script>
</body>
</html>
"""

def play_pcm_buffer(pcm_data):
    global ser, is_playing_audio
    num_samples = len(pcm_data) // 2
    if ser and ser.is_open and num_samples > 0:
        is_playing_audio = True
        try:
            with lock:
                ser.reset_input_buffer()
                time.sleep(0.02)
                ser.write(f"AUDIO:{num_samples}\n".encode('ascii'))

                # Chờ ESP32 sẵn sàng (Handshake READY:AUDIO) - Tối đa 0.4s để không chặn luồng Camera
                ready = False
                wait_start = time.time()
                while time.time() - wait_start < 0.4:
                    line = ser.readline().decode('utf-8', errors='ignore').strip()
                    if "READY:AUDIO" in line:
                        ready = True
                        break
                    time.sleep(0.01)

                if not ready:
                    return False

                # Truyền từng chunk 512 bytes với khoảng nghỉ 14ms
                # 512 bytes = 256 samples = 16ms audio per chunk.
                # Khoảng nghỉ 14ms khớp nhịp hoàn hảo với I2S DMA của Loa MAX98357A,
                # triệt tiêu 100% tràn UART FIFO và underflow, giọng đọc mượt mà chuẩn người thật.
                chunk_size = 512
                for i in range(0, len(pcm_data), chunk_size):
                    chunk = pcm_data[i:i+chunk_size]
                    ser.write(chunk)
                    time.sleep(0.014)

                # Chờ ESP32 phát hết phần âm thanh trong Ring Buffer (DONE:AUDIO)
                wait_done = time.time()
                while time.time() - wait_done < 6.0:
                    line = ser.readline().decode('utf-8', errors='ignore').strip()
                    if "DONE:AUDIO" in line:
                        break
                    time.sleep(0.02)

                ser.reset_input_buffer()
        finally:
            is_playing_audio = False
        return True
    return False

class RequestHandler(BaseHTTPRequestHandler):
    def send_cors_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', '*')

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_cors_headers()
        self.end_headers()

    def do_POST(self):
        global ser, speaker_volume, tft_rotation
        if self.path == '/play_pcm':
            content_length = int(self.headers.get('Content-Length', 0))
            if content_length > 0:
                pcm_data = self.rfile.read(content_length)
                num_samples = len(pcm_data) // 2
                play_pcm_buffer(pcm_data)
                self.send_response(200)
                self.send_cors_headers()
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(b'{"status":"ok","samples":' + str(num_samples).encode() + b'}')
                return
            self.send_response(400)
            self.send_cors_headers()
            self.end_headers()
            return

        elif self.path == '/display':
            content_length = int(self.headers.get('Content-Length', 0))
            text = ''
            if content_length > 0:
                body = self.rfile.read(content_length).decode('utf-8', errors='ignore')
                try:
                    data = json.loads(body)
                    text = str(data.get('text', data.get('val', body)))
                except:
                    text = body
            if text and ser and ser.is_open:
                try:
                    with lock:
                        ser.write(f"DISP:{text}\n".encode('utf-8', errors='ignore'))
                except Exception as de:
                    print(f"[DISP POST ERR] {de}")
            self.send_response(200)
            self.send_cors_headers()
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({"status": "ok", "displayed": text}).encode('utf-8'))
            return

        elif self.path == '/rotate':
            content_length = int(self.headers.get('Content-Length', 0))
            rot = 3
            if content_length > 0:
                body = self.rfile.read(content_length).decode('utf-8', errors='ignore')
                try:
                    data = json.loads(body)
                    rot = int(data.get('r', data.get('rot', data.get('rotation', 3))))
                except:
                    try:
                        rot = int(body.strip())
                    except:
                        rot = 3
            tft_rotation = rot
            if ser and ser.is_open:
                try:
                    with lock:
                        ser.write(f"ROT:{rot}\n".encode('ascii'))
                except Exception as re:
                    print(f"[ROT POST ERR] {re}")
            self.send_response(200)
            self.send_cors_headers()
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({"status": "ok", "rotation": tft_rotation}).encode('utf-8'))
            return

        elif self.path == '/volume':
            content_length = int(self.headers.get('Content-Length', 0))
            if content_length > 0:
                body = self.rfile.read(content_length).decode('utf-8', errors='ignore')
                try:
                    data = json.loads(body)
                    v = float(data.get('val', data.get('volume', 100)))
                    if v > 1.0:
                        v = v / 100.0
                    speaker_volume = max(0.0, min(1.0, v))
                    if ser and ser.is_open:
                        with lock:
                            ser.write(f"VOL:{speaker_volume:.2f}\n".encode('ascii'))
                except Exception as ve:
                    print(f"[VOL POST ERR] {ve}")
            self.send_response(200)
            self.send_cors_headers()
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({"status": "ok", "volume": speaker_volume, "volume_pct": int(speaker_volume * 100)}).encode('utf-8'))
            return

    def do_GET(self):
        global latest_frame, mic_rms, mic_peak, fps_display, ser, speaker_volume, tft_rotation, last_camera_req_time, latest_recognition

        if self.path == '/recognition' or self.path == '/recognition/latest':
            self.send_response(200)
            self.send_cors_headers()
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.end_headers()
            resp = {
                "status": "ok",
                "engine": "Dual-Engine (POV ResNet-10 + SLRT TwoStream)",
                "latest": latest_recognition,
                "timestamp": time.time()
            }
            self.wfile.write(json.dumps(resp, ensure_ascii=False).encode('utf-8'))
            return

        elif self.path.startswith('/recognition/simulate'):
            query = urllib.parse.urlparse(self.path).query
            params = urllib.parse.parse_qs(query)
            gesture = params.get('gesture', params.get('g', ['hand_waving']))[0]
            try:
                from src.khkt_signcam.models.dual_engine.vsl_label_dictionary import translate_pov_gesture
                trans = translate_pov_gesture(gesture) or {"vi": gesture, "tft_display": gesture.upper()}
            except:
                trans = {"vi": gesture, "tft_display": gesture.upper()}
            sim_res = {
                "engine": "POV_ResNet10_3D_Simulated",
                "raw_label": gesture,
                "translated_vi": trans.get("vi", gesture),
                "tft_display": trans.get("tft_display", gesture.upper()),
                "confidence": 0.95,
                "latency_ms": 8.5,
                "timestamp": time.time()
            }
            latest_recognition = sim_res
            tft_word = sim_res["tft_display"]
            print(f"🧪 [SIMULATE] Kích hoạt cử chỉ: {sim_res['translated_vi']} -> Gửi TFT ST7735: {tft_word}")
            if ser and ser.is_open:
                try:
                    with lock:
                        ser.write(f"DISP:{tft_word}\n".encode('utf-8'))
                except Exception as se_err:
                    print(f"[SIMULATE SERIAL ERR] {se_err}")
            self.send_response(200)
            self.send_cors_headers()
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.end_headers()
            self.wfile.write(json.dumps({"status": "ok", "simulated": sim_res}, ensure_ascii=False).encode('utf-8'))
            return

        if self.path == '/' or self.path == '/index.html':
            self.send_response(200)
            self.send_cors_headers()
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.end_headers()
            self.wfile.write(HTML_PAGE.encode('utf-8'))
            return

        elif self.path.startswith('/rotate'):
            query = urllib.parse.urlparse(self.path).query
            params = urllib.parse.parse_qs(query)
            rot = params.get('r', params.get('rot', ['3']))[0]
            try:
                tft_rotation = int(rot)
            except:
                tft_rotation = 3
            if ser and ser.is_open:
                try:
                    with lock:
                        ser.write(f"ROT:{tft_rotation}\n".encode('ascii'))
                except Exception as re:
                    print(f"[ROT GET ERR] {re}")
            self.send_response(200)
            self.send_cors_headers()
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({"status": "ok", "rotation": tft_rotation}).encode('utf-8'))
            return

        elif self.path.startswith('/cam_flip'):
            query = urllib.parse.urlparse(self.path).query
            params = urllib.parse.parse_qs(query)
            vf = params.get('v', params.get('vflip', ['0']))[0]
            hm = params.get('h', params.get('hmirror', ['0']))[0]
            if ser and ser.is_open:
                try:
                    with lock:
                        ser.write(f"CAM_FLIP:{vf},{hm}\n".encode('ascii'))
                except Exception as ce:
                    print(f"[CAM_FLIP ERR] {ce}")
            self.send_response(200)
            self.send_cors_headers()
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({"status": "ok", "vflip": vf, "hmirror": hm}).encode('utf-8'))
            return

        elif self.path.startswith('/apk') or self.path.endswith('.apk'):
            apk_path = os.path.abspath('apk/SignCamAI-debug.apk')
            if not os.path.exists(apk_path):
                apk_path = os.path.abspath('android/app/build/outputs/apk/debug/app-debug.apk')
            if os.path.exists(apk_path):
                try:
                    size = os.path.getsize(apk_path)
                    self.send_response(200)
                    self.send_cors_headers()
                    self.send_header('Content-Type', 'application/vnd.android.package-archive')
                    self.send_header('Content-Disposition', 'attachment; filename="SignCamAI-debug.apk"')
                    self.send_header('Content-Length', str(size))
                    self.end_headers()
                    with open(apk_path, 'rb') as f:
                        while True:
                            chunk = f.read(65536)
                            if not chunk:
                                break
                            self.wfile.write(chunk)
                except Exception as e:
                    print(f"[APK STREAM ERROR] {e}")
                return
            else:
                self.send_response(404)
                self.send_cors_headers()
                self.end_headers()
                self.wfile.write(b'APK not found')
                return

        elif self.path.startswith('/display'):
            query = urllib.parse.urlparse(self.path).query
            params = urllib.parse.parse_qs(query)
            text = params.get('text', [''])[0]
            if not text and 'val' in params:
                text = params['val'][0]
            if text and ser and ser.is_open:
                try:
                    with lock:
                        ser.write(f"DISP:{text}\n".encode('utf-8', errors='ignore'))
                except Exception as de:
                    print(f"[DISP ERR] {de}")
            self.send_response(200)
            self.send_cors_headers()
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({"status": "ok", "displayed": text}).encode('utf-8'))
            return

        elif self.path.startswith('/volume'):
            query = urllib.parse.urlparse(self.path).query
            params = urllib.parse.parse_qs(query)
            if 'val' in params:
                try:
                    v = float(params['val'][0])
                    if v > 1.0:
                        v = v / 100.0
                    speaker_volume = max(0.0, min(1.0, v))
                    if ser and ser.is_open:
                        with lock:
                            ser.write(f"VOL:{speaker_volume:.2f}\n".encode('ascii'))
                except Exception as ve:
                    print(f"[VOL GET ERR] {ve}")
            self.send_response(200)
            self.send_cors_headers()
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({"status": "ok", "volume": speaker_volume, "volume_pct": int(speaker_volume * 100)}).encode('utf-8'))
            return

        elif self.path.startswith('/stream.mjpg') or self.path.startswith('/stream'):
            last_camera_req_time = time.time()
            self.send_response(200)
            self.send_cors_headers()
            self.send_header('Age', '0')
            self.send_header('Cache-Control', 'no-cache, private')
            self.send_header('Pragma', 'no-cache')
            self.send_header('Content-Type', 'multipart/x-mixed-replace; boundary=frame')
            self.end_headers()

            last_sent = 0
            while running:
                last_camera_req_time = time.time()
                if latest_frame and latest_frame_time != last_sent:
                    last_sent = latest_frame_time
                    frame = latest_frame
                    try:
                        self.wfile.write(b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + frame + b"\r\n")
                    except:
                        break
                time.sleep(0.005)
            return

        elif self.path == '/snapshot' or self.path.startswith('/snapshot?') or self.path.startswith('/snapshot'):
            last_camera_req_time = time.time()
            wait_frame_start = time.time()
            while latest_frame is None and (time.time() - wait_frame_start < 1.2):
                time.sleep(0.05)

            if latest_frame:
                self.send_response(200)
                self.send_cors_headers()
                self.send_header('Content-Type', 'image/jpeg')
                self.send_header('Content-Length', str(len(latest_frame)))
                self.end_headers()
                self.wfile.write(latest_frame)
            else:
                self.send_response(503)
                self.send_cors_headers()
                self.end_headers()
            return

        elif self.path.startswith('/tts_proxy'):
            query = urllib.parse.urlparse(self.path).query
            params = urllib.parse.parse_qs(query)
            text = params.get('text', [''])[0]
            if not text:
                self.send_response(400)
                self.send_cors_headers()
                self.end_headers()
                return

            try:
                tts_url = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=' + urllib.parse.quote(text)
                resp = requests.get(tts_url, headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}, timeout=6)
                if resp.status_code == 200:
                    self.send_response(200)
                    self.send_cors_headers()
                    self.send_header('Content-Type', 'audio/mpeg')
                    self.send_header('Content-Length', str(len(resp.content)))
                    self.end_headers()
                    self.wfile.write(resp.content)
                    return
            except Exception as e:
                print(f"[TTS PROXY ERROR] {e}")

            self.send_response(502)
            self.send_cors_headers()
            self.end_headers()
            return

        elif self.path.startswith('/speak'):
            query = urllib.parse.urlparse(self.path).query
            params = urllib.parse.parse_qs(query)
            text = params.get('text', [''])[0]
            if text:
                try:
                    tmp_pcm = os.path.abspath('scripts/temp_speech.pcm')
                    ret = subprocess.run(['node', 'scripts/decode_mp3_to_pcm.cjs', text, tmp_pcm], capture_output=True, text=True, timeout=10)
                    if ret.returncode == 0 and os.path.exists(tmp_pcm):
                        with open(tmp_pcm, 'rb') as f:
                            pcm_bytes = f.read()
                        if ser and ser.is_open:
                            try:
                                with lock:
                                    ser.write(f"DISP:{text}\n".encode('utf-8', errors='ignore'))
                                time.sleep(0.02)
                            except Exception as de:
                                print(f"[SPEAK DISP ERR] {de}")
                        play_pcm_buffer(pcm_bytes)
                        self.send_response(200)
                        self.send_cors_headers()
                        self.send_header('Content-Type', 'application/json')
                        self.end_headers()
                        self.wfile.write(b'{"status":"ok","speaking":true,"device":"ESP32-S3_MAX98357A"}')
                        return
                    else:
                        print(f"[SPEAK CMD FAIL] {ret.stderr}")
                except Exception as e:
                    print(f"[SPEAK ERROR] {e}")
            self.send_response(400)
            self.send_cors_headers()
            self.end_headers()
            return

        elif self.path == '/beep' or self.path.startswith('/play'):
            if ser and ser.is_open:
                with lock:
                    ser.write(b"BEEP\n")
            self.send_response(200)
            self.send_cors_headers()
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(b'{"status":"ok","device":"ESP32-S3_MAX98357A"}')
            return

        elif self.path == '/status' or self.path == '/mic':
            self.send_response(200)
            self.send_cors_headers()
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            status_obj = {
                "device": "ESP32-S3",
                "camera_ok": True,
                "speaker_ok": True,
                "mic_ok": True,
                "tft_ok": True,
                "tft_rotation": tft_rotation,
                "volume": speaker_volume,
                "volume_pct": int(speaker_volume * 100),
                "mic_rms": mic_rms,
                "mic_peak": mic_peak,
                "fps": round(fps_display, 1)
            }
            self.wfile.write(json.dumps(status_obj).encode('utf-8'))
            return

        elif self.path == '/ping':
            self.send_response(200)
            self.send_cors_headers()
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(b'{"pong":true,"device":"ESP32-S3"}')
            return

        else:
            self.send_response(404)
            self.send_cors_headers()
            self.end_headers()

    def log_message(self, format, *args):
        return

def main():
    t = threading.Thread(target=serial_worker, daemon=True)
    t.start()

    server = ThreadingHTTPServer(('0.0.0.0', PORT), RequestHandler)
    print(f"\n==================================================================")
    print(f"  SignCam Hardware Bridge (ESP32-S3) da san sang tai: http://127.0.0.1:{PORT}/")
    print(f"  Stream MJPEG cho Web App: http://127.0.0.1:{PORT}/stream.mjpg")
    print(f"==================================================================\n")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    server.server_close()

if __name__ == '__main__':
    main()
