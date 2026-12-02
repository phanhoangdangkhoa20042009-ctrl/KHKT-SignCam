import serial, time

try:
    ser = serial.Serial('COM8', 921600, timeout=0.5)
    ser.dtr = False
    ser.rts = True
    time.sleep(0.1)
    ser.rts = False
    time.sleep(0.3)
    t0 = time.time()
    while time.time() - t0 < 8.0:
        line = ser.readline().decode('utf-8', errors='ignore').strip()
        if line:
            print(f"[{time.time()-t0:.2f}s] {line}")
    ser.close()
except Exception as e:
    print("ERR:", e)
