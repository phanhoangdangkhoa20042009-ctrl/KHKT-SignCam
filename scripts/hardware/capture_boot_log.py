#!/usr/bin/env python3
"""
capture_boot_log.py — Lưu boot log ESP32-S3 vào file
Chạy NGAY SAU KHI nạp firmware để bắt log khởi động.
Dùng: python scripts/hardware/capture_boot_log.py
"""

import serial
import time
import os
from datetime import datetime

COM_PORT = "COM8"
BAUD     = 921600
DURATION = 15  # Giây đọc log
LOGS_DIR = "logs"

os.makedirs(LOGS_DIR, exist_ok=True)
timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
log_file  = os.path.join(LOGS_DIR, f"boot_{timestamp}.txt")

print(f"📡 Đang đọc boot log từ {COM_PORT}...")
print(f"💾 Lưu vào: {log_file}")
print(f"⏱️  Thời gian: {DURATION} giây")
print("-" * 50)

try:
    ser = serial.Serial(COM_PORT, BAUD, timeout=1)
    lines = []
    t0 = time.time()
    while time.time() - t0 < DURATION:
        line = ser.readline().decode("utf-8", "ignore").strip()
        if line:
            ts = datetime.now().strftime("%H:%M:%S.%f")[:-3]
            entry = f"[{ts}] {line}"
            print(entry)
            lines.append(entry)
    ser.close()

    with open(log_file, "w", encoding="utf-8") as f:
        f.write(f"# Boot Log — SignCam ESP32-S3\n")
        f.write(f"# Captured: {datetime.now().isoformat()}\n")
        f.write(f"# Port: {COM_PORT} | Baud: {BAUD}\n")
        f.write("-" * 50 + "\n")
        f.write("\n".join(lines))

    # Phân tích nhanh kết quả
    print("-" * 50)
    content = "\n".join(lines)
    checks = {
        "TFT ST7735"   : "TFT" in content and "THANH CONG" in content,
        "Loa MAX98357A": "Loa MAX98357A" in content and "OK" in content,
        "Mic INMP441"  : "Micro INMP441" in content and "OK" in content,
        "Camera OV2640": "Camera OV2640" in content and "OK" in content,
        "WiFi AP"      : "SignCam-AI" in content,
    }
    print("\n📊 Kết quả phân tích boot log:")
    for device, ok in checks.items():
        print(f"  {'✅' if ok else '❌'} {device}")

    print(f"\n✅ Log đã lưu: {log_file}")

except Exception as e:
    print(f"❌ Lỗi: {e}")
