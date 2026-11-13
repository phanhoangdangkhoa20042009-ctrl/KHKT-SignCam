# 🧠 MASTER WORK PLAN & HỆ THỐNG QUY CHUẨN HOẠT ĐỘNG (SOP) v3.0
## Hướng Dẫn Vận Hành, Phát Triển & Thi Công Kỹ Thuật Độc Lập Cho Dự Án KHKT 2026

> **Dự án:** SignCam AI v2.9 (suachuadanhda) — Hệ Sinh Thái Trợ Lý AI Đa Giác Quan KHKT 2026  
> **Chủ nhiệm đề tài & Tác giả:** Khoa Phan (`Develop by KhoaPhan`)  
> **Kiến trúc vận hành:** Antigravity System Protocol (5 Trụ cột Kỹ năng), Matt Pocock TDD & Code-Graph Impact  
> **Tài liệu gốc:** `d:\Dowload\KHKT\PLAN.md`  
> **Cẩm nang Tác chiến Hệ thống & Phần cứng / Android:** `d:\Dowload\KHKT\docs\MASTER_SYSTEM_INTEGRATION_PLAYBOOK.md`  
> **Ngày ban hành:** 06/10/2026 (Cập nhật quy chuẩn tích hợp: 06/11/2026)  

---

## ═══════════════════════════════════════════════════════════════
## CHƯƠNG I: HỆ THỐNG QUY CHUẨN & HƯỚNG DẪN LÀM VIỆC (OPERATIONAL SOP)
## ═══════════════════════════════════════════════════════════════

### 1.1 Nguyên Tắc Phân Quyền & Bàn Giao
1. **Chủ nhiệm Khoa Phan:** Giữ quyền quyết định kiến trúc tối cao, duyệt kế hoạch và chỉ định thứ tự thực thi từng hạng mục.
2. **AI Trợ lý Kỹ thuật (Antigravity):**
   - Tuyệt đối **không tự ý sửa code** khi chưa có sự thống nhất về giải pháp kỹ thuật.
   - Mọi can thiệp vào mã nguồn phải tuân thủ nghiêm ngặt nguyên tắc **Code-Graph Impact Analysis**: Kiểm tra xem file nào đang import, hàm nào đang gọi trước khi sửa.
   - Thi công tuần tự từng Task: Làm xong Task nào, chạy test xác minh và kiểm toán browser thực tế Task đó trước khi chuyển sang Task tiếp theo.

### 1.2 Quy Trình Vòng Lặp 4 Bước (Strict 4-Step Verification Gate)
Mỗi task kỹ thuật bắt buộc phải đi qua 4 cổng xác minh sau:

```mermaid
flowchart TD
    Step1[Bước 1: Viết Test / Thiết kế Hợp đồng Interface] --> Step2[Bước 2: Thi công Code tối thiểu đạt chuẩn]
    Step2 --> Step3[Bước 3: Chạy Vitest npm test 100% Pass]
    Step3 --> Step4[Bước 4: Kiểm toán DevTools thực tế trên Browser]
    Step4 -->|Đạt chuẩn 100%| NextTask[Bàn giao & Chuyển sang Task kế tiếp]
    Step4 -->|Phát sinh lỗi/lag| Rollback[Dừng lại - Sửa triệt để không đoán mò]
```

---

## ═══════════════════════════════════════════════════════════════
## CHƯƠNG II: ĐẶC TẢ 5 TRỤ CỘT KỸ THUẬT CHUYÊN SÂU
## ═══════════════════════════════════════════════════════════════

### 2.1 TRỤ CỘT 1: LÕI NHẬN DIỆN VSL — PHÂN BIỆT HƯỚNG CHUYỂN ĐỘNG & TỐI ƯU LATENCY
*Đây là trái tim cốt lõi của đề tài KHKT, được ưu tiên nguồn lực cao nhất.*

#### A. Bản chất toán học của lỗi phân biệt hướng cử chỉ:
- Hiện tại, vector đặc trưng chỉ lấy tọa độ không gian tĩnh tương đối:
  $$\mathbf{p}_i = (x_i - x_0, y_i - y_0, z_i - z_0)$$
