#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
==============================================================================
SignCam V2.0 — Auto Flasher & Monitor
==============================================================================
Tự động phát hiện board ESP32-S3 khi:
1. Cắm vào cổng UART CH343 (COM9, COM11, v.v.)
2. Hoặc người dùng bấm giữ BOOT + nhấp RST trên cổng Native USB (COM7)
Và tự động nạp firmware, sau đó mở giao diện camera!
==============================================================================
"""

import sys
import time
import subprocess
import os

try:
    import serial.tools.list_ports as lp
except ImportError:
    print("[ERROR] pyserial is required!")
    sys.exit(1)

ESPTOOL_PATH = r"C:\Users\ADMIN\.platformio\packages\tool-esptool\esptool.exe"


def is_port_in_bootloader(port):
    """Kiểm tra nhanh xem cổng COM có đang ở chế độ Bootloader sẵn sàng nạp hay không."""
    cmd = [ESPTOOL_PATH, "--chip", "esp32s3", "--port", port, "--connect-attempts", "1", "chip-id"]
    try:
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=4)
        return (res.returncode == 0) and ("Chip is ESP32-S3" in res.stdout)
    except Exception:
        return False


def upload_firmware(port):
    """Nạp firmware qua PlatformIO."""
    print(f"\n=======================================================")
    print(f">>> PHÁT HIỆN BOARD SẴN SÀNG TẠI CỔNG {port}! BẮT ĐẦU NẠP...")
    print(f"=======================================================\n")
    cmd = ["pio", "run", "-d", "firmware", "-t", "upload", "--upload-port", port]
    res = subprocess.run(cmd)
    if res.returncode == 0:
        print(f"\n✅ NẠP FIRMWARE THÀNH CÔNG VÀO {port}!")
        return True
    else:
        print(f"\n❌ LỖI NẠP FIRMWARE VÀO {port} (code {res.returncode})")
        return False


def main():
    print("==================================================================")
    print("=== SIGNCAM V2.0 — AUTO FLASHER ĐANG CHẠY & CHỜ PHẦN CỨNG... ===")
    print("==================================================================")
    print("Hệ thống đang liên tục quét tìm:")
    print("  1. Cổng UART tự động (CH343 / COM9 / COM11)")
    print("  2. Hoặc Cổng Native USB (COM7) khi người dùng bấm giữ BOOT + nhấp RST")
    print("------------------------------------------------------------------")

    known_ports = set()
    poll_count = 0

    while True:
        poll_count += 1
        current_ports = list(lp.comports())
        current_devs = [p.device for p in current_ports]

        # Kiểm tra xem có cổng UART CH343 mới xuất hiện không
        for p in current_ports:
            hwid = (p.hwid or "").upper()
            desc = (p.description or "").upper()

            # Nếu là cổng CH343 / CH340 hoặc cổng mới xuất hiện không phải COM7
            if ("1A86" in hwid or "CH343" in desc or "CH340" in desc or (p.device != "COM7" and p.device not in known_ports)):
                print(f"\n[AUTO-FLASHER] Phát hiện cổng UART mới: {p.device} ({p.description})")
                if upload_firmware(p.device):
                    return
                time.sleep(2)

        # Nếu chỉ có COM7 (Native USB)
        if "COM7" in current_devs:
            sys.stdout.write(f"\r[AUTO-FLASHER] Quét #{poll_count}: COM7 đang kết nối. Hãy nhấn giữ BOOT + nhấp RST để nạp...")
            sys.stdout.flush()

            if is_port_in_bootloader("COM7"):
                print("\n[AUTO-FLASHER] ĐÃ PHÁT HIỆN COM7 VÀO CHẾ ĐỘ BOOTLOADER!")
                if upload_firmware("COM7"):
                    return
                time.sleep(2)
        else:
            sys.stdout.write(f"\r[AUTO-FLASHER] Quét #{poll_count}: Đang tìm cổng... Hiện có: {current_devs}")
            sys.stdout.flush()

        time.sleep(1)


if __name__ == "__main__":
    main()
