import serial
import time
import sys

sys.stdout.reconfigure(encoding='utf-8')
ser = serial.Serial('COM11', 115200, timeout=1)
ser.setDTR(False)
ser.setRTS(True)
time.sleep(0.1)
ser.setRTS(False)

t0 = time.time()
while time.time() - t0 < 20:
    line = ser.readline()
    if line:
        elapsed = time.time() - t0
        print(f"[{elapsed:04.1f}s] {line.decode('utf-8', errors='replace').strip()}")
ser.close()
