"""
Chức năng duy nhất: Điểm xuất công khai (Facade) của gói cầu nối phần cứng ESP32-S3 (scripts.esp32_bridge).
Đầu vào: Không nhận đầu vào trực tiếp; tái xuất các hằng số, trạng thái, hàm truyền Serial/PCM, RequestHandler và CLI.
Đầu ra: Giao diện gói gọn gàng cho scripts/web_viewer.py và các công cụ kiểm thử.
Phụ thuộc: serial_transport, audio_streamer, http_handlers, cli.
"""

from .audio_streamer import (
    AUDIO_DONE_TIMEOUT_S,
    AUDIO_READY_TIMEOUT_S,
    PCM_CHUNK_DELAY_S,
    PCM_CHUNK_SIZE,
    play_pcm_buffer,
    synthesize_text_to_pcm,
)
from .cli import create_server, main
from .http_handlers import DASHBOARD_HTML_PATH, HTML_PAGE, RequestHandler, load_dashboard_html
from .serial_transport import (
    BAUD_RATE,
    COM_PORT,
    PORT,
    BridgeState,
    bridge_state,
    open_serial,
    parse_mic_rms_line,
    read_jpeg_frame,
    send_beep,
    send_cam_flip,
    send_display,
    send_rotation,
    send_serial_command,
    send_volume,
    serial_worker,
)

__all__ = [
    "AUDIO_DONE_TIMEOUT_S",
    "AUDIO_READY_TIMEOUT_S",
    "BAUD_RATE",
    "BridgeState",
    "COM_PORT",
    "DASHBOARD_HTML_PATH",
    "HTML_PAGE",
    "PCM_CHUNK_DELAY_S",
    "PCM_CHUNK_SIZE",
    "PORT",
    "RequestHandler",
    "bridge_state",
    "create_server",
    "load_dashboard_html",
    "main",
    "open_serial",
    "parse_mic_rms_line",
    "play_pcm_buffer",
    "read_jpeg_frame",
    "send_beep",
    "send_cam_flip",
    "send_display",
    "send_rotation",
    "send_serial_command",
    "send_volume",
    "serial_worker",
    "synthesize_text_to_pcm",
]
