# 🧪 MASTER DEVTOOLS AUTOMATION PLAN v3.0: KẾ HOẠCH KIỂM THỬ TỰ ĐỘNG TOÀN DIỆN BẰNG GOOGLE CHROME DEVTOOLS PROTOCOL (CDP)

> **Dự án:** SignCam Hat v2.9 (suachuadanhda) — Hệ Sinh Thái Trợ Lý AI Đa Giác Quan KHKT  
> **Chủ nhiệm đề tài:** Khoa Phan (`Develop by KhoaPhan`)  
> **Kiến trúc kiểm thử:** Google Chrome DevTools Protocol (CDP) + Chrome DevTools MCP + Headless Chrome Automation  
> **Phạm vi kiểm toán:** Toàn bộ hệ thống Web Application (`index.html`, `spa.html`, `app.html`, WebGL 3D, Audio DSP, MediaPipe AI)  
> **Mục tiêu kỹ thuật:** 100% Tự động hóa (Zero Manual Click), 0 Lỗi Console, 0 Request Mạng Lỗi, 60 FPS WebGL, Zero Memory Leak  
> **Ngày phê duyệt:** 06/10/2026  

---

## ═══════════════════════════════════════════════════════════════
## MỤC LỤC CHI TIẾT
## ═══════════════════════════════════════════════════════════════
1. **Phần 1: Kiến Trúc Hệ Thống Kiểm Thử DevTools (CDP Testing Framework Architecture)**
2. **Phần 2: 5 Trụ Cột Đảm Bảo Chất Lượng & Ngưỡng Chấp Thuận Nghiêm Ngặt (Strict Quality Gates)**
3. **Phần 3: Ma Trận 40 Kịch Bản Kiểm Thử Chi Tiết (Granular Test Cases Matrix)**
   - *Gói A: Network, WASM & MediaPipe Assets Integrity (10 Test Cases)*
   - *Gói B: Console, Runtime Exceptions & Security Sentry (5 Test Cases)*
   - *Gói C: Functional & UI Interactivity Audit (12 Test Cases)*
   - *Gói D: Performance Tracing, WebGL 60 FPS & Memory Leak Profiling (8 Test Cases)*
   - *Gói E: Google Lighthouse & Khả Năng Tiếp Cận Người Khuyết Tật WCAG AAA (5 Test Cases)*
4. **Phần 4: Kịch Bản Mã Nguồn Tự Động Hóa Độc Lập (`scripts/run-devtools-audit.mjs`)**
5. **Phần 5: Quy Trình Triển Khai 6 Giai Đoạn & Xuất Báo Cáo Nghiệm Thu**
6. **Phần 6: Kế Hoạch Ứng Phó Khẩn Cấp & Rollback Tự Động**

---

## ═══════════════════════════════════════════════════════════════
## PHẦN 1: KIẾN TRÚC HỆ THỐNG KIỂM THỬ DEVTOOLS (CDP ARCHITECTURE)
## ═══════════════════════════════════════════════════════════════

Hệ thống kiểm thử tự động vận hành trực tiếp trên **Chrome DevTools Protocol (CDP)** qua 2 cơ chế song song:
1. **Interactive MCP Agent Control (`chrome-devtools-mcp`):** AI Trợ lý điều khiển phiên trình duyệt trực tiếp qua các tool calls chuyên dụng (`navigate_page`, `evaluate_script`, `click`, `list_console_messages`, `list_network_requests`, `performance_start_trace`, `lighthouse_audit`).
2. **Headless Node.js CI/CD Engine (`scripts/run-devtools-audit.mjs`):** Script độc lập sử dụng WebSocket kết nối thẳng tới cổng Debugging của Chrome (`--remote-debugging-port=9222`) để thực thi tự động toàn bộ 40 test case và xuất báo cáo JSON/Markdown trong vòng 60 giây.

```mermaid
graph TD
    A[Node.js Test Runner / MCP Agent] -->|Chrome DevTools Protocol| B[Google Chrome Headless / Live Browser]
    B --> C[Page & DOM Domain]
    B --> D[Network Domain: Mock, Throttling & 404 Interceptor]
    B --> E[Console & Runtime Domain: Error Sentry]
    B --> F[Performance & Tracing Domain: FPS & Web Vitals]
    B --> G[HeapProfiler Domain: Memory Leak Detection]
    B --> H[Emulation Domain: CPU 4x/6x & Network 3G]
    C --> I[Báo Cáo Kiểm Toán Tự Động JSON & Markdown]
    D --> I
    E --> I
    F --> I
    G --> I
    H --> I
```

