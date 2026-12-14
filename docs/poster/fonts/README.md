# Be Vietnam Pro — Local Offline Font Pack

Gói font `Be Vietnam Pro` cục bộ (weights `400`, `500`, `700`, `800`) phục vụ render offline (HTML/CSS + Playwright Chromium + xuất PDF in khổ lớn) cho poster khoa học.

## Danh sách file & kích thước

| File | Weight | Style | Định dạng | Kích thước (bytes) | Số codepoint (`cmap` Format 4) |
|---|---|---|---|---:|---:|
| `BeVietnamPro-Regular.ttf` | `400` | `normal` | TrueType (`.ttf`) | `132,948` | `459` |
| `BeVietnamPro-Medium.ttf` | `500` | `normal` | TrueType (`.ttf`) | `135,980` | `459` |
| `BeVietnamPro-Bold.ttf` | `700` | `normal` | TrueType (`.ttf`) | `140,300` | `459` |
| `BeVietnamPro-ExtraBold.ttf` | `800` | `normal` | TrueType (`.ttf`) | `139,680` | `459` |
| `fonts.css` | `400, 500, 700, 800` | `normal` | CSS `@font-face` (`font-display: block;`) | — | Đường dẫn tương đối `./BeVietnamPro-*.ttf` |

- **Nguồn & Bản quyền:** Bộ font chính thức `Be Vietnam Pro` từ Google Fonts (`ofl/bevietnampro`), giấy phép **SIL Open Font License 1.1**.
- **Độ phủ ký tự tiếng Việt:** Kiểm tra trực tiếp bảng `cmap` của cả 4 file `.ttf` xác nhận đầy đủ 459 codepoint (Latin + Latin Extended + đầy đủ dấu tiếng Việt; `0` ký tự thiếu với chuỗi kiểm tra `Tiếng Việt chuẩn dấu: Ắ Ặ Ẩ Ỗ Ự Đ đ`).

## Kiểm chứng render offline bằng Playwright Chromium

- Môi trường kiểm chứng: Node `v24.22.1`, Playwright `1.64.1` (Chromium headless), tải qua `file:///` với `page.route` chặn toàn bộ request mạng ngoài `file://`.
- Kết quả thực tế:

```json
{
  "loadedFaces": [
    { "family": "Be Vietnam Pro", "weight": "400", "status": "loaded" },
    { "family": "Be Vietnam Pro", "weight": "500", "status": "loaded" },
    { "family": "Be Vietnam Pro", "weight": "700", "status": "loaded" },
    { "family": "Be Vietnam Pro", "weight": "800", "status": "loaded" }
  ],
  "checks": {
    "400_with_sample": true,
    "400_generic": true,
    "500_with_sample": true,
    "500_generic": true,
    "700_with_sample": true,
    "700_generic": true,
    "800_with_sample": true,
    "800_generic": true
  }
}
ALL_PLAYWRIGHT_FONT_CHECKS_PASSED
```

## Cách nhúng trong Poster HTML

```html
<link rel="stylesheet" href="../fonts/fonts.css" />
```

```css
font-family: 'Be Vietnam Pro', sans-serif;
```
