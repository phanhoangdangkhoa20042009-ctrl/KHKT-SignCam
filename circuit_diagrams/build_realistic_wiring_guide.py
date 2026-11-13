import os
import math
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H = 2500, 1500
base = Image.new("RGBA", (W, H), (13, 17, 23, 255))
draw = ImageDraw.Draw(base)

# 1. Vẽ nền Mat làm việc điện tử (ESD Mat) với lưới mờ
grid_color = (22, 27, 34, 255)
for x in range(0, W, 40):
    draw.line([(x, 0), (x, H)], fill=grid_color, width=1)
for y in range(0, H, 40):
    draw.line([(0, y), (W, y)], fill=grid_color, width=1)

# Header
draw.rectangle([(0, 0), (W, 110)], fill=(22, 27, 34, 255))
draw.line([(0, 110), (W, 110)], fill=(48, 54, 61, 255), width=2)

try:
    font_title = ImageFont.truetype("arialbd.ttf", 38)
    font_sub = ImageFont.truetype("arial.ttf", 19)
    font_sec = ImageFont.truetype("arialbd.ttf", 24)
    font_pin = ImageFont.truetype("arialbd.ttf", 17)
    font_desc = ImageFont.truetype("arial.ttf", 15)
except:
    font_title = font_sub = font_sec = font_pin = font_desc = ImageFont.load_default()

draw.text((60, 22), "HƯỚNG DẪN ĐẤU NỐI THỰC TẾ 100%: ESP32-S3 CAM + MÀN HÌNH TFT + MICRO INMP441", fill=(88, 166, 255, 255), font=font_title)
draw.text((60, 72), "Hình ảnh chụp linh kiện thật • Dây cắm Dupont chuẩn màu • Toàn bộ chân tín hiệu ở dãy bên trái (Tránh 100% Camera)", fill=(139, 148, 158, 255), font=font_sub)

# Nạp ảnh linh kiện thật
p_board = r"d:\Dowload\KHKT\circuit_diagrams\real_hardware\user_board_cropped.png"
p_tft = r"d:\Dowload\KHKT\circuit_diagrams\real_hardware\real_tft_display.png"
p_mic = r"d:\Dowload\KHKT\circuit_diagrams\real_hardware\real_inmp441_mic.png"

# Khung chứa ảnh
# 1. TFT Card (Trái: X=70, Y=140, W=560, H=1280)
draw.rounded_rectangle([(70, 140), (630, 1430)], radius=16, fill=(22, 27, 34, 240), outline=(59, 130, 246, 255), width=2)
draw.rectangle([(70, 140), (630, 200)], fill=(29, 78, 216, 255))
draw.text((90, 155), "1. MÀN HÌNH 1.44\" ST7735 (THẬT)", fill=(255, 255, 255, 255), font=font_sec)

if os.path.exists(p_tft):
    im_tft = Image.open(p_tft).convert("RGBA")
    # Resize vừa khung
    im_tft.thumbnail((480, 380), Image.Resampling.LANCZOS)
    base.paste(im_tft, (110, 220), im_tft)

# 2. ESP32 Board Card (Giữa: X=900, Y=140, W=720, H=1280)
draw.rounded_rectangle([(900, 140), (1620, 1430)], radius=16, fill=(22, 27, 34, 240), outline=(16, 185, 129, 255), width=2)
draw.rectangle([(900, 140), (1620, 200)], fill=(6, 95, 70, 255))
draw.text((940, 155), "2. BO MẠCH ESP32-S3-WROOM-1 CAM (ẢNH THẬT)", fill=(255, 255, 255, 255), font=font_sec)

if os.path.exists(p_board):
    im_board = Image.open(p_board).convert("RGBA")
    # Resize vừa chiều cao
    aspect = im_board.width / im_board.height
    new_h = 1000
    new_w = int(new_h * aspect)
    im_board = im_board.resize((new_w, new_h), Image.Resampling.LANCZOS)
    board_x = 900 + (720 - new_w) // 2
    board_y = 220
    base.paste(im_board, (board_x, board_y), im_board)