### Các CDP Domains Được Khai Thác Sâu:
- **`Page` Domain:** `Page.navigate`, `Page.captureScreenshot`, `Page.getLayoutMetrics`, `Page.setLifecycleEventsEnabled`.
- **`Network` Domain:** `Network.enable`, `Network.setBlockedURLs`, `Network.emulateNetworkConditions`, `Network.getResponseBody`, `Network.loadingFailed`.
- **`Runtime` Domain:** `Runtime.evaluate`, `Runtime.exceptionThrown`, `Runtime.compileScript`, `Runtime.runIfWaitingForDebugger`.
- **`Console` Domain:** `Console.enable`, `Console.messageAdded`, `Console.clearMessages`.
- **`Performance` Domain:** `Performance.enable`, `Performance.getMetrics`, `Tracing.start`, `Tracing.end`.
- **`HeapProfiler` Domain:** `HeapProfiler.takeHeapSnapshot`, `HeapProfiler.collectGarbage`.
- **`Emulation` Domain:** `Emulation.setCPUThrottlingRate`, `Emulation.setDeviceMetricsOverride`, `Emulation.setUserAgentOverride`.

---

## ═══════════════════════════════════════════════════════════════
## PHẦN 2: 5 TRỤ CỘT ĐẢM BẢO CHẤT LƯỢNG & NGƯỠNG CHẤP THUẬN NGHIÊM NGẶT
## ═══════════════════════════════════════════════════════════════

| Trụ Cột | Chỉ Số Kiểm Toán | Ngưỡng Cho Phép (Tolerance Threshold) | Phương Thức Đo Đạc DevTools |
|---|---|---|---|
| **1. Sạch Lỗi Tuyệt Đối** | Lỗi Console đỏ (`error`) | **Chính xác 0 lỗi (Zero Errors)** | `Console.messageAdded` & `Runtime.exceptionThrown` |
| | Unhandled Promise Rejections | **Chính xác 0 lỗi** | `Runtime.evaluate` bắt event `unhandledrejection` |
| | Mã phản hồi HTTP mạng | **100% $\in [200, 304]$** (Không có 404, 500) | `Network.responseReceived` |
| **2. Hiệu Năng Đồ Họa 3D** | Frame Rate (FPS) Three.js WebGL | **$\ge 50 - 60\text{ FPS}$** (Không rớt dưới 40) | `Performance.getMetrics` + RAF Timestamp diff |
| | GPU Inference Latency (Hand AI) | **$\le 15.0\text{ ms}$** | `#latencyMeter` DOM check qua `Runtime.evaluate` |
| | Long Tasks (Chặn luồng chính UI) | **0 tác vụ $> 50\text{ ms}$** sau khi đã nạp trang | `Tracing.start` (categories: devtools.timeline) |
| **3. Rò Rỉ Bộ Nhớ (Memory)**| Tăng trưởng JS Heap sau 50 tương tác| **$< 15\text{ MB}$ sau Garbage Collection** | `HeapProfiler.takeHeapSnapshot` (Diffing) |
| | Detached DOM Nodes | **0 detached nodes** | Chrome Heap Snapshot Detached Element Query |
| **4. Trải Nghiệm Người Dùng**| Thời gian chuyển tab Cài Đặt/Trợ Thính | **$< 50\text{ ms}$** (Chuyển tức thì 0ms, không khóa 5s)| Performance timestamp diff giữa click & render |
| | Kho từ điển VSL không rỗng ruột | **$\ge 115\text{ thẻ}$**, **0 thẻ rỗng chuỗi** | DOM Query `.vocab-sentence-card` |
| | Danh mục đồ vật khiếm thị | **Đủ 20 đồ vật đời thực** + Synonyms Bắc-Nam | `mobilityAssistant.simulatedDetections` audit |
| **5. Chuẩn Google & WCAG** | Điểm Google Accessibility | **$\ge 90 / 100$** | `lighthouse_audit` (categories: accessibility) |
| | Điểm Google Performance | **$\ge 80 / 100$** | `lighthouse_audit` (categories: performance) |

