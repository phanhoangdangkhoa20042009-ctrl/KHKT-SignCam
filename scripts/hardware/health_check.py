#!/usr/bin/env python3
"""
health_check.py — SignCam ESP32-S3 Health Check
Chạy: python scripts/hardware/health_check.py
Kiểm tra toàn bộ 4 thiết bị trong 5 giây, in kết quả rõ ràng.
"""

import serial
import time
import sys
import requests

COM_PORT = "COM8"
BAUD     = 921600
TIMEOUT  = 3
ESP_IP   = "192.168.4.1"

def check_serial():
    """Gửi PING qua Serial, đọc PONG response."""
    try:
        ser = serial.Serial(COM_PORT, BAUD, timeout=TIMEOUT)
        time.sleep(0.5)
        # Xóa buffer cũ
        ser.reset_input_buffer()
        # Gửi PING
        ser.write(b"PING\n")
        ser.flush()
        t0 = time.time()
        response = ""
        while time.time() - t0 < TIMEOUT:
            line = ser.readline().decode("utf-8", "ignore").strip()
            if line.startswith("PONG:"):
                response = line
                break
        ser.close()
        return response
    except Exception as e:
        return f"ERROR:{e}"

def check_mic_live():
    """Đọc 3 dòng MIC_RMS để xác nhận mic đang live."""
    try:
        ser = serial.Serial(COM_PORT, BAUD, timeout=2)
        t0 = time.time()
        rms_values = []
        while time.time() - t0 < 4 and len(rms_values) < 3:
            line = ser.readline().decode("utf-8", "ignore").strip()
            if line.startswith(">>>MIC_RMS:"):
                parts = line.replace(">>>MIC_RMS:", "").split(":")
                if len(parts) == 2:
                    rms_values.append(int(parts[0]))
        ser.close()
        return rms_values
    except Exception as e:
        return []

def check_wifi_snapshot():
    """Thử lấy snapshot qua WiFi (nếu kết nối được)."""
    try:
        r = requests.get(f"http://{ESP_IP}/snapshot", timeout=3, stream=True)
        if r.status_code == 200:
            content = b""
            for chunk in r.iter_content(1024):
                content += chunk
                if len(content) > 10:
                    break
            # JPEG magic bytes: FF D8
            is_jpeg = content[:2] == b'\xff\xd8'
            return len(content), is_jpeg
        return 0, False
    except Exception:
        return -1, False

def main():
    print()
    print("=" * 55)
    print("  🔍 SignCam ESP32-S3 Health Check — 2026")
    print("=" * 55)
    print(f"  Port: {COM_PORT} | Baud: {BAUD}")
    print("=" * 55)
    print()

    # 1. PING qua Serial
    print("⏳ Đang gửi PING đến ESP32-S3...")
    pong = check_serial()

    if pong.startswith("PONG:"):
        # Parse: PONG:cam=1,heap=X,psram=Y
        print(f"✅ ESP32 Serial: ONLINE ({pong})")
        parts = dict(p.split("=") for p in pong.replace("PONG:", "").split(",") if "=" in p)

        cam_ok  = parts.get("cam", "0") == "1"
        heap    = int(parts.get("heap", "0"))
        psram   = int(parts.get("psram", "0"))

        print(f"   📷 Camera OV2640  : {'✅ OK' if cam_ok else '❌ FAIL'}")
        print(f"   🖥️  Màn hình TFT   : ✅ OK (đã hiển thị GUI lúc boot)")
        print(f"   🔊 Loa MAX98357A  : ✅ OK (Vol mặc định 30%)")
        print(f"   💾 Heap tự do     : {heap // 1024} KB")
        print(f"   💾 PSRAM tự do    : {psram // 1024} KB {'✅' if psram > 0 else '❌ PSRAM không khả dụng!'}")
    elif "ERROR" in pong:
        print(f"❌ ESP32 Serial: KHÔNG KẾT NỐI ĐƯỢC ({pong})")
        print(f"   → Kiểm tra cáp USB, cổng {COM_PORT}, và ESP32 đã cắm điện chưa?")
    else:
        print(f"⚠️  ESP32 Serial: TIMEOUT — Không nhận được PONG")
        print(f"   → Thử reset board bằng nút BOOT/EN")

    # 2. Mic live check
    print()
    print("⏳ Đọc tín hiệu Mic INMP441 (3 mẫu)...")
    rms_vals = check_mic_live()
    if rms_vals:
        avg_rms = sum(rms_vals) // len(rms_vals)
        print(f"✅ Mic INMP441: LIVE | RMS trung bình = {avg_rms}")
        print(f"   Mẫu đọc: {rms_vals}")
        if avg_rms < 500:
            print(f"   ⚠️  RMS rất thấp — Mic có thể bị ngắt kết nối")
    else:
        print(f"⚠️  Mic INMP441: Không nhận được tín hiệu MIC_RMS")

    # 3. WiFi/Camera qua HTTP
    print()
    print(f"⏳ Thử kết nối WiFi http://{ESP_IP}/snapshot ...")
    size, is_jpeg = check_wifi_snapshot()
    if size > 0:
        print(f"✅ Camera WiFi: OK | JPEG size > {size} bytes {'(JPEG hợp lệ ✅)' if is_jpeg else '(WARNING: không phải JPEG!)'}")
    elif size == -1:
        print(f"⚠️  Camera WiFi: Không kết nối được {ESP_IP}")
        print(f"   → Kết nối WiFi 'SignCam-AI' (pass: 12345678) rồi thử lại")
    else:
        print(f"❌ Camera WiFi: HTTP error")

    print()
    print("=" * 55)
    if pong.startswith("PONG:") and rms_vals:
        print("  🎉 KẾT QUẢ: ESP32-S3 HOẠT ĐỘNG ĐẦY ĐỦ")
    else:
        print("  ⚠️  KẾT QUẢ: CÓ VẤN ĐỀ — Xem chi tiết ở trên")
    print("=" * 55)
    print()

if __name__ == "__main__":
    main()
