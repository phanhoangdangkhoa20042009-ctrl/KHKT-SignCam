"""
Chức năng duy nhất: Điểm vào tương thích ngược (thin entrypoint shim) cho SignCam ESP32-S3 Hardware Bridge.
Đầu vào: Chạy trực tiếp qua CLI (`python scripts/web_viewer.py`) hoặc import như module (`import scripts.web_viewer`).
Đầu ra: Tái xuất toàn bộ API công khai từ `scripts.esp32_bridge` và khởi chạy máy chủ cầu nối khi gọi trực tiếp.
Phụ thuộc: scripts.esp32_bridge (serial_transport, audio_streamer, http_handlers, cli).
"""

from __future__ import annotations

from pathlib import Path
import sys

# Đảm bảo thư mục gốc dự án luôn nằm trong sys.path khi chạy trực tiếp `python scripts/web_viewer.py`
_PROJECT_ROOT = str(Path(__file__).resolve().parent.parent)
if _PROJECT_ROOT not in sys.path:
    sys.path.insert(0, _PROJECT_ROOT)

from scripts.esp32_bridge import (  # noqa: E402
    BAUD_RATE,
    COM_PORT,
    DASHBOARD_HTML_PATH,
    HTML_PAGE,
    PORT,
    BridgeState,
    RequestHandler,
    bridge_state,
    create_server,
    load_dashboard_html,
    main,
    open_serial,
    play_pcm_buffer,
    send_beep,
    send_cam_flip,
    send_display,
    send_rotation,
    send_volume,
    serial_worker,
    synthesize_text_to_pcm,
)

# Bí danh tương thích với mã gọi cũ
lock = bridge_state.lock
dual_engine = bridge_state.dual_engine

__all__ = [
    "BAUD_RATE",
    "BridgeState",
    "COM_PORT",
    "DASHBOARD_HTML_PATH",
    "HTML_PAGE",
    "PORT",
    "RequestHandler",
    "bridge_state",
    "create_server",
    "dual_engine",
    "load_dashboard_html",
    "lock",
    "main",
    "open_serial",
    "play_pcm_buffer",
    "send_beep",
    "send_cam_flip",
    "send_display",
    "send_rotation",
    "send_volume",
    "serial_worker",
    "synthesize_text_to_pcm",
]

if __name__ == "__main__":
    main()
