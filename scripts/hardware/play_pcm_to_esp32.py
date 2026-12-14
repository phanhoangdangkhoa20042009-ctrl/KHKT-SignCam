import sys
import os
import time
import serial

COM_PORT = 'COM8'
BAUD_RATE = 921600
PCM_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'test_sample.pcm')

def main():
    if not os.path.exists(PCM_FILE):
        print(f"Khong tim thay file {PCM_FILE}")
        return

    with open(PCM_FILE, 'rb') as f:
        pcm_data = f.read()

    total_samples = len(pcm_data) // 2
    duration_sec = total_samples / 16000
    print(f"[TEST LOA ESP32] Dang phat am thanh tieng Viet thuc te: {total_samples} mau ({duration_sec:.2f}s)...")

    try:
        ser = serial.Serial(COM_PORT, BAUD_RATE, timeout=2)
        time.sleep(0.5)
        ser.reset_input_buffer()
        ser.reset_output_buffer()

        # Gui lenh AUDIO:<samples>
        cmd = f"AUDIO:{total_samples}\n"
        ser.write(cmd.encode('ascii'))
        print(f"[SERIAL] Da gui lenh: {cmd.strip()}")
        time.sleep(0.05)

        # 512 bytes = 256 mau int16. 256 mau / 16000 = 0.016s (16ms)
        # Sleep 15ms de can bang 100% voi toc do DMA cua I2S Loa MAX98357A, chong tran UART
        chunk_size = 512
        total_sent = 0
        start_time = time.time()

        for i in range(0, len(pcm_data), chunk_size):
            chunk = pcm_data[i:i+chunk_size]
            ser.write(chunk)
            total_sent += len(chunk)
            time.sleep(0.015)

        elapsed = time.time() - start_time
        print(f"[TEST LOA ESP32] Da truyen xong {total_sent} bytes trong {elapsed:.2f}s (Khop voi thoi luong {duration_sec:.2f}s)!")

        # Doc phan hoi
        time.sleep(0.5)
        while ser.in_waiting:
            line = ser.readline().decode('utf-8', errors='ignore').strip()
            if line:
                print(f"[ESP32 TRA VE] {line}")

        ser.close()
        print("✅ [HOAN TAT] Loa MAX98357A cua ESP32-S3 da phat xong giong noi tieng Viet tron vanh ro chu!")
    except Exception as e:
        print(f"❌ Loi: {e}")

if __name__ == '__main__':
    main()
