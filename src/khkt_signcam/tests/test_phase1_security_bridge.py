"""Phase 1 security & reliability regression tests for ESP32 bridge, audio decode, and DualEngine."""

from __future__ import annotations

from io import BytesIO
import json
from pathlib import Path
import subprocess
import threading
import time
from typing import Any, Dict, List, Optional, Tuple
import urllib.error
import urllib.request

import pytest

from scripts.esp32_bridge import audio_streamer, cli, http_handlers, serial_transport
from scripts.esp32_bridge.cli import BridgeHTTPServer, DEFAULT_HOST, create_server, parse_args
from scripts.esp32_bridge.http_handlers import (
    MAX_CONTROL_BODY_BYTES,
    MAX_PCM_BODY_BYTES,
    MAX_TTS_TEXT_LENGTH,
    RequestHandler,
)
from scripts.esp32_bridge.serial_transport import (
    BridgeState,
    sanitize_display_text,
    send_cam_flip,
    send_display,
    send_rotation,
    serial_worker,
)
from src.khkt_signcam.models.dual_engine.dual_engine_orchestrator import DualEngineOrchestrator


REPO_ROOT = Path(__file__).resolve().parents[3]


class _FakeSerial:
    """In-memory mock serial port recording every written UART payload."""

    def __init__(self, *, in_waiting: int = 0, lines: Optional[List[bytes]] = None) -> None:
        self.is_open = True
        self.in_waiting = in_waiting
        self._lines = list(lines or [])
        self.written: List[bytes] = []
        self.readline_calls = 0
        self.readline_lock_held: List[bool] = []
        self._state_lock: Optional[threading.Lock] = None

    def write(self, data: bytes) -> int:
        self.written.append(bytes(data))
        return len(data)

    def readline(self) -> bytes:
        self.readline_calls += 1
        if self._state_lock is not None:
            self.readline_lock_held.append(self._state_lock.locked())
        if self._lines:
            line = self._lines.pop(0)
            self.in_waiting = sum(len(x) for x in self._lines)
            return line
        self.in_waiting = 0
        return b""

    def reset_input_buffer(self) -> None:
        return

    def close(self) -> None:
        self.is_open = False


def _start_bridge_server(
    state: BridgeState,
    *,
    lan_bind: bool = False,
    lan_token: Optional[str] = None,
    override_client_ip: Optional[str] = None,
) -> Tuple[BridgeHTTPServer, str, threading.Thread]:
    class _TestHandler(RequestHandler):
        pass

    _TestHandler.state = state
    if override_client_ip is not None:

        def _fake_ip(self: RequestHandler) -> str:
            return override_client_ip

        _TestHandler._get_client_ip = _fake_ip  # type: ignore[method-assign]

    server = BridgeHTTPServer(
        ("127.0.0.1", 0),
        _TestHandler,
        lan_bind=lan_bind,
        lan_token=lan_token,
    )
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, f"http://127.0.0.1:{port}", thread


def _http_req(
    url: str,
    *,
    method: str = "GET",
    headers: Optional[Dict[str, str]] = None,
    body: Optional[bytes] = None,
) -> Tuple[int, Dict[str, str], bytes]:
    req = urllib.request.Request(url=url, data=body, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            resp_headers = {k.lower(): v for k, v in resp.headers.items()}
            return int(resp.status), resp_headers, resp.read()
    except urllib.error.HTTPError as exc:
        resp_headers = {k.lower(): v for k, v in exc.headers.items()}
        return int(exc.code), resp_headers, exc.read()


# ---------------------------------------------------------------------------
# C-02 & NEW-H-02: Bind default, CORS allowlist, LAN token, CSRF cross-site 403
# ---------------------------------------------------------------------------


def test_cli_defaults_to_loopback_and_supports_opt_in_lan_bind() -> None:
    assert DEFAULT_HOST == "127.0.0.1"
    args_default = parse_args([])
    assert args_default.lan_bind is False
    assert args_default.host is None

    args_lan = parse_args(["--lan-bind", "--lan-token", "secret-123", "--port", "5050"])
    assert args_lan.lan_bind is True
    assert args_lan.lan_token == "secret-123"
    assert args_lan.port == 5050

    srv = create_server(port=0)
    try:
        assert srv.server_address[0] == "127.0.0.1"
        assert srv.lan_bind is False
    finally:
        srv.server_close()


@pytest.mark.parametrize(
    "origin",
    [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5000",
        "http://127.0.0.1:5000",
        "https://localhost",
        "capacitor://localhost",
        "https://suachuadanhda-bnh.web.app",
    ],
)
def test_cors_allowlist_echoes_allowed_origin_and_never_wildcard(origin: str) -> None:
    state = BridgeState(dual_engine=None)
    server, base_url, thread = _start_bridge_server(state)
    try:
        status, headers, raw = _http_req(f"{base_url}/ping", headers={"Origin": origin})
        assert status == 200
        assert headers.get("access-control-allow-origin") == origin
        assert headers.get("access-control-allow-origin") != "*"
        assert headers.get("vary") == "Origin"
        assert json.loads(raw)["pong"] is True
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=3)


