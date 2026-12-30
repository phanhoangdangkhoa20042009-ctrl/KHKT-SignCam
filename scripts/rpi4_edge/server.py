"""HTTP (:80) and WebSocket (:81) Edge Server for Raspberry Pi 4 Model B + OV5647.

100% protocol-compatible with SignCam WebApp CameraManager, ESP32Controller,
TftAvatarStreamer, and Android Capacitor APK:
- HTTP endpoints: /status, /stream, /stream.mjpg, /display?text=..., /play_pcm
- WebSocket commands: 'f' (Zero-Lag PULL JPEG), PING, DISP:<text>, VOL:<v>,
  GET_VOL, botmode:on|off, and binary avatar packets -> bot:ack:<frameId>
"""

from __future__ import annotations

import asyncio
import json
import os
import socket
import time
from typing import Optional

from aiohttp import WSMsgType, web

from .audio_alsa import AlsaAudioService
from .camera_service import CameraService
from .config import DEFAULT_CONFIG, Rpi4EdgeConfig
from .database import Rpi4EdgeDatabase
from .display_st7735 import St7735Display
from .selftest import run_hardware_selftest


def _sd_notify(message: str) -> bool:
    """Send a systemd sd_notify datagram if NOTIFY_SOCKET is configured (Linux only)."""
    addr = os.environ.get("NOTIFY_SOCKET")
    if not addr or not hasattr(socket, "AF_UNIX"):
        return False
    if addr.startswith("@"):
        addr = "\0" + addr[1:]
    try:  # pragma: no cover (Linux systemd only)
        with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as sock:
            sock.sendto(message.encode("utf-8"), addr)
        return True
    except OSError:
        return False


def _cors_headers() -> dict:
    return {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
    }


def _status_payload(
    config: Rpi4EdgeConfig,
    camera: CameraService,
    display: St7735Display,
    audio: AlsaAudioService,
    db: Optional[Rpi4EdgeDatabase] = None,
) -> dict:
    payload = {
        "ok": True,
        "board": config.board_model,
        "soc": config.soc_model,
        "version": config.version,
        "hostname": config.mdns_hostname,
        "ip": config.static_ap_ip,
        "ws_port": config.ws_port,
        "camera": camera.get_stats(),
        "display": {
            "model": "ST7735 1.44 128x128 SPI0",
            "hardware_ready": display.hardware_ready,
            "botmode": display.botmode,
            "last_text": display.last_text,
        },
        "audio": {
            "interface": "I2S Full-Duplex (INMP441 + MAX98357A)",
            "volume": audio.volume,
            "played_chunks": audio.played_chunks,
        },
    }
    if db is not None:
        payload["database"] = db.get_health()
    return payload