- Khi người dùng thực hiện 2 cử chỉ có cùng dáng bàn tay nhưng ngược hướng di chuyển (ví dụ: vuốt sang trái vs vuốt sang phải; kéo vào trong vs đẩy ra ngoài), ma trận khoảng cách Euclidean $L_2$ thuần túy trong DTW cho ra kết quả tương đương $\to$ Bắt nhầm hoàn toàn.

#### B. Cấu trúc Vector Không-Thời Gian 105 chiều (Spatio-Temporal Vector):
Tại mỗi frame $t$, xây dựng vector đặc trưng kết hợp:
$$\mathbf{F}_t = \Big[ \mathbf{S}_t^{\text{norm}} \;\big\|\; \vec{\mathbf{V}}_t^{\text{spatial}} \;\big\|\; \vec{\mathbf{A}}_t^{\text{angular}} \;\big\|\; \mathbf{E}_t^{\text{energy}} \Big]$$

1. **$\mathbf{S}_t^{\text{norm}}$ (63 chiều):** Tọa độ 21 điểm xương chuẩn hóa theo độ dài xương mu bàn tay (Scale & Translation Invariant):
   $$\mathbf{S}_t^{\text{norm}}[i] = \frac{\mathbf{x}_i - \mathbf{x}_{\text{wrist}}}{\|\mathbf{x}_{\text{middle\_mcp}} - \mathbf{x}_{\text{wrist}}\|_2 + \epsilon}$$
2. **$\vec{\mathbf{V}}_t^{\text{spatial}}$ (21 chiều - Trọng tâm giải quyết vấn đề hướng):** Vector đạo hàm vận tốc có hướng của cổ tay, 5 đầu ngón tay và tâm lòng bàn tay:
   $$\vec{\mathbf{v}}_k(t) = \frac{\mathbf{x}_k(t) - \mathbf{x}_k(t - \Delta t)}{\Delta t} \quad (k = 0 \dots 6)$$
3. **$\vec{\mathbf{A}}_t^{\text{angular}}$ (12 chiều):** Góc phương vị không gian 3D của chuyển động:
   $$\theta_{xy} = \operatorname{atan2}(v_y, v_x), \quad \phi_{xz} = \operatorname{atan2}(v_z, v_x), \quad \psi_{yz} = \operatorname{atan2}(v_z, v_y)$$
4. **$\mathbf{E}_t^{\text{energy}}$ (9 chiều):** Động năng cục bộ từng ngón tay để phát hiện pha dừng/ngắt cử chỉ.