def test_cors_rejects_untrusted_origin_and_allows_no_origin_same_origin_reads() -> None:
    state = BridgeState(dual_engine=None)
    state.latest_frame = b"\xff\xd8" + (b"\x00" * 600)
    state.latest_frame_time = time.time()
    server, base_url, thread = _start_bridge_server(state)
    try:
        # Untrusted origin -> 403 without ACAO
        for path in ("/ping", "/status", "/snapshot", "/display?text=hi"):
            status, headers, _ = _http_req(
                f"{base_url}{path}",
                headers={"Origin": "https://evil.example"},
            )
            assert status == 403
            assert "access-control-allow-origin" not in headers

        # Same-origin / no-Origin dashboard & read routes stay 200 with no wildcard CORS
        for path in ("/", "/ping", "/status", "/snapshot"):
            status, headers, _ = _http_req(f"{base_url}{path}")
            assert status == 200
            assert "access-control-allow-origin" not in headers
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=3)


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("GET", "/speak?text=xin+chao", None),
        ("GET", "/display?text=hello", None),
        ("POST", "/display", b'{"text":"hello"}'),
        ("GET", "/beep", None),
        ("GET", "/rotate?r=1", None),
        ("POST", "/rotate", b'{"r":1}'),
        ("GET", "/volume?val=50", None),
        ("POST", "/volume", b'{"val":50}'),
        ("GET", "/cam_flip?v=0&h=1", None),
        ("POST", "/play_pcm", b"\x00\x01\x02\x03"),
        ("GET", "/recognition/simulate?g=hand_waving", None),
        ("GET", "/tts_proxy?text=hello", None),
    ],
)
def test_cross_site_sec_fetch_site_rejected_with_403_on_state_changing_routes(
    method: str,
    path: str,
    body: Optional[bytes],
) -> None:
    fake_ser = _FakeSerial()
    state = BridgeState(ser=fake_ser, dual_engine=None)
    server, base_url, thread = _start_bridge_server(state)
    try:
        status, headers, raw = _http_req(
            f"{base_url}{path}",
            method=method,
            headers={"Sec-Fetch-Site": "cross-site"},
            body=body,
        )
        assert status == 403
        assert "access-control-allow-origin" not in headers
        assert json.loads(raw)["error"] == "CROSS_SITE_FORBIDDEN"
        assert fake_ser.written == []
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=3)


