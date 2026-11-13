import serial
import time
import io
import tkinter as tk
from PIL import Image, ImageTk

PORT = 'COM11'
BAUD = 921600

class CameraViewer:
    def __init__(self, root):
        self.root = root
        self.root.title("SignCam OV2640 - Live Camera USB Direct (Zero-WiFi)")
        self.root.geometry("420x400")
        self.root.configure(bg="#1e1e1e")

        self.label_status = tk.Label(root, text="Dang ket noi cổng USB...", fg="#00bcd4", bg="#1e1e1e", font=("Arial", 11, "bold"))
        self.label_status.pack(pady=10)

        self.label_img = tk.Label(root, bg="#000000", width=320, height=240)
        self.label_img.pack(pady=5)

        self.ser = None
        self.running = True
        self.init_serial()

        self.root.protocol("WM_DELETE_WINDOW", self.on_close)
        self.update_frame()

    def init_serial(self):
        try:
            self.ser = serial.Serial(PORT, BAUD, timeout=1)
            time.sleep(1)
            # Gui lenh PING de danh thuc
            self.ser.write(b"PING\n")
            self.label_status.config(text="Ket noi USB thanh cong! Dang doc Camera...", fg="#4caf50")
        except Exception as e:
            self.label_status.config(text=f"Loi COM: {e}", fg="#f44336")

    def get_snapshot(self):
        if not self.ser or not self.ser.is_open:
            return None
        try:
            self.ser.reset_input_buffer()
            self.ser.write(b"SNAP\n")
            
            # Tim dong >>>IMAGE_START:<len>
            start_time = time.time()
            data_len = 0
            while time.time() - start_time < 1.5:
                line = self.ser.readline().decode('utf-8', errors='ignore').strip()
                if line.startswith(">>>IMAGE_START:"):
                    data_len = int(line.split(":")[1])
                    break
            
            if data_len > 0:
                raw_bytes = self.ser.read(data_len)
                if len(raw_bytes) == data_len:
                    b = bytearray(raw_bytes)
                    if len(b) > 10 and b[0] == 0xFF and b[1] == 0xD8 and b[2] == 0xFF and b[3] == 0xC0 and b[6:10] == b'JFIF':
                        b[3] = 0xE0
                    return bytes(b)
        except Exception as e:
            print("SNAP ERR:", e)
        return None

    def update_frame(self):
        if self.running:
            img_data = self.get_snapshot()
            if img_data:
                try:
                    img = Image.open(io.BytesIO(img_data))
                    img_scaled = img.resize((320, 240), Image.Resampling.NEAREST)
                    img_tk = ImageTk.PhotoImage(img_scaled)
                    self.label_img.config(image=img_tk)
                    self.label_img.image = img_tk
                    self.label_status.config(text=f"Live Camera OK ({len(img_data)} B, {img.width}x{img.height})", fg="#4caf50")
                except Exception as e:
                    self.label_status.config(text=f"Loi giai ma JPEG: {e}", fg="#ff9800")
            
            self.root.after(60, self.update_frame)

    def on_close(self):
        self.running = False
        if self.ser and self.ser.is_open:
            self.ser.close()
        self.root.destroy()

if __name__ == "__main__":
    root = tk.Tk()
    app = CameraViewer(root)
    root.mainloop()

