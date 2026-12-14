"""
Chức năng duy nhất: Xử lý toàn bộ HTTP request REST/MJPEG/TTS/APK và phục vụ giao diện bảng điều khiển cho cầu nối ESP32-S3.
Đầu vào: HTTP GET/POST/OPTIONS requests từ trình duyệt hoặc SignCam Web App.
Đầu ra: Phản hồi JSON, luồng ảnh MJPEG, ảnh JPEG snapshot, tệp APK, âm thanh MP3 proxy hoặc HTML dashboard.
Phụ thuộc: scripts.esp32_bridge.serial_transport, scripts.esp32_bridge.audio_streamer, dashboard.html, requests (tùy chọn).
"""

from __future__ import annotations

from http.server import BaseHTTPRequestHandler
import hmac
import ipaddress
import json
import os
from pathlib import Path
import threading
import time
from typing import Any, Dict, FrozenSet, List, Optional
import urllib.parse

try:
    import requests
except ImportError:  # pragma: no cover - cho phép import an toàn khi thiếu requests
    requests = None  # type: ignore[assignment]

from .audio_streamer import play_pcm_buffer, synthesize_text_to_pcm
from .gemini_token_proxy import (
    MAX_REQUEST_BODY_BYTES,
    TOKEN_ROUTE_PATH,
    GeminiTokenProxy,
    ProxyResponse,
    default_token_proxy,
    get_allowed_origins,
    is_loopback_ip,
    load_proxy_env,
)
from .serial_transport import (
    BridgeState,
    bridge_state,
    parse_binary_flag,
    parse_rotation,
    sanitize_display_text,
    send_beep,
    send_cam_flip,
    send_display,
    send_rotation,
    send_volume,
)


REPO_ROOT = Path(__file__).resolve().parents[2]
DASHBOARD_HTML_PATH = Path(__file__).resolve().parent / "dashboard.html"

MAX_CONTROL_BODY_BYTES = 16 * 1024  # 16 KB
MAX_PCM_BODY_BYTES = 2 * 1024 * 1024  # 2 MB
MAX_TTS_TEXT_LENGTH = 200
MAX_TTS_RESPONSE_BYTES = 512 * 1024  # 512 KB
MAX_STREAM_CLIENTS = 4

BRIDGE_EXTRA_ALLOWED_ORIGINS: FrozenSet[str] = frozenset(
    {
        "http://localhost:5000",
        "http://127.0.0.1:5000",
        "https://localhost",
        "capacitor://localhost",
    }
)

_STREAM_CLIENTS_SEM = threading.Semaphore(MAX_STREAM_CLIENTS)


class _PayloadTooLargeError(Exception):
    """Ngoại lệ nội bộ báo hiệu Content-Length vượt quá giới hạn an toàn."""


def _is_private_lan_ip(client_ip: Optional[str]) -> bool:
    """Kiểm tra địa chỉ IP client thuộc dải LAN nội bộ (RFC1918 / ULA)."""
    if not client_ip or not isinstance(client_ip, str):
        return False
    clean_ip = client_ip.strip()
    if clean_ip.startswith("[") and clean_ip.endswith("]"):
        clean_ip = clean_ip[1:-1]
    if "%" in clean_ip:
        clean_ip = clean_ip.split("%", 1)[0]
    try:
        addr = ipaddress.ip_address(clean_ip)
    except ValueError:
        return False
    if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped is not None:
        addr = addr.ipv4_mapped
    return bool(addr.is_private and not addr.is_unspecified)


def load_dashboard_html(path: Path = DASHBOARD_HTML_PATH) -> str:
    """Đọc nội dung giao diện HTML của cầu nối từ tệp dashboard.html."""
    return path.read_text(encoding="utf-8")


HTML_PAGE = load_dashboard_html()


def _parse_query_params(path: str) -> Dict[str, List[str]]:
    """Phân tách chuỗi query parameters từ đường dẫn HTTP."""
    return urllib.parse.parse_qs(urllib.parse.urlparse(path).query)


