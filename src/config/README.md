# Phân hệ Cha: `src/config/` — Cấu Hình Trung Tâm & 8 Chế Độ Hoạt Động

## Vai trò phân hệ Cha
Tập trung hóa các hằng số toàn cục, đường dẫn tài nguyên cục bộ và đặc tả cấu hình của 8 chế độ người dùng trong hệ sinh thái SignCam.

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `constants.js` | Khai báo phiên bản ứng dụng (`APP_VERSION`), đường dẫn model cục bộ (`PATHS`), độ phân giải xử lý chuẩn (`RESOLUTION`) và tham số chung. |
| `modes.js` | Định nghĩa `UserModes` và bảng cấu hình chi tiết cho 8 chế độ hoạt động (POV, Observer, Robot Avatar, Sign Tutor, Speech Tutor, Blind Mobility, Dataset Studio, Settings) gồm nguồn camera, pipeline AI, ngưỡng tự tin và ngoại vi tương ứng. |

## Lưu ý bảo trì
- Không hard-code đường dẫn model CDN hay ngưỡng chế độ rải rác trong UI; luôn tham chiếu qua `src/config/constants.js` và `src/config/modes.js`.