# 3. Mic INMP441 Card (Phải: X=1870, Y=140, W=560, H=1280)
draw.rounded_rectangle([(1870, 140), (2430, 1430)], radius=16, fill=(22, 27, 34, 240), outline=(236, 72, 153, 255), width=2)
draw.rectangle([(1870, 140), (2430, 200)], fill=(190, 24, 93, 255))
draw.text((1890, 155), "3. MICRO I2S INMP441 (THẬT)", fill=(255, 255, 255, 255), font=font_sec)

if os.path.exists(p_mic):
    im_mic = Image.open(p_mic).convert("RGBA")
    im_mic.thumbnail((440, 400), Image.Resampling.LANCZOS)
    base.paste(im_mic, (1930, 220), im_mic)


# Vẽ bảng tra cứu chân TFT chi tiết ở dưới ảnh TFT
tft_list = [
    ("1. GND", "-> Cắm chân GND (Trái)", "#000000", "#94a3b8"),
    ("2. VCC", "-> Cắm chân 3.3V (Phải)", "#ef4444", "#f87171"),
    ("3. SCL", "-> Cắm GPIO 36 (Trái)", "#f97316", "#fb923c"),
    ("4. SDA", "-> Cắm GPIO 35 (Trái)", "#22c55e", "#4ade80"),
    ("5. RES", "-> Cắm GPIO 21 (Trái)", "#eab308", "#facc15"),
    ("6. DC",  "-> Cắm GPIO 33 (Trái)", "#06b6d4", "#22d3ee"),
    ("7. CS",  "-> Cắm GPIO 34 (Trái)", "#a855f7", "#c084fc"),
    ("8. BLK", "-> Cầu sang VCC 3.3V", "#ef4444", "#f87171")
]

py = 630
for name, desc, col, text_col in tft_list:
    draw.rounded_rectangle([(90, py), (610, py+60)], radius=8, fill=(15, 23, 42, 255), outline=col, width=2)
    draw.ellipse([(105, py+18), (130, py+43)], fill=col, outline=(255,255,255,255), width=2)
    draw.text((145, py+10), name, fill=(255, 255, 255, 255), font=font_pin)
    draw.text((145, py+34), desc, fill=text_col, font=font_desc)
    py += 68

# Vẽ bảng tra cứu chân Mic ở dưới ảnh Mic
mic_list = [
    ("L/R (Kênh)", "-> Cắm GND (Kênh Trái)", "#000000", "#94a3b8"),
    ("WS (Word)",   "-> Cắm GPIO 5 (Trái)", "#f97316", "#fb923c"),
    ("SCK (Clock)", "-> Cắm GPIO 4 (Trái)", "#854d0e", "#a16207"),
    ("GND (Âm)",   "-> Cắm chân GND (Trái)", "#000000", "#94a3b8"),
    ("VDD (3.3V)", "-> Cắm 3.3V (Không cắm 5V)", "#ef4444", "#f87171"),
    ("SD (Data)",   "-> Cắm GPIO 6 (Trái)", "#eab308", "#facc15")
]

py = 660
for name, desc, col, text_col in mic_list:
    draw.rounded_rectangle([(1890, py), (2410, py+64)], radius=8, fill=(15, 23, 42, 255), outline=col, width=2)
    draw.ellipse([(1910, py+20), (1935, py+45)], fill=col, outline=(255,255,255,255), width=2)
    draw.text((1950, py+12), f"Chân {name}", fill=(255, 255, 255, 255), font=font_pin)
    draw.text((1950, py+38), desc, fill=text_col, font=font_desc)
    py += 74


# Hàm vẽ dây Dupont cong mềm mại (Bezier Curve) có đổ bóng 3D
def draw_jumper_wire(p0, p1, color, shadow=True):
    x0, y0 = p0
    x1, y1 = p1
    # Điểm điều khiển Bezier cong tự nhiên
    mid_x = (x0 + x1) / 2
    cp0 = (mid_x, y0)
    cp1 = (mid_x, y1)

    points = []
    steps = 40
    for i in range(steps + 1):
        t = i / steps
        # Cubic bezier formula
        bx = (1-t)**3 * x0 + 3*(1-t)**2 * t * cp0[0] + 3*(1-t) * t**2 * cp1[0] + t**3 * x1
        by = (1-t)**3 * y0 + 3*(1-t)**2 * t * cp0[1] + 3*(1-t) * t**2 * cp1[1] + t**3 * y1
        points.append((bx, by))

    # Đổ bóng
    if shadow:
        shadow_pts = [(x+3, y+4) for x, y in points]
        draw.line(shadow_pts, fill=(0, 0, 0, 160), width=8)

    # Thân dây điện chính
    draw.line(points, fill=color, width=6)

    # Đầu cos nhựa Dupont ở 2 đầu
    for pt in [p0, p1]:
        draw.rectangle([(pt[0]-6, pt[1]-6), (pt[0]+6, pt[1]+6)], fill=(30, 30, 30, 255), outline=(200, 200, 200, 255), width=2)


