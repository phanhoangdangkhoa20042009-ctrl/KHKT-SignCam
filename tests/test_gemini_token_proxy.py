"""Unit and HTTP integration tests for scripts/gemini_proxy/."""

from __future__ import annotations

from datetime import datetime, timezone
from http.server import ThreadingHTTPServer
import json
import threading
from typing import Any, Dict, List, Tuple
import urllib.error
import urllib.request

from scripts.gemini_proxy.gemini_token_proxy import (
    DEFAULT_GEMINI_LIVE_API_VERSION,
    DEFAULT_GEMINI_LIVE_MODEL,
    GeminiTokenProxy,
    is_loopback_ip,
    sanitize_target_object,
)
from scripts.gemini_proxy.server import GeminiProxyHandler

FAKE_AI_STUDIO_KEY = "AIza" + "TestOnlyNotARealKeyValue0001"
FAKE_VERTEX_EXPRESS_KEY = "AQ." + "TestOnlyVertexExpressKey0001"
FAKE_EPHEMERAL_TOKEN = "auth_tokens/ephemeral-test-token-12345"


def _fixed_utc() -> datetime:
    return datetime(2026, 12, 29, 13, 0, 0, tzinfo=timezone.utc)


def _make_mock_upstream(recorded: List[Dict[str, Any]], *, status: int = 200):
    response_body = json.dumps(
        {"name": FAKE_EPHEMERAL_TOKEN, "expireTime": "2026-12-29T13:15:00Z"}
    )

    def _post(url: str, headers: Dict[str, str], body: Dict[str, Any], timeout: float) -> Tuple[int, str]:
        recorded.append({"url": url, "headers": headers, "body": body, "timeout": timeout})
        return status, response_body

    return _post


def _http_request(url: str, *, method: str, headers: Dict[str, str] | None = None, body: bytes | None = None):
    req = urllib.request.Request(url, data=body, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, {k.lower(): v for k, v in resp.headers.items()}, resp.read().decode("utf-8")
    except urllib.error.HTTPError as err:
        return err.code, {k.lower(): v for k, v in err.headers.items()}, err.read().decode("utf-8")


def test_standalone_gemini_proxy_unit_and_http() -> None:
    assert is_loopback_ip("127.0.0.1") is True
    assert is_loopback_ip("8.8.8.8") is False
    assert sanitize_target_object("  chai nước\n ") == "chai nước"

    recorded: List[Dict[str, Any]] = []
    proxy = GeminiTokenProxy(
        environ={"GEMINI_API_KEY": FAKE_AI_STUDIO_KEY},
        env_file_path=None,
        http_post=_make_mock_upstream(recorded),
        utc_now=_fixed_utc,
    )

    class _BoundHandler(GeminiProxyHandler):
        token_proxy = proxy

    server = ThreadingHTTPServer(("127.0.0.1", 0), _BoundHandler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base_url = f"http://127.0.0.1:{port}"
    try:
        # Rejects Vertex Express AQ. key
        aq_proxy = GeminiTokenProxy(environ={"GEMINI_API_KEY": FAKE_VERTEX_EXPRESS_KEY}, env_file_path=None)
        aq_resp = aq_proxy.handle_post(raw_body=b"{}", origin="http://localhost:5173", client_ip="127.0.0.1")
        assert aq_resp.status == 400

        # OPTIONS preflight
        status, headers, _ = _http_request(
            f"{base_url}/api/gemini-live/token",
            method="OPTIONS",
            headers={"Origin": "https://suachuadanhda-bnh.web.app"},
        )
        assert status == 204
        assert headers.get("access-control-allow-origin") == "https://suachuadanhda-bnh.web.app"

        # Valid POST
        status, headers, raw = _http_request(
            f"{base_url}/api/gemini-live/token",
            method="POST",
            headers={"Origin": "http://localhost:5173", "Content-Type": "application/json"},
            body=json.dumps({"targetObject": "chìa khóa"}).encode("utf-8"),
        )
        assert status == 200
        assert headers.get("cache-control") == "no-store"
        data = json.loads(raw)
        assert data["token"] == FAKE_EPHEMERAL_TOKEN
        assert data["model"] == DEFAULT_GEMINI_LIVE_MODEL
        assert data["apiVersion"] == DEFAULT_GEMINI_LIVE_API_VERSION
        assert FAKE_AI_STUDIO_KEY not in raw

        # Disallowed origin -> 403
        status, _, raw = _http_request(
            f"{base_url}/api/gemini-live/token",
            method="POST",
            headers={"Origin": "https://attacker.invalid", "Content-Type": "application/json"},
            body=b"{}",
        )
        assert status == 403
        assert json.loads(raw)["error"] == "ORIGIN_NOT_ALLOWED"
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=3)
