"""
Chức năng duy nhất: Xử lý toàn bộ HTTP request REST/MJPEG/TTS/APK và phục vụ giao diện bảng điều khiển cho cầu nối ESP32-S3.
Đầu vào: HTTP GET/POST/OPTIONS requests từ trình duyệt hoặc SignCam Web App.
Đầu ra: Phản hồi JSON, luồng ảnh MJPEG, ảnh JPEG snapshot, tệp APK, âm thanh MP3 proxy hoặc HTML dashboard.
Phụ thuộc: scripts.esp32_bridge.serial_transport, scripts.esp32_bridge.audio_streamer, dashboard.html, requests (tùy chọn).
"""

from __future__ import annotations

from http.server import BaseHTTPRequestHandler
import json
import os
from pathlib import Path
import time
from typing import Any, Dict, List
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
)
from .serial_transport import (
    BridgeState,
    bridge_state,
    send_beep,
    send_cam_flip,
    send_display,
    send_rotation,
    send_volume,
)


DASHBOARD_HTML_PATH = Path(__file__).resolve().parent / "dashboard.html"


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
    primary = Path("apk/SignCamAI-debug.apk").resolve()
    if primary.exists():
        return primary
    return Path("android/app/build/outputs/apk/debug/app-debug.apk").resolve()


