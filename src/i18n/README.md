# Phân hệ Cha: `src/i18n/` — Hệ Thống Đa Ngôn Ngữ Giao Diện (Tiếng Việt & Tiếng Anh)

## Vai trò phân hệ Cha
Nguồn sự thật duy nhất (Single Source of Truth) về chuỗi bản địa hóa giao diện cho toàn bộ SignCam, ưu tiên chuẩn Tiếng Việt bản địa làm mặc định.

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `index.js` | API tra cứu và chuyển đổi ngôn ngữ giao diện (`t()`, thiết lập/đọc ngôn ngữ hiện tại). |
| `vi.js` | Bảng chuỗi giao diện Tiếng Việt (mặc định). |
| `en.js` | Bảng chuỗi giao diện Tiếng Anh. |

*(Lưu ý: `src/core/i18n/index.js` là lớp re-export trỏ thẳng về `src/i18n/index.js`.)*