def test_non_loopback_blocked_by_default_and_lan_bind_token_enforced() -> None:
    state = BridgeState(dual_engine=None)
    # 1. Default loopback-only server rejects LAN client IP
    srv_loop, url_loop, t_loop = _start_bridge_server(
        state, lan_bind=False, override_client_ip="192.168.1.50"
    )
    try:
        status, _, raw = _http_req(f"{url_loop}/status")
        assert status == 403
        assert json.loads(raw)["error"] == "LOOPBACK_ONLY"
    finally:
        srv_loop.shutdown()
        srv_loop.server_close()
        t_loop.join(timeout=3)

    # 2. --lan-bind with bearer token requires valid token on LAN, while /tts_proxy & token route stay loopback-only
    srv_lan, url_lan, t_lan = _start_bridge_server(
        state, lan_bind=True, lan_token="my-lan-secret", override_client_ip="192.168.1.50"
    )
    try:
        status_no_tok, _, _ = _http_req(f"{url_lan}/status")
        assert status_no_tok == 401

        status_ok, _, raw_ok = _http_req(
            f"{url_lan}/status",
            headers={"Authorization": "Bearer my-lan-secret"},
        )
        assert status_ok == 200
        assert json.loads(raw_ok)["device"] == "ESP32-S3"

        # /tts_proxy ALWAYS stays loopback-only
        status_tts, _, raw_tts = _http_req(
            f"{url_lan}/tts_proxy?text=hi",
            headers={"Authorization": "Bearer my-lan-secret"},
        )
        assert status_tts == 403
        assert json.loads(raw_tts)["error"] == "LOOPBACK_ONLY"

        # /api/gemini-live/token ALWAYS stays loopback-only
        status_tok, _, raw_tok = _http_req(
            f"{url_lan}/api/gemini-live/token",
            method="POST",
            headers={
                "Origin": "http://localhost:5173",
                "Authorization": "Bearer my-lan-secret",
            },
            body=b"{}",
        )
        assert status_tok == 403
        assert json.loads(raw_tok)["error"] == "LOOPBACK_ONLY"
    finally:
        srv_lan.shutdown()
        srv_lan.server_close()
        t_lan.join(timeout=3)


def test_tts_proxy_rejects_text_over_200_chars() -> None:
    state = BridgeState(dual_engine=None)
    server, base_url, thread = _start_bridge_server(state)
    try:
        too_long = "a" * (MAX_TTS_TEXT_LENGTH + 1)
        status, _, raw = _http_req(f"{base_url}/tts_proxy?text={too_long}")
        assert status == 400
        assert json.loads(raw)["error"] == "TEXT_TOO_LONG"
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=3)


# ---------------------------------------------------------------------------
# H-04: UART newline/control char stripping + strict cam_flip & rotate validation
# ---------------------------------------------------------------------------


def test_send_display_strips_uart_control_chars_and_enforces_max_length() -> None:
    fake_ser = _FakeSerial()
    state = BridgeState(ser=fake_ser, dual_engine=None)

    assert send_display("Hi\nWIFI:evil,pass\r\n\x00\x1f\x7fBEEP", state) is True
    assert len(fake_ser.written) == 1
    payload = fake_ser.written[0].decode("utf-8")
    assert payload.startswith("DISP:")
    assert payload.endswith("\n")
    # Zero embedded CR/LF or control chars inside payload body
    inner = payload[len("DISP:") : -1]
    assert "\n" not in inner
    assert "\r" not in inner
    assert "\x00" not in inner
    assert "\x7f" not in inner

    # Max length <= 120 chars
    fake_ser.written.clear()
    long_text = "X" * 250
    assert send_display(long_text, state) is True
    sent_inner = fake_ser.written[0].decode("utf-8")[len("DISP:") : -1]
    assert len(sent_inner) == 120

    # Pure control chars -> empty -> nothing written
    fake_ser.written.clear()
    assert send_display("\r\n\x00\x1b", state) is False
    assert fake_ser.written == []


def test_cam_flip_and_rotate_strict_validation_returns_400() -> None:
    fake_ser = _FakeSerial()
    state = BridgeState(ser=fake_ser, dual_engine=None, tft_rotation=2)

    with pytest.raises(ValueError):
        send_cam_flip("0\nBEEP", "1", state)
    with pytest.raises(ValueError):
        send_cam_flip(2, 0, state)
    with pytest.raises(ValueError):
        send_rotation(9, state)
    assert state.tft_rotation == 2
    assert fake_ser.written == []

    server, base_url, thread = _start_bridge_server(state)
    try:
        # Invalid cam_flip -> 400
        for q in ("v=2&h=0", "v=0%0ABEEP&h=1", "v=abc&h=0", "v=-1&h=1"):
            status, _, raw = _http_req(f"{base_url}/cam_flip?{q}")
            assert status == 400
            assert json.loads(raw)["error"] == "INVALID_CAM_FLIP"
        assert fake_ser.written == []

        # Valid cam_flip -> 200
        status, _, raw = _http_req(f"{base_url}/cam_flip?v=1&h=0")
        assert status == 200
        assert json.loads(raw) == {"status": "ok", "vflip": 1, "hmirror": 0}
        assert fake_ser.written[-1] == b"CAM_FLIP:1,0\n"

        # Invalid rotate GET & POST -> 400 and preserves state.tft_rotation
        status_get, _, raw_get = _http_req(f"{base_url}/rotate?r=99")
        assert status_get == 400
        assert json.loads(raw_get)["error"] == "INVALID_ROTATION"
        assert state.tft_rotation == 2

        status_post, _, raw_post = _http_req(
            f"{base_url}/rotate",
            method="POST",
            headers={"Content-Type": "application/json"},
            body=json.dumps({"r": -1}).encode("utf-8"),
        )
        assert status_post == 400
        assert json.loads(raw_post)["error"] == "INVALID_ROTATION"
        assert state.tft_rotation == 2

        # Valid rotate -> 200
        status_ok, _, raw_ok = _http_req(f"{base_url}/rotate?r=1")
        assert status_ok == 200
        assert json.loads(raw_ok)["rotation"] == 1
        assert state.tft_rotation == 1
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=3)


