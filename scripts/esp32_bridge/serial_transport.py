"""
Chức năng duy nhất: Quản lý kết nối UART/USB Serial với ESP32-S3, luồng đọc ảnh JPEG/mic RMS nền và đồng bộ trạng thái phần cứng.
Đầu vào: Tham số cổng COM, tốc độ baud (mặc định COM8 @ 921600), và các lệnh điều khiển (DISP, ROT, VOL, CAM_FLIP, BEEP, SNAP).
Đầu ra: Trạng thái thời gian thực (khung hình JPEG mới nhất, FPS, mic RMS/Peak, kết quả DualEngine AI) lưu trong BridgeState.
Phụ thuộc: pyserial (tùy chọn khi import), numpy (tùy chọn cho DualEngine), DualEngineOrchestrator (tùy chọn).
"""

from __future__ import annotations

from dataclasses import dataclass, field
import re
import threading
import time
from typing import Any, Optional, Tuple

try:
    import serial
except ImportError:  # pragma: no cover - cho phép import an toàn khi chưa cài pyserial
    serial = None  # type: ignore[assignment]

try:
    import numpy as np
except ImportError:  # pragma: no cover - cho phép import an toàn khi chưa cài numpy
    np = None  # type: ignore[assignment]


PORT = 5000
COM_PORT = "COM8"
BAUD_RATE = 921600

ON_DEMAND_CAPTURE_WINDOW_S = 4.0
MIN_JPEG_BYTES = 500
JPEG_SOI_MARKER = b"\xff\xd8"
MAX_DISPLAY_LENGTH = 120
_DISPLAY_CONTROL_CHARS_RE = re.compile(r"[\r\n\x00-\x1f\x7f]+")
VALID_ROTATIONS = (0, 1, 2, 3)


def sanitize_display_text(text: Any, max_len: int = MAX_DISPLAY_LENGTH) -> str:
    """Loại bỏ toàn bộ ký tự điều khiển ASCII (chống UART injection) và giới hạn độ dài."""
    if text is None:
        return ""
    cleaned = _DISPLAY_CONTROL_CHARS_RE.sub("", str(text)).strip()
    if len(cleaned) > max_len:
        cleaned = cleaned[:max_len]
    return cleaned


def parse_binary_flag(value: Any, name: str = "flag") -> int:
    """Xác thực cờ nhị phân nghiêm ngặt thuộc {0, 1}, từ chối ký tự thừa hoặc newline."""
    if isinstance(value, bool):
        raise ValueError(f"{name} must be 0 or 1")
    if isinstance(value, int):
        if value in (0, 1):
            return value
        raise ValueError(f"{name} must be 0 or 1")
    if isinstance(value, str) and value in ("0", "1"):
        return int(value)
    raise ValueError(f"{name} must be 0 or 1")


def parse_rotation(value: Any) -> int:
    """Xác thực góc xoay TFT ST7735 nghiêm ngặt thuộc {0, 1, 2, 3}."""
    if isinstance(value, bool):
        raise ValueError("rotation must be an integer in {0, 1, 2, 3}")
    if isinstance(value, int):
        if value in VALID_ROTATIONS:
            return value
        raise ValueError("rotation must be an integer in {0, 1, 2, 3}")
    if isinstance(value, str) and value in ("0", "1", "2", "3"):
        return int(value)
    raise ValueError("rotation must be an integer in {0, 1, 2, 3}")


def _init_dual_engine() -> Optional[Any]:
    """Khởi tạo bộ điều phối AI kép nếu đầy đủ thư viện, trả None nếu không sẵn sàng."""
    try:
        from src.khkt_signcam.models.dual_engine.dual_engine_orchestrator import (
            DualEngineOrchestrator,
        )

        engine = DualEngineOrchestrator(
            debounce_seconds=1.5,
            confidence_threshold=0.80,
        )
        print("[DUAL-ENGINE] Da khoi tao DualEngineOrchestrator (POV ResNet-10 + SLRT TwoStream).")
        return engine
    except Exception as exc:
        print(f"[DUAL-ENGINE] Khoi tao DualEngine that bai: {exc}")
        return None


@dataclass
class BridgeState:
    """Trạng thái dùng chung giữa luồng Serial nền và các HTTP handler."""

    com_port: str = COM_PORT
    baud_rate: int = BAUD_RATE
    lock: threading.Lock = field(default_factory=threading.Lock)
    ser: Any = None
    latest_frame: Optional[bytes] = None
    latest_frame_time: float = 0.0
    fps_counter: int = 0
    fps_display: float = 0.0
    last_fps_calc: float = field(default_factory=time.time)
    mic_rms: int = 0
    mic_peak: int = 0
    speaker_volume: float = 0.3
    tft_rotation: int = 3
    running: bool = True
    is_playing_audio: bool = False
    # Chụp ngay từ đầu để latest_frame luôn có sẵn, tránh trả 503 ở request đầu tiên
    last_camera_req_time: float = field(default_factory=time.time)
    dual_engine: Optional[Any] = None
    latest_recognition: Optional[dict[str, Any]] = None


