"""
Chức năng duy nhất: Cấp phát Ephemeral Token (v1alpha) an toàn cho Gemini Multimodal Live API trên cầu nối cục bộ ESP32-S3.
Đầu vào: HTTP POST/OPTIONS tới /api/gemini-live/token kèm Origin hợp lệ từ loopback và tùy chọn targetObject.
Đầu ra: ProxyResponse chứa {token, wsUrl, model, apiVersion, expiresAt} với Cache-Control: no-store, không bao giờ lộ GEMINI_API_KEY.
Phụ thuộc: Thư viện chuẩn Python (datetime, ipaddress, json, os, pathlib, re, threading, time, urllib).
"""

from __future__ import annotations

from collections import deque
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import ipaddress
import json
import math
import os
from pathlib import Path
import re
import threading
import time
from typing import Any, Callable, Deque, Dict, FrozenSet, Mapping, Optional, Tuple
import urllib.error
import urllib.parse
import urllib.request

TOKEN_ROUTE_PATH = "/api/gemini-live/token"
DEFAULT_GEMINI_LIVE_MODEL = "models/gemini-2.5-flash-native-audio-preview-12-2025"
DEFAULT_GEMINI_LIVE_API_VERSION = "v1alpha"
ALLOWED_API_VERSIONS: FrozenSet[str] = frozenset({"v1alpha", "v1beta"})

DEFAULT_ALLOWED_ORIGINS: FrozenSet[str] = frozenset(
    {
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5000",
        "https://suachuadanhda-bnh.web.app",
    }
)

DEFAULT_BLIND_TARGET_OBJECT = "đồ vật cần tìm"
MAX_TARGET_OBJECT_LENGTH = 80
MAX_REQUEST_BODY_BYTES = 4096

DEFAULT_RATE_LIMIT_MAX_REQUESTS = 10
DEFAULT_RATE_LIMIT_WINDOW_SECONDS = 60.0
NEW_SESSION_EXPIRE_SECONDS = 60
SESSION_EXPIRE_SECONDS = 15 * 60
UPSTREAM_TIMEOUT_SECONDS = 10.0

_VERTEX_EXPRESS_KEY_RE = re.compile(r"^AQ\.")
_CONTROL_CHARS_RE = re.compile(r"[\x00-\x1f\x7f-\x9f]+")
_UNSAFE_QUOTE_CHARS_RE = re.compile(r'["\'`\\]+')
_WHITESPACE_RE = re.compile(r"\s+")

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ENV_LOCAL_PATH = REPO_ROOT / ".env.local"

HttpPostFn = Callable[[str, Dict[str, str], Dict[str, Any], float], Tuple[int, str]]


@dataclass(frozen=True)
class ProxyResponse:
    """Phản hồi HTTP chuẩn hóa từ bộ cấp phát Ephemeral Token."""

    status: int
    headers: Dict[str, str]
    body: Optional[Dict[str, Any]] = None


def _format_iso_utc(dt: datetime) -> str:
    """Định dạng thời gian UTC chuẩn RFC 3339 (Z)."""
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _parse_dotenv_file(path: Path) -> Dict[str, str]:
    """Đọc tệp .env.local an toàn mà không cần thư viện ngoài."""
    result: Dict[str, str] = {}
    if not path.is_file():
        return result
    try:
        content = path.read_text(encoding="utf-8")
    except OSError:
        return result

    for raw_line in content.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[len("export ") :].strip()
        if "=" not in line:
            continue
        key, raw_val = line.split("=", 1)
        key = key.strip()
        if not key:
            continue
        val = raw_val.strip()
        if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
            val = val[1:-1]
        result[key] = val
    return result


def load_proxy_env(
    environ: Optional[Mapping[str, str]] = None,
    env_file_path: Optional[Path] = DEFAULT_ENV_LOCAL_PATH,
) -> Dict[str, str]:
    """Nạp biến môi trường từ .env.local và ghi đè bằng process env nếu có."""
    merged: Dict[str, str] = {}
    if env_file_path is not None:
        merged.update(_parse_dotenv_file(env_file_path))
    source_env = os.environ if environ is None else environ
    for key in (
        "GEMINI_API_KEY",
        "GEMINI_LIVE_MODEL",
        "GEMINI_LIVE_API_VERSION",
        "GEMINI_TOKEN_ALLOWED_ORIGINS",
    ):
        val = source_env.get(key)
        if val is not None and str(val).strip() != "":
            merged[key] = str(val).strip()
    return merged