class RequestHandler(BaseHTTPRequestHandler):
    """Bộ xử lý HTTP cho toàn bộ API phần cứng ESP32-S3 và trang quản trị."""

    state: BridgeState = bridge_state
    token_proxy: GeminiTokenProxy = default_token_proxy

    def send_cors_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")

    def _send_json(
        self,
        payload: Dict[str, Any],
        status: int = 200,
        *,
        ensure_ascii: bool = True,
        utf8_header: bool = False,
    ) -> None:
        content_type = "application/json; charset=utf-8" if utf8_header else "application/json"
        self.send_response(status)
        self.send_cors_headers()
        self.send_header("Content-Type", content_type)
        self.end_headers()
        body = json.dumps(payload, ensure_ascii=ensure_ascii).encode("utf-8")
        self.wfile.write(body)

    def _send_empty(self, status: int) -> None:
        self.send_response(status)
        self.send_cors_headers()
        self.end_headers()

    def _read_body_bytes(self) -> bytes:
        try:
            content_length = int(self.headers.get("Content-Length", 0))
        except (TypeError, ValueError):
            content_length = 0
        if content_length <= 0:
            return b""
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
        self._send_empty(200)

    def do_POST(self) -> None:
        clean_path = urllib.parse.urlparse(self.path).path.rstrip("/")
        if clean_path == TOKEN_ROUTE_PATH:
            self._handle_post_gemini_live_token()
        elif self.path == "/play_pcm":
            self._handle_post_play_pcm()
        elif self.path == "/display":
            self._handle_post_display()
        elif self.path == "/rotate":
            self._handle_post_rotate()
        elif self.path == "/volume":
            self._handle_post_volume()

    def _handle_post_play_pcm(self) -> None:
        pcm_data = self._read_body_bytes()
        if not pcm_data:
            self._send_empty(400)
            return
        num_samples = len(pcm_data) // 2
        play_pcm_buffer(pcm_data, self.state)
        self._send_json({"status": "ok", "samples": num_samples})

    def _handle_post_display(self) -> None:
        raw_body = self._read_body_bytes().decode("utf-8", errors="ignore")
        text = ""
        if raw_body:
            try:
                data = json.loads(raw_body)
                text = str(data.get("text", data.get("val", raw_body)))
            except Exception:
                text = raw_body
        if text:
            try:
                send_display(text, self.state)
            except Exception as exc:
                print(f"[DISP POST ERR] {exc}")
        self._send_json({"status": "ok", "displayed": text})

    def _handle_post_rotate(self) -> None:
        raw_body = self._read_body_bytes().decode("utf-8", errors="ignore")
        rot = 3
        if raw_body:
            try:
                data = json.loads(raw_body)
                rot = int(data.get("r", data.get("rot", data.get("rotation", 3))))
            except Exception:
                try:
                    rot = int(raw_body.strip())
                except Exception:
                    rot = 3
        try:
            send_rotation(rot, self.state)
        except Exception as exc:
            print(f"[ROT POST ERR] {exc}")
        self._send_json({"status": "ok", "rotation": self.state.tft_rotation})

    def _handle_post_volume(self) -> None:
        raw_body = self._read_body_bytes().decode("utf-8", errors="ignore")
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
        clean_path = urllib.parse.urlparse(self.path).path.rstrip("/")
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
        if self.path in ("/recognition", "/recognition/latest"):
            self._handle_get_recognition()
        elif self.path.startswith("/recognition/simulate"):
            self._handle_get_recognition_simulate()
        elif self.path in ("/", "/index.html"):
            self._handle_get_dashboard()
        elif self.path.startswith("/rotate"):
            self._handle_get_rotate()
        elif self.path.startswith("/cam_flip"):
            self._handle_get_cam_flip()
        elif self.path.startswith("/apk") or self.path.endswith(".apk"):
            self._handle_get_apk()
        elif self.path.startswith("/display"):
            self._handle_get_display()
        elif self.path.startswith("/volume"):
            self._handle_get_volume()
        elif self.path.startswith("/stream.mjpg") or self.path.startswith("/stream"):
            self._handle_get_stream()
        elif self.path == "/snapshot" or self.path.startswith("/snapshot"):
            self._handle_get_snapshot()
        elif self.path.startswith("/tts_proxy"):
            self._handle_get_tts_proxy()
        elif self.path.startswith("/speak"):
            self._handle_get_speak()
        elif self.path == "/beep" or self.path.startswith("/play"):
            self._handle_get_beep()
        elif self.path in ("/status", "/mic"):
            self._handle_get_status()
        elif self.path == "/ping":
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
        gesture = params.get("gesture", params.get("g", ["hand_waving"]))[0]
        trans = _translate_simulated_gesture(gesture)
        sim_res = {
            "engine": "POV_ResNet10_3D_Simulated",
            "raw_label": gesture,
            "translated_vi": trans.get("vi", gesture),
            "tft_display": trans.get("tft_display", gesture.upper()),
            "confidence": 0.95,
            "latency_ms": 8.5,
            "timestamp": time.time(),
        }
        self.state.latest_recognition = sim_res
        tft_word = sim_res["tft_display"]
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
        self.send_response(200)
        self.send_cors_headers()
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(HTML_PAGE.encode("utf-8"))

    def _handle_get_rotate(self) -> None:
        params = _parse_query_params(self.path)
        raw_rot = params.get("r", params.get("rot", ["3"]))[0]
        try:
            rot = int(raw_rot)
        except ValueError:
            rot = 3
        try:
            send_rotation(rot, self.state)
        except Exception as exc:
            print(f"[ROT GET ERR] {exc}")
        self._send_json({"status": "ok", "rotation": self.state.tft_rotation})

    def _handle_get_cam_flip(self) -> None:
        params = _parse_query_params(self.path)
        vf = params.get("v", params.get("vflip", ["0"]))[0]
        hm = params.get("h", params.get("hmirror", ["0"]))[0]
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
        if text:
            try:
                send_display(text, self.state)
            except Exception as exc:
                print(f"[DISP ERR] {exc}")
        self._send_json({"status": "ok", "displayed": text})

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
            )
            if resp.status_code == 200:
                self.send_response(200)
                self.send_cors_headers()
                self.send_header("Content-Type", "audio/mpeg")
                self.send_header("Content-Length", str(len(resp.content)))
                self.end_headers()
                self.wfile.write(resp.content)
                return
        except Exception as exc:
            print(f"[TTS PROXY ERROR] {exc}")
        self._send_empty(502)

    def _handle_get_speak(self) -> None:
        params = _parse_query_params(self.path)
        text = params.get("text", [""])[0]
        if text:
            try:
                pcm_bytes = synthesize_text_to_pcm(text)
                if pcm_bytes is not None:
                    try:
                        if send_display(text, self.state):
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