def _translate_simulated_gesture(gesture: str) -> Dict[str, str]:
    """Dịch nhãn cử chỉ giả lập sang tiếng Việt và chuỗi hiển thị TFT."""
    try:
        from src.khkt_signcam.models.dual_engine.vsl_label_dictionary import (
            translate_pov_gesture,
        )

        return translate_pov_gesture(gesture) or {
            "vi": gesture,
            "tft_display": gesture.upper(),
        }
    except Exception:
        return {"vi": gesture, "tft_display": gesture.upper()}


def _resolve_apk_path() -> Path:
    """Tìm tệp Android APK khả dụng theo thứ tự ưu tiên thư mục phát hành rồi debug."""
    primary = (REPO_ROOT / "apk/SignCamAI-debug.apk").resolve()
    if primary.exists():
        return primary
    return (REPO_ROOT / "android/app/build/outputs/apk/debug/app-debug.apk").resolve()


class RequestHandler(BaseHTTPRequestHandler):
    """Bộ xử lý HTTP cho toàn bộ API phần cứng ESP32-S3 và trang quản trị."""

    state: BridgeState = bridge_state
    token_proxy: GeminiTokenProxy = default_token_proxy

    def _get_bridge_allowed_origins(self) -> FrozenSet[str]:
        env = load_proxy_env(
            environ=getattr(self.token_proxy, "environ", None),
            env_file_path=getattr(self.token_proxy, "env_file_path", None),
        )
        return get_allowed_origins(env) | BRIDGE_EXTRA_ALLOWED_ORIGINS

    def _get_normalized_origin(self) -> str:
        headers = getattr(self, "headers", None)
        if headers is None:
            return ""
        raw = headers.get("Origin")
        if not raw or not isinstance(raw, str):
            return ""
        return raw.strip().rstrip("/")

    def send_cors_headers(self) -> None:
        origin = self._get_normalized_origin()
        if not origin:
            return
        if origin not in self._get_bridge_allowed_origins():
            return
        self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-SignCam-Client")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def _send_json(
        self,
        payload: Dict[str, Any],
        status: int = 200,
        *,
        ensure_ascii: bool = True,
        utf8_header: bool = False,
        include_cors: bool = True,
        extra_headers: Optional[Dict[str, str]] = None,
    ) -> None:
        content_type = "application/json; charset=utf-8" if utf8_header else "application/json"
        body = json.dumps(payload, ensure_ascii=ensure_ascii).encode("utf-8")
        self.send_response(status)
        if include_cors:
            self.send_cors_headers()
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_empty(self, status: int, *, include_cors: bool = True) -> None:
        self.send_response(status)
        if include_cors:
            self.send_cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _check_bridge_access(
        self,
        *,
        state_changing: bool = False,
        loopback_only: bool = False,
    ) -> bool:
        """Kiểm tra loopback/LAN + bearer token + Origin allowlist + chống CSRF cross-site."""
        client_ip = self._get_client_ip()
        server = getattr(self, "server", None)
        lan_bind = bool(getattr(server, "lan_bind", False))
        lan_token = getattr(server, "lan_token", None)

        if not is_loopback_ip(client_ip):
            if loopback_only or not lan_bind:
                self._send_json(
                    {
                        "error": "LOOPBACK_ONLY",
                        "message": "Cầu nối ESP32 chỉ chấp nhận kết nối từ loopback (127.0.0.1 / ::1).",
                    },
                    status=403,
                    include_cors=False,
                    utf8_header=True,
                )
                return False
            if not _is_private_lan_ip(client_ip):
                self._send_json(
                    {
                        "error": "LAN_ONLY",
                        "message": "Chế độ LAN chỉ chấp nhận địa chỉ mạng nội bộ (RFC1918).",
                    },
                    status=403,
                    include_cors=False,
                    utf8_header=True,
                )
                return False
            if lan_token:
                auth_header = (self.headers.get("Authorization") or "").strip()
                provided = auth_header[7:].strip() if auth_header.lower().startswith("bearer ") else ""
                if not provided or not hmac.compare_digest(provided, str(lan_token)):
                    self._send_json(
                        {
                            "error": "UNAUTHORIZED",
                            "message": "Yêu cầu Bearer token hợp lệ cho kết nối LAN.",
                        },
                        status=401,
                        include_cors=False,
                        utf8_header=True,
                        extra_headers={"WWW-Authenticate": "Bearer"},
                    )
                    return False

        origin = self._get_normalized_origin()
        allowed_origins = self._get_bridge_allowed_origins()
        origin_allowed = False
        if origin:
            if origin not in allowed_origins:
                self._send_json(
                    {
                        "error": "ORIGIN_NOT_ALLOWED",
                        "message": "Origin không nằm trong danh sách được phép truy cập cầu nối.",
                    },
                    status=403,
                    include_cors=False,
                    utf8_header=True,
                )
                return False
            origin_allowed = True

        sec_fetch_site = (self.headers.get("Sec-Fetch-Site") or "").strip().lower()
        if state_changing and sec_fetch_site == "cross-site" and not origin_allowed:
            self._send_json(
                {
                    "error": "CROSS_SITE_FORBIDDEN",
                    "message": "Từ chối yêu cầu cross-site tới tuyến điều khiển phần cứng.",
                },
                status=403,
                include_cors=False,
                utf8_header=True,
            )
            return False

        return True

    def _read_body_bytes(self, max_bytes: int = MAX_CONTROL_BODY_BYTES) -> bytes:
        raw_len = self.headers.get("Content-Length")
        if raw_len is None or str(raw_len).strip() == "":
            return b""
        try:
            content_length = int(raw_len)
        except (TypeError, ValueError):
            return b""
        if content_length <= 0:
            return b""
        if content_length > max_bytes:
            self.close_connection = True
            raise _PayloadTooLargeError(
                f"Content-Length {content_length} exceeds limit of {max_bytes} bytes"
            )
        return self.rfile.read(content_length)

    def _read_capped_body_bytes(self, max_bytes: int) -> bytes:
        try:
            content_length = int(self.headers.get("Content-Length", 0))
        except (TypeError, ValueError):
            content_length = 0
        if content_length <= 0:
            return b""
        if content_length > max_bytes:
            # Đọc vượt 1 byte để tầng proxy trả 413 mà không đọc toàn bộ payload lớn vào RAM
            return self.rfile.read(max_bytes + 1)
        return self.rfile.read(content_length)

    def _send_proxy_response(self, resp: ProxyResponse) -> None:
        self.send_response(resp.status)
        for header_name, header_val in resp.headers.items():
            self.send_header(header_name, header_val)
        body_bytes = b""
        if resp.body is not None:
            body_bytes = json.dumps(resp.body, ensure_ascii=False).encode("utf-8")
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body_bytes)))
        self.end_headers()
        if body_bytes:
            self.wfile.write(body_bytes)

    def _get_client_ip(self) -> str:
        addr = getattr(self, "client_address", None)
        if isinstance(addr, tuple) and addr:
            return str(addr[0])
        return ""

    def _handle_options_gemini_live_token(self) -> None:
        resp = self.token_proxy.handle_options(
            client_ip=self._get_client_ip(),
            origin=self.headers.get("Origin"),
        )
        self._send_proxy_response(resp)

    def _handle_post_gemini_live_token(self) -> None:
        raw_body = self._read_capped_body_bytes(MAX_REQUEST_BODY_BYTES)
        resp = self.token_proxy.handle_post(
            client_ip=self._get_client_ip(),
            origin=self.headers.get("Origin"),
            raw_body=raw_body,
        )
        self._send_proxy_response(resp)

    def do_OPTIONS(self) -> None:
        clean_path = urllib.parse.urlparse(self.path).path.rstrip("/")
        if clean_path == TOKEN_ROUTE_PATH:
            self._handle_options_gemini_live_token()
            return
        if not self._check_bridge_access(state_changing=False):
            return
        self._send_empty(200)

    def do_POST(self) -> None:
        clean_path = urllib.parse.urlparse(self.path).path.rstrip("/")
        if clean_path == TOKEN_ROUTE_PATH:
            self._handle_post_gemini_live_token()
            return
        if not self._check_bridge_access(state_changing=True):
            return
        if clean_path == "/play_pcm":
            self._handle_post_play_pcm()
        elif clean_path == "/display":
            self._handle_post_display()
        elif clean_path == "/rotate":
            self._handle_post_rotate()
        elif clean_path == "/volume":
            self._handle_post_volume()
        else:
            self._send_empty(404)

    def _handle_post_play_pcm(self) -> None:
        try:
            pcm_data = self._read_body_bytes(MAX_PCM_BODY_BYTES)
        except _PayloadTooLargeError:
            self._send_json({"status": "error", "error": "PAYLOAD_TOO_LARGE"}, status=413)
            return
        if not pcm_data:
            self._send_empty(400)
            return
        num_samples = len(pcm_data) // 2
        play_pcm_buffer(pcm_data, self.state)
        self._send_json({"status": "ok", "samples": num_samples})

    def _handle_post_display(self) -> None:
        try:
            raw_body = self._read_body_bytes(MAX_CONTROL_BODY_BYTES).decode("utf-8", errors="ignore")
        except _PayloadTooLargeError:
            self._send_json({"status": "error", "error": "PAYLOAD_TOO_LARGE"}, status=413)
            return
        text = ""
        if raw_body:
            try:
                data = json.loads(raw_body)
                if isinstance(data, dict):
                    text = str(data.get("text", data.get("val", raw_body)))
                else:
                    text = raw_body
            except Exception:
                text = raw_body
        clean_text = sanitize_display_text(text)
        if clean_text:
            try:
                send_display(clean_text, self.state)
            except Exception as exc:
                print(f"[DISP POST ERR] {exc}")
        self._send_json({"status": "ok", "displayed": clean_text})

    def _handle_post_rotate(self) -> None:
        try:
            raw_body = self._read_body_bytes(MAX_CONTROL_BODY_BYTES).decode("utf-8", errors="ignore")
        except _PayloadTooLargeError:
            self._send_json({"status": "error", "error": "PAYLOAD_TOO_LARGE"}, status=413)
            return
        raw_rot: Any = 3
        if raw_body:
            try:
                data = json.loads(raw_body)
                if isinstance(data, dict):
                    raw_rot = data.get("r", data.get("rot", data.get("rotation", 3)))
                else:
                    raw_rot = data
            except Exception:
                raw_rot = raw_body.strip()
        try:
            rot = parse_rotation(raw_rot)
        except ValueError:
            self._send_json(
                {"status": "error", "error": "INVALID_ROTATION", "message": "rotation must be in {0, 1, 2, 3}"},
                status=400,
            )
            return
        try:
            send_rotation(rot, self.state)
        except Exception as exc:
            print(f"[ROT POST ERR] {exc}")
        self._send_json({"status": "ok", "rotation": self.state.tft_rotation})

    def _handle_post_volume(self) -> None:
        try:
            raw_body = self._read_body_bytes(MAX_CONTROL_BODY_BYTES).decode("utf-8", errors="ignore")
        except _PayloadTooLargeError:
            self._send_json({"status": "error", "error": "PAYLOAD_TOO_LARGE"}, status=413)
            return
        if raw_body:
            try:
                data = json.loads(raw_body)
                val = float(data.get("val", data.get("volume", 100)))
                send_volume(val, self.state)
            except Exception as exc:
                print(f"[VOL POST ERR] {exc}")
        self._send_json(
            {
                "status": "ok",
                "volume": self.state.speaker_volume,
                "volume_pct": int(self.state.speaker_volume * 100),
            }
        )

    def do_GET(self) -> None:
        parsed_path = urllib.parse.urlparse(self.path).path
        clean_path = parsed_path.rstrip("/") or "/"
        if clean_path == TOKEN_ROUTE_PATH:
            self._send_proxy_response(
                ProxyResponse(
                    status=405,
                    headers={
                        "Cache-Control": "no-store",
                        "Pragma": "no-cache",
                        "Allow": "POST, OPTIONS",
                    },
                    body={
                        "error": "METHOD_NOT_ALLOWED",
                        "message": "Vui lòng dùng POST /api/gemini-live/token.",
                    },
                )
            )
            return

        state_changing_get = clean_path in (
            "/recognition/simulate",
            "/rotate",
            "/cam_flip",
            "/display",
            "/volume",
            "/speak",
            "/beep",
            "/play",
            "/tts_proxy",
            "/stream",
            "/stream.mjpg",
            "/snapshot",
        )
        loopback_only = clean_path == "/tts_proxy"
        if not self._check_bridge_access(
            state_changing=state_changing_get,
            loopback_only=loopback_only,
        ):
            return

        if clean_path in ("/recognition", "/recognition/latest"):
            self._handle_get_recognition()
        elif clean_path == "/recognition/simulate":
            self._handle_get_recognition_simulate()
        elif clean_path in ("/", "/index.html"):
            self._handle_get_dashboard()
        elif clean_path == "/rotate":
            self._handle_get_rotate()
        elif clean_path == "/cam_flip":
            self._handle_get_cam_flip()
        elif clean_path == "/apk" or clean_path.endswith(".apk"):
            self._handle_get_apk()
        elif clean_path == "/display":
            self._handle_get_display()
        elif clean_path == "/volume":
            self._handle_get_volume()
        elif clean_path in ("/stream.mjpg", "/stream"):
            self._handle_get_stream()
        elif clean_path == "/snapshot":
            self._handle_get_snapshot()
        elif clean_path == "/tts_proxy":
            self._handle_get_tts_proxy()
        elif clean_path == "/speak":
            self._handle_get_speak()
        elif clean_path in ("/beep", "/play"):
            self._handle_get_beep()
        elif clean_path in ("/status", "/mic"):
            self._handle_get_status()
        elif clean_path == "/ping":
            self._send_json({"pong": True, "device": "ESP32-S3"})
        else:
            self._send_empty(404)

    def _handle_get_recognition(self) -> None:
        resp = {
            "status": "ok",
            "engine": "Dual-Engine (POV ResNet-10 + SLRT TwoStream)",
            "latest": self.state.latest_recognition,
            "timestamp": time.time(),
        }
        self._send_json(resp, ensure_ascii=False, utf8_header=True)

    def _handle_get_recognition_simulate(self) -> None:
        params = _parse_query_params(self.path)
        gesture = sanitize_display_text(params.get("gesture", params.get("g", ["hand_waving"]))[0])
        if not gesture:
            gesture = "hand_waving"
        trans = _translate_simulated_gesture(gesture)
        tft_word = sanitize_display_text(trans.get("tft_display", gesture.upper()))
        sim_res = {
            "engine": "POV_ResNet10_3D_Simulated",
            "raw_label": gesture,
            "translated_vi": sanitize_display_text(trans.get("vi", gesture)),
            "tft_display": tft_word,
            "confidence": 0.95,
            "latency_ms": 8.5,
            "timestamp": time.time(),
        }
        self.state.latest_recognition = sim_res
        print(
            f"[SIMULATE] Kich hoat cu chi: {sim_res['translated_vi']} "
            f"-> Gui TFT ST7735: {tft_word}"
        )
        try:
            send_display(tft_word, self.state)
        except Exception as exc:
            print(f"[SIMULATE SERIAL ERR] {exc}")
        self._send_json(
            {"status": "ok", "simulated": sim_res},
            ensure_ascii=False,
            utf8_header=True,
        )

    def _handle_get_dashboard(self) -> None:
        body = HTML_PAGE.encode("utf-8")
        self.send_response(200)
        self.send_cors_headers()
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _handle_get_rotate(self) -> None:
        params = _parse_query_params(self.path)
        raw_rot = params.get("r", params.get("rot", ["3"]))[0]
        try:
            rot = parse_rotation(raw_rot)
        except ValueError:
            self._send_json(
                {"status": "error", "error": "INVALID_ROTATION", "message": "rotation must be in {0, 1, 2, 3}"},
                status=400,
            )
            return
        try:
            send_rotation(rot, self.state)
        except Exception as exc:
            print(f"[ROT GET ERR] {exc}")
        self._send_json({"status": "ok", "rotation": self.state.tft_rotation})

    def _handle_get_cam_flip(self) -> None:
        params = _parse_query_params(self.path)
        vf_raw = params.get("v", params.get("vflip", ["0"]))[0]
        hm_raw = params.get("h", params.get("hmirror", ["0"]))[0]
        try:
            vf = parse_binary_flag(vf_raw, "vflip")
            hm = parse_binary_flag(hm_raw, "hmirror")
        except ValueError:
            self._send_json(
                {"status": "error", "error": "INVALID_CAM_FLIP", "message": "vflip and hmirror must be 0 or 1"},
                status=400,
            )
            return
        try:
            send_cam_flip(vf, hm, self.state)
        except Exception as exc:
            print(f"[CAM_FLIP ERR] {exc}")
        self._send_json({"status": "ok", "vflip": vf, "hmirror": hm})

    def _handle_get_apk(self) -> None:
        apk_path = _resolve_apk_path()
        if not apk_path.exists():
            self.send_response(404)
            self.send_cors_headers()
            self.end_headers()
            self.wfile.write(b"APK not found")
            return
        try:
            size = os.path.getsize(apk_path)
            self.send_response(200)
            self.send_cors_headers()
            self.send_header("Content-Type", "application/vnd.android.package-archive")
            self.send_header("Content-Disposition", 'attachment; filename="SignCamAI-debug.apk"')
            self.send_header("Content-Length", str(size))
            self.end_headers()
            with open(apk_path, "rb") as apk_file:
                while True:
                    chunk = apk_file.read(65536)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
        except Exception as exc:
            print(f"[APK STREAM ERROR] {exc}")

    def _handle_get_display(self) -> None:
        params = _parse_query_params(self.path)
        text = params.get("text", [""])[0]
        if not text and "val" in params:
            text = params["val"][0]
        clean_text = sanitize_display_text(text)
        if clean_text:
            try:
                send_display(clean_text, self.state)
            except Exception as exc:
                print(f"[DISP ERR] {exc}")
        self._send_json({"status": "ok", "displayed": clean_text})

    def _handle_get_volume(self) -> None:
        params = _parse_query_params(self.path)
        if "val" in params:
            try:
                send_volume(float(params["val"][0]), self.state)
            except Exception as exc:
                print(f"[VOL GET ERR] {exc}")
        self._send_json(
            {
                "status": "ok",
                "volume": self.state.speaker_volume,
                "volume_pct": int(self.state.speaker_volume * 100),
            }
        )

    def _handle_get_stream(self) -> None:
        if not _STREAM_CLIENTS_SEM.acquire(blocking=False):
            self._send_empty(503)
            return
        try:
            self.state.last_camera_req_time = time.time()
            self.send_response(200)
            self.send_cors_headers()
            self.send_header("Age", "0")
            self.send_header("Cache-Control", "no-cache, private")
            self.send_header("Pragma", "no-cache")
            self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=frame")
            self.end_headers()

            last_sent = 0.0
            while self.state.running:
                self.state.last_camera_req_time = time.time()
                if self.state.latest_frame and self.state.latest_frame_time != last_sent:
                    last_sent = self.state.latest_frame_time
                    frame = self.state.latest_frame
                    try:
                        self.wfile.write(
                            b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + frame + b"\r\n"
                        )
                    except Exception:
                        break
                time.sleep(0.005)
        finally:
            _STREAM_CLIENTS_SEM.release()

    def _handle_get_snapshot(self) -> None:
        self.state.last_camera_req_time = time.time()
        wait_start = time.time()
        while self.state.latest_frame is None and (time.time() - wait_start < 1.2):
            time.sleep(0.05)

        if self.state.latest_frame:
            frame = self.state.latest_frame
            self.send_response(200)
            self.send_cors_headers()
            self.send_header("Content-Type", "image/jpeg")
            self.send_header("Content-Length", str(len(frame)))
            self.end_headers()
            self.wfile.write(frame)
            return
        self._send_empty(503)

    def _handle_get_tts_proxy(self) -> None:
        params = _parse_query_params(self.path)
        text = params.get("text", [""])[0]
        if not text:
            self._send_empty(400)
            return
        if len(text) > MAX_TTS_TEXT_LENGTH:
            self._send_json(
                {
                    "status": "error",
                    "error": "TEXT_TOO_LONG",
                    "maxLength": MAX_TTS_TEXT_LENGTH,
                },
                status=400,
            )
            return
        if requests is None:
            self._send_empty(502)
            return
        try:
            tts_url = (
                "https://translate.google.com/translate_tts"
                "?ie=UTF-8&client=tw-ob&tl=vi&q=" + urllib.parse.quote(text)
            )
            resp = requests.get(
                tts_url,
                headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"},
                timeout=6,
                allow_redirects=False,
                stream=True,
            )
            try:
                content_type = (resp.headers.get("Content-Type") or "").lower()
                if resp.status_code == 200 and (
                    not content_type or content_type.startswith("audio/")
                ):
                    buf = bytearray()
                    for chunk in resp.iter_content(chunk_size=16384):
                        if not chunk:
                            continue
                        buf.extend(chunk)
                        if len(buf) > MAX_TTS_RESPONSE_BYTES:
                            self._send_empty(502)
                            return
                    audio_bytes = bytes(buf)
                    self.send_response(200)
                    self.send_cors_headers()
                    self.send_header("Content-Type", "audio/mpeg")
                    self.send_header("Content-Length", str(len(audio_bytes)))
                    self.end_headers()
                    self.wfile.write(audio_bytes)
                    return
            finally:
                resp.close()
        except Exception as exc:
            print(f"[TTS PROXY ERROR] {exc}")
        self._send_empty(502)

    def _handle_get_speak(self) -> None:
        params = _parse_query_params(self.path)
        text = params.get("text", [""])[0]
        clean_display = sanitize_display_text(text)
        if text:
            try:
                pcm_bytes = synthesize_text_to_pcm(text)
                if pcm_bytes is not None:
                    try:
                        if clean_display and send_display(clean_display, self.state):
                            time.sleep(0.02)
                    except Exception as exc:
                        print(f"[SPEAK DISP ERR] {exc}")
                    play_pcm_buffer(pcm_bytes, self.state)
                    self._send_json(
                        {"status": "ok", "speaking": True, "device": "ESP32-S3_MAX98357A"}
                    )
                    return
            except Exception as exc:
                print(f"[SPEAK ERROR] {exc}")
        self._send_empty(400)

    def _handle_get_beep(self) -> None:
        send_beep(self.state)
        self._send_json({"status": "ok", "device": "ESP32-S3_MAX98357A"})

    def _handle_get_status(self) -> None:
        status_obj = {
            "device": "ESP32-S3",
            "camera_ok": True,
            "speaker_ok": True,
            "mic_ok": True,
            "tft_ok": True,
            "tft_rotation": self.state.tft_rotation,
            "volume": self.state.speaker_volume,
            "volume_pct": int(self.state.speaker_volume * 100),
            "mic_rms": self.state.mic_rms,
            "mic_peak": self.state.mic_peak,
            "fps": round(self.state.fps_display, 1),
        }
        self._send_json(status_obj)

    def log_message(self, format: str, *args: Any) -> None:
        return