def build_http_app(
    config: Rpi4EdgeConfig,
    camera: CameraService,
    display: St7735Display,
    audio: AlsaAudioService,
    db: Optional[Rpi4EdgeDatabase] = None,
    started_at_monotonic: Optional[float] = None,
) -> web.Application:
    """Create the aiohttp HTTP application serving camera, display, audio, and SQLite DB APIs."""
    edge_db = db or Rpi4EdgeDatabase(":memory:", default_config=config)
    boot_monotonic = started_at_monotonic if started_at_monotonic is not None else time.monotonic()
    app = web.Application(client_max_size=config.max_pcm_bytes + 512 * 1024)

    async def handle_options(_request: web.Request) -> web.Response:
        return web.Response(status=204, headers=_cors_headers())

    async def handle_signcam_id(_request: web.Request) -> web.Response:
        return web.json_response(
            {
                "device": "SignCam",
                "name": "SignCam RPi4B OV5647",
                "board": config.board_model,
                "sensor": config.camera.sensor_name,
                "version": config.version,
                "hostname": config.mdns_hostname,
                "http_port": config.http_port,
                "ws_port": config.ws_port,
            },
            headers=_cors_headers(),
        )

    async def handle_status(_request: web.Request) -> web.Response:
        return web.json_response(
            _status_payload(config, camera, display, audio, db=edge_db),
            headers=_cors_headers(),
        )

    async def handle_snapshot(_request: web.Request) -> web.Response:
        jpeg = camera.get_latest_jpeg()
        return web.Response(body=jpeg, content_type="image/jpeg", headers=_cors_headers())

    async def handle_mjpeg(request: web.Request) -> web.StreamResponse:
        resp = web.StreamResponse(
            status=200,
            headers={
                **_cors_headers(),
                "Content-Type": "multipart/x-mixed-replace; boundary=frame",
                "Cache-Control": "no-store",
            },
        )
        await resp.prepare(request)
        try:
            max_frames = max(0, int(request.query.get("frames", "0")))
        except ValueError:
            max_frames = 0
        sent = 0
        interval = max(1.0 / max(config.camera.target_fps, 1.0), 0.016)
        try:
            while True:
                jpeg = camera.get_latest_jpeg()
                part = (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n"
                    + f"Content-Length: {len(jpeg)}\r\n\r\n".encode("ascii")
                    + jpeg
                    + b"\r\n"
                )
                await resp.write(part)
                sent += 1
                if max_frames > 0 and sent >= max_frames:
                    break
                await asyncio.sleep(interval)
        except (ConnectionResetError, asyncio.CancelledError):
            pass
        return resp

    async def handle_display(request: web.Request) -> web.Response:
        text = request.query.get("text", "")
        if not text and request.can_read_body:
            try:
                body = await request.json()
                text = str(body.get("text", ""))
            except (json.JSONDecodeError, ValueError, TypeError):
                text = (await request.text()).strip()
        clean = display.sanitize_text(text, max_len=config.max_text_len)
        display.render_text(clean)
        return web.json_response({"ok": True, "text": clean}, headers=_cors_headers())

    async def handle_play_pcm(request: web.Request) -> web.Response:
        pcm = await request.read()
        if not pcm or len(pcm) > config.max_pcm_bytes or len(pcm) % 2 != 0:
            return web.json_response(
                {"ok": False, "error": "Invalid PCM16 payload"},
                status=400,
                headers=_cors_headers(),
            )
        written = audio.play_pcm16(pcm)
        return web.json_response(
            {"ok": True, "bytes": written, "volume": audio.volume},
            headers=_cors_headers(),
        )

    async def handle_db_health(_request: web.Request) -> web.Response:
        return web.json_response(edge_db.get_health(), headers=_cors_headers())

    async def handle_hardware_health(request: web.Request) -> web.Response:
        play_beep = request.query.get("beep", "0") in ("1", "true", "yes")
        render_tft = request.query.get("render", "0") in ("1", "true", "yes")
        report = run_hardware_selftest(
            config,
            camera=camera,
            display=display,
            audio=audio,
            db=edge_db,
            play_beep=play_beep,
            render_tft=render_tft,
            started_at_monotonic=boot_monotonic,
        )
        return web.json_response(report, headers=_cors_headers())

    async def handle_get_device_config(_request: web.Request) -> web.Response:
        return web.json_response(
            {"ok": True, "profile": edge_db.get_device_profile()},
            headers=_cors_headers(),
        )

    async def handle_put_device_config(request: web.Request) -> web.Response:
        try:
            body = await request.json()
            updated = edge_db.update_device_profile(body)
            if "speaker_volume" in body:
                audio.set_volume(updated["speaker_volume"])
            return web.json_response({"ok": True, "profile": updated}, headers=_cors_headers())
        except (ValueError, TypeError, json.JSONDecodeError) as exc:
            return web.json_response(
                {"ok": False, "error": str(exc)}, status=400, headers=_cors_headers()
            )

    async def handle_get_telemetry(request: web.Request) -> web.Response:
        limit = int(request.query.get("limit", "50"))
        return web.json_response(
            {"ok": True, "items": edge_db.list_telemetry(limit=limit)},
            headers=_cors_headers(),
        )

    async def handle_post_telemetry(request: web.Request) -> web.Response:
        try:
            body = await request.json()
            row_id = edge_db.record_telemetry(body if isinstance(body, dict) else {})
            return web.json_response({"ok": True, "id": row_id}, headers=_cors_headers())
        except (ValueError, TypeError, json.JSONDecodeError) as exc:
            return web.json_response(
                {"ok": False, "error": str(exc)}, status=400, headers=_cors_headers()
            )

    async def handle_get_lessons(request: web.Request) -> web.Response:
        cat = request.query.get("category")
        items = edge_db.list_lessons(category=cat)
        return web.json_response(
            {"ok": True, "count": len(items), "lessons": items},
            headers=_cors_headers(),
        )

    async def handle_post_lessons(request: web.Request) -> web.Response:
        try:
            body = await request.json()
            lessons = body.get("lessons", body) if isinstance(body, dict) else body
            if not isinstance(lessons, list):
                lessons = [lessons]
            count = edge_db.upsert_lessons(lessons)
            return web.json_response({"ok": True, "upserted": count}, headers=_cors_headers())
        except (ValueError, TypeError, json.JSONDecodeError) as exc:
            return web.json_response(
                {"ok": False, "error": str(exc)}, status=400, headers=_cors_headers()
            )

    async def handle_get_signs(request: web.Request) -> web.Response:
        mode = request.query.get("mode")
        since_ms = int(request.query.get("since_ms", "0"))
        items = edge_db.list_sign_samples(mode=mode, since_ms=since_ms)
        return web.json_response(
            {"ok": True, "count": len(items), "samples": items},
            headers=_cors_headers(),
        )

    async def handle_post_sign(request: web.Request) -> web.Response:
        try:
            body = await request.json()
            accepted = edge_db.upsert_sign_sample(body)
            return web.json_response({"ok": True, "accepted": accepted}, headers=_cors_headers())
        except (ValueError, TypeError, json.JSONDecodeError) as exc:
            return web.json_response(
                {"ok": False, "error": str(exc)}, status=400, headers=_cors_headers()
            )

    async def handle_delete_sign(request: web.Request) -> web.Response:
        sid = request.match_info.get("sample_id", "")
        deleted = edge_db.delete_sign_sample(sid)
        return web.json_response({"ok": True, "deleted": deleted}, headers=_cors_headers())

    async def handle_sync_signs(request: web.Request) -> web.Response:
        try:
            body = await request.json()
            samples = body.get("samples", []) if isinstance(body, dict) else []
            mode = body.get("mode") if isinstance(body, dict) else None
            since_ms = int(body.get("since_ms", 0)) if isinstance(body, dict) else 0
            res = edge_db.sync_sign_samples(samples, mode=mode, since_ms=since_ms)
            return web.json_response(res, headers=_cors_headers())
        except (ValueError, TypeError, json.JSONDecodeError) as exc:
            return web.json_response(
                {"ok": False, "error": str(exc)}, status=400, headers=_cors_headers()
            )

    async def handle_get_sessions(request: web.Request) -> web.Response:
        limit = int(request.query.get("limit", "50"))
        items = edge_db.list_sessions(limit=limit)
        return web.json_response(
            {"ok": True, "count": len(items), "sessions": items},
            headers=_cors_headers(),
        )

    async def handle_post_session(request: web.Request) -> web.Response:
        try:
            body = await request.json()
            sid = edge_db.record_session(body if isinstance(body, dict) else {})
            return web.json_response({"ok": True, "id": sid}, headers=_cors_headers())
        except (ValueError, TypeError, json.JSONDecodeError) as exc:
            return web.json_response(
                {"ok": False, "error": str(exc)}, status=400, headers=_cors_headers()
            )

    async def handle_clear_sessions(_request: web.Request) -> web.Response:
        cleared = edge_db.clear_sessions()
        return web.json_response({"ok": True, "cleared": cleared}, headers=_cors_headers())

    app.router.add_route("OPTIONS", "/{tail:.*}", handle_options)
    app.router.add_get("/", handle_status)
    app.router.add_get("/status", handle_status)
    app.router.add_get("/signcam_id", handle_signcam_id)
    app.router.add_get("/snap", handle_snapshot)
    app.router.add_get("/snapshot", handle_snapshot)
    app.router.add_get("/stream", handle_mjpeg)
    app.router.add_get("/stream.mjpg", handle_mjpeg)
    app.router.add_get("/display", handle_display)
    app.router.add_post("/display", handle_display)
    app.router.add_post("/play_pcm", handle_play_pcm)
    app.router.add_get("/api/db/health", handle_db_health)
    app.router.add_get("/api/health/hardware", handle_hardware_health)
    app.router.add_get("/api/device/config", handle_get_device_config)
    app.router.add_put("/api/device/config", handle_put_device_config)
    app.router.add_get("/api/telemetry", handle_get_telemetry)
    app.router.add_post("/api/telemetry", handle_post_telemetry)
    app.router.add_get("/api/lessons", handle_get_lessons)
    app.router.add_post("/api/lessons", handle_post_lessons)
    app.router.add_get("/api/signs", handle_get_signs)
    app.router.add_post("/api/signs", handle_post_sign)
    app.router.add_delete("/api/signs/{sample_id}", handle_delete_sign)
    app.router.add_post("/api/signs/sync", handle_sync_signs)
    app.router.add_get("/api/sessions", handle_get_sessions)
    app.router.add_post("/api/sessions", handle_post_session)
    app.router.add_delete("/api/sessions", handle_clear_sessions)
    return app


