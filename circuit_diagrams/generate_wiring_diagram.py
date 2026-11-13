import os
from PIL import Image, ImageDraw, ImageFont

# Tạo ảnh sơ đồ nối dây độ phân giải cao 2400 x 1400
W, H = 2400, 1400
img = Image.new("RGB", (W, H), "#0b0f19")
draw = ImageDraw.Draw(img)

# Load fonts
try:
    font_title = ImageFont.truetype("arialbd.ttf", 46)
    font_sec = ImageFont.truetype("arialbd.ttf", 30)
    font_bold = ImageFont.truetype("arialbd.ttf", 22)
    font_med = ImageFont.truetype("arial.ttf", 20)
    font_sm = ImageFont.truetype("arial.ttf", 17)
    font_code = ImageFont.truetype("consola.ttf", 18)
except:
    font_title = font_sec = font_bold = font_med = font_sm = font_code = ImageFont.load_default()

# Header
draw.rectangle([(0, 0), (W, 110)], fill="#111827")
draw.line([(0, 110), (W, 110)], fill="#374151", width=3)
draw.text((60, 25), "SƠ ĐỒ NỐI DÂY: MICRO INMP441 + MÀN HÌNH TFT 1.44\" ST7735 + ESP32-S3", fill="#60a5fa", font=font_title)
draw.text((60, 75), "Theo firmware config.h: TFT GPIO 21,33-36 + Mic GPIO 4-6, không trùng GPIO camera FPC (XCLK 10, D0-D7 11-18, VSYNC/HREF/PCLK 38/47/13, SIOD/SIOC 40/39)", fill="#9ca3af", font=font_med)

# 3 KHỐI THIẾT BỊ:
# 1. TFT 1.44" (Trái)
# 2. ESP32-S3 CAM (Giữa)
# 3. INMP441 Mic (Phải)

# --- 1. MÀN HÌNH TFT 1.44" (X=80, Y=160, W=480, H=900) ---
tx, ty, tw, th = 80, 160, 480, 1150
draw.rounded_rectangle([(tx, ty), (tx+tw, ty+th)], radius=20, fill="#1e293b", outline="#3b82f6", width=3)
draw.rectangle([(tx, ty), (tx+tw, ty+70)], fill="#1d4ed8")
draw.text((tx+30, ty+20), "1. MÀN HÌNH TFT 1.44\" ST7735", fill="#ffffff", font=font_sec)

# Vẽ màn hình LCD bên trong
draw.rounded_rectangle([(tx+60, ty+100), (tx+tw-60, ty+420)], radius=10, fill="#0f172a", outline="#64748b", width=2)
draw.text((tx+130, ty+240), "[ LCD 128x128 ]\n   MẶT TRƯỚC", fill="#38bdf8", font=font_bold)

# 8 Chân TFT
tft_pins = [
    ("1. GND", "Nối GND (Dây Đen)", "#000000", "#94a3b8"),
    ("2. VCC", "Nối 3.3V (Dây Đỏ)", "#ef4444", "#f87171"),
    ("3. SCL", "Nối GPIO 36 - SPI CLK (Dây Cam)", "#f97316", "#fb923c"),
    ("4. SDA", "Nối GPIO 35 - SPI MOSI (Dây Xanh Lá)", "#22c55e", "#4ade80"),
    ("5. RES", "Nối GPIO 21 - Reset (Dây Vàng)", "#eab308", "#facc15"),
    ("6. DC",  "Nối GPIO 33 - Data/Cmd (Dây Lam)", "#06b6d4", "#22d3ee"),
    ("7. CS",  "Nối GPIO 34 - Chip Select (Dây Tím)", "#a855f7", "#c084fc"),
    ("8. BLK", "Nối 3.3V - Đèn nền sáng (Dây Đỏ)", "#ef4444", "#f87171")
]

py = ty + 460
for name, desc, col, text_col in tft_pins:
    draw.rounded_rectangle([(tx+25, py), (tx+tw-25, py+72)], radius=10, fill="#0f172a", outline=col, width=2)
    draw.ellipse([(tx+40, py+24), (tx+64, py+48)], fill=col, outline="#ffffff", width=2)
    draw.text((tx+80, py+14), name, fill="#ffffff", font=font_bold)
    draw.text((tx+80, py+42), desc, fill=text_col, font=font_sm)
    py += 84


