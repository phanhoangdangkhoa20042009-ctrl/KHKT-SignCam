/**
 * SignCam Mobile Controller UI
 * Giao diện điều khiển ESP32 từ điện thoại — dùng được trên:
 *   - Android app (Capacitor APK)
 *   - Web browser trên điện thoại (PWA)
 *   - Cùng màn hình web desktop
 */

import { esp32, ESP32Status, ESP32Controller } from '../iot/esp32Controller.js';

export class MobileControllerUI {
  constructor(container) {
    this.container = container;
    this.streamImg = null;
    this._unsubscribers = [];
    this._render();
    this._bindEvents();
  }

  _render() {
    this.container.innerHTML = `
      <div id="mc-root" style="
        font-family: system-ui, sans-serif;
        background: #0f0f0f;
        color: #fff;
        min-height: 100vh;
        padding: 16px;
        max-width: 480px;
        margin: 0 auto;
      ">
        <!-- HEADER -->
        <div style="display:flex; align-items:center; gap:10px; margin-bottom:16px;">
          <div id="mc-status-dot" style="
            width:12px; height:12px; border-radius:50%;
            background:#666; flex-shrink:0;
          "></div>
          <span style="font-size:18px; font-weight:700;">SignCam Controller</span>
          <span id="mc-status-text" style="font-size:12px; color:#888; margin-left:auto;">Chưa kết nối</span>
        </div>

        <!-- KẾT NỐI -->
        <div style="background:#1a1a1a; border-radius:12px; padding:14px; margin-bottom:14px;">
          <label style="font-size:12px; color:#888; display:block; margin-bottom:6px;">ĐỊA CHỈ ESP32 (IP)</label>
          <div style="display:flex; gap:8px;">
            <input id="mc-ip-input" type="text" value="192.168.1." placeholder="192.168.1.xxx"
              style="
                flex:1; background:#2a2a2a; border:1px solid #333; border-radius:8px;
                color:#fff; padding:10px 12px; font-size:15px;
              "
            />
            <button id="mc-scan-btn" style="
              background:#333; border:none; border-radius:8px;
              color:#fff; padding:10px 14px; cursor:pointer; font-size:13px;
            ">🔍 Scan</button>
          </div>
          <button id="mc-connect-btn" style="
            width:100%; margin-top:10px;
            background:#2563eb; border:none; border-radius:8px;
            color:#fff; padding:12px; font-size:15px; font-weight:600; cursor:pointer;
          ">Kết Nối</button>
          <div id="mc-scan-results" style="margin-top:8px; display:none;"></div>
        </div>

        <!-- CAMERA STREAM -->
        <div style="background:#1a1a1a; border-radius:12px; overflow:hidden; margin-bottom:14px; display:none;" id="mc-stream-panel">
          <div style="padding:10px 14px; font-size:12px; color:#888; display:flex; justify-content:space-between; align-items:center;">
            <span>📷 CAMERA LIVE</span>
            <span id="mc-stream-res" style="color:#4ade80;">VGA</span>
          </div>
          <img id="mc-stream-img" style="width:100%; display:block; background:#000;" alt="Camera stream" />
        </div>

        <!-- CONTROLS -->
        <div id="mc-controls" style="display:none;">
          <!-- Camera Resolution -->
          <div style="background:#1a1a1a; border-radius:12px; padding:14px; margin-bottom:14px;">
            <div style="font-size:12px; color:#888; margin-bottom:10px;">ĐỘ PHÂN GIẢI CAMERA</div>
            <div style="display:grid; grid-template-columns:1fr 1fr 1fr 1fr; gap:6px;">
              ${['QVGA','VGA','SVGA','XGA'].map(r => `
                <button class="mc-res-btn" data-res="${r}" style="
                  background:${r==='VGA'?'#2563eb':'#2a2a2a'}; border:none; border-radius:8px;
                  color:#fff; padding:8px; font-size:12px; cursor:pointer;
                ">${r}</button>
              `).join('')}
            </div>
          </div>

          <!-- Camera Quality -->
          <div style="background:#1a1a1a; border-radius:12px; padding:14px; margin-bottom:14px;">
            <div style="font-size:12px; color:#888; margin-bottom:6px;">CHẤT LƯỢNG JPEG <span id="mc-quality-val">12</span>/63</div>
            <input id="mc-quality-slider" type="range" min="4" max="63" value="12" style="width:100%;" />
          </div>

          <!-- LED + Actions -->
          <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:10px; margin-bottom:14px;">
            <button id="mc-led-on" style="
              background:#1a1a1a; border:1px solid #333; border-radius:12px;
              color:#fff; padding:16px 8px; cursor:pointer; font-size:20px; text-align:center;
            ">💡<div style="font-size:11px;color:#888;margin-top:4px;">LED Bật</div></button>
            <button id="mc-led-off" style="
              background:#1a1a1a; border:1px solid #333; border-radius:12px;
              color:#fff; padding:16px 8px; cursor:pointer; font-size:20px; text-align:center;
            ">🔦<div style="font-size:11px;color:#888;margin-top:4px;">LED Tắt</div></button>
            <button id="mc-reboot" style="
              background:#1a1a1a; border:1px solid #7f1d1d; border-radius:12px;
              color:#fff; padding:16px 8px; cursor:pointer; font-size:20px; text-align:center;
            ">🔄<div style="font-size:11px;color:#888;margin-top:4px;">Reboot</div></button>
          </div>

          <!-- Device Status -->
          <div id="mc-device-status" style="
            background:#1a1a1a; border-radius:12px; padding:14px;
            font-size:12px; color:#888; line-height:1.8;
          ">
            Chưa có thông tin thiết bị
          </div>

          <!-- Disconnect -->
          <button id="mc-disconnect-btn" style="
            width:100%; margin-top:12px;
            background:#1a1a1a; border:1px solid #333; border-radius:8px;
            color:#ef4444; padding:12px; font-size:14px; cursor:pointer;
          ">Ngắt kết nối</button>
        </div>
      </div>
    `;
  }