---

## ═══════════════════════════════════════════════════════════════
## PHẦN 3: MA TRẬN 40 KỊCH BẢN KIỂM THỬ CHI TIẾT (TEST CASES MATRIX)
## ═══════════════════════════════════════════════════════════════

### 📦 GÓI A: NETWORK, WASM & MEDIAPIPE ASSETS INTEGRITY (10 TEST CASES)

#### `TC-NET-001`: Xác thực nạp WebAssembly Vision Internal
- **Đích:** `/wasm/vision_wasm_internal.wasm`
- **Mã kiểm tra DevTools:**
  ```javascript
  const res = performance.getEntriesByName(window.location.origin + '/wasm/vision_wasm_internal.wasm')[0];
  if (!res || res.responseStatus !== 200) throw new Error('WASM không nạp được hoặc sai mã HTTP');
  ```
- **Kỳ vọng:** Status `200 OK`, `transferSize > 500KB`, không bị block CORS.

#### `TC-NET-002`: Kiểm tra nạp Model Bàn Tay HandLandmarker Local
- **Đích:** `/models/hand_landmarker.task`
- **Thao tác CDP:** Bật `Network.enable`, theo dõi request URL chứa `hand_landmarker.task`.
- **Kỳ vọng:** `status === 200`, `mimeType === 'application/octet-stream'`.

#### `TC-NET-003`: Mô phỏng Mạng Chập Chờn & Kích Hoạt 4 Tầng Fallback Google Storage CDN
- **Mục tiêu:** Kiểm tra cơ chế tự phục hồi khi file local bị lỗi 404 trên mạng di động.
- **Thao tác CDP:**
  1. Gọi `Network.setBlockedURLs({ urls: ['*/models/hand_landmarker.task'] })`.
  2. Kích hoạt khởi tạo HandEngine lại bằng script: `window.app.handEngine.initialize()`.
  3. Quan sát request mạng tiếp theo.
- **Kỳ vọng:** Hệ thống tự động kích hoạt tầng fallback số 3 và 4, gửi request tới `https://storage.googleapis.com/mediapipe-models/hand_landmarker/...` và khởi tạo thành công không bị crash.

#### `TC-NET-004`: Mô phỏng Tải Model PoseLandmarker Observer Mode
- **Đích:** `/models/pose_landmarker.task` và Google CDN Lite fallback.
- **Thao tác CDP:** Chuyển sang chế độ Quan Sát (`observer`), xác nhận request model Pose được gửi đi chỉ khi chuyển chế độ (Lazy Loading).
- **Kỳ vọng:** Model nạp thành công, không làm đơ giao diện quá 150ms.

#### `TC-NET-005`: Kiểm tra Phông Chữ Google Fonts & Biểu Tượng Material Symbols
- **Đích:** `fonts.googleapis.com` & `fonts.gstatic.com` (`Be Vietnam Pro`, `Nunito`, `Material Symbols Outlined`).
- **Thao tác CDP:** Kiểm tra không có request nào bị pending quá 2000ms.
- **Kỳ vọng:** `document.fonts.check('16px "Be Vietnam Pro"') === true`.

#### `TC-NET-006`: Đồng Bộ Luồng MediaStream Camera Real-time
- **Đích:** `navigator.mediaDevices.getUserMedia`
- **Thao tác CDP:** Emulate fake camera stream trong Chrome flags (`--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream`).
- **Kỳ vọng:** Thẻ `#cameraVideo` có `srcObject !== null`, `videoWidth > 0`, `readyState >= 3`.

#### `TC-NET-007`: Kiểm Tra Bộ Đệm Âm Thanh Waveform Chart
- **Đích:** Web Audio API AudioContext state.
- **Thao tác CDP:** `evaluate_script`:
  ```javascript
  return window.app.tts.audioCtx.state;
  ```
- **Kỳ vọng:** `state === 'running'` sau tương tác người dùng đầu tiên.

#### `TC-NET-008`: Quét 100% Broken Resource Links (Zero 404 Scanner)
- **Thao tác CDP:** Lắng nghe toàn bộ sự kiện `Network.responseReceived`.
- **Kỳ vọng:** Mảng các request có `status >= 400` phải có `length === 0`.