# Tọa độ các chân trên bo ESP32 ở giữa (Left pin row x=1020, Right pin row x=1500)
# Dãy chân bên trái của bo ESP32:
esp_pins = {
    "GND": (1020, 320),
    "21":  (1020, 460),
    "35":  (1020, 680),
    "36":  (1020, 725),
    "33":  (1020, 770),
    "34":  (1020, 815),
    "4":   (1020, 905),
    "5":   (1020, 950),
    "6":   (1020, 995),
    "3V3": (1500, 1180)
}

# Vẽ các nhãn callout nổi bật trên bo ESP32
for pin_name, pos in esp_pins.items():
    px, py = pos
    if px < 1200: # Bên trái
        draw.rounded_rectangle([(px-110, py-14), (px-10, py+14)], radius=6, fill=(15, 23, 42, 230), outline=(16, 185, 129, 255), width=2)
        draw.text((px-95, py-9), f"GPIO {pin_name}" if pin_name.isdigit() else pin_name, fill=(255, 255, 255, 255), font=font_pin)
    else: # Bên phải
        draw.rounded_rectangle([(px+10, py-14), (px+90, py+14)], radius=6, fill=(15, 23, 42, 230), outline=(239, 68, 68, 255), width=2)
        draw.text((px+25, py-9), pin_name, fill=(255, 255, 255, 255), font=font_pin)

# Nối các dây Dupont từ TFT sang ESP32
draw_jumper_wire((610, 660), esp_pins["GND"], (30, 30, 30, 255))      # GND -> GND (Đen)
draw_jumper_wire((610, 728), esp_pins["3V3"], (239, 68, 68, 255))      # VCC -> 3.3V (Đỏ)
draw_jumper_wire((610, 796), esp_pins["36"],  (249, 115, 22, 255))     # SCL -> GPIO 36 (Cam)
draw_jumper_wire((610, 864), esp_pins["35"],  (34, 197, 94, 255))      # SDA -> GPIO 35 (Xanh lá)
draw_jumper_wire((610, 932), esp_pins["21"],  (234, 179, 8, 255))      # RES -> GPIO 21 (Vàng)
draw_jumper_wire((610, 1000), esp_pins["33"], (6, 182, 212, 255))      # DC -> GPIO 33 (Lam)
draw_jumper_wire((610, 1068), esp_pins["34"], (168, 85, 247, 255))     # CS -> GPIO 34 (Tím)

# Nối các dây Dupont từ Mic sang ESP32
draw_jumper_wire((1890, 692), esp_pins["GND"], (30, 30, 30, 255))      # L/R -> GND (Đen)
draw_jumper_wire((1890, 766), esp_pins["5"],  (249, 115, 22, 255))     # WS -> GPIO 5 (Cam)
draw_jumper_wire((1890, 840), esp_pins["4"],  (133, 77, 14, 255))      # SCK -> GPIO 4 (Nâu)
draw_jumper_wire((1890, 914), esp_pins["GND"], (30, 30, 30, 255))      # GND -> GND (Đen)
draw_jumper_wire((1890, 988), esp_pins["3V3"], (239, 68, 68, 255))      # VDD -> 3.3V (Đỏ)
draw_jumper_wire((1890, 1062), esp_pins["6"], (234, 179, 8, 255))     # SD -> GPIO 6 (Vàng)

out_file = r"d:\Dowload\KHKT\circuit_diagrams\anh_dau_noi_thuc_te_chi_tiet.png"
base.save(out_file, quality=95)
print(f"Master realistic wiring guide saved to: {out_file}")
