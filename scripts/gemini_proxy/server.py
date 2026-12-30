"""
Standalone loopback HTTP server for Gemini Live Ephemeral Token Proxy (/api/gemini-live/token).
Bound strictly to 127.0.0.1:5000 (no ESP32 dependency).
"""

from __future__ import annotations

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from typing import Optional

from .gemini_token_proxy import (
    MAX_REQUEST_BODY_BYTES,
    TOKEN_ROUTE_PATH,
    default_token_proxy,
    is_loopback_ip,
)


class GeminiProxyHandler(BaseHTTPRequestHandler):
    """Minimal loopback HTTP handler serving /api/gemini-live/token."""

    token_proxy = default_token_proxy

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        return

    def _send_proxy_response(self, resp) -> None:
        self.send_response(resp.status)
        for k, v in resp.headers.items():
            self.send_header(k, v)
        self.end_headers()
        if resp.body is not None:
            self.wfile.write(json.dumps(resp.body, ensure_ascii=False).encode("utf-8"))

    def do_OPTIONS(self) -> None:  # noqa: N802
        if self.path != TOKEN_ROUTE_PATH:
            self.send_error(404)
            return
        resp = self.token_proxy.handle_options(
            origin=self.headers.get("Origin"),
            client_ip=self.client_address[0],
        )
        self._send_proxy_response(resp)

    def do_POST(self) -> None:  # noqa: N802
        if self.path != TOKEN_ROUTE_PATH:
            self.send_error(404)
            return
        if not is_loopback_ip(self.client_address[0]):
            self.send_error(403)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self.send_error(400)
            return
        if length < 0 or length > MAX_REQUEST_BODY_BYTES:
            self.send_error(413)
            return
        raw_body = self.rfile.read(length) if length > 0 else b"{}"
        resp = self.token_proxy.handle_post(
            raw_body=raw_body,
            origin=self.headers.get("Origin"),
            client_ip=self.client_address[0],
        )
        self._send_proxy_response(resp)


def run_server(host: str = "127.0.0.1", port: int = 5000) -> Optional[ThreadingHTTPServer]:
    if not is_loopback_ip(host):
        raise ValueError(f"Gemini token proxy must bind to loopback only, got: {host}")
    server = ThreadingHTTPServer((host, port), GeminiProxyHandler)
    print(f"[gemini_proxy] Listening on http://{host}:{port}{TOKEN_ROUTE_PATH}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.shutdown()
    return server


if __name__ == "__main__":
    run_server()