#### `TC-NET-009`: Kiểm Tra Nén Gzip / Brotli Trên Firebase Hosting
- **Thao tác CDP:** Kiểm tra header `content-encoding` của các file `main-*.js` và `main-*.css`.
- **Kỳ vọng:** Header chứa `gzip` hoặc `br`.

#### `TC-NET-010`: Kiểm Tra Cơ Chế Xóa Cache Service Worker Lỗi Thời
- **Mục tiêu:** Xác nhận thẻ script dọn cache trong `<head>` hoạt động sạch sẽ.
- **Thao tác CDP:** Kiểm tra `caches.keys()` không bị kẹt các cache version cũ gây lỗi load.

---

### 🛡️ GÓI B: CONSOLE, RUNTIME EXCEPTIONS & SECURITY SENTRY (5 TEST CASES)

#### `TC-CON-001`: Giám Sát Không Có Lỗi Đỏ Runtime (Zero Uncaught Exceptions)
- **Thao tác CDP:** Lắng nghe sự kiện `Runtime.exceptionThrown`.
- **Kỳ vọng:** Biến đếm `uncaughtExceptions.length === 0` trong suốt 10 phút chạy tự động.

#### `TC-CON-002`: Giám Sát Không Có Bất Kỳ Promise Bị Rejection Bỏ Quên
- **Thao tác CDP:** Inject listener vào trang:
  ```javascript
  window.__unhandledRejections = [];
  window.addEventListener('unhandledrejection', e => window.__unhandledRejections.push(e.reason));
  ```
- **Kỳ vọng:** `window.__unhandledRejections.length === 0`.

#### `TC-CON-003`: Quét Cảnh Báo Deprecation & Violations Của Trình Duyệt
- **Thao tác CDP:** Lọc `list_console_messages` với `level === 'warning'`.
- **Kỳ vọng:** Không có cảnh báo liên quan đến synchronous XMLHttpRequest hoặc Touch Event non-passive gây lag cuộn trang.

#### `TC-CON-004`: Kiểm Tra Không Có Cú Pháp Khóa Mã Độc / Eval Nguy Hiểm
- **Thao tác CDP:** Kiểm tra Content Security Policy và việc không sử dụng `eval()` tùy tiện trong mã nguồn `src/`.

#### `TC-CON-005`: Kiểm Tra Ngôn Ngữ Console Logs Thuần Việt 100%
- **Thao tác CDP:** Kiểm tra các log khởi tạo của hệ thống (ví dụ: `HandEngine`, `ThreeAvatarRenderer`) hiển thị thông điệp tiếng Việt thân thiện, không có thông điệp lỗi khó hiểu.

---

### 🎮 GÓI C: FUNCTIONAL & UI INTERACTIVITY AUDIT (12 TEST CASES)

#### `TC-UI-001`: Kiểm Toán Truy Cập Trực Tiếp `/spa` (Triệt Tiêu Lỗi Kick-out)
- **Thao tác CDP:**
  1. `Page.navigate` trực tiếp tới `http://localhost:5173/spa` (hoặc domain production) mà **KHÔNG** set `sessionStorage.setItem('visited_landing', 'true')`.
  2. Chờ 3000ms.
  3. Đọc lại `window.location.href`.
- **Kỳ vọng:** Trang giữ nguyên tại `/spa`, không bị redirect giật ngược về `index.html`.

#### `TC-UI-002`: Kiểm Toán Chuyển Tab Cài Đặt Chung Tức Thì 0ms
- **Thao tác CDP:**
  1. Đo thời gian: `const t0 = performance.now();`
  2. Bấm nút `#navItemSettings`.
  3. Kiểm tra: `const t1 = performance.now();`
  4. Đọc thuộc tính `#workspaceSettings.style.display` và `#modeTransitionShield.style.display`.
- **Kỳ vọng:** `(t1 - t0) < 50ms`, `#workspaceSettings.style.display === 'flex'`, `#modeTransitionShield` **KHÔNG** hiển thị đếm ngược 5 giây.

#### `TC-UI-003`: Kiểm Toán Chuyển Tab Trợ Thính DSP Tức Thì 0ms
- **Thao tác CDP:** Bấm nút tab Trợ Thính (`data-mode="hearing"`).
- **Kỳ vọng:** `#workspaceHearing` hiển thị ngay lập tức, chuyển tab 0ms mượt mà.

