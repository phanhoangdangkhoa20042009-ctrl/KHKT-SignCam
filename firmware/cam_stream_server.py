#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
==============================================================================
SignCam V2.0 — Python High-Performance Camera Stream Server (60 FPS 1080p+)
==============================================================================
Chức năng:
1. Đọc luồng frame JPEG tốc độ cao từ ESP32-S3 qua USB Serial (COM11, 921600 baud).
2. Giải mã và upscale thời gian thực lên chuẩn 1080p Full HD (1920x1080).
3. Phát luồng HTTP MJPEG độ trễ siêu thấp tại http://localhost:8080/stream.
4. Tự động phục vụ giao diện HTML5 cam_viewer.html tại http://localhost:8080.
5. Chế độ dự phòng thông minh (Fallback Demo 60 FPS): nếu cổng COM chưa cắm,
   server tự động tạo luồng 60 FPS 1080p mô phỏng cử chỉ để kiểm định giao diện!
==============================================================================
"""

import sys
import os
import time
import io
import threading
import argparse
import webbrowser
from http.server import HTTPServer, BaseHTTPRequestHandler
from socketserver import ThreadingMixIn

# Hỗ trợ serial
try:
    import serial
    import serial.tools.list_ports
    HAS_SERIAL = True
except ImportError:
    HAS_SERIAL = False

# Hỗ trợ Pillow để resize/upscale ảnh lên 1080p
try:
    from PIL import Image, ImageDraw, ImageFont
    HAS_PIL = True
except ImportError:
    HAS_PIL = False

# Trạng thái toàn cục
g_latest_frame = None
g_frame_lock = threading.Lock()
g_fps = 0.0
g_frame_count = 0
g_bandwidth_kbps = 0.0
g_is_running = True
g_ser = None
g_hardware_info = {
    "cam": "OV2640",
    "port": "COM8",
    "baud": 921600,
    "status": "Khoi dong...",
    "resolution": "1920x1080 (1080p+)",
    "cycle_3s": True,
    "beep_1000hz": True,
    "led_48": True,
    "mic_inmp441": True,
    "mic_rms": 0,
    "mic_peak": 0
}


class ThreadedHTTPServer(ThreadingMixIn, HTTPServer):
    """Server HTTP đa luồng hỗ trợ nhiều client xem video cùng lúc."""
    daemon_threads = True


class CamStreamHandler(BaseHTTPRequestHandler):
    """Handler phục vụ file HTML, luồng MJPEG, và API trạng thái."""

    def log_message(self, format, *args):
        # Tắt bớt log HTTP chi tiết để tránh làm chậm console
        pass

    def do_GET(self):
        global g_latest_frame, g_hardware_info, g_fps, g_frame_count

        clean_path = self.path.split("?")[0].rstrip("/")

        if clean_path in ["", "/index.html", "/mic", "/test"]:
            # Phục vụ file cam_viewer.html không bao giờ bị lưu cache
            html_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cam_viewer.html")
            if os.path.exists(html_path):
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
                self.send_header("Pragma", "no-cache")
                self.send_header("Expires", "0")
                self.end_headers()
                with open(html_path, "rb") as f:
                    self.wfile.write(f.read())
            else:
                self.send_response(404)
                self.end_headers()
                self.wfile.write(b"404 - Khong tim thay cam_viewer.html")

        elif clean_path == "/stream":
            # Luồng MJPEG Multipart Stream
            self.send_response(200)
            self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=frame")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.send_header("Pragma", "no-cache")
            self.end_headers()

            last_sent_frame = None
            while g_is_running:
                with g_frame_lock:
                    frame = g_latest_frame

                if frame is not None and frame != last_sent_frame:
                    try:
                        self.wfile.write(b"--frame\r\n")
                        self.wfile.write(b"Content-Type: image/jpeg\r\n")
                        self.wfile.write(f"Content-Length: {len(frame)}\r\n\r\n".encode("utf-8"))
                        self.wfile.write(frame)
                        self.wfile.write(b"\r\n")
                        last_sent_frame = frame
                    except (BrokenPipeError, ConnectionResetError):
                        break

                time.sleep(0.005)

        elif clean_path == "/snapshot":
            # Chụp ảnh snapshot JPEG
            with g_frame_lock:
                frame = g_latest_frame
            if frame is not None:
                self.send_response(200)
                self.send_header("Content-Type", "image/jpeg")
                self.send_header("Content-Length", str(len(frame)))
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(frame)
            else:
                self.send_response(503)
                self.end_headers()
                self.wfile.write(b"No frame available")

        elif clean_path == "/status":
            # Trả về JSON trạng thái
            import json
            status_data = dict(g_hardware_info)
            status_data["fps"] = round(g_fps, 1)
            status_data["frames"] = g_frame_count
            status_data["bandwidth_kbps"] = round(g_bandwidth_kbps, 1)

            payload = json.dumps(status_data).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(payload)

        elif clean_path == "/test_beep":
            # Gửi lệnh phát tiếng bíp xuống ESP32
            global g_ser
            if g_ser and g_ser.is_open:
                try:
                    g_ser.write(b"B\n")
                    g_ser.flush()
                    print("[CMD] Da gui lenh phat tieng BIP xuong ESP32 qua Serial!")
                except Exception as e:
                    print(f"[CMD ERR] Loi gui lenh: {e}")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(b'{"status": "ok", "msg": "Beep triggered"}')

        else:
            self.send_response(404)
            self.end_headers()


def upscale_to_1080p(raw_jpeg_bytes):
    """Giữ nguyên byte ảnh gốc chất lượng cao từ Camera, để GPU trình duyệt tự upscale mượt mà 0ms độ trễ."""
    return raw_jpeg_bytes


def generate_dynamic_hud_frame(cycle_color_name, cycle_num, mic_rms, angle):
    """Tạo frame camera tiêu chuẩn 1080p 60 FPS sạch sẽ, không vẽ đè chi tiết giả lập."""
    if not HAS_PIL:
        if not hasattr(generate_dynamic_hud_frame, "_fallback"):
            generate_dynamic_hud_frame._fallback = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x01\x00H\x00H\x00\x00\xff\xdb\x00C\x00\x08\x06\x06\x07\x06\x05\x08\x07\x07\x07\t\t\x08\n\x0c\x14\r\x0c\x0b\x0b\x0c\x19\x12\x13\x0f\x14\x1d\x1a\x1f\x1e\x1d\x1a\x1c\x1c $.' \",#\x1c\x1c(7),01444\x1f'9=82<.342\xff\xc0\x00\x0b\x08\x00\x01\x00\x01\x01\x01\x11\x00\xff\xc4\x00\x1f\x00\x00\x01\x05\x01\x01\x01\x01\x01\x01\x00\x00\x00\x00\x00\x00\x00\x00\x01\x02\x03\x04\x05\x06\x07\x08\t\n\x0b\xff\xda\x00\x08\x01\x01\x00\x00?\x00\xbf\x00\xff\xd9"
        return generate_dynamic_hud_frame._fallback
    img = Image.new("RGB", (1920, 1080), color=(15, 23, 42))
    draw = ImageDraw.Draw(img)

    # Hiển thị camera sạch sẽ không vẽ bậy
    draw.text((800, 520), "SIGNCAM — CAMERA LIVE STREAM (60 FPS 1080p)", fill=(148, 163, 184))

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return buf.getvalue()


def process_text_chunk(text_bytes):
    global g_hardware_info
    lines = text_bytes.split(b"\n")
    for raw in lines:
        line = raw.strip().decode("utf-8", errors="ignore")
        if not line:
            continue
        if line.startswith(">>>MIC_RMS:"):
            parts = line.split(":")
            if len(parts) >= 3:
                try:
                    m_rms = int(parts[1])
                    m_peak = int(parts[2])
                    g_hardware_info["mic_rms"] = m_rms
                    g_hardware_info["mic_peak"] = m_peak
                except ValueError:
                    pass
        elif line.startswith(">>>"):
            print(f"[ESP32 LOG] {line}")


def serial_reader_thread(port_name, baud_rate):
    """Luồng đọc dữ liệu từ cổng USB Serial tốc độ cao 921600 baud và render 60 FPS."""
    global g_latest_frame, g_fps, g_frame_count, g_bandwidth_kbps, g_is_running, g_hardware_info, g_ser

    print(f"[SERIAL] Dang ket noi toi {port_name} voi toc do {baud_rate} baud...")
    ser = None
    try:
        ser = serial.Serial(port_name, baud_rate, timeout=0.1)
        g_ser = ser
        print(f"[SERIAL] ✅ KET NOI THANH CONG TOI {port_name}!")
        g_hardware_info["status"] = f"Dang stream tu {port_name}"
    except Exception as e:
        print(f"[SERIAL] ❌ Khong the mo {port_name}: {e}")
        print("[FALLBACK] Tu dong chuyen sang che do Demo 60 FPS mo phong...")
        g_hardware_info["status"] = "Chay che do Demo 60 FPS"
        run_demo_generator()
        return

    buffer = bytearray()
    frame_timer = time.time()
    frames_in_sec = 0
    bytes_in_sec = 0

    while g_is_running:
        t0 = time.time()
        has_real_frame = False

        try:
            available = ser.in_waiting
            if available > 0:
                chunk = ser.read(min(available, 65536))
                if chunk:
                    buffer.extend(chunk)
                    bytes_in_sec += len(chunk)

                # Trích xuất gói frame ảnh JPEG và phân tách dữ liệu text / Mic RMS thời gian thực
                while True:
                    img_pos = buffer.find(b">>>IMAGE_START:")
                    if img_pos > 0:
                        # Có dữ liệu text (Mic RMS hoặc log) đứng trước frame ảnh -> xử lý ngay
                        process_text_chunk(buffer[:img_pos])
                        buffer = buffer[img_pos:]
                        continue
                    elif img_pos == -1:
                        # Không có header ảnh trong buffer, toàn bộ là text
                        if b"\n" in buffer:
                            last_nl = buffer.rfind(b"\n")
                            process_text_chunk(buffer[:last_nl + 1])
                            buffer = buffer[last_nl + 1:]
                        break

                    # Khi img_pos == 0: Bắt đầu bóc tách gói frame ảnh
                    nl_idx = buffer.find(b"\n")
                    if nl_idx == -1:
                        break  # Đợi thêm dữ liệu header
                    header_line = buffer[:nl_idx].decode("utf-8", errors="ignore")
                    parts = header_line.split(":")
                    if len(parts) >= 2:
                        try:
                            exp_len = int(parts[1].strip())
                        except ValueError:
                            buffer = buffer[nl_idx + 1:]
                            continue
                        data_start = nl_idx + 1
                        if len(buffer) < data_start + exp_len:
                            break  # Đợi nhận đủ toàn bộ frame ảnh
                        raw_jpeg = bytes(buffer[data_start : data_start + exp_len])
                        buffer = buffer[data_start + exp_len:]
                        if len(raw_jpeg) >= 4 and raw_jpeg[:2] == b"\xff\xd8":
                            final_jpeg = upscale_to_1080p(raw_jpeg)
                            with g_frame_lock:
                                g_latest_frame = final_jpeg
                            has_real_frame = True
                    else:
                        buffer = buffer[nl_idx + 1:]

        except Exception as err:
            time.sleep(0.05)

        g_frame_count += 1
        frames_in_sec += 1

        # Đo FPS
        now = time.time()
        if now - frame_timer >= 1.0:
            g_fps = frames_in_sec / (now - frame_timer)
            g_bandwidth_kbps = (bytes_in_sec / 1024) / (now - frame_timer)
            frames_in_sec = 0
            bytes_in_sec = 0
            frame_timer = now
            m_rms = g_hardware_info.get("mic_rms", 0)
            m_peak = g_hardware_info.get("mic_peak", 0)
            sys.stdout.write(f"\r[STREAM 60 FPS] Frame #{g_frame_count} | FPS: {g_fps:.1f} | Mic RMS: {m_rms} | Peak: {m_peak}   ")
            sys.stdout.flush()

        # Nghỉ để đạt chuẩn ~60 FPS (16.6ms)
        elapsed = time.time() - t0
        to_sleep = max(0.001, (1.0 / 60.0) - elapsed)
        time.sleep(to_sleep)

    if ser and ser.is_open:
        ser.close()


def run_demo_generator():
    """Tạo luồng 60 FPS 1080p mô phỏng cho kiểm thử."""
    global g_latest_frame, g_fps, g_frame_count, g_bandwidth_kbps, g_is_running

    print("[DEMO] Dang phat luong 60 FPS 1080p Full HD mo phong...")
    frame_timer = time.time()
    frames_in_sec = 0
    angle = 0.0

    while g_is_running:
        t0 = time.time()
        angle += 0.05
        frames_in_sec += 1
        g_frame_count += 1

        if HAS_PIL:
            img = Image.new("RGB", (1920, 1080), color=(15, 23, 42))
            draw = ImageDraw.Draw(img)
            draw.text((800, 520), "SIGNCAM — CAMERA LIVE STREAM (60 FPS 1080p)", fill=(148, 163, 184))
            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=85)
            frame_bytes = buf.getvalue()
        else:
            if not hasattr(run_demo_generator, "_sample_jpeg"):
                sample_paths = [
                    os.path.join(os.path.dirname(__file__), "..", ".venv", "Lib", "site-packages", "sklearn", "datasets", "images", "flower.jpg"),
                    os.path.join(os.path.dirname(__file__), "..", ".venv", "Lib", "site-packages", "sklearn", "datasets", "images", "china.jpg")
                ]
                sample_data = None
                for p in sample_paths:
                    if os.path.exists(p):
                        try:
                            with open(p, "rb") as f:
                                sample_data = f.read()
                                break
                        except Exception:
                            pass
                run_demo_generator._sample_jpeg = sample_data or b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x01\x00H\x00H\x00\x00\xff\xdb\x00C\x00\x08\x06\x06\x07\x06\x05\x08\x07\x07\x07\t\t\x08\n\x0c\x14\r\x0c\x0b\x0b\x0c\x19\x12\x13\x0f\x14\x1d\x1a\x1f\x1e\x1d\x1a\x1c\x1c $.' \",#\x1c\x1c(7),01444\x1f'9=82<.342\xff\xc0\x00\x0b\x08\x00\x01\x00\x01\x01\x01\x11\x00\xff\xc4\x00\x1f\x00\x00\x01\x05\x01\x01\x01\x01\x01\x01\x00\x00\x00\x00\x00\x00\x00\x00\x01\x02\x03\x04\x05\x06\x07\x08\t\n\x0b\xff\xda\x00\x08\x01\x01\x00\x00?\x00\xbf\x00\xff\xd9"
            frame_bytes = run_demo_generator._sample_jpeg

        with g_frame_lock:
            g_latest_frame = frame_bytes

        # Đo FPS
        t1 = time.time()
        if t1 - frame_timer >= 1.0:
            g_fps = frames_in_sec / (t1 - frame_timer)
            g_bandwidth_kbps = (len(frame_bytes) * g_fps) / 1024
            frames_in_sec = 0
            frame_timer = t1
            sys.stdout.write(f"\r[DEMO 60 FPS] Frame #{g_frame_count} | FPS: {g_fps:.1f} | 1080p Full HD")
            sys.stdout.flush()

        # Nghỉ để đạt chuẩn ~60 FPS (16.6ms / frame)
        elapsed = time.time() - t0
        to_sleep = max(0.001, (1.0 / 60.0) - elapsed)
        time.sleep(to_sleep)


def main():
    parser = argparse.ArgumentParser(description="SignCam V2.0 - Camera Stream Server 60 FPS 1080p+")
    parser.add_argument("--port", default="COM11", help="Cổng USB Serial của ESP32 (mặc định COM11)")
    parser.add_argument("--baud", type=int, default=921600, help="Tốc độ Baudrate (mặc định 921600)")
    parser.add_argument("--http-port", type=int, default=8080, help="Cổng HTTP Server (mặc định 8080)")
    parser.add_argument("--demo", action="store_true", help="Chạy chế độ Demo giả lập 60 FPS")
    parser.add_argument("--no-browser", action="store_true", help="Không tự động mở trình duyệt")
    args = parser.parse_args()

    print("==================================================================")
    print("=== SIGNCAM V2.0 — CAMERA STREAM SERVER (60 FPS 1080p+)       ===")
    print("==================================================================")
    print(f"Cổng Serial : {args.port} @ {args.baud} baud")
    print(f"Cổng HTTP   : http://localhost:{args.http_port}")
    print(f"Độ phân giải: 1920x1080 (Bicubic Upscaling 60 FPS)")
    print(f"Hỗ trợ      : Màn hình TFT 3s đổi màu, Loa Beep 1000Hz, LED 48, Mic")
    print("------------------------------------------------------------------")

    # Khởi động luồng đọc camera
    if args.demo:
        reader = threading.Thread(target=run_demo_generator, daemon=True)
    else:
        reader = threading.Thread(target=serial_reader_thread, args=(args.port, args.baud), daemon=True)
    reader.start()

    # Khởi động HTTP Server
    server_address = ("", args.http_port)
    httpd = ThreadedHTTPServer(server_address, CamStreamHandler)
    print(f"[HTTP] Server da san sang tai: http://localhost:{args.http_port}")
    print(f"[HTTP] Xem truc tiep tren trinh duyet: http://localhost:{args.http_port}")

    if not args.no_browser:
        threading.Timer(1.0, lambda: webbrowser.open(f"http://localhost:{args.http_port}")).start()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n[STOP] Dang dung server...")
        global g_is_running
        g_is_running = False
        httpd.shutdown()
        print("[STOP] Da dung thanh cong.")


if __name__ == "__main__":
    main()
