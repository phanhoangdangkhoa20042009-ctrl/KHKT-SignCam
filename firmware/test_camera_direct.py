import serial
import time
import sys
import os
from PIL import Image

sys.stdout.reconfigure(encoding='utf-8')

port_name = 'COM11'
baud_rate = 115200
output_jpg = r'd:\Dowload\KHKT\circuit_diagrams\camera_direct_test.jpg'

print(f"=== KẾT NỐI ESP32-S3 TRỰC TIẾP QUA {port_name} ===")

try:
    ser = serial.Serial(port_name, baud_rate, timeout=2)
except Exception as e:
    print(f"Lỗi mở cổng {port_name}: {e}")
    sys.exit(1)

# Đợi 2.5s để đọc log boot của ESP32
time.sleep(2.5)
lines = []
t0 = time.time()
while time.time() - t0 < 4:
    if ser.in_waiting:
        line = ser.readline().decode('utf-8', errors='replace').strip()
        if line:
            lines.append(line)
            print(f"[ESP32 LOG] {line}")
    else:
        time.sleep(0.1)

print("\n=== GỬI LỆNH CHỤP ẢNH (SNAP) TRỰC TIẾP QUA USB ===")
ser.write(b"SNAP\n")
ser.flush()

# Đợi nhận hình ảnh
img_data = bytearray()
receiving = False
expected_len = 0
t_start = time.time()

while time.time() - t_start < 8:
    if ser.in_waiting:
        line = ser.readline()
        line_str = line.decode('utf-8', errors='replace').strip()
        
        if ">>>IMAGE_START:" in line_str:
            expected_len = int(line_str.split(":")[1])
            print(f"[USB STREAM] Bắt đầu nhận {expected_len} bytes hình ảnh...")
            receiving = True
            # Đọc đúng expected_len bytes
            while len(img_data) < expected_len and (time.time() - t_start < 8):
                chunk = ser.read(min(ser.in_waiting or 1, expected_len - len(img_data)))
                if chunk:
                    img_data.extend(chunk)
            print(f"[USB STREAM] Đã nhận {len(img_data)}/{expected_len} bytes!")
            break
        elif line_str:
            print(f"[ESP32] {line_str}")
    else:
        time.sleep(0.05)

ser.close()

if len(img_data) > 0 and len(img_data) == expected_len:
    # Lưu file JPG
    os.makedirs(os.path.dirname(output_jpg), exist_ok=True)
    with open(output_jpg, 'wb') as f:
        f.write(img_data)
    
    print(f"\n✅ ĐÃ LƯU ẢNH THẬT VÀO: {output_jpg}")
    print(f"Kích thước file: {len(img_data):,} bytes")
    
    # Kiểm tra bằng Pillow
    try:
        with Image.open(output_jpg) as img:
            print(f"Định dạng: {img.format}")
            print(f"Độ phân giải: {img.width} x {img.height} pixels")
            print(f"Hệ màu: {img.mode}")
            print("\n🎉 CAMERA OV2640 HOẠT ĐỘNG HOÀN TOÀN BÌNH THƯỜNG TRÊN PHẦN CỨNG THẬT 100%!")
    except Exception as img_err:
        print(f"Lỗi kiểm tra ảnh: {img_err}")
else:
    print(f"\n❌ Chưa nhận đủ dữ liệu ảnh (Nhận được {len(img_data)} bytes)")