bridge_state = BridgeState(dual_engine=_init_dual_engine())


def parse_mic_rms_line(line: bytes) -> Optional[Tuple[int, int]]:
    """Tách cặp (mic_rms, mic_peak) từ dòng UART có tiền tố >>>MIC_RMS:."""
    if not line or b">>>MIC_RMS:" not in line:
        return None
    try:
        parts = line.decode("utf-8", errors="ignore").strip().split(":")
        if len(parts) >= 3:
            return int(parts[1]), int(parts[2])
    except (ValueError, IndexError):
        return None
    return None


def _update_mic_from_line(line: bytes, state: BridgeState) -> bool:
    """Cập nhật mức micro nếu dòng UART chứa thông điệp MIC_RMS."""
    parsed = parse_mic_rms_line(line)
    if parsed is None:
        return False
    state.mic_rms, state.mic_peak = parsed
    return True


def open_serial(state: BridgeState = bridge_state) -> bool:
    """Mở kết nối Serial tới ESP32-S3 với DTR/RTS tắt để không reset mạch."""
    if serial is None:
        print("[SERIAL ERROR] Thu vien pyserial chua duoc cai dat.")
        return False
    try:
        conn = serial.Serial()
        conn.port = state.com_port
        conn.baudrate = state.baud_rate
        conn.timeout = 0.2
        conn.dtr = False
        conn.rts = False
        conn.open()
        state.ser = conn
        print(
            f"[SERIAL] Da mo cong {state.com_port} tai {state.baud_rate} baud "
            "(DTR/RTS protected)."
        )
        return True
    except Exception as exc:
        print(f"[SERIAL ERROR] Khong mo duoc {state.com_port}: {exc}")
        return False


def send_serial_command(payload: bytes, state: BridgeState = bridge_state) -> bool:
    """Gửi lệnh UART an toàn luồng tới ESP32-S3 nếu cổng đang mở."""
    conn = state.ser
    if conn is None or not conn.is_open:
        return False
    with state.lock:
        conn.write(payload)
    return True


def send_display(text: str, state: BridgeState = bridge_state) -> bool:
    """Hiển thị chuỗi văn bản lên màn hình TFT ST7735 qua lệnh DISP (đã làm sạch chống UART injection)."""
    clean_text = sanitize_display_text(text)
    if not clean_text:
        return False
    return send_serial_command(f"DISP:{clean_text}\n".encode("utf-8", errors="ignore"), state)


def send_rotation(rotation: Any, state: BridgeState = bridge_state) -> bool:
    """Cập nhật góc xoay màn hình ST7735 (0..3) và gửi lệnh ROT."""
    rot = parse_rotation(rotation)
    state.tft_rotation = rot
    return send_serial_command(f"ROT:{rot}\n".encode("ascii"), state)


def send_volume(raw_volume: float, state: BridgeState = bridge_state) -> float:
    """Chuẩn hóa âm lượng về [0.0, 1.0], lưu vào state và gửi lệnh VOL."""
    normalized = raw_volume / 100.0 if raw_volume > 1.0 else raw_volume
    state.speaker_volume = max(0.0, min(1.0, normalized))
    send_serial_command(f"VOL:{state.speaker_volume:.2f}\n".encode("ascii"), state)
    return state.speaker_volume


def send_cam_flip(vflip: Any, hmirror: Any, state: BridgeState = bridge_state) -> bool:
    """Gửi cấu hình lật dọc/gương ngang camera OV2640 qua lệnh CAM_FLIP (chỉ nhận 0 hoặc 1)."""
    vf = parse_binary_flag(vflip, "vflip")
    hm = parse_binary_flag(hmirror, "hmirror")
    return send_serial_command(f"CAM_FLIP:{vf},{hm}\n".encode("ascii"), state)


def send_beep(state: BridgeState = bridge_state) -> bool:
    """Kích hoạt âm báo BEEP trên loa MAX98357A của ESP32-S3."""
    return send_serial_command(b"BEEP\n", state)