def is_loopback_ip(client_ip: Optional[str]) -> bool:
    """Kiểm tra địa chỉ IP client có thuộc loopback (127.0.0.1 / ::1) hay không."""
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
        return addr.ipv4_mapped.is_loopback
    return addr.is_loopback


def get_allowed_origins(env: Mapping[str, str]) -> FrozenSet[str]:
    """Lấy danh sách Origin được phép (tuyệt đối không chấp nhận wildcard '*')."""
    origins = set(DEFAULT_ALLOWED_ORIGINS)
    extra = env.get("GEMINI_TOKEN_ALLOWED_ORIGINS", "")
    if extra:
        for item in extra.split(","):
            candidate = item.strip().rstrip("/")
            if candidate and candidate != "*":
                origins.add(candidate)
    return frozenset(origins)


def build_strict_cors_headers(
    origin: Optional[str],
    allowed_origins: FrozenSet[str],
) -> Dict[str, str]:
    """Trả về header CORS + Private Network Access CHỈ khi Origin nằm trong allowlist."""
    if not origin or not isinstance(origin, str):
        return {}
    normalized = origin.strip().rstrip("/")
    if normalized not in allowed_origins:
        return {}
    return {
        "Access-Control-Allow-Origin": normalized,
        "Vary": "Origin",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Private-Network": "true",
    }


def sanitize_target_object(raw_target: Any) -> str:
    """Làm sạch tên đồ vật cần tìm: bỏ ký tự điều khiển/nháy và giới hạn <= 80 ký tự."""
    if not isinstance(raw_target, str):
        return DEFAULT_BLIND_TARGET_OBJECT
    cleaned = _CONTROL_CHARS_RE.sub(" ", raw_target)
    cleaned = _UNSAFE_QUOTE_CHARS_RE.sub(" ", cleaned)
    cleaned = _WHITESPACE_RE.sub(" ", cleaned).strip()
    if len(cleaned) > MAX_TARGET_OBJECT_LENGTH:
        cleaned = cleaned[:MAX_TARGET_OBJECT_LENGTH].strip()
    return cleaned or DEFAULT_BLIND_TARGET_OBJECT


def build_blind_finder_system_instruction(target_object: Any) -> str:
    """Tạo System Prompt tiếng Việt khóa cứng phía server cho chế độ Tìm Đồ Khiếm Thị."""
    clean_target = sanitize_target_object(target_object)
    return "\n".join(
        [
            "Bạn là trợ lý dẫn đường tìm đồ thời gian thực cho người khiếm thị Việt Nam đang đeo camera gắn mũ ESP32 nhìn về phía trước.",
            f'Mục tiêu hiện tại cần tìm: "{clean_target}".',
            "Quy tắc trả lời bắt buộc:",
            "1. Nói cực ngắn gọn (tối đa 1 đến 2 câu), giọng bình tĩnh, rõ ràng, tự nhiên bằng tiếng Việt, không dùng ký tự markdown hay danh sách gạch đầu dòng.",
            "2. Khi nhìn thấy vật hoặc đang dẫn đường, LUÔN nêu đủ 3 thông tin: (1) đi hướng nào (trái, phải, đi thẳng, xoay nhẹ hoặc hướng đồng hồ), (2) né vật cản gì (ghế, bàn, tường, bậc thềm, người hoặc báo đường thoáng), (3) cách bao xa (tính bằng mét hoặc bước chân, hoặc centimet khi đã rất gần).",
            "3. Khi chưa thấy mục tiêu trong khung hình, hướng dẫn người dùng quay đầu chậm sang trái hoặc sang phải để camera quét xung quanh, đồng thời cảnh báo ngắn nếu có vật cản ngay phía trước.",
            "4. Khi mục tiêu đã ở trong tầm với tay (dưới 50 centimet), báo hướng tay chính xác để người dùng chạm và cầm lấy an toàn.",
            "5. Ưu tiên an toàn tuyệt đối: nếu phát hiện vật cản nguy hiểm ngay trước mặt, cảnh báo dừng hoặc né vật cản trước tiên.",
        ]
    )