# ---------------------------------------------------------------------------
# M-07: Unknown POST -> 404, oversized POST -> 413
# ---------------------------------------------------------------------------


def test_unknown_post_returns_404_and_oversized_post_returns_413() -> None:
    state = BridgeState(dual_engine=None)
    server, base_url, thread = _start_bridge_server(state)
    try:
        # Unknown POST -> 404
        status_404, _, _ = _http_req(
            f"{base_url}/does-not-exist",
            method="POST",
            body=b"{}",
        )
        assert status_404 == 404

        # Oversized /display (> 16 KB) -> 413
        oversized_ctrl = b"A" * (MAX_CONTROL_BODY_BYTES + 1024)
        status_413, _, raw_413 = _http_req(
            f"{base_url}/display",
            method="POST",
            headers={"Content-Type": "application/json"},
            body=oversized_ctrl,
        )
        assert status_413 == 413
        assert json.loads(raw_413)["error"] == "PAYLOAD_TOO_LARGE"
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=3)


def test_play_pcm_oversized_content_length_returns_413_without_reading_body() -> None:
    """Directly verify _read_body_bytes rejects Content-Length > 2 MB with 413 without allocating."""
    responses: List[Tuple[int, Dict[str, Any]]] = []

    class _StubHandler(RequestHandler):
        def __init__(self) -> None:
            self.headers = {"Content-Length": str(MAX_PCM_BODY_BYTES + 1)}  # type: ignore[assignment]
            self.rfile = BytesIO(b"")
            self.close_connection = False
            self.state = BridgeState(dual_engine=None)

        def _send_json(self, payload: Dict[str, Any], status: int = 200, **kwargs: Any) -> None:
            responses.append((status, payload))

    h = _StubHandler()
    h._handle_post_play_pcm()
    assert responses == [(413, {"status": "error", "error": "PAYLOAD_TOO_LARGE"})]


# ---------------------------------------------------------------------------
# H-05: Concurrent temp PCM isolation, cleanup, semaphore, browser.close finally
# ---------------------------------------------------------------------------


def test_synthesize_text_to_pcm_concurrent_temp_isolation_and_cleanup(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    seen_paths: List[Path] = []
    active_count = 0
    max_concurrent = 0
    guard = threading.Lock()

    def _fake_run(cmd: List[str], **kwargs: Any) -> subprocess.CompletedProcess[str]:
        nonlocal active_count, max_concurrent
        out_path = Path(cmd[3])
        with guard:
            seen_paths.append(out_path)
            active_count += 1
            max_concurrent = max(max_concurrent, active_count)
        try:
            time.sleep(0.03)
            if cmd[2] == "fail-me":
                return subprocess.CompletedProcess(cmd, 1, stdout="", stderr="boom")
            out_path.write_bytes(f"PCM:{cmd[2]}".encode("utf-8"))
            return subprocess.CompletedProcess(cmd, 0, stdout="OK:4", stderr="")
        finally:
            with guard:
                active_count -= 1

    monkeypatch.setattr(audio_streamer.subprocess, "run", _fake_run)

    results: List[Optional[bytes]] = [None, None, None]

    def _worker(idx: int, txt: str) -> None:
        results[idx] = audio_streamer.synthesize_text_to_pcm(txt)

    threads = [
        threading.Thread(target=_worker, args=(0, "hello")),
        threading.Thread(target=_worker, args=(1, "world")),
        threading.Thread(target=_worker, args=(2, "fail-me")),
    ]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=5)

    assert results[0] == b"PCM:hello"
    assert results[1] == b"PCM:world"
    assert results[2] is None
    # Each call got a unique temp file path (never shared temp_speech.pcm)
    assert len(seen_paths) == 3
    assert len(set(seen_paths)) == 3
    assert all(p.name != "temp_speech.pcm" for p in seen_paths)
    # All temp files cleaned up in finally (both success and failure)
    assert all(not p.exists() for p in seen_paths)
    # Semaphore serialized concurrent Chromium decode invocations to max 1
    assert max_concurrent == 1