  _bindEvents() {
    const $ = id => document.getElementById(id);

    // Connect
    $('mc-connect-btn').onclick = async () => {
      const ip = $('mc-ip-input').value.trim();
      if (!ip) return;
      $('mc-connect-btn').textContent = 'Đang kết nối...';
      $('mc-connect-btn').disabled = true;
      try {
        await esp32.connect(ip);
        this._onConnected(ip);
      } catch (e) {
        alert('Lỗi: ' + e.message);
        $('mc-connect-btn').textContent = 'Kết Nối';
        $('mc-connect-btn').disabled = false;
      }
    };

    // Scan
    $('mc-scan-btn').onclick = async () => {
      $('mc-scan-btn').textContent = '⏳';
      const results = await ESP32Controller.scanNetwork();
      const panel = $('mc-scan-results');
      panel.style.display = 'block';
      if (results.length === 0) {
        panel.innerHTML = '<div style="color:#888;font-size:12px;">Không tìm thấy thiết bị nào</div>';
      } else {
        panel.innerHTML = results.map(d => `
          <button class="mc-found-device" data-ip="${d.ip}" style="
            display:block; width:100%; text-align:left;
            background:#2a2a2a; border:none; border-radius:8px;
            color:#fff; padding:10px; margin-top:6px; cursor:pointer;
          ">📡 ${d.name || 'SignCam'} — ${d.ip}</button>
        `).join('');
        panel.querySelectorAll('.mc-found-device').forEach(btn => {
          btn.onclick = () => {
            $('mc-ip-input').value = btn.dataset.ip;
            $('mc-connect-btn').click();
          };
        });
      }
      $('mc-scan-btn').textContent = '🔍 Scan';
    };

    // Resolution buttons
    document.querySelectorAll('.mc-res-btn').forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll('.mc-res-btn').forEach(b => b.style.background = '#2a2a2a');
        btn.style.background = '#2563eb';
        esp32.setCameraResolution(btn.dataset.res);
        $('mc-stream-res').textContent = btn.dataset.res;
        // Reload stream
        if (this.streamImg) {
          const src = this.streamImg.src;
          this.streamImg.src = '';
          this.streamImg.src = src;
        }
      };
    });

    // Quality slider
    const slider = $('mc-quality-slider');
    slider.oninput = () => {
      $('mc-quality-val').textContent = slider.value;
      esp32.setCameraQuality(parseInt(slider.value));
    };

    // LED
    $('mc-led-on').onclick = () => esp32.setLed(true);
    $('mc-led-off').onclick = () => esp32.setLed(false);

    // Reboot
    $('mc-reboot').onclick = () => {
      if (confirm('Reboot ESP32?')) esp32.reboot();
    };

    // Disconnect
    $('mc-disconnect-btn').onclick = () => {
      esp32.disconnect();
      this._onDisconnected();
    };

    // ESP32 events
    this._unsubscribers.push(
      esp32.on('status_update', data => this._updateDeviceStatus(data)),
      esp32.on('disconnected', () => this._onDisconnected())
    );
  }

  _onConnected(ip) {
    const $ = id => document.getElementById(id);
    $('mc-status-dot').style.background = '#4ade80';
    $('mc-status-text').textContent = `Đã kết nối ${ip}`;
    $('mc-connect-btn').textContent = 'Đã kết nối ✓';
    $('mc-connect-btn').disabled = true;
    $('mc-stream-panel').style.display = 'block';
    $('mc-controls').style.display = 'block';

    // Start camera stream
    this.streamImg = $('mc-stream-img');
    this.streamImg.src = esp32.getStreamUrl();

    // Request device status
    esp32.requestStatus();
  }

  _onDisconnected() {
    const $ = id => document.getElementById(id);
    $('mc-status-dot').style.background = '#666';
    $('mc-status-text').textContent = 'Chưa kết nối';
    $('mc-connect-btn').textContent = 'Kết Nối';
    $('mc-connect-btn').disabled = false;
    $('mc-stream-panel').style.display = 'none';
    $('mc-controls').style.display = 'none';
    if (this.streamImg) this.streamImg.src = '';
  }

  _updateDeviceStatus(data) {
    const el = document.getElementById('mc-device-status');
    if (!el) return;
    el.innerHTML = `
      <div>🌡️ Nhiệt độ: <strong style="color:#fff">${data.temp ?? '--'}°C</strong></div>
      <div>💾 Heap: <strong style="color:#fff">${((data.heap ?? 0)/1024).toFixed(0)} KB</strong></div>
      <div>📶 WiFi RSSI: <strong style="color:#fff">${data.rssi ?? '--'} dBm</strong></div>
      <div>⏱️ Uptime: <strong style="color:#fff">${data.uptime ?? '--'}s</strong></div>
      <div>📷 Camera: <strong style="color:${data.cam_ok ? '#4ade80':'#ef4444'}">${data.cam_ok ? 'OK' : 'Lỗi'}</strong></div>
    `;
  }

  destroy() {
    this._unsubscribers.forEach(fn => typeof fn === 'function' && fn());
  }
}