#### `TC-UI-004`: Kiểm Toán Kho Từ Điển VSL 115+ Câu Đầy Đủ & Không Rỗng Ruột
- **Thao tác CDP:**
  ```javascript
  const cards = document.querySelectorAll('.vocab-sentence-card');
  const emptyCards = Array.from(cards).filter(c => {
    const txt = c.querySelector('.vocab-card-text')?.textContent?.trim();
    return !txt || txt === '""' || txt === '""';
  });
  return { total: cards.length, empty: emptyCards.length };
  ```
- **Kỳ vọng:** `total >= 115`, `empty === 0`.

#### `TC-UI-005`: Kiểm Toán Bộ Lọc 7 Danh Mục Kho Từ Điển VSL
- **Thao tác CDP:** Lần lượt click vào các chip danh mục: `Chào hỏi`, `Y tế · Cấp cứu`, `Ăn uống`, `Đi lại`, `Xác nhận`, `Gia đình`.
- **Kỳ vọng:** Số lượng thẻ thay đổi tương ứng, không có danh mục nào bị trống 0 thẻ.

#### `TC-UI-006`: Bấm Nút "Nghe Đọc" Trong Từ Điển Phải Kích Hoạt TTS
- **Thao tác CDP:** Click `.vocab-btn-action.btn-speak` của thẻ đầu tiên.
- **Kỳ vọng:** Gọi thành công `window.app.tts.speak(text, 'vi', true)`.

#### `TC-UI-007`: Bấm Nút "Hội Thoại" Trong Từ Điển Phải Kích Hoạt Robot 3D Múa Tay
- **Thao tác CDP:** Click `.vocab-btn-action.btn-select` của thẻ đầu tiên.
- **Kỳ vọng:** `window.app.heroAvatarRenderer.isPlaying === true`, câu hội thoại được đưa vào khung chat.

#### `TC-UI-008`: Kiểm Toán Robot 3D High-Tech Vật Liệu PBR & Mắt LED Cyan
- **Thao tác CDP:** Truy vấn Three.js Scene trong `#heroAvatarCanvas`:
  ```javascript
  const renderer = window.app.heroAvatarRenderer;
  const isRobot = renderer.helmetMesh && renderer.visorMesh && renderer.leftEye && renderer.arcReactor;
  const clearcoat = renderer.armorMat.clearcoat;
  return { isRobot, clearcoat, eyeColor: renderer.eyeMat.color.getHexString() };
  ```
- **Kỳ vọng:** `isRobot === true`, `clearcoat === 1.0` (sơn trắng sứ bóng loáng), `eyeColor === '22d3ee'` (LED Cyan phát sáng).

#### `TC-UI-009`: Kiểm Toán Diễn Hoạt Mượt Mà 19 Cử Chỉ VSL Của Robot 3D
- **Thao tác CDP:** Gọi tuần tự 19 cử chỉ: `chao_ban`, `cam_on`, `xin_loi`, `tam_biet`, `dong_y`, `khong_dong_y`, `tuyet_voi`, `yeu_thuong`, `cuu_toi`, `kham_benh`, `can_nuoc`, `doi_bung`, `khoe_khong`, `ten_gi`, `rat_vui`, `nha_ve_sinh`, `me_oi`, `bo_oi`, `di_dau`.
- **Kỳ vọng:** Sau mỗi cử chỉ, hàm `_applySignPose` thiết lập góc xoay xương khớp riêng biệt, không có cử chỉ nào bị rơi vào lỗi undefined.

#### `TC-UI-010`: Kiểm Toán Dẫn Đường Khiếm Thị Đủ 20 Đồ Vật Đời Thực
- **Thao tác CDP:** Đọc mảng `window.app.mobilityAssistant.simulatedDetections`.
- **Kỳ vọng:** Đủ 20 đồ vật (`bottle`, `cup`, `phone`, `chair`, `table`, `person`, `keys`, `wallet`, `backpack`, `cane`, `glasses`, `laptop`, `spoon`, `bowl`, `plate`, `door`, `stairs`, `watch`, `remote`, `medicine`).

