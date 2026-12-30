/**
 * SignCam Mobile Controller UI
 * Giao diện điều khiển ESP32 từ điện thoại — dùng được trên:
 *   - Android app (Capacitor APK)
 *   - Web browser trên điện thoại (PWA)
 *   - Cùng màn hình web desktop
 */

import {
  rpi4Edge as esp32,
  Rpi4EdgeStatus as ESP32Status,
  Rpi4EdgeController as ESP32Controller
} from '../hardware/rpi4Controller.js';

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
      <div id="mc-root" class="mc-root">
        <!-- HEADER -->
        <div class="mc-header">
          <div id="mc-status-dot" class="mc-status-dot"></div>
          <span class="mc-title">SignCam Controller</span>
          <span id="mc-status-text" class="mc-status-text">Chưa kết nối</span>
        </div>

        <!-- KẾT NỐI -->
        <div class="mc-card">
          <label for="mc-ip-input" class="mc-label">ĐỊA CHỈ RASPBERRY PI 4B / EDGE (IP HOẶC MDNS)</label>
          <div class="mc-input-row">
            <input id="mc-ip-input" class="mc-input" type="text" value="signcam.local" placeholder="signcam.local hoặc 192.168.4.1" aria-label="Địa chỉ IP hoặc mDNS thiết bị Raspberry Pi 4B" />
            <button type="button" id="mc-scan-btn" class="mc-scan-btn" aria-label="Tự tìm thiết bị SignCam trong mạng" aria-busy="false">🔍 Tự tìm Pi</button>
          </div>
          <button type="button" id="mc-connect-btn" class="mc-connect-btn">Kết Nối</button>
          <div id="mc-scan-results" class="mc-scan-results" style="display:none;"></div>
        </div>

        <!-- LIVE HARDWARE HEALTH (5 SUBSYSTEMS) -->
        <div id="mc-hw-health" class="mc-card mc-hw-health" style="display:none;" aria-live="polite">
          <div class="mc-label">TRẠNG THÁI PHẦN CỨNG RPI4B (5 PHÂN HỆ)</div>
          <div id="mc-hw-badges" class="mc-hw-badges"></div>
        </div>

        <!-- CAMERA STREAM -->
        <div class="mc-card mc-stream-panel" id="mc-stream-panel" style="display:none;">
          <div class="mc-stream-header">
            <span>📷 OV5647 4:3 LIVE</span>
            <span id="mc-stream-res" class="mc-stream-res">VGA</span>
          </div>
          <img id="mc-stream-img" class="mc-stream-img" alt="Camera stream" />
        </div>

        <!-- CONTROLS -->
        <div id="mc-controls" style="display:none;">
          <!-- Camera Resolution -->
          <div class="mc-card">
            <div class="mc-label">CHẾ ĐỘ FULL FOV 4:3 (OV5647)</div>
            <div class="mc-res-grid">
              ${['QVGA','VGA','SXGA_43'].map(r => `
                <button type="button" class="mc-res-btn${r==='VGA'?' active':''}" data-res="${r}">${r}</button>
              `).join('')}
            </div>
          </div>

          <!-- Camera Quality -->
          <div class="mc-card">
            <label class="mc-label" for="mc-quality-slider">CHẤT LƯỢNG JPEG <span id="mc-quality-val">75</span>%</label>
            <input id="mc-quality-slider" class="dsp-range-control" type="range" min="30" max="95" value="75" aria-label="Chất lượng ảnh JPEG" style="width:100%;" />
          </div>

          <!-- SQLite <-> IndexedDB Sync -->
          <div class="mc-card">
            <div class="mc-label">CSDL MẪU VSL (SQLITE ↔ WEB)</div>
            <button type="button" id="mc-sync-db-btn" class="mc-connect-btn">🔄 Đồng bộ CSDL Mẫu Ký Hiệu</button>
            <div id="mc-sync-status" class="mc-status-text" style="margin-top:0.4rem;">Sẵn sàng đồng bộ cục bộ</div>
          </div>

          <!-- LED + Actions -->
          <div class="mc-actions-grid">
            <button type="button" id="mc-led-on" class="mc-action-tile">💡<div class="mc-action-sub">LED Bật</div></button>
            <button type="button" id="mc-led-off" class="mc-action-tile">🔦<div class="mc-action-sub">LED Tắt</div></button>
            <button type="button" id="mc-reboot" class="mc-action-tile mc-action-danger">🔄<div class="mc-action-sub">Reboot</div></button>
          </div>

          <!-- Device Status -->
          <div id="mc-device-status" class="mc-card mc-device-status">
            Chưa có thông tin thiết bị
          </div>

          <!-- Disconnect -->
          <button type="button" id="mc-disconnect-btn" class="mc-disconnect-btn">Ngắt kết nối</button>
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

    // Scan / Auto-Discover (signcam.local -> 192.168.4.1 -> localhost -> subnet scan)
    $('mc-scan-btn').onclick = async () => {
      const scanBtn = $('mc-scan-btn');
      scanBtn.setAttribute('aria-busy', 'true');
      scanBtn.textContent = '⏳';
      try {
        const discovered = await esp32.autoDiscover();
        const results = discovered
          ? [{ ip: discovered.host, name: discovered.name, version: discovered.version, health: discovered.health }]
          : await ESP32Controller.scanNetwork();
        const panel = $('mc-scan-results');
        panel.style.display = 'block';
        panel.textContent = '';
        if (results.length === 0) {
          const emptyMsg = document.createElement('div');
          emptyMsg.className = 'mc-empty-msg';
          emptyMsg.textContent = 'Không tìm thấy SignCam Pi 4B (thử kết nối Wi-Fi SignCam-AI)';
          panel.appendChild(emptyMsg);
        } else {
          results.forEach(d => {
            const safeIp = String(d?.ip ?? '');
            const safeName = String(d?.name || 'SignCam');
            if (d?.health) {
              this._updateHardwareHealth(d.health);
            }
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'mc-found-device';
            btn.dataset.ip = safeIp;
            btn.textContent = `📡 ${safeName} — ${safeIp}`;
            btn.onclick = () => {
              $('mc-ip-input').value = btn.dataset.ip;
              $('mc-connect-btn').click();
            };
            panel.appendChild(btn);
          });
        }
      } finally {
        scanBtn.setAttribute('aria-busy', 'false');
        scanBtn.textContent = '🔍 Tự tìm Pi';
      }
    };

    // Resolution buttons
    document.querySelectorAll('.mc-res-btn').forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll('.mc-res-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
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
      if (confirm('Khởi động lại Raspberry Pi 4B?')) esp32.reboot();
    };

    // Disconnect
    $('mc-disconnect-btn').onclick = () => {
      esp32.disconnect();
      this._onDisconnected();
    };

    // Optional SQLite <-> Web IndexedDB Sync trigger
    const syncBtn = $('mc-sync-db-btn');
    if (syncBtn) {
      syncBtn.onclick = async () => {
        const statusLabel = $('mc-sync-status');
        const host = ($('mc-ip-input')?.value || esp32.deviceIp || '192.168.4.1').trim();
        syncBtn.disabled = true;
        if (statusLabel) statusLabel.textContent = 'Đang đồng bộ CSDL với RPi4B...';
        try {
          const appRef = typeof window !== 'undefined' ? window.signCamApp : null;
          let totalAccepted = 0;
          let totalServer = 0;
          if (appRef?.povDatasetStore?.syncWithEdgeBackend) {
            const r1 = await appRef.povDatasetStore.syncWithEdgeBackend(host);
            totalAccepted += r1.accepted;
            totalServer += r1.serverSamples.length;
            appRef.povPipeline?.refresh?.();
          }
          if (appRef?.obsDatasetStore?.syncWithEdgeBackend) {
            const r2 = await appRef.obsDatasetStore.syncWithEdgeBackend(host);
            totalAccepted += r2.accepted;
            totalServer += r2.serverSamples.length;
            appRef.observerPipeline?.refresh?.();
          }
          if (statusLabel) {
            statusLabel.textContent = `✓ Đã đồng bộ (${totalAccepted} mẫu đẩy, ${totalServer} mẫu trên mạch)`;
          }
        } catch (err) {
          if (statusLabel) {
            statusLabel.textContent = `Lỗi đồng bộ: ${err?.message || err}`;
          }
        } finally {
          syncBtn.disabled = false;
        }
      };
    }

    // RPi4 Edge events
    this._unsubscribers.push(
      esp32.on('status_update', data => this._updateDeviceStatus(data)),
      esp32.on('hardware_health', report => this._updateHardwareHealth(report)),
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
    const hwPanel = $('mc-hw-health');
    if (hwPanel) hwPanel.style.display = 'block';

    // Start camera stream
    this.streamImg = $('mc-stream-img');
    this.streamImg.src = esp32.getStreamUrl();

    // Request device status & poll live 5-subsystem hardware health
    esp32.requestStatus();
    esp32.startHardwareHealthPolling(5000, ip);
  }

  _onDisconnected() {
    const $ = id => document.getElementById(id);
    esp32.stopHardwareHealthPolling();
    $('mc-status-dot').style.background = '#666';
    $('mc-status-text').textContent = 'Chưa kết nối';
    $('mc-connect-btn').textContent = 'Kết Nối';
    $('mc-connect-btn').disabled = false;
    $('mc-stream-panel').style.display = 'none';
    $('mc-controls').style.display = 'none';
    const hwPanel = $('mc-hw-health');
    if (hwPanel) hwPanel.style.display = 'none';
    if (this.streamImg) this.streamImg.src = '';
  }

  _updateHardwareHealth(report) {
    const panel = document.getElementById('mc-hw-health');
    const container = document.getElementById('mc-hw-badges');
    if (!panel || !container || !report || typeof report !== 'object') return;
    panel.style.display = 'block';
    container.textContent = '';

    const subsystems = report.subsystems || {};
    const items = [
      { key: 'camera', label: '📷 OV5647 4:3' },
      { key: 'display', label: '🖥️ TFT ST7735' },
      { key: 'microphone', label: '🎙️ Mic INMP441' },
      { key: 'speaker', label: '🔊 Loa MAX98357A' },
      { key: 'database', label: '💾 SQLite WAL' },
    ];
    const badgeLabels = {
      ok: { text: 'OK', cls: 'mc-stat-ok' },
      degraded: { text: 'Cảnh báo', cls: 'mc-stat-val' },
      error: { text: 'Lỗi', cls: 'mc-stat-err' },
    };

    items.forEach(({ key, label }) => {
      const sub = subsystems[key] || {};
      const st = String(sub.status || 'error').toLowerCase();
      const meta = badgeLabels[st] || badgeLabels.error;
      const row = document.createElement('div');
      row.className = 'mc-hw-badge-row';
      row.dataset.subsystem = key;
      row.dataset.status = st;
      row.appendChild(document.createTextNode(`${label}: `));
      const strong = document.createElement('strong');
      strong.className = meta.cls;
      strong.textContent = meta.text;
      row.appendChild(strong);
      container.appendChild(row);
    });
  }

  _updateDeviceStatus(data) {
    const el = document.getElementById('mc-device-status');
    if (!el) return;
    const formatNum = (val) => {
      if (val === null || val === undefined || val === '') return '--';
      const num = Number(val);
      return Number.isFinite(num) ? String(num) : '--';
    };
    const heapNum = Number(data?.heap);
    const heapKb = Number.isFinite(heapNum) ? (heapNum / 1024).toFixed(0) : '0';
    const camOk = Boolean(data?.cam_ok);

    const rows = [
      { label: '🌡️ Nhiệt độ: ', value: `${formatNum(data?.temp)}°C`, cls: 'mc-stat-val' },
      { label: '💾 Heap: ', value: `${heapKb} KB`, cls: 'mc-stat-val' },
      { label: '📶 WiFi RSSI: ', value: `${formatNum(data?.rssi)} dBm`, cls: 'mc-stat-val' },
      { label: '⏱️ Uptime: ', value: `${formatNum(data?.uptime)}s`, cls: 'mc-stat-val' },
      { label: '📷 Camera: ', value: camOk ? 'OK' : 'Lỗi', cls: camOk ? 'mc-stat-ok' : 'mc-stat-err' }
    ];

    el.textContent = '';
    rows.forEach(({ label, value, cls }) => {
      const row = document.createElement('div');
      row.appendChild(document.createTextNode(label));
      const strong = document.createElement('strong');
      strong.className = cls;
      strong.textContent = value;
      row.appendChild(strong);
      el.appendChild(row);
    });
  }

  destroy() {
    esp32.stopHardwareHealthPolling();
    this._unsubscribers.forEach(fn => typeof fn === 'function' && fn());
  }
}
