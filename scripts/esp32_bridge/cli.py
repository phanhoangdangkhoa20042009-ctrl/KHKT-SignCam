"""
Chức năng duy nhất: Khởi chạy máy chủ HTTP đa luồng và luồng Serial nền cho cầu nối phần cứng ESP32-S3.
Đầu vào: Địa chỉ host và cổng HTTP (mặc định 127.0.0.1:5000; opt-in --lan-bind để nghe trên LAN nội bộ).
Đầu ra: Phiên phục vụ cục bộ cung cấp MJPEG stream, REST API và dashboard điều khiển ESP32-S3.
Phụ thuộc: http.server.ThreadingHTTPServer, scripts.esp32_bridge.http_handlers, scripts.esp32_bridge.serial_transport.
"""

from __future__ import annotations

import argparse
from http.server import ThreadingHTTPServer
import os
import threading
from typing import Optional, Sequence

from .http_handlers import RequestHandler
from .serial_transport import PORT, BridgeState, bridge_state, serial_worker

DEFAULT_HOST = "127.0.0.1"


class BridgeHTTPServer(ThreadingHTTPServer):
    """ThreadingHTTPServer lưu cấu hình LAN bind và bearer token tùy chọn cho RequestHandler."""

    def __init__(
        self,
        server_address: tuple[str, int],
        request_handler_class: type[RequestHandler] = RequestHandler,
        *,
        lan_bind: bool = False,
        lan_token: Optional[str] = None,
    ) -> None:
        self.lan_bind: bool = bool(lan_bind)
        self.lan_token: Optional[str] = lan_token.strip() if isinstance(lan_token, str) and lan_token.strip() else None
        super().__init__(server_address, request_handler_class)


def parse_args(argv: Optional[Sequence[str]] = None) -> argparse.Namespace:
    """Phân tích tham số dòng lệnh cho máy chủ cầu nối ESP32-S3."""
    parser = argparse.ArgumentParser(
        description="SignCam ESP32-S3 Hardware Bridge (mặc định chỉ lắng nghe loopback 127.0.0.1)."
    )
    parser.add_argument(
        "--host",
        default=None,
        help="Địa chỉ bind tùy chỉnh (mặc định 127.0.0.1, hoặc 0.0.0.0 khi bật --lan-bind).",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=PORT,
        help=f"Cổng HTTP của cầu nối (mặc định {PORT}).",
    )
    parser.add_argument(
        "--lan-bind",
        action="store_true",
        help="Opt-in lắng nghe trên 0.0.0.0 cho mạng LAN nội bộ (/api/gemini-live/token luôn khóa loopback).",
    )
    parser.add_argument(
        "--lan-token",
        default=os.environ.get("SIGNCAM_BRIDGE_LAN_TOKEN"),
        help="Bearer token tùy chọn bắt buộc với thiết bị LAN khi bật --lan-bind.",
    )
    return parser.parse_args(argv)


def create_server(
    host: str = DEFAULT_HOST,
    port: int = PORT,
    *,
    lan_bind: bool = False,
    lan_token: Optional[str] = None,
) -> BridgeHTTPServer:
    """Khởi tạo đối tượng BridgeHTTPServer gắn với RequestHandler."""
    return BridgeHTTPServer(
        (host, port),
        RequestHandler,
        lan_bind=lan_bind,
        lan_token=lan_token,
    )


def main(
    host: Optional[str] = None,
    port: int = PORT,
    state: BridgeState = bridge_state,
    *,
    lan_bind: bool = False,
    lan_token: Optional[str] = None,
) -> None:
    """Điểm vào CLI khởi động luồng serial_worker và vòng lặp phục vụ HTTP."""
    resolved_host = host if host is not None else ("0.0.0.0" if lan_bind else DEFAULT_HOST)
    worker_thread = threading.Thread(target=serial_worker, args=(state,), daemon=True)
    worker_thread.start()

    server = create_server(
        host=resolved_host,
        port=port,
        lan_bind=lan_bind,
        lan_token=lan_token,
    )
    print("\n==================================================================")
    print(f"  SignCam Hardware Bridge (ESP32-S3) da san sang tai: http://127.0.0.1:{port}/")
    print(f"  Stream MJPEG cho Web App: http://127.0.0.1:{port}/stream.mjpg")
    if lan_bind:
        auth_note = "Bearer token BAT" if server.lan_token else "LAN noi bo (khong token)"
        print(f"  [LAN MODE] Dang lang nghe tren {resolved_host}:{port} ({auth_note}).")
        print("  [SECURITY] /api/gemini-live/token va /tts_proxy LUON khoa loopback-only.")
    else:
        print("  [SECURITY] Loopback-only (127.0.0.1). Dung --lan-bind de cho phep dien thoai LAN.")
    print("==================================================================\n")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        state.running = False
        server.server_close()


if __name__ == "__main__":
    cli_args = parse_args()
    main(
        host=cli_args.host,
        port=cli_args.port,
        lan_bind=cli_args.lan_bind,
        lan_token=cli_args.lan_token,
    )