#### C. Hàm khoảng cách Weighted Directional DTW:
Trong [`src/recognition/dtwClassifier.js`](file:///d:/Dowload/KHKT/src/recognition/dtwClassifier.js), khoảng cách giữa frame $i$ và frame $j$ được tính:
$$D(\mathbf{F}_i, \mathbf{F}_j) = w_{\text{shape}} \cdot \|\mathbf{S}_i - \mathbf{S}_j\|_2 + w_{\text{dir}} \cdot \left(1 - \frac{\vec{\mathbf{v}}_i \cdot \vec{\mathbf{v}}_j}{\|\vec{\mathbf{v}}_i\| \|\vec{\mathbf{v}}_j\| + \epsilon}\right) + w_{\text{mag}} \cdot \big| \|\vec{\mathbf{v}}_i\| - \|\vec{\mathbf{v}}_j\| \big|$$
- **Thiết lập trọng số:** $w_{\text{shape}} = 0.40$, $w_{\text{dir}} = 0.45$, $w_{\text{mag}} = 0.15$.
- Khi hai cử chỉ có hướng di chuyển ngược chiều nhau, số hạng Cosine Similarity tiến về $-1 \to (1 - (-1)) = 2$, khoảng cách tăng vọt và loại bỏ hoàn toàn khả năng nhận diện sai.

#### D. Kéo giảm độ trễ suy luận AI ($47\text{ms} \to < 15\text{ms}$):
1. Ép kích thước khung hình tensor đầu vào chuẩn **256x192** trước khi nạp vào MediaPipe (giảm 12 lần khối lượng pixel so với Full HD mà vẫn giữ nguyên độ chính xác 21 khớp).
2. Tối ưu bộ đệm rolling buffer của `MotionSegmenter` thành Ring Buffer cấp phát cố định (Zero Object Allocation) để loại bỏ hiện tượng đơ do Garbage Collection.

---

### 2.2 TRỤ CỘT 2: ROBOT 3D HUMANOID CHUẨN GIẢI PHẪU NGƯỜI (> 80%)
*Giải quyết triệt để tình trạng robot khối hình đen cụt tay, bị liệt và không cử động.*

#### A. Nguyên nhân robot hiện tại bị biến dạng:
1. File `threeAvatarRenderer.js` hiện tại dựng các hình hộp và quả cầu chắp vá (`BoxGeometry`, `SphereGeometry`) mà không có hệ thống da/xương chuẩn (Skeletal Mesh & Bone Weight Binding). Khi xoay góc Euler, các khớp bị vỡ và thụt vào bên trong.
2. Không có hệ thống xương giải phẫu cho 15 đốt ngón tay.
3. Thiếu Animation Mixer độc lập để nhận lệnh từ giao diện.

#### B. Kiến trúc Humanoid Chuẩn Công Nghiệp: `@pixiv/three-vrm` + `yeemachine/kalidokit`:
1. **Mô hình 3D VRM Humanoid:**
   - Nạp mô hình người 3D chuẩn định dạng `.vrm` (được tối ưu hóa GLTF/Draco, dung lượng $< 2.5\text{MB}$).
   - Đạt chuẩn giải phẫu người $> 80\%$: Có đầy đủ đầu, cổ, ngực, vai, bắp tay, cẳng tay, cổ tay và bàn tay 5 ngón với đầy đủ 3 đốt (Proximal, Intermediate, Distal).
2. **Bộ giải toán động học Kalidokit Solver:**
   - Nhận diện các góc xoay từ vector VSL hoặc landmark MediaPipe và giải bài toán Inverse Kinematics (IK) ra các góc quay Quaternion chuẩn cho từng khớp xương.
3. **Nội suy chuyển động Quaternion Slerp:**
   - Chuyển động giữa các tư thế ký hiệu được nội suy mượt mà bằng `THREE.Quaternion.slerp()` theo nhịp thời gian thực `clock.getDelta()`, đảm bảo tốc độ 60 FPS, không bao giờ bị giật cục hay gãy khớp.
4. **Nối sự kiện toàn diện:**
   - Khi bấm bất kỳ câu nào trong Kho từ điển 120+ câu $\to$ Kích hoạt `vrmAvatar.playSign(token)`.
   - Khi camera nhận diện xong cử chỉ $\to$ Robot phản hồi diễn hoạt ngay lập tức.

---

### 2.3 TRỤ CỘT 3: HỆ THỐNG QUẢN LÝ VÒNG ĐỜI TAB (TAB LIFECYCLE SLEEP MODE)
*Chấm dứt 100% tình trạng tab cũ chạy ngầm gây nghẽn GPU/CPU và lag giật tab mới.*

#### A. Nguyên nhân lag khi chuyển tab:
- Hiện tại khi chuyển tab bằng `_switchMode()` trong `src/main.js`, mã nguồn chỉ ẩn DOM container bằng CSS.
- **Hậu quả nghiêm trọng:** Vòng lặp `requestAnimationFrame` của camera, hàm suy luận `detectForVideo()` của MediaPipe, và hàm `renderer.render()` của Three.js ở tab cũ **vẫn âm thầm chạy ngầm 100% công suất**.
- Khi người dùng mở đến tab thứ 2, thứ 3, CPU/GPU bị vắt kiệt bởi 3 luồng song song khiến trang mới mở bị gián đoạn và giật lag nặng nề.

#### B. Cơ chế Ngủ Đông (Sleep & Wakeup State Machine):
Xây dựng lớp điều phối trung tâm `TabLifecycleManager`:

```javascript
export class TabLifecycleManager {
  constructor() {
    this.activeMode = null;
    this.modules = new Map(); // modeId -> { onActivate, onDeactivate, onDispose }
  }

  register(modeId, moduleInstance) {
    this.modules.set(modeId, moduleInstance);
  }

  switchMode(newModeId) {
    // 1. NGỦ ĐÔNG TRIỆT ĐỂ TAB HIỆN TẠI
    if (this.activeMode && this.modules.has(this.activeMode)) {
      const prevMod = this.modules.get(this.activeMode);
      if (typeof prevMod.onDeactivate === 'function') {
        prevMod.onDeactivate(); // Hủy rAF, pause video, dừng WebGL render loop
      }
    }

    // 2. KÍCH HOẠT DUY NHẤT TAB MỚI
    if (this.modules.has(newModeId)) {
      const nextMod = this.modules.get(newModeId);
      if (typeof nextMod.onActivate === 'function') {
        nextMod.onActivate(); // Cấp 100% tài nguyên CPU/GPU cho tab mới
      }
      this.activeMode = newModeId;
    }
  }
}
```

- **Kết quả:** Khi rời tab, mức tiêu thụ tài nguyên của tab cũ rơi về **0% CPU/GPU**, tab mới mở vận hành mượt mà ở tốc độ 60 FPS.

---

### 2.4 TRỤ CỘT 4: BỘ LỌC GẬY DÒ ĐƯỜNG KHIẾM THỊ (WHITE CANE SUPPRESSION FILTER)
*Giải quyết bài toán thực tế: Người khiếm thị quét gậy dò đường không bị kích hoạt báo động giả/spam loa.*

#### A. Phân tích đặc trưng vật lý của gậy dò đường:
1. **Hình học:** Vật thể thanh mảnh hình trụ dài, tỷ lệ khung bao (Bounding Box Aspect Ratio):
   $$\frac{\text{Height}}{\text{Width}} > 5.0$$
2. **Không gian tầm nhìn:** Luôn xuất hiện ở nửa dưới khung camera ($y_{\text{center}} > 0.65$).
3. **Quỹ đạo chuyển động:** Quét con lắc qua lại theo chu kỳ hình sin:
   $$x(t) \approx A \cdot \sin(2\pi f t + \varphi) \quad \text{với } f \in [0.8\text{ Hz}, 2.0\text{ Hz}]$$

#### B. Thuật toán loại trừ (Suppression Filter):
Trong [`src/blind/mobilityAssistant.js`](file:///d:/Dowload/KHKT/src/blind/mobilityAssistant.js):
- Khi module phát hiện vật thể quét qua, bộ lọc kiểm tra đồng thời:
  1. `bbox.height / bbox.width > 5.0`
  2. `bbox.y + bbox.height > 0.65`
  3. Quỹ đạo chuyển động có tần số quét con lắc đặc trưng.
- Nếu thỏa mãn: Gán nhãn `IGNORABLE_WHITE_CANE`, **loại bỏ khỏi hàng đợi cảnh báo âm thanh**.
- Loa TTS và còi hú SOS **chỉ kích hoạt** khi có chướng ngại vật thực sự (người đi bộ, xe cộ, tường, đồ đạc ngang ngực/đầu) nằm trong cự ly nguy hiểm ($< 1.5\text{m}$).

---

### 2.5 TRỤ CỘT 5: SỬA LỖI 153 VIDEO BÀI GIẢNG TAB HỌC KÝ HIỆU
*Khắc phục lỗi cấu hình trình phát video YouTube trên tab Học Nói & Ký Hiệu.*

#### A. Nguyên nhân lỗi 153:
- Lỗi `153` xuất phát từ việc IFrame nhúng YouTube Player thiếu tham số `origin=${window.location.origin}` và header `Referrer-Policy: no-referrer` trong thẻ `<head>` chặn truyền header tham chiếu, khiến cơ chế kiểm duyệt của YouTube từ chối cấp luồng video.

#### B. Phương án xử lý:
1. Cấu hình lại YouTube IFrame API với `origin` đầy đủ và `widget_referrer`.
2. Bổ sung cơ chế dự phòng: Nếu video YouTube không nạp được sau 1.5 giây $\to$ Tự động chuyển nguồn phát sang file video `.mp4` chuẩn của bài học lưu trữ nội bộ tại `/public/videos/vsl/`, đảm bảo 100% học viên xem được bài giảng.

---

## ═══════════════════════════════════════════════════════════════
## CHƯƠNG III: BẢNG MA TRẬN PHÂN CHIA NHIỆM VỤ & LỘ TRÌNH THI CÔNG
## ═══════════════════════════════════════════════════════════════

| Giai Đoạn | Mã Nhiệm Vụ | Hạng Mục Công Việc Chi Tiết | File Can Thiệp Chính | Tiêu Chí Nghiệm Thu Định Lượng |
|---|---|---|---|---|
| **P1** | **TASK-VSL-01** | Cấu trúc lại Vector 105 chiều & Bổ sung vận tốc đạo hàm $\vec{v}$ | `src/recognition/features/handFeatures.js` | Vector chứa đủ 21 điểm vận tốc & góc phương vị; test pass. |
| **P1** | **TASK-VSL-02** | Nâng cấp Weighted Directional DTW (Cosine Distance) | `src/recognition/dtwClassifier.js` | Phân biệt chính xác cử chỉ cùng thế tay ngược hướng 100%. |
| **P1** | **TASK-VSL-03** | Tối ưu hóa Tensor 256x192 & Ring Buffer | `src/recognition/segmenter.js` | Độ trễ suy luận AI giảm từ 47ms xuống $< 15\text{ms}$. |
| **P2** | **TASK-PERF-04**| Xây dựng `TabLifecycleManager` (Sleep/Wakeup Protocol) | `src/core/tabLifecycleManager.js`<br>`src/main.js` | Rời tab là hủy 100% rAF và render loop; CPU giảm $> 50\%$. |
| **P3** | **TASK-ROBOT-05**| Tích hợp Three-VRM & Kalidokit Runtime | `src/avatar/humanoidAvatarRenderer.js` | Nạp thành công mô hình Humanoid giải phẫu người chuẩn 55 xương. |
| **P3** | **TASK-ROBOT-06**| Cài đặt diễn hoạt VSL và nối dây sự kiện UI / Từ điển | `src/avatar/humanoidAvatarRenderer.js`<br>`src/main.js` | Cử động đủ 5 ngón tay; bấm câu từ điển là robot diễn hoạt mượt. |
| **P4** | **TASK-BLIND-07**| Cài đặt bộ lọc gậy dò đường (Aspect Ratio & Swing Filter) | `src/blind/mobilityAssistant.js` | Quét gậy liên tục không bị spam loa; chỉ báo vật cản thật. |
| **P5** | **TASK-MEDIA-08**| Sửa cấu hình nhúng YouTube & Bổ sung Fallback Video MP4 | `src/speechTutor/speechPracticeEngine.js`<br>`spa.html` | Xóa sạch lỗi 153; video bài học phát mượt mà 100%. |
| **P6** | **TASK-DEPLOY-09**| Chạy Vitest 100% Pass, Audit DevTools & Deploy Production | Toàn bộ hệ thống & Firebase | 80+ tests Pass; 0 console error; deploy live thành công. |

---

## ═══════════════════════════════════════════════════════════════
## CHƯƠNG IV: HỆ THỐNG TIÊU CHÍ NGHIỆM THU (VERIFICATION GATES)
## ═══════════════════════════════════════════════════════════════

Mỗi giai đoạn chỉ được coi là hoàn tất khi vượt qua bảng kiểm định thực tế sau:

```markdown
BẢNG KIỂM ĐỊNH CHẤT LƯỢNG NGHIỆM THU (QUALITY ASSURANCE GATE):
☑ [ ] Gate 1 (Directional Recognition): Thử nghiệm thực tế 2 cử chỉ ngược hướng di chuyển -> Nhận diện chính xác 100%, không bị nhầm lẫn.
☑ [ ] Gate 2 (AI Latency): Chỉ số độ trễ trên giao diện hiển thị xanh ổn định từ 10ms - 15ms (thay vì 47ms như trước).
☑ [ ] Gate 3 (Humanoid 3D Avatar): Robot đạt chuẩn giải phẫu người (> 80%), có đầy đủ cổ, ngực, vai, cánh tay và 5 ngón tay chuyển động linh hoạt.
☑ [ ] Gate 4 (Zero-Lag Tab Switch): Chuyển đổi qua lại giữa tất cả các tab mà không bị khựng, giật; tab cũ đóng băng 0% CPU.
☑ [ ] Gate 5 (White Cane Filter): Người khiếm thị cầm gậy quét liên tục -> Loa không báo động giả; đưa vật cản thật đến gần -> Loa báo chuẩn.
☑ [ ] Gate 6 (Video Lesson Playback): Tab Học Ký Hiệu nạp và phát video trơn tru, không còn thông báo lỗi 153.
☑ [ ] Gate 7 (Build & Test Gate): npm test đạt 100% tỷ lệ đỗ; npm run build biên dịch thành công không lỗi cú pháp.
```

---

*Bản kế hoạch vận hành này là kim chỉ nam kỹ thuật chuẩn mực cho toàn bộ quá trình phát triển tiếp theo của dự án SignCam AI.*

---

## BỔ SUNG CUỐI: FREEZE MŨ SIGNCAM — LÀM 1 LẦN, KHÔNG SOẠN PLAN MỚI

0. Khóa hướng: dự án là MŨ SignCam Hat theo firmware đang chạy thật. Mọi chữ 'vòng tay' trong chat/plan nháp đều hủy bỏ, không có hiệu lực.
Cấu hình khóa cứng (nguồn sự thật duy nhất là firmware/include/config.h + firmware/platformio.ini): Board ESP32-S3 N16R8 CAM (wmrx88.vn), platformio.ini board=lolin_s3, QIO OPI PSRAM (profile biên dịch thay board id esp32s3dev không tồn tại trong espressif32@8.0.0) — không phải XIAO ESP32-S3 Sense. Camera OV2640 NoIR FPC 24-pin: XCLK GPIO 10, SIOD GPIO 40, SIOC GPIO 39, D0-D7 = GPIO 15,17,18,16,14,12,11,48, VSYNC GPIO 38, HREF GPIO 47, PCLK GPIO 13 (config.h:7-23). LED IR 850nm: GPIO 2, LEDC channel 2, 5000Hz qua MOSFET AO3400 (config.h:26-29). Loa MAX98357A: BCLK GPIO 7, LRC GPIO 8, DOUT GPIO 9 (config.h:32-34) + loa 4Ω 3W. Micro INMP441: SCK GPIO 4, WS GPIO 5, SD GPIO 6 (config.h:37-39). TFT 1.44 inch ST7735 SPI: SCLK GPIO 36, MOSI GPIO 35, CS GPIO 34, DC GPIO 33, RST GPIO 21, BL nối thẳng 3.3V (config.h:51-57). Nguồn: powerbank USB-C cấp trực tiếp, KHÔNG có Li-Po/TP4056, GPIO 1 và GPIO 3 không kết nối (config.h:41-44). WiFi SoftAP SignCam-AI-Hat, WS ws://192.168.4.1:81, BLE NUS 6e400001-b5a3-f393-e0a9-e50e24dcca9e. Không có motor rung trên mũ.
1. Audit toàn diện 1 lần duy nhất, từng vị trí, mỗi mục chỉ ĐẠT / CHƯA ĐẠT kèm file:dòng: (a) toàn bộ cây src/ — file trùng, facade hay 2 bản thật, class không nơi nào khởi tạo, lời gọi method không tồn tại; (b) wiring app.html/spa.html/index.html — DomRegistry — controller — service khớp từng id; (c) từng TASK trong PLAN.md đối chiếu số đo thật trong code; (d) model_registry.json đối chiếu từng file public/models, dist/models, public/wasm theo tên + size byte + đường dẫn nạp; (e) đối chiếu chéo firmware — web (protocol.js, wsTransport, bleTransport, esp32Controller) từng lệnh: WS port 81, kéo frame 'f', ir:, bat:, BLE NUS; (f) đối chiếu docs/BOM/firmware/sơ đồ từng GPIO theo bảng chân khóa ở mục 0; (g) TODO/FIXME/stub trong src/ và firmware.
2. Sửa 1 đợt duy nhất toàn bộ mục CHƯA ĐẠT, gồm: docs/hardware.md:4,10-11 và docs/hardware_schematic_bom.md:61,66-67 sửa XIAO/Li-Po/TP4056 về N16R8 CAM/powerbank và bổ sung TFT vào BOM; README.md:55,57 sửa 'ESP32-S3 Sense' và telemetry pin/TP4056; firmware/src/main.cpp:5-6 sửa comment LiPo/TP4056 cho khớp config.h và main.cpp:113-121 (readBatteryPercent trả 100 cố định, isBatteryCharging trả true — telemetry pin giả phải ghi rõ là nguồn USB); comment TP4056 trong src/hardware/devices/deviceHub.js:3, src/infrastructure/hardware/devices/deviceHub.js:3, src/hardware/transports/bleTransport.js:4, src/infrastructure/hardware/transports/bleTransport.js:4; circuit_diagrams/build_realistic_wiring_guide.py sửa TFT DC GPIO 38→33, CS GPIO 37→34, Mic WS GPIO 41→5, SCK GPIO 40→4, SD GPIO 42→6 và bổ sung đủ khối MAX98357A+loa, LED IR+AO3400, nguồn powerbank; index.html:1408 sửa claim vòng tay, index.html:1497 sửa 'ESP32-S3 Sense', index.html:1509 và 1544 sửa Li-Po/TP4056; src/ui/render/signAvatar.js:585 đổi chú thích 'Smart wristband indicator' thành đánh dấu cổ tay avatar. Sau đợt này khóa code.
3. Kiểm chứng trên code đã khóa: npm test (mốc 423/423), pytest (45/45), npm run build exit 0, PlatformIO pio run -e esp32s3_cam biên dịch firmware thành công, chạy lại scripts/run-devtools-audit.mjs đủ 40 test case gồm Performance/Memory/Lighthouse thay báo cáo cũ 16/16 ngày 06/10/2026. Xuất bảng nghiệm thu 1 trang ghi vào cuối PLAN.md.
4. Test thiết bị IoT thật trên MŨ, ghi PASS/FAIL + log serial từng mục: (1) ESP32 phát WiFi SignCam-AI-Hat, web nối WS từ Settings và MobileControllerUI; (2) BLE NUS kết nối; (3) camera trả frame JPEG, web hiển thị, pipeline nhận diện chạy trên frame mũ; (4) chỉnh IR từ UI, LED IR đổi sáng thật; (5) TFT hiện trạng thái và cập nhật khi kết nối; (6) phát 1 câu qua MAX98357A ra loa mũ; (7) mic INMP441 phía firmware hoặc ghi rõ mic do điện thoại/web đảm nhiệm; (8) ngắt WS/BLE rồi tự kết nối lại; (9) chuyển đủ 8 chế độ khi đang kết nối; (10) nguồn powerbank: điện áp rail và thời lượng chạy. Đóng khi 100% mục áp dụng PASS; mục FAIL sửa đúng điểm đó trong cùng phiên, không mở lại review tổng.
5. Sơ đồ mạch + hình lắp MŨ trong cùng phiên, chỉ dùng pin map khóa: (1) sơ đồ nối dây toàn phần dùng ảnh thiết bị thật trong circuit_diagrams/real_hardware (bo, TFT, mic) và reports/figures — bo ESP32-S3 CAM ở giữa, camera FPC 24-pin, TFT ST7735, INMP441, MAX98357A + loa, LED IR + AO3400, khối nguồn powerbank USB-C; mỗi dây ghi tên cổng ở cả 2 đầu + màu phân biệt nguồn/đất/tín hiệu; (2) sơ đồ nguồn riêng: powerbank — USB-C — rail 5V/3.3V — từng tải, ghi điện áp mỗi điểm; (3) bảng pinout khóa in kèm, đối chiếu 3 chiều config.h = sơ đồ = bảng chân khớp từng GPIO; (4) hình lắp thành MŨ sát thực tế: mặt trước lưỡi trai (camera chúc 40-45 độ + LED IR 2 bên ống kính), mặt bên (loa gần tai, mic ở vành trước), mặt sau gáy (hộp board + powerbank làm đối trọng), dây luồn trong viền mũ.
6. Review lần cuối bắt buộc trước khi báo xong: đối chiếu lại toàn bộ mục 1-5 bằng bằng chứng mới nhất (file:dòng, log test/build/PlatformIO/DevTools, log serial thiết bị), mục nào chưa có bằng chứng thì ghi CHƯA ĐẠT, không tuyên bố đạt toàn bộ khi còn mục mở.
=== HẾT PHẦN BỔ SUNG ===