def test_decode_mp3_script_closes_browser_in_finally_and_parses_cleanly() -> None:
    script_path = REPO_ROOT / "scripts" / "decode_mp3_to_pcm.cjs"
    source = script_path.read_text(encoding="utf-8")
    assert "finally" in source
    assert "await browser.close()" in source
    assert "AbortSignal.timeout" in source

    check = subprocess.run(
        ["node", "--check", str(script_path)],
        capture_output=True,
        text=True,
        timeout=10,
    )
    assert check.returncode == 0, check.stderr


# ---------------------------------------------------------------------------
# M-08: Idle serial_worker checks in_waiting > 0 under state.lock before readline()
# ---------------------------------------------------------------------------


def test_serial_worker_idle_branch_uses_in_waiting_under_lock() -> None:
    # 1. Idle with in_waiting == 0 -> readline() is NEVER called (zero 200ms lock stall)
    silent_ser = _FakeSerial(in_waiting=0)
    state_silent = BridgeState(
        ser=silent_ser,
        dual_engine=None,
        last_camera_req_time=0.0,
    )
    silent_ser._state_lock = state_silent.lock

    t1 = threading.Thread(target=serial_worker, args=(state_silent,), daemon=True)
    t1.start()
    time.sleep(0.1)
    state_silent.running = False
    t1.join(timeout=2)
    assert silent_ser.readline_calls == 0

    # 2. Idle with in_waiting > 0 -> readline() IS called while state.lock is held and updates MIC_RMS
    noisy_ser = _FakeSerial(in_waiting=20, lines=[b">>>MIC_RMS:42:99\n"])
    state_noisy = BridgeState(
        ser=noisy_ser,
        dual_engine=None,
        last_camera_req_time=0.0,
    )
    noisy_ser._state_lock = state_noisy.lock

    t2 = threading.Thread(target=serial_worker, args=(state_noisy,), daemon=True)
    t2.start()
    time.sleep(0.1)
    state_noisy.running = False
    t2.join(timeout=2)
    assert noisy_ser.readline_calls >= 1
    assert all(noisy_ser.readline_lock_held)
    assert state_noisy.mic_rms == 42
    assert state_noisy.mic_peak == 99


# ---------------------------------------------------------------------------
# M-09: DualEngineOrchestrator.set_mode() rejects invalid mode without mutating state
# ---------------------------------------------------------------------------


def test_dual_engine_set_mode_rejects_invalid_and_preserves_active_mode() -> None:
    orch = DualEngineOrchestrator()
    assert orch.active_mode == "AUTO_HYBRID"

    orch.set_mode("POV")
    assert orch.active_mode == "POV"

    with pytest.raises(ValueError):
        orch.set_mode("INVALID")
    assert orch.active_mode == "POV"


# ---------------------------------------------------------------------------
# NEW-H-05: Zero allow_pickle=True remaining in hardened VSL v4 files
# ---------------------------------------------------------------------------


def test_no_allow_pickle_true_in_hardened_vsl_v4_modules() -> None:
    for rel in (
        "src/khkt_signcam/data/build_clean_templates.py",
        "src/khkt_signcam/ml/train_signnet_v4.py",
        "src/khkt_signcam/tests/test_vsl_v4_phase3.py",
    ):
        text = (REPO_ROOT / rel).read_text(encoding="utf-8")
        assert "allow_pickle=True" not in text, f"Unexpected allow_pickle=True in {rel}"