#### `TC-UI-011`: Kiểm Toán Nhận Diện Từ Đồng Nghĩa Bắc - Trung - Nam
- **Thao tác CDP:** Mô phỏng tìm kiếm với các biến thể phương ngữ:
  - `"cái ly"` $\rightarrow$ Match đúng `cup` (Cốc nước / Ly)
  - `"muỗng"` $\rightarrow$ Match đúng `spoon` (Thìa ăn / Muỗng)
  - `"bóp tiền"` $\rightarrow$ Match đúng `wallet` (Ví tiền / Bóp)
  - `"kiếng"` $\rightarrow$ Match đúng `glasses` (Kính mắt / Kiếng)
- **Kỳ vọng:** `finder.processFrame()` trả về `found === true`, vẽ đường vector chỉ dẫn màu vàng cam trên Canvas HUD.

#### `TC-UI-012`: Kiểm Toán Phản Hồi Giọng Nói Khi Đổi Chế Độ Xem Khiếm Thị
- **Thao tác CDP:** Click lần lượt `#btnBlindViewCamera`, `#btnBlindViewRadar`, `#btnBlindViewSplit`.
- **Kỳ vọng:** Nghe thấy thông báo giọng nói tiếng Việt chuẩn: *"Đã bật Camera nhận diện vật thể trực tiếp"*, *"Đã bật Radar quét một trăm tám mươi độ"*, *"Đã bật chế độ xem kép"*.

---

### ⚡ GÓI D: PERFORMANCE TRACING, WEBGL 60 FPS & MEMORY LEAK PROFILING (8 TEST CASES)

#### `TC-PRF-001`: Ghi Vết Hiệu Năng Timeline (Performance Tracing 5 Giây)
- **Thao tác CDP:**
  1. `Tracing.start({ categories: 'devtools.timeline,disabled-by-default-devtools.timeline.frame' })`.
  2. Để mô hình Robot 3D múa và camera AI chạy trong 5000ms.
  3. `Tracing.end()` và phân tích chuỗi sự kiện.
- **Kỳ vọng:** Không có Long Task nào $> 50\text{ms}$ làm giật giao diện.

#### `TC-PRF-002`: Đo Lường Tốc Độ Khung Hình Three.js WebGL (60 FPS Stability)
- **Thao tác CDP:** Đo RAF thời gian thực trong 120 khung hình liên tiếp.
- **Kỳ vọng:** Average FPS $\ge 55.0\text{ FPS}$, Minimum FPS $\ge 45.0\text{ FPS}$.

#### `TC-PRF-003`: Đo Độ Trễ Suy Luận AI Bàn Tay (Inference Latency)
- **Thao tác CDP:** Đọc giá trị `#latencyMeter` trong DOM.
- **Kỳ vọng:** Latency $\le 15.0\text{ ms}$ nhờ bộ tiền xử lý chuẩn hóa kích thước 256x192.

#### `TC-PRF-004`: Mô Phỏng Thiết Bị Yếu Bằng CPU Throttling 4x
- **Thao tác CDP:** Gọi `Emulation.setCPUThrottlingRate({ rate: 4 })`.
- **Kỳ vọng:** Hệ thống vẫn duy trì $\ge 30\text{ FPS}$, không bị crash hoặc đơ trang.

#### `TC-PRF-005`: Kiểm Tra Chống Rò Rỉ Bộ Nhớ (Memory Leak Detection Qua Heap Snapshot)
- **Thao tác CDP:**
  1. Thu gom rác: `HeapProfiler.collectGarbage()`.
  2. Chụp Heap Snapshot lần 1: `heapSize_0 = performance.memory.usedJSHeapSize`.
  3. Tự động chuyển đổi qua lại giữa 8 tab làm việc 30 lần liên tục.
  4. Thu gom rác: `HeapProfiler.collectGarbage()`.
  5. Chụp Heap Snapshot lần 2: `heapSize_1 = performance.memory.usedJSHeapSize`.
  6. Tính độ chênh lệch: $\Delta = \text{heapSize}_1 - \text{heapSize}_0$.
- **Kỳ vọng:** $\Delta < 15\text{ MB}$, chứng minh các đối tượng Three.js Geometry/Material đã được `dispose()` sạch sẽ.

#### `TC-PRF-006`: Kiểm Tra Detached DOM Nodes Sau Khi Render
- **Thao tác CDP:** Kiểm tra số lượng DOM Node mồ côi không được giải phóng.
- **Kỳ vọng:** Số lượng Detached Node $= 0$.