# --- 2. ESP32-S3 WROOM CAM (Giữa: X=640, Y=160, W=1080, H=1150) ---
ex, ey, ew, eh = 640, 160, 1080, 1150
draw.rounded_rectangle([(ex, ey), (ex+ew, ey+eh)], radius=20, fill="#111827", outline="#10b981", width=3)
draw.rectangle([(ex, ey), (ex+ew, ey+70)], fill="#065f46")
draw.text((ex+240, ey+20), "2. BO MẠCH ESP32-S3-WROOM-1 CAM (DIP-40)", fill="#ffffff", font=font_sec)

# Vẽ 2 cổng Type-C ở trên đỉnh
draw.rectangle([(ex+300, ey+85), (ex+460, ey+125)], fill="#374151", outline="#9ca3af", width=2)
draw.text((ex+320, ey+95), "USB-OTG", fill="#ffffff", font=font_bold)

draw.rectangle([(ex+620, ey+85), (ex+780, ey+125)], fill="#374151", outline="#9ca3af", width=2)
draw.text((ex+635, ey+95), "USB-UART", fill="#4ade80", font=font_bold)

# Vẽ vị trí Camera FPC ở giữa
draw.rounded_rectangle([(ex+340, ey+160), (ex+740, ey+250)], radius=8, fill="#1f2937", outline="#f59e0b", width=2)
draw.text((ex+370, ey+185), "CÁP CAMERA FPC (GPIO 4-18)", fill="#fbbf24", font=font_bold)
draw.text((ex+390, ey+215), "KHÔNG CẮM DÂY NGOÀI VÀO", fill="#ef4444", font=font_sm)

# Vẽ 20 chân bên Trái (Left Header) và 20 chân bên Phải (Right Header)
left_pins = [
    ("GND", "Dây Đen chung", "#000000", True),
    ("19", "USB D- (Hệ thống)", "#374151", False),
    ("20", "USB D+ (Hệ thống)", "#374151", False),
    ("21", "-> MÀN HÌNH RES (Dây Vàng)", "#eab308", True),
    ("47", "Dự phòng", "#374151", False),
    ("48", "LED RGB bo mạch", "#10b981", False),
    ("45", "Dự phòng", "#374151", False),
    ("0",  "Nút BOOT", "#374151", False),
    ("35", "-> MÀN HÌNH SDA (Dây Xanh Lá)", "#22c55e", True),
    ("36", "-> MÀN HÌNH SCL (Dây Cam)", "#f97316", True),
    ("37", "-> MÀN HÌNH CS (Dây Tím)", "#a855f7", True),
    ("38", "-> MÀN HÌNH DC (Dây Lam)", "#06b6d4", True),
    ("39", "Dự phòng Loa LRC", "#6b7280", False),
    ("40", "-> MICRO SCK (Dây Nâu)", "#854d0e", True),
    ("41", "-> MICRO WS (Dây Cam)", "#f97316", True),
    ("42", "-> MICRO SD (Dây Vàng)", "#eab308", True),
    ("2",  "Dự phòng Loa BCLK", "#6b7280", False),
    ("1",  "Dự phòng Loa DIN", "#6b7280", False),
    ("RX", "UART0 RX", "#374151", False),
    ("TX", "UART0 TX", "#374151", False)
]

right_pins = [
    ("5V", "Nguồn 5V USB", "#dc2626", False),
    ("14", "Dự phòng", "#374151", False),
    ("13", "Camera PCLK", "#78350f", False),
    ("12", "Camera D4", "#78350f", False),
    ("11", "Camera D0", "#78350f", False),
    ("10", "Camera D3", "#78350f", False),
    ("9",  "Camera D1", "#78350f", False),
    ("46", "Dự phòng", "#374151", False),
    ("3",  "Dự phòng", "#374151", False),
    ("8",  "Camera D2", "#78350f", False),
    ("18", "Camera D5", "#78350f", False),
    ("17", "Camera D6", "#78350f", False),
    ("16", "Camera D7", "#78350f", False),
    ("15", "Camera XCLK", "#78350f", False),
    ("7",  "Camera HREF", "#78350f", False),
    ("6",  "Camera VSYNC", "#78350f", False),
    ("5",  "Camera SCL", "#78350f", False),
    ("4",  "Camera SDA", "#78350f", False),
    ("EN", "Nút RESET", "#374151", False),
    ("3V3","Nguồn 3.3V (Dây Đỏ)", "#ef4444", True)
]

