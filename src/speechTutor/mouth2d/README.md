# Phân hệ Mẹ: `src/speechTutor/mouth2d/` — Mô hình Miệng 2D Giải phẫu SVG

## 1. Vai trò phân hệ Mẹ
Phân hệ thuộc miền Cha `src/speechTutor/` (Luyện phát âm cho người Điếc / Khiếm thính), chuyên sinh mô hình miệng 2D SVG đổ bóng 3D chuẩn ngữ âm Tiếng Việt (`viewBox="0 0 400 260"`) cho toàn bộ 11 nhóm `visemeType` (bao gồm khẩu hình người thật và 2 chế độ hoạt hình dành cho trẻ em).

Đường dẫn tương thích ngược `src/ui/render/realisticMouthRenderer.js` giữ vai trò facade tái xuất 100% API công khai từ `src/speechTutor/mouth2d/index.js`.

## 2. Danh sách file Con & Chức năng duy nhất

| File Con | Chức năng duy nhất | Phụ thuộc nội bộ |
|---|---|---|
| `mouthProfileResolver.js` | Phân giải bài học hoặc chuỗi `visemeType` thành hồ sơ `MouthProfile` (biến thể khẩu hình, thanh điệu, tín hiệu rung cổ họng / bật hơi / âm mũi). | Không |
| `anatomySvgParts.js` | Tạo các mảnh SVG giải phẫu người: `<defs>` gradient/filter, nền nửa mặt dưới, 6 răng cửa trên/dưới, lưỡi theo tư thế ngữ âm, hình học môi Bezier. | Không |
| `pedagogyOverlays.js` | Tạo lớp phủ sư phạm SVG (sóng luồng hơi, đường cong thanh điệu Tiếng Việt, nhãn HUD góc) và hàm `escapeSvgText` chống XSS. | Không |
| `humanMouthComposer.js` | Bảng cấu hình biến thể khẩu hình người (`HUMAN_MOUTH_PRESETS`) và hàm `buildHumanMouthInner` lắp ghép toàn bộ lớp giải phẫu + hoạt ảnh SMIL. | `anatomySvgParts.js`, `pedagogyOverlays.js` |
| `cartoonMouthComposer.js` | Tạo minh họa miệng hoạt hình toàn khung cho bài học trẻ em (`buildCartoonCatInner`, `buildCartoonBounceInner`). | `pedagogyOverlays.js` |
| `index.js` | Cổng xuất công khai: định nghĩa `MOUTH_VIEWBOX`, `buildRealisticMouthMarkup`, `renderRealisticMouthSvg` và tái xuất `resolveMouthProfile`, `escapeSvgText`. | `mouthProfileResolver.js`, `pedagogyOverlays.js`, `humanMouthComposer.js`, `cartoonMouthComposer.js` |

## 3. Đầu vào / Đầu ra

- **Đầu vào:**
  - `lessonOrVisemeType`: Đối tượng bài học từ `SpeechCurriculumManager` (`{ id, phoneme, title, visemeType, vibrationNote }`) hoặc chuỗi mã `visemeType` (`OPEN_WIDE`, `ROUND_O`, `TONE_PITCH`, `CARTOON_CAT`, ...).
  - `svgEl` (khi gọi `renderRealisticMouthSvg`): Phần tử `<svg>` thật trên DOM hoặc đối tượng mock trong unit test.
- **Đầu ra:**
  - `resolveMouthProfile(...)` → Đối tượng `MouthProfile`.
  - `buildRealisticMouthMarkup(...)` → Chuỗi `<svg viewBox="0 0 400 260" ...>...</svg>` thuần túy, đã escape an toàn XSS.
  - `renderRealisticMouthSvg(svgEl, ...)` → Cập nhật thuộc tính + `innerHTML` lên `svgEl` và trả về `MouthProfile` (hoặc `null` nếu `svgEl` rỗng).