def read_jpeg_frame(conn: Any, length: int, timeout_s: float = 1.2) -> Optional[bytes]:
    """Đọc đủ số byte ảnh JPEG từ luồng UART trong giới hạn thời gian timeout_s."""
    if length <= MIN_JPEG_BYTES:
        return None
    raw_buf = bytearray()
    read_start = time.time()
    while len(raw_buf) < length and (time.time() - read_start < timeout_s):
        chunk = conn.read(min(16384, length - len(raw_buf)))
        if chunk:
            raw_buf.extend(chunk)
        else:
            time.sleep(0.001)
    if len(raw_buf) == length:
        return bytes(raw_buf)
    return None


def _run_dual_engine_on_frame(img_data: bytes, state: BridgeState) -> None:
    """Chạy nhận diện AI kép trên khung hình JPEG vừa chụp và đẩy nhãn lên TFT."""
    if state.dual_engine is None or np is None:
        return
    try:
        nparr = np.frombuffer(img_data, dtype=np.uint8)
        sample_block = nparr[:256].astype(np.float32) / 255.0
        res = state.dual_engine.process_pov_frame(sample_block)
        if res is not None:
            state.latest_recognition = res
            tft_word = res.get("tft_display", res.get("translated_vi", ""))
            print(
                f"[AI RECOGNITION] Nhan dien: {res['translated_vi']} "
                f"({res['confidence'] * 100:.1f}%) -> Gui TFT: {tft_word}"
            )
            send_display(tft_word, state)
    except Exception:
        pass


def _capture_frame_once(state: BridgeState) -> Optional[bytes]:
    """Gửi lệnh SNAP và đọc một khung hình JPEG hợp lệ dưới khóa serial."""
    conn = state.ser
    img_data: Optional[bytes] = None
    with state.lock:
        conn.reset_input_buffer()
        conn.write(b"SNAP\n")
        start_req = time.time()

        while time.time() - start_req < 1.0:
            if state.is_playing_audio:
                break
            line = conn.readline()
            if not line:
                continue

            if _update_mic_from_line(line, state):
                continue

            if b">>>IMAGE_START:" in line:
                try:
                    length = int(line.decode("utf-8", errors="ignore").strip().split(":")[1])
                    if length > MIN_JPEG_BYTES:
                        img_data = read_jpeg_frame(conn, length)
                        time.sleep(0.01)
                        conn.reset_input_buffer()
                        break
                except Exception as parse_err:
                    print(f"[CAM PARSE ERR] {parse_err}")
                    conn.reset_input_buffer()
                continue
    return img_data


def _update_fps_metrics(state: BridgeState) -> None:
    """Cập nhật chỉ số FPS hiển thị mỗi chu kỳ 1 giây."""
    now = time.time()
    elapsed = now - state.last_fps_calc
    if elapsed >= 1.0:
        state.fps_display = state.fps_counter / elapsed
        state.fps_counter = 0
        state.last_fps_calc = now


def serial_worker(state: BridgeState = bridge_state) -> None:
    """Luồng nền duy trì kết nối Serial, đọc MIC_RMS và chụp ảnh On-Demand."""
    while state.running:
        if state.ser is None or not state.ser.is_open:
            if not open_serial(state):
                time.sleep(2)
                continue

        # Tạm dừng SNAP khi đang phát âm thanh xuống loa ESP32 để tránh nhiễu rè và lệch byte
        if state.is_playing_audio:
            time.sleep(0.04)
            continue

        # Tối ưu On-Demand: Chỉ chụp camera khi có client xem trong 4 giây gần nhất
        # để bảo vệ bus SPI màn hình ST7735 không bị trắng
        should_capture = (time.time() - state.last_camera_req_time) < ON_DEMAND_CAPTURE_WINDOW_S
        if not should_capture:
            line = b""
            try:
                with state.lock:
                    conn = state.ser
                    if (
                        conn is not None
                        and conn.is_open
                        and getattr(conn, "in_waiting", 0) > 0
                    ):
                        line = conn.readline()
                if line:
                    _update_mic_from_line(line, state)
            except Exception:
                pass
            time.sleep(0.04)
            continue

        try:
            img_data = _capture_frame_once(state)
            if (
                img_data
                and len(img_data) > MIN_JPEG_BYTES
                and img_data.startswith(JPEG_SOI_MARKER)
            ):
                state.latest_frame = img_data
                state.latest_frame_time = time.time()
                state.fps_counter += 1
                _run_dual_engine_on_frame(img_data, state)

            _update_fps_metrics(state)
            time.sleep(0.002)
        except Exception as exc:
            print(f"[WORKER ERROR] {exc}")
            try:
                if state.ser:
                    state.ser.close()
            except Exception:
                pass
            state.ser = None
            time.sleep(1)