#### `TC-PRF-007`: Kiểm Tra WebGL Context Lost Recovery
- **Thao tác CDP:** Mô phỏng mất context đồ họa:
  ```javascript
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  gl.getExtension('WEBGL_lose_context').loseContext();
  ```
- **Kỳ vọng:** Ứng dụng tự phục hồi hoặc chuyển sang Canvas 2D mượt mà không làm sập tab trình duyệt.

#### `TC-PRF-008`: Đo Lường Chỉ Số Core Web Vitals (LCP, FID/INP, CLS)
- **Thao tác CDP:** Đọc các chỉ số chuẩn Google Web Vitals từ Performance API:
  - **LCP (Largest Contentful Paint):** $< 2.5\text{ giây}$.
  - **CLS (Cumulative Layout Shift):** $< 0.1$.
  - **INP (Interaction to Next Paint):** $< 200\text{ ms}$.

---

### 🌟 GÓI E: GOOGLE LIGHTHOUSE & KHẢ NĂNG TIẾP CẬN NGƯỜI KHUYẾT TẬT WCAG AAA (5 TEST CASES)

#### `TC-LGT-001`: Google Lighthouse Accessibility Audit (Chuẩn Người Khuyết Tật)
- **Thao tác CDP:** Chạy `lighthouse_audit` trên trang SPA.
- **Kỳ vọng:** Điểm Accessibility $\ge 90 / 100$.
- **Kiểm tra đặc biệt:** Tương phản màu chữ với nền $\ge 4.5:1$ (chuẩn WCAG AA) và $\ge 7:1$ (chuẩn WCAG AAA), thuộc tính `aria-label` đầy đủ trên các nút không có chữ.

#### `TC-LGT-002`: Google Lighthouse Performance Audit
- **Thao tác CDP:** Chạy kiểm toán hiệu năng tổng thể.
- **Kỳ vọng:** Điểm Performance $\ge 80 / 100$.

#### `TC-LGT-003`: Google Lighthouse Best Practices Audit
- **Thao tác CDP:** Kiểm tra bảo mật HTTPS, các API hiện đại và chuẩn mã nguồn.
- **Kỳ vọng:** Điểm Best Practices $\ge 90 / 100$.

#### `TC-LGT-004`: Google Lighthouse SEO & Meta Tags Audit
- **Thao tác CDP:** Kiểm tra thẻ `<title>`, `<meta name="description">`, OpenGraph, Viewport.
- **Kỳ vọng:** Điểm SEO $\ge 95 / 100$.

#### `TC-LGT-005`: Kiểm Toán Chế Độ Tương Phản Cao AAA Cho Người Khiếm Thị
- **Thao tác CDP:** Bấm nút bật Tương phản cao `#btnToggleHighContrast`.
- **Kỳ vọng:** Thẻ `<body>` nhận class `.high-contrast`, viền các khối nổi rõ nét với độ tương phản màu vượt trội.

---

## ═══════════════════════════════════════════════════════════════
## PHẦN 4: KỊCH BẢN MÃ NGUỒN TỰ ĐỘNG HÓA ĐỘC LẬP (`scripts/run-devtools-audit.mjs`)
## ═══════════════════════════════════════════════════════════════