def build_ws_app(
    config: Rpi4EdgeConfig,
    camera: CameraService,
    display: St7735Display,
    audio: AlsaAudioService,
    db: Optional[Rpi4EdgeDatabase] = None,
) -> web.Application:
    """Create WebSocket server on port 81 matching SignCam PULL 'f' & JSON control protocol."""
    edge_db = db or Rpi4EdgeDatabase(":memory:", default_config=config)
    app = web.Application()

    res_presets = {
        "QVGA": (320, 240, 58.9),
        "VGA": (640, 480, 58.9),
        "SXGA_43": (1296, 972, 46.0),
    }

    async def handle_ws(request: web.Request) -> web.WebSocketResponse:
        ws = web.WebSocketResponse(max_msg_size=config.max_pcm_bytes)
        await ws.prepare(request)
        async for msg in ws:
            if msg.type == WSMsgType.TEXT:
                raw = msg.data.strip()
                if raw == "f":
                    await ws.send_bytes(camera.get_latest_jpeg())
                elif raw == "PING":
                    await ws.send_str(
                        f"PONG:cam={1 if camera.is_ready else 0},"
                        f"board=rpi4b_4gb,sensor={config.camera.sensor_name}"
                    )
                elif raw.startswith("DISP:"):
                    clean = display.sanitize_text(raw[5:], max_len=config.max_text_len)
                    display.render_text(clean)
                    await ws.send_str(f"OK:DISP:{clean}")
                elif raw.startswith("VOL:"):
                    try:
                        vol = audio.set_volume(raw[4:])
                        edge_db.update_device_profile({"speaker_volume": vol})
                        await ws.send_str(f"OK:VOL:{vol:.2f}")
                    except ValueError:
                        await ws.send_str("ERR:VOL")
                elif raw == "GET_VOL":
                    await ws.send_str(f"VOL:{audio.volume:.2f}")
                elif raw in ("botmode:on", "botmode:off"):
                    display.set_botmode(raw.endswith(":on"))
                    await ws.send_str(f"OK:{raw}")
                elif raw.startswith("{"):
                    try:
                        cmd = json.loads(raw)
                        action = cmd.get("type") or cmd.get("cmd")
                        if action == "display":
                            clean = display.sanitize_text(cmd.get("text", ""), config.max_text_len)
                            display.render_text(clean)
                            await ws.send_json({"ok": True, "type": "display", "text": clean})
                        elif action == "ping":
                            await ws.send_json(
                                {
                                    "ok": True,
                                    "type": "pong",
                                    "board": config.board_model,
                                    "sensor": config.camera.sensor_name,
                                    "cam_ready": camera.is_ready,
                                }
                            )
                        elif action == "status":
                            st = _status_payload(config, camera, display, audio, db=edge_db)
                            st["type"] = "status"
                            await ws.send_json(st)
                        elif action == "cam_res":
                            preset = res_presets.get(str(cmd.get("value", "VGA")).upper())
                            if preset:
                                w, h, fps = preset
                                prof = edge_db.update_device_profile(
                                    {"cam_width": w, "cam_height": h, "cam_fps": fps}
                                )
                                await ws.send_json({"ok": True, "type": "cam_res", "profile": prof})
                            else:
                                await ws.send_json({"ok": False, "type": "error", "error": "Unsupported 4:3 preset"})
                        elif action == "cam_quality":
                            q = max(30, min(95, int(cmd.get("value", 75))))
                            prof = edge_db.update_device_profile({"jpeg_quality": q})
                            await ws.send_json({"ok": True, "type": "cam_quality", "profile": prof})
                        elif action == "sync_sign" and isinstance(cmd.get("sample"), dict):
                            ok_up = edge_db.upsert_sign_sample(cmd["sample"])
                            await ws.send_json({"ok": True, "type": "sync_sign", "accepted": ok_up})
                    except (json.JSONDecodeError, ValueError, TypeError):
                        await ws.send_str("ERR:JSON")
            elif msg.type == WSMsgType.BINARY:
                ok, frame_id = display.render_avatar_packet(msg.data)
                if ok:
                    await ws.send_str(f"bot:ack:{frame_id}")
        return ws

    app.router.add_get("/", handle_ws)
    app.router.add_get("/ws", handle_ws)
    return app


