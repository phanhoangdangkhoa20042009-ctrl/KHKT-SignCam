"""
Chức năng duy nhất: Khởi chạy máy chủ HTTP đa luồng và luồng Serial nền cho cầu nối phần cứng ESP32-S3.
Đầu vào: Địa chỉ host và cổng HTTP (mặc định 0.0.0.0:5000).
Đầu ra: Phiên phục vụ cục bộ cung cấp MJPEG stream, REST API và dashboard điều khiển ESP32-S3.
Phụ thuộc: http.server.ThreadingHTTPServer, scripts.esp32_bridge.http_handlers, scripts.esp32_bridge.serial_transport.
"""

from __future__ import annotations

from http.server import ThreadingHTTPServer
import threading

from .http_handlers import RequestHandler
from .serial_transport import PORT, BridgeState, bridge_state, serial_worker


def create_server(host: str = "0.0.0.0", port: int = PORT) -> ThreadingHTTPServer:
    """Khởi tạo đối tượng ThreadingHTTPServer gắn với RequestHandler."""
    return ThreadingHTTPServer((host, port), RequestHandler)


def main(host: str = "0.0.0.0", port: int = PORT, state: BridgeState = bridge_state) -> None:
    """Điểm vào CLI khởi động luồng serial_worker và vòng lặp phục vụ HTTP."""
    worker_thread = threading.Thread(target=serial_worker, args=(state,), daemon=True)
    worker_thread.start()

    server = create_server(host=host, port=port)
    print("\n==================================================================")
    print(f"  SignCam Hardware Bridge (ESP32-S3) da san sang tai: http://127.0.0.1:{port}/")
    print(f"  Stream MJPEG cho Web App: http://127.0.0.1:{port}/stream.mjpg")
    print("==================================================================\n")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        state.running = False
        server.server_close()


if __name__ == "__main__":
    main()