# Vẽ chân trái
py = ey + 270
for pin, note, col, highlight in left_pins:
    box_w = 460
    border = col if highlight else "#374151"
    bg = "#1e293b" if highlight else "#0f172a"
    draw.rounded_rectangle([(ex+30, py), (ex+30+box_w, py+38)], radius=6, fill=bg, outline=border, width=2 if highlight else 1)
    draw.ellipse([(ex+45, py+10), (ex+63, py+28)], fill=col, outline="#ffffff")
    draw.text((ex+75, py+8), f"GPIO {pin}" if pin.isdigit() else pin, fill="#ffffff" if highlight else "#9ca3af", font=font_bold if highlight else font_sm)
    draw.text((ex+175, py+10), note, fill=col if highlight else "#6b7280", font=font_sm)
    py += 43

# Vẽ chân phải
py = ey + 270
for pin, note, col, highlight in right_pins:
    box_w = 460
    border = col if highlight else "#374151"
    bg = "#1e293b" if highlight else "#0f172a"
    draw.rounded_rectangle([(ex+ew-30-box_w, py), (ex+ew-30, py+38)], radius=6, fill=bg, outline=border, width=2 if highlight else 1)
    draw.ellipse([(ex+ew-30-box_w+15, py+10), (ex+ew-30-box_w+33, py+28)], fill=col, outline="#ffffff")
    draw.text((ex+ew-30-box_w+45, py+8), f"GPIO {pin}" if pin.isdigit() else pin, fill="#ffffff" if highlight else "#9ca3af", font=font_bold if highlight else font_sm)
    draw.text((ex+ew-30-box_w+145, py+10), note, fill=col if highlight else "#6b7280", font=font_sm)
    py += 43


# --- 3. MICRO INMP441 (Phải: X=1790, Y=160, W=530, H=1150) ---
mx, my, mw, mh = 1790, 160, 530, 1150
draw.rounded_rectangle([(mx, my), (mx+mw, my+mh)], radius=20, fill="#1e293b", outline="#ec4899", width=3)
draw.rectangle([(mx, my), (mx+mw, my+70)], fill="#be185d")
draw.text((mx+50, my+20), "3. MICRO I2S INMP441 (TRÒN)", fill="#ffffff", font=font_sec)

# Vẽ mô hình micro tròn Ø14mm với lỗ acoustic ở giữa
draw.ellipse([(mx+170, my+110), (mx+360, my+300)], fill="#0f172a", outline="#f472b6", width=4)
draw.ellipse([(mx+245, my+185), (mx+285, my+225)], fill="#eab308", outline="#ca8a04", width=2)
draw.text((mx+210, my+315), "Lỗ thu âm vàng ở giữa", fill="#f472b6", font=font_sm)

# Vẽ 2 hàng chân song song 2x3
draw.rounded_rectangle([(mx+80, my+360), (mx+mw-80, my+520)], radius=12, fill="#0f172a", outline="#64748b", width=2)
draw.text((mx+130, my+375), "ĐẦU CHÂN 2 HÀNG (2x3 HEADER)", fill="#38bdf8", font=font_bold)

draw.text((mx+110, my+420), "HÀNG TRÁI:   [ L/R ]    [ WS ]    [ SCK ]", fill="#ffffff", font=font_code)
draw.text((mx+110, my+465), "HÀNG PHẢI:  [ GND ]   [ VDD ]   [ SD  ]", fill="#ffffff", font=font_code)

# Chi tiết 6 chân nối
mic_pins = [
    ("L/R", "Nối GND (Chọn kênh Trái)", "#000000", "#94a3b8"),
    ("WS",  "Nối GPIO 5 (Dây Cam)", "#f97316", "#fb923c"),
    ("SCK", "Nối GPIO 4 (Dây Nâu)", "#854d0e", "#a16207"),
    ("GND", "Nối GND (Dây Đen)", "#000000", "#94a3b8"),
    ("VDD", "Nối 3.3V (Dây Đỏ)", "#ef4444", "#f87171"),
    ("SD",  "Nối GPIO 6 (Dây Vàng)", "#eab308", "#facc15")
]

py = my + 560
for pin, desc, col, text_col in mic_pins:
    draw.rounded_rectangle([(mx+30, py), (mx+mw-30, py+80)], radius=10, fill="#0f172a", outline=col, width=2)
    draw.ellipse([(mx+50, py+28), (mx+74, py+52)], fill=col, outline="#ffffff", width=2)
    draw.text((mx+90, py+16), f"Chân {pin}", fill="#ffffff", font=font_bold)
    draw.text((mx+90, py+46), desc, fill=text_col, font=font_sm)
    py += 95

# Lưu file ảnh độ nét cao
out_png = r"d:\Dowload\KHKT\circuit_diagrams\so_do_noi_day_mic_man_hinh.png"
img.save(out_png, quality=95)
print(f"Diagram saved: {out_png}")