def normalize_model_name(model: Optional[str]) -> str:
    """Chuẩn hóa tên mô hình Gemini Live để luôn có tiền tố 'models/'."""
    clean = model.strip() if isinstance(model, str) else ""
    if not clean:
        return DEFAULT_GEMINI_LIVE_MODEL
    return clean if clean.startswith("models/") else f"models/{clean}"


def resolve_api_version(api_version: Optional[str]) -> str:
    """Chuẩn hóa phiên bản API trong allowlist an toàn (mặc định v1alpha)."""
    clean = api_version.strip() if isinstance(api_version, str) else ""
    if clean in ALLOWED_API_VERSIONS:
        return clean
    return DEFAULT_GEMINI_LIVE_API_VERSION


def build_constrained_ws_url(
    token: str,
    api_version: str = DEFAULT_GEMINI_LIVE_API_VERSION,
) -> str:
    """Tạo WebSocket URL BidiGenerateContentConstrained khớp đúng phiên bản token."""
    version = resolve_api_version(api_version)
    encoded_token = urllib.parse.quote(token, safe="")
    return (
        f"wss://generativelanguage.googleapis.com/ws/"
        f"google.ai.generativelanguage.{version}.GenerativeService."
        f"BidiGenerateContentConstrained?access_token={encoded_token}"
    )


