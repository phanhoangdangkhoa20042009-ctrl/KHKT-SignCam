"""
Chức năng duy nhất: Truyền luồng âm thanh PCM 16-bit theo từng khối tới loa MAX98357A trên ESP32-S3 và hỗ trợ giải mã văn bản sang PCM.
Đầu vào: Bộ đệm byte PCM 16-bit (hoặc chuỗi văn bản tiếng Việt) cùng đối tượng trạng thái BridgeState.
Đầu ra: Trạng thái thành công/thất bại của phiên truyền âm thanh (bool) hoặc dữ liệu PCM đã giải mã (bytes | None).
Phụ thuộc: scripts.esp32_bridge.serial_transport (BridgeState, bridge_state), subprocess (Node script decode_mp3_to_pcm.cjs).
"""

from __future__ import annotations

from pathlib import Path
import subprocess
import tempfile
import threading
import time
from typing import Optional

from .serial_transport import BridgeState, bridge_state


REPO_ROOT = Path(__file__).resolve().parents[2]
PCM_CHUNK_SIZE = 512
PCM_CHUNK_DELAY_S = 0.014
AUDIO_READY_TIMEOUT_S = 0.4
AUDIO_DONE_TIMEOUT_S = 6.0

_SYNTHESIS_SEMAPHORE = threading.Semaphore(1)
_AUDIO_STATE_LOCK = threading.Lock()


def _wait_for_serial_token(conn, token: str, timeout_s: float, poll_delay_s: float) -> bool:
    """Chờ chuỗi xác nhận bắt tay (READY:AUDIO hoặc DONE:AUDIO) từ ESP32-S3."""
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        line = conn.readline().decode("utf-8", errors="ignore").strip()
        if token in line:
            return True
        time.sleep(poll_delay_s)
    return False


def play_pcm_buffer(pcm_data: bytes, state: BridgeState = bridge_state) -> bool:
    """Truyền luồng PCM 16-bit từng khối 512 byte xuống loa ESP32-S3 theo nhịp DMA I2S."""
    conn = state.ser
    num_samples = len(pcm_data) // 2
    if conn is None or not conn.is_open or num_samples <= 0:
        return False

    with _AUDIO_STATE_LOCK:
        active = getattr(state, "_audio_active_count", 0) + 1
        setattr(state, "_audio_active_count", active)
        state.is_playing_audio = True
    try:
        with state.lock:
            conn.reset_input_buffer()
            time.sleep(0.02)
            conn.write(f"AUDIO:{num_samples}\n".encode("ascii"))

            # Chờ ESP32 sẵn sàng (Handshake READY:AUDIO) - tối đa 0.4s để không chặn luồng camera
            if not _wait_for_serial_token(conn, "READY:AUDIO", AUDIO_READY_TIMEOUT_S, 0.01):
                return False

            # Truyền từng khối 512 bytes (256 samples = 16ms) với khoảng nghỉ 14ms
            # để khớp nhịp DMA I2S MAX98357A, tránh tràn UART FIFO và underflow
            for offset in range(0, len(pcm_data), PCM_CHUNK_SIZE):
                chunk = pcm_data[offset : offset + PCM_CHUNK_SIZE]
                conn.write(chunk)
                time.sleep(PCM_CHUNK_DELAY_S)

            # Chờ ESP32 phát hết âm thanh trong Ring Buffer (DONE:AUDIO)
            _wait_for_serial_token(conn, "DONE:AUDIO", AUDIO_DONE_TIMEOUT_S, 0.02)
            conn.reset_input_buffer()
    finally:
        with _AUDIO_STATE_LOCK:
            active = max(0, getattr(state, "_audio_active_count", 1) - 1)
            setattr(state, "_audio_active_count", active)
            if active == 0:
                state.is_playing_audio = False
    return True


def synthesize_text_to_pcm(
    text: str,
    temp_pcm_path: Optional[Path] = None,
    decoder_script: Optional[Path] = None,
    timeout_s: float = 10.0,
) -> Optional[bytes]:
    """Chuyển văn bản sang bộ đệm PCM 16-bit thông qua script Node decode_mp3_to_pcm.cjs."""
    if not text:
        return None
    script_file = (
        decoder_script
        if decoder_script is not None
        else (REPO_ROOT / "scripts" / "decode_mp3_to_pcm.cjs")
    )

    cleanup_temp = temp_pcm_path is None
    if temp_pcm_path is None:
        with tempfile.NamedTemporaryFile(suffix=".pcm", delete=False) as tmp_file:
            pcm_file = Path(tmp_file.name).resolve()
    else:
        pcm_file = temp_pcm_path.resolve()

    try:
        with _SYNTHESIS_SEMAPHORE:
            ret = subprocess.run(
                ["node", str(script_file), text, str(pcm_file)],
                capture_output=True,
                text=True,
                timeout=timeout_s,
            )
            if ret.returncode == 0 and pcm_file.exists():
                return pcm_file.read_bytes()

            print(f"[SPEAK CMD FAIL] {ret.stderr}")
            return None
    finally:
        if cleanup_temp:
            try:
                pcm_file.unlink(missing_ok=True)
            except OSError:
                pass