class Rpi4EdgeServer:
    """Lifecycle wrapper running HTTP (:80), WebSocket (:81), and SQLite DB concurrently."""

    def __init__(
        self,
        config: Rpi4EdgeConfig = DEFAULT_CONFIG,
        camera: Optional[CameraService] = None,
        display: Optional[St7735Display] = None,
        audio: Optional[AlsaAudioService] = None,
        db: Optional[Rpi4EdgeDatabase] = None,
    ) -> None:
        self.config = config
        self.camera = camera or CameraService(config.camera)
        self.display = display or St7735Display(config.display)
        self.audio = audio or AlsaAudioService(config.audio)
        self.db = db or Rpi4EdgeDatabase(config.db_path, default_config=config)
        self._runners: list[web.AppRunner] = []
        self._started_at_monotonic: float = time.monotonic()
        self._watchdog_task: Optional[asyncio.Task] = None
        self.last_post_report: Optional[dict] = None

    async def _watchdog_loop(self) -> None:  # pragma: no cover
        while True:
            _sd_notify("WATCHDOG=1")
            await asyncio.sleep(10.0)

    async def start(self) -> None:
        self._started_at_monotonic = time.monotonic()
        self.db.seed_curriculum_if_empty()
        self.camera.start()
        try:
            self.last_post_report = run_hardware_selftest(
                self.config,
                camera=self.camera,
                display=self.display,
                audio=self.audio,
                db=self.db,
                play_beep=False,
                render_tft=True,
                started_at_monotonic=self._started_at_monotonic,
            )
        except Exception:
            self.display.render_text("SIGNCAM PI4 SẴN SÀNG")
        http_app = build_http_app(
            self.config,
            self.camera,
            self.display,
            self.audio,
            db=self.db,
            started_at_monotonic=self._started_at_monotonic,
        )
        ws_app = build_ws_app(self.config, self.camera, self.display, self.audio, db=self.db)

        for app, port in ((http_app, self.config.http_port), (ws_app, self.config.ws_port)):
            runner = web.AppRunner(app)
            await runner.setup()
            site = web.TCPSite(runner, self.config.host, port)
            await site.start()
            self._runners.append(runner)

        _sd_notify("READY=1")
        if os.environ.get("NOTIFY_SOCKET"):  # pragma: no cover
            self._watchdog_task = asyncio.create_task(self._watchdog_loop())

    async def stop(self) -> None:
        if self._watchdog_task is not None:  # pragma: no cover
            self._watchdog_task.cancel()
            try:
                await self._watchdog_task
            except asyncio.CancelledError:
                pass
            self._watchdog_task = None
        for runner in self._runners:
            await runner.cleanup()
        self._runners.clear()
        self.camera.stop()
        self.display.close()
        self.db.close()


async def _run_forever() -> None:  # pragma: no cover
    cfg = Rpi4EdgeConfig.from_env()
    server = Rpi4EdgeServer(cfg)
    await server.start()
    print(
        f"[SignCam RPi4 Edge] Running HTTP :{cfg.http_port} & WS :{cfg.ws_port} "
        f"({cfg.board_model}, {cfg.camera.sensor_name} {cfg.camera.width}x{cfg.camera.height}@{cfg.camera.target_fps}fps)"
    )
    try:
        await asyncio.Event().wait()
    finally:
        await server.stop()


if __name__ == "__main__":  # pragma: no cover
    asyncio.run(_run_forever())