class SlidingWindowRateLimiter:
    """Giới hạn tần suất trong bộ nhớ theo cửa sổ trượt cho từng địa chỉ IP."""

    def __init__(
        self,
        max_requests: int = DEFAULT_RATE_LIMIT_MAX_REQUESTS,
        window_seconds: float = DEFAULT_RATE_LIMIT_WINDOW_SECONDS,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._clock = clock
        self._buckets: Dict[str, Deque[float]] = {}
        self._lock = threading.Lock()

    def check_and_record(self, key: str) -> Tuple[bool, int]:
        """Kiểm tra và ghi nhận yêu cầu. Trả về (allowed, retry_after_seconds)."""
        now = self._clock()
        cutoff = now - self.window_seconds
        with self._lock:
            bucket = self._buckets.get(key)
            if bucket is None:
                bucket = deque()
                self._buckets[key] = bucket

            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= self.max_requests:
                retry_after = max(1, int(math.ceil(bucket[0] + self.window_seconds - now)))
                return False, retry_after

            bucket.append(now)
            return True, 0

    def reset(self) -> None:
        """Xóa toàn bộ bộ đếm giới hạn tần suất (dùng cho kiểm thử)."""
        with self._lock:
            self._buckets.clear()


def _default_http_post(
    url: str,
    headers: Dict[str, str],
    payload: Dict[str, Any],
    timeout: float,
) -> Tuple[int, str]:
    """Gửi HTTP POST JSON tới Google Generative Language API bằng urllib chuẩn."""
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(url=url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            status = getattr(resp, "status", resp.getcode())
            raw = resp.read().decode("utf-8", errors="replace")
            return int(status), raw
    except urllib.error.HTTPError as exc:
        err_body = ""
        try:
            err_body = exc.read().decode("utf-8", errors="replace")
        except Exception:
            err_body = ""
        return int(exc.code), err_body


class GeminiTokenProxy:
    """Bộ xử lý cấp phát Ephemeral Token có khóa bảo mật cho tuyến /api/gemini-live/token."""

    def __init__(
        self,
        *,
        rate_limiter: Optional[SlidingWindowRateLimiter] = None,
        env_file_path: Optional[Path] = DEFAULT_ENV_LOCAL_PATH,
        environ: Optional[Mapping[str, str]] = None,
        http_post: Optional[HttpPostFn] = None,
        utc_now: Optional[Callable[[], datetime]] = None,
    ) -> None:
        self.rate_limiter = rate_limiter or SlidingWindowRateLimiter()
        self.env_file_path = env_file_path
        self.environ = environ
        self.http_post = http_post or _default_http_post
        self.utc_now = utc_now or (lambda: datetime.now(timezone.utc))

    def _base_security_headers(self) -> Dict[str, str]:
        return {
            "Cache-Control": "no-store",
            "Pragma": "no-cache",
        }

    def _check_access(
        self,
        client_ip: Optional[str],
        origin: Optional[str],
        env: Mapping[str, str],
    ) -> Tuple[Optional[ProxyResponse], Dict[str, str]]:
        sec_headers = self._base_security_headers()
        if not is_loopback_ip(client_ip):
            return (
                ProxyResponse(
                    status=403,
                    headers=sec_headers,
                    body={
                        "error": "LOOPBACK_ONLY",
                        "message": "Tuyến cấp token cục bộ chỉ chấp nhận kết nối từ loopback (127.0.0.1 / ::1).",
                    },
                ),
                {},
            )

        allowed_origins = get_allowed_origins(env)
        cors_headers = build_strict_cors_headers(origin, allowed_origins)
        if not cors_headers:
            return (
                ProxyResponse(
                    status=403,
                    headers=sec_headers,
                    body={
                        "error": "ORIGIN_NOT_ALLOWED",
                        "message": "Origin không nằm trong danh sách được phép truy cập token proxy.",
                    },
                ),
                {},
            )
        return None, cors_headers

    def handle_options(
        self,
        *,
        client_ip: Optional[str],
        origin: Optional[str],
    ) -> ProxyResponse:
        """Xử lý preflight OPTIONS /api/gemini-live/token với CORS + PNA nghiêm ngặt."""
        env = load_proxy_env(environ=self.environ, env_file_path=self.env_file_path)
        denied, cors_headers = self._check_access(client_ip, origin, env)
        if denied is not None:
            return denied

        headers = {**self._base_security_headers(), **cors_headers}
        return ProxyResponse(status=204, headers=headers, body=None)

    def handle_post(
        self,
        *,
        client_ip: Optional[str],
        origin: Optional[str],
        raw_body: bytes,
    ) -> ProxyResponse:
        """Xử lý POST /api/gemini-live/token: kiểm soát truy cập, rate limit, khóa prompt và cấp token 1 lần."""
        env = load_proxy_env(environ=self.environ, env_file_path=self.env_file_path)
        denied, cors_headers = self._check_access(client_ip, origin, env)
        if denied is not None:
            return denied

        headers = {**self._base_security_headers(), **cors_headers}

        rate_key = (client_ip or "unknown").strip()
        allowed, retry_after = self.rate_limiter.check_and_record(rate_key)
        if not allowed:
            return ProxyResponse(
                status=429,
                headers={**headers, "Retry-After": str(retry_after)},
                body={
                    "error": "RATE_LIMITED",
                    "message": "Quá nhiều yêu cầu cấp token. Vui lòng thử lại sau giây lát.",
                    "retryAfterSeconds": retry_after,
                },
            )

        if len(raw_body) > MAX_REQUEST_BODY_BYTES:
            return ProxyResponse(
                status=413,
                headers=headers,
                body={
                    "error": "PAYLOAD_TOO_LARGE",
                    "message": "Nội dung yêu cầu vượt quá giới hạn cho phép.",
                },
            )

        body_data: Dict[str, Any] = {}
        if raw_body and raw_body.strip():
            try:
                parsed = json.loads(raw_body.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                return ProxyResponse(
                    status=400,
                    headers=headers,
                    body={
                        "error": "INVALID_JSON",
                        "message": "Dữ liệu JSON gửi lên không hợp lệ.",
                    },
                )
            if not isinstance(parsed, dict):
                return ProxyResponse(
                    status=400,
                    headers=headers,
                    body={
                        "error": "INVALID_JSON",
                        "message": "Thân yêu cầu phải là đối tượng JSON.",
                    },
                )
            body_data = parsed

        api_key = env.get("GEMINI_API_KEY", "").strip()
        if not api_key:
            return ProxyResponse(
                status=503,
                headers=headers,
                body={
                    "error": "PROXY_KEY_NOT_CONFIGURED",
                    "message": "Máy chủ proxy chưa cấu hình GEMINI_API_KEY trong môi trường hoặc .env.local.",
                },
            )

        if _VERTEX_EXPRESS_KEY_RE.match(api_key):
            return ProxyResponse(
                status=400,
                headers=headers,
                body={
                    "error": "VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API",
                    "message": "Khóa Vertex AI Express (AQ....) không hỗ trợ Gemini Live API. Vui lòng dùng khóa Google AI Studio (AIza...).",
                },
            )

        # Khóa cứng model, apiVersion và systemInstruction phía server (bỏ qua mọi tham số client gửi lên)
        model = normalize_model_name(env.get("GEMINI_LIVE_MODEL"))
        api_version = resolve_api_version(env.get("GEMINI_LIVE_API_VERSION"))
        system_instruction = build_blind_finder_system_instruction(body_data.get("targetObject"))

        now = self.utc_now()
        new_session_expire_time = _format_iso_utc(now + timedelta(seconds=NEW_SESSION_EXPIRE_SECONDS))
        expire_time = _format_iso_utc(now + timedelta(seconds=SESSION_EXPIRE_SECONDS))

        mint_url = f"https://generativelanguage.googleapis.com/{api_version}/auth_tokens"
        upstream_payload = {
            "uses": 1,
            "expireTime": expire_time,
            "newSessionExpireTime": new_session_expire_time,
            "bidiGenerateContentSetup": {
                "model": model,
                "generationConfig": {
                    "responseModalities": ["AUDIO"],
                },
                "outputAudioTranscription": {},
                "systemInstruction": {
                    "parts": [{"text": system_instruction}],
                },
            },
        }
        upstream_headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        }

        try:
            upstream_status, upstream_raw = self.http_post(
                mint_url,
                upstream_headers,
                upstream_payload,
                UPSTREAM_TIMEOUT_SECONDS,
            )
        except Exception:
            return ProxyResponse(
                status=502,
                headers=headers,
                body={
                    "error": "TOKEN_MINT_FAILED",
                    "message": "Không thể kết nối tới dịch vụ cấp Ephemeral Token của Google.",
                },
            )

        if upstream_status == 429:
            return ProxyResponse(
                status=429,
                headers=headers,
                body={
                    "error": "UPSTREAM_RATE_LIMITED",
                    "message": "Dịch vụ Gemini tạm thời giới hạn tần suất. Vui lòng thử lại sau.",
                },
            )

        if upstream_status in (400, 401, 403):
            return ProxyResponse(
                status=502,
                headers=headers,
                body={
                    "error": "UPSTREAM_AUTH_ERROR",
                    "message": "Khóa Google AI Studio không hợp lệ hoặc chưa được cấp quyền tạo Ephemeral Token.",
                },
            )

        if upstream_status != 200:
            return ProxyResponse(
                status=502,
                headers=headers,
                body={
                    "error": "TOKEN_MINT_FAILED",
                    "message": "Dịch vụ Google không thể cấp Ephemeral Token lúc này.",
                },
            )

        try:
            upstream_json = json.loads(upstream_raw)
        except json.JSONDecodeError:
            return ProxyResponse(
                status=502,
                headers=headers,
                body={
                    "error": "INVALID_UPSTREAM_RESPONSE",
                    "message": "Phản hồi từ dịch vụ cấp token không hợp lệ.",
                },
            )

        token = upstream_json.get("name") if isinstance(upstream_json, dict) else None
        if (
            not isinstance(token, str)
            or not token.startswith("auth_tokens/")
            or token == api_key
        ):
            return ProxyResponse(
                status=502,
                headers=headers,
                body={
                    "error": "INVALID_UPSTREAM_TOKEN",
                    "message": "Token nhận về từ dịch vụ cấp token không đúng định dạng.",
                },
            )

        resolved_expires_at = (
            upstream_json.get("expireTime")
            if isinstance(upstream_json.get("expireTime"), str)
            and upstream_json.get("expireTime").strip()
            else expire_time
        )

        return ProxyResponse(
            status=200,
            headers=headers,
            body={
                "token": token,
                "wsUrl": build_constrained_ws_url(token, api_version),
                "model": model,
                "apiVersion": api_version,
                "expiresAt": resolved_expires_at,
            },
        )


default_token_proxy = GeminiTokenProxy()