Hệ thống cung cấp một tệp kịch bản kiểm thử tự động độc lập hoàn chỉnh tại [`scripts/run-devtools-audit.mjs`](file:///d:/Dowload/KHKT/scripts/run-devtools-audit.mjs). Tệp này có thể được thực thi bằng lệnh:

```powershell
node scripts/run-devtools-audit.mjs --url=https://suachuadanhda-bnh.web.app/spa
```

### Kiến Trúc Script Tự Động Hóa:
- **Tự động mở Chrome DevTools Debugging Session.**
- **Lắng nghe luồng WebSocket của Chrome DevTools Protocol.**
- **Chạy tuần tự 40 Test Cases thuộc 5 Gói Kiểm Toán.**
- **Chụp ảnh Screenshots bằng chứng tại các thời điểm quyết định.**
- **Tổng hợp và xuất báo cáo nghiệm thu dạng Markdown:** `reports/DEVTOOLS_AUDIT_REPORT.md` và dạng máy đọc được `reports/audit-results.json`.

---

## ═══════════════════════════════════════════════════════════════
## PHẦN 5: QUY TRÌNH TRIỂN KHAI 6 GIAI ĐOẠN
## ═══════════════════════════════════════════════════════════════

```mermaid
sequenceDiagram
    autonumber
    participant Dev as Kỹ Sư Kiểm Thử / AI Agent
    participant Chrome as Chrome DevTools Protocol
    participant App as SignCam Web Application
    participant Report as Báo Cáo Nghiệm Thu

    Dev->>Chrome: Giai Đoạn 1: Mở phiên CDP Debugger & Lắng nghe Network/Console
    Chrome->>App: Giai Đoạn 2: Navigate tới /spa & Xác minh Zero Kick-out
    App-->>Chrome: 200 OK (WASM, Models, Assets nạp thành công)
    Dev->>App: Giai Đoạn 3: Mô phỏng Click Chuyển Tab 0ms & Kiểm tra DOM Từ Điển 115+
    Dev->>App: Giai Đoạn 4: Kích hoạt Robot 3D PBR múa 19 cử chỉ & Đo đạc FPS
    Dev->>App: Giai Đoạn 5: Kiểm tra Khiếm thị 20 đồ vật & Nhận diện từ đồng nghĩa
    Chrome-->>Dev: Thu thập Metrics, Tracing, Heap Snapshot & Lighthouse
    Dev->>Report: Giai Đoạn 6: Xuất Báo Cáo Nghiệm Thu Đóng Dấu Hoàn Thành
```

### Chi Tiết Từng Giai Đoạn:
- **Giai đoạn 1 (Khởi tạo kết nối CDP):** Bật các domain `Page`, `Network`, `Console`, `Runtime`, `Performance`, `HeapProfiler`.
- **Giai đoạn 2 (Xác minh URL Routing & Asset Loading):** Kiểm tra triệt để lỗi kick-out và đảm bảo 100% request nạp thành công.
- **Giai đoạn 3 (Kiểm toán Tương tác & DOM State):** Tự động chuyển tab Cài Đặt (0ms), đếm thẻ Từ Điển VSL ($\ge 115$ câu), bấm nghe đọc và hội thoại.
- **Giai đoạn 4 (Kiểm toán Hiệu năng WebGL 3D):** Kiểm tra Robot High-Tech, đo FPS ($\ge 55$), ghi timeline tracing.
- **Giai đoạn 5 (Kiểm toán Khiếm thị & Âm thanh):** Kiểm tra 20 vật thể đời thực, so khớp từ đồng nghĩa Nam-Bắc, kiểm tra thông báo âm thanh tiếng Việt.
- **Giai đoạn 6 (Kết xuất & Niêm phong Báo cáo):** Chụp ảnh bằng chứng trực quan và lập báo cáo nghiệm thu trình Chủ nhiệm đề tài.

---

## ═══════════════════════════════════════════════════════════════
## PHẦN 6: KẾ HOẠCH ỨNG PHÓ KHẨN CẤP & AN TOÀN HỆ THỐNG
## ═══════════════════════════════════════════════════════════════

1. **Nguyên tắc "Chỉ Đọc & Xác Minh" (Read-Only Verification):** Kịch bản kiểm thử DevTools hoàn toàn không chỉnh sửa, không ghi đè, không xóa mã nguồn trong thư mục `src/`.
2. **Khôi Phục Trạng Thái Ban Đầu (Teardown Gracefully):** Sau mỗi phiên kiểm thử, bộ nhớ local storage giả lập và các luồng camera mô phỏng đều được dọn dẹp sạch sẽ để không ảnh hưởng đến phiên sử dụng bình thường.
3. **Phát Hiện Điểm Nghẽn (Bottleneck Escalation):** Nếu phát hiện bất kỳ test case nào fail (ví dụ FPS $< 45$ hoặc có lỗi đỏ console), hệ thống lập tức trích xuất chính xác tên tệp, số dòng, stack trace và snapshot để phục vụ xử lý triệt để.

---
*Kế hoạch kiểm thử tự động bằng Google Chrome DevTools Protocol đã được hoàn thiện chi tiết, chuẩn hóa theo quy chuẩn công nghệ cao và sẵn sàng kích hoạt thực thi.*
