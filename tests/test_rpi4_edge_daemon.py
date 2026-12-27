"""Unit and integration tests for Raspberry Pi 4 Model B (4GB) + OV5647 Edge Daemon."""

from __future__ import annotations

import asyncio
import array
import io
import pytest
from aiohttp.test_utils import TestClient, TestServer
from PIL import Image

from scripts.rpi4_edge.audio_alsa import AlsaAudioService, scale_pcm16
from scripts.rpi4_edge.camera_service import CameraService, generate_synthetic_jpeg
from scripts.rpi4_edge.config import CameraPovConfig, Rpi4EdgeConfig
from scripts.rpi4_edge.database import Rpi4EdgeDatabase
from scripts.rpi4_edge.display_st7735 import St7735Display, rgb888_to_rgb565_bytes
from scripts.rpi4_edge.server import build_http_app, build_ws_app


def _run(coro):
    return asyncio.run(coro)


def test_default_config_matches_ground_truth_rpi4_ov5647():
    cfg = Rpi4EdgeConfig()
    assert cfg.board_model == "Raspberry Pi 4 Model B (4GB RAM)"
    assert "4 B+" not in cfg.board_model
    assert cfg.static_ap_ip == "192.168.4.1"
    assert cfg.mdns_hostname == "signcam.local"
    assert cfg.http_port == 80
    assert cfg.ws_port == 81
    assert cfg.camera.sensor_name == "ov5647"
    assert (cfg.camera.width, cfg.camera.height) == (640, 480)
    assert cfg.camera.target_fps == pytest.approx(58.9)
    assert cfg.camera.sensor_mode_aspect == "4:3"
    # Verify SPI0 & I2S BCM pins do not collide
    spi_pins = {
        cfg.display.sclk_bcm,
        cfg.display.mosi_bcm,
        cfg.display.ce0_bcm,
        cfg.display.dc_bcm,
        cfg.display.rst_bcm,
    }
    i2s_pins = {
        cfg.audio.bclk_bcm,
        cfg.audio.lrclk_bcm,
        cfg.audio.mic_din_bcm,
        cfg.audio.spk_dout_bcm,
    }
    assert spi_pins.isdisjoint(i2s_pins)
    assert spi_pins == {11, 10, 8, 25, 27}
    assert i2s_pins == {18, 19, 20, 21}


def test_config_from_env_rejects_1080p_fov_crop(monkeypatch):
    monkeypatch.setenv("SIGNCAM_RPI4_CAM_W", "1920")
    monkeypatch.setenv("SIGNCAM_RPI4_CAM_H", "1080")
    with pytest.raises(ValueError, match="Full FoV"):
        Rpi4EdgeConfig.from_env()


def test_camera_service_synthetic_fallback_and_latest_frame():
    cam = CameraService(CameraPovConfig(), backend="synthetic")
    backend = cam.start()
    try:
        assert backend == "synthetic"
        jpeg = cam.get_latest_jpeg()
        assert jpeg.startswith(b"\xff\xd8")
        im = Image.open(io.BytesIO(jpeg))
        assert im.size == (640, 480)
        stats = cam.get_stats()
        assert stats["ready"] is True
        assert stats["sensor"] == "ov5647"
        assert stats["resolution"] == "640x480"
        assert stats["frames_captured"] >= 1
    finally:
        cam.stop()


def test_st7735_vietnamese_unicode_render_and_rgb565():
    disp = St7735Display(hardware_enabled=False)
    img = disp.render_text("Xin chào! Tôi cần hỗ trợ khẩn cấp.")
    assert img.size == (128, 128)
    assert disp.last_text == "Xin chào! Tôi cần hỗ trợ khẩn cấp."
    raw565 = rgb888_to_rgb565_bytes(img)
    assert len(raw565) == 128 * 128 * 2

    disp.set_botmode(True)
    assert disp.botmode is True
    ok, fid = disp.render_avatar_packet((42).to_bytes(2, "little") + b"\x00" * 32)
    assert ok is True
    assert fid == 42
    assert disp.last_bot_frame_id == 42


def test_alsa_audio_volume_scaling_and_safety_cap():
    audio = AlsaAudioService(hardware_enabled=False)
    assert audio.volume == pytest.approx(0.30)

    pcm = array.array("h", [10000, -10000, 20000, -20000]).tobytes()
    scaled = scale_pcm16(pcm, 0.30)
    out_samples = array.array("h")
    out_samples.frombytes(scaled)
    assert list(out_samples) == [3000, -3000, 6000, -6000]

    assert audio.set_volume("MAX") == pytest.approx(1.0)
    assert audio.set_volume("0.45") == pytest.approx(0.45)
    assert audio.set_volume(5.0) == pytest.approx(1.0)
    assert audio.set_volume(-1.0) == pytest.approx(0.0)

    written = audio.play_pcm16(pcm)
    assert written == len(pcm)
    assert audio.played_chunks == 1

    rec = audio.record_pcm16(0.2)
    assert len(rec) == int(16000 * 0.2) * 2


def test_http_endpoints_status_display_stream_play_pcm():
    cfg = Rpi4EdgeConfig()
    cam = CameraService(
        cfg.camera,
        frame_provider=lambda: generate_synthetic_jpeg(640, 480, 70, 7),
    )
    cam.start()
    disp = St7735Display(cfg.display, hardware_enabled=False)
    audio = AlsaAudioService(cfg.audio, hardware_enabled=False)
    app = build_http_app(cfg, cam, disp, audio)

    async def _exercise():
        async with TestClient(TestServer(app)) as client:
            r_status = await client.get("/status")
            assert r_status.status == 200
            data = await r_status.json()
            assert data["ok"] is True
            assert data["board"] == "Raspberry Pi 4 Model B (4GB RAM)"
            assert data["camera"]["sensor"] == "ov5647"

            r_disp = await client.get("/display", params={"text": "Cảm ơn bạn rất nhiều"})
            assert r_disp.status == 200
            assert (await r_disp.json())["text"] == "Cảm ơn bạn rất nhiều"
            assert disp.last_text == "Cảm ơn bạn rất nhiều"

            r_stream = await client.get("/stream.mjpg", params={"frames": "2"})
            assert r_stream.status == 200
            body = await r_stream.read()
            assert body.count(b"--frame\r\n") == 2
            assert b"\xff\xd8" in body

            pcm = array.array("h", [1000, -1000, 500, -500]).tobytes()
            r_pcm = await client.post("/play_pcm", data=pcm)
            assert r_pcm.status == 200
            assert (await r_pcm.json())["bytes"] == len(pcm)

            r_bad = await client.post("/play_pcm", data=b"\x01\x02\x03")
            assert r_bad.status == 400

    try:
        _run(_exercise())
    finally:
        cam.stop()


def test_websocket_protocol_pull_f_ping_disp_vol_botmode():
    cfg = Rpi4EdgeConfig()
    cam = CameraService(
        cfg.camera,
        frame_provider=lambda: generate_synthetic_jpeg(640, 480, 70, 9),
    )
    cam.start()
    disp = St7735Display(cfg.display, hardware_enabled=False)
    audio = AlsaAudioService(cfg.audio, hardware_enabled=False)
    app = build_ws_app(cfg, cam, disp, audio)

    async def _exercise():
        async with TestClient(TestServer(app)) as client:
            async with client.ws_connect("/") as ws:
                await ws.send_str("PING")
                pong = await ws.receive_str()
                assert "PONG:cam=1" in pong
                assert "board=rpi4b_4gb" in pong
                assert "sensor=ov5647" in pong

                await ws.send_str("f")
                frame = await ws.receive_bytes()
                assert frame.startswith(b"\xff\xd8")

                await ws.send_str("DISP:Xin chào thế giới")
                ack_disp = await ws.receive_str()
                assert ack_disp == "OK:DISP:Xin chào thế giới"
                assert disp.last_text == "Xin chào thế giới"

                await ws.send_str("VOL:0.55")
                assert await ws.receive_str() == "OK:VOL:0.55"
                await ws.send_str("GET_VOL")
                assert await ws.receive_str() == "VOL:0.55"

                await ws.send_str("botmode:on")
                assert await ws.receive_str() == "OK:botmode:on"
                assert disp.botmode is True

                await ws.send_bytes((15).to_bytes(2, "little") + b"\xaa" * 16)
                assert await ws.receive_str() == "bot:ack:15"

    try:
        _run(_exercise())
    finally:
        cam.stop()


def test_sqlite_edge_database_schema_crud_and_bidirectional_sync(tmp_path):
    db_file = tmp_path / "rpi4_edge_test.sqlite3"
    db = Rpi4EdgeDatabase(db_file)
    try:
        health = db.get_health()
        assert health["ok"] is True
        assert health["counts"]["device_profiles"] == 1

        profile = db.get_device_profile()
        assert profile["board_model"] == "Raspberry Pi 4 Model B (4GB RAM)"
        assert profile["camera_sensor"] == "ov5647"
        assert (profile["cam_width"], profile["cam_height"]) == (640, 480)
        assert profile["speaker_volume"] == pytest.approx(0.30)

        # Reject 1920x1080 crop FoV mode on OV5647
        with pytest.raises(ValueError, match="4:3"):
            db.update_device_profile({"cam_width": 1920, "cam_height": 1080})

        updated = db.update_device_profile({"cam_width": 1296, "cam_height": 972, "cam_fps": 46.0, "speaker_volume": 0.45})
        assert (updated["cam_width"], updated["cam_height"]) == (1296, 972)
        assert updated["speaker_volume"] == pytest.approx(0.45)

        # Seed web lecture lessons
        count_lessons = db.upsert_lessons([
            {
                "id": "lesson_chao",
                "sign_key": "chao_ban",
                "title_vi": "Xin chào",
                "category": "Chào hỏi & Xã giao",
                "youtube_id": "YSPRe4TeTxw",
                "video_url": "https://www.youtube.com/watch?v=YSPRe4TeTxw",
                "start_sec": 0,
                "end_sec": 12,
                "has_template": True,
            },
            {
                "id": "lesson_cam_on",
                "sign_key": "cam_on",
                "title_vi": "Cảm ơn",
                "category": "Chào hỏi & Xã giao",
                "youtube_id": "eTnH5yPzdc4",
                "video_url": "https://www.youtube.com/watch?v=eTnH5yPzdc4",
                "has_template": True,
            },
        ])
        assert count_lessons == 2
        assert len(db.list_lessons()) == 2

        # Sign samples CRUD & 2-way sync (35x162 feature sequences)
        seq_a = [[round(0.01 * ((t + d) % 7), 4) for d in range(162)] for t in range(35)]
        seq_b = [[round(0.02 * ((t + d) % 5), 4) for d in range(162)] for t in range(35)]

        db.upsert_sign_sample({
            "id": "srv_pov_chao_1",
            "label": "chao_ban",
            "title": "Xin chào",
            "spoken_vi": "Xin chào bạn",
            "mode": "pov",
            "cluster": "OPEN_PALM",
            "source": "rpi4_ov5647",
            "updated_at_ms": 1000,
            "sequence": seq_a,
        })

        sync_res = db.sync_sign_samples(
            client_samples=[
                {
                    "id": "cli_pov_cam_on_1",
                    "label": "cam_on",
                    "title": "Cảm ơn",
                    "spokenVi": "Cảm ơn",
                    "cameraView": "pov",
                    "cluster": "FLAT_PALM",
                    "source": "web_tutor",
                    "updated_at_ms": 2000,
                    "sequence": seq_b,
                },
                # Older timestamp than server copy -> should NOT overwrite server copy
                {
                    "id": "srv_pov_chao_1",
                    "label": "chao_ban",
                    "title": "Bản cũ",
                    "cameraView": "pov",
                    "updated_at_ms": 500,
                    "sequence": seq_b,
                },
            ],
            mode="pov",
            since_ms=0,
        )
        assert sync_res["accepted"] == 1
        assert sync_res["skipped_older"] == 1
        assert len(sync_res["server_samples"]) == 2
        by_id = {s["id"]: s for s in sync_res["server_samples"]}
        assert by_id["srv_pov_chao_1"]["title"] == "Xin chào"
        assert by_id["cli_pov_cam_on_1"]["label"] == "cam_on"

        assert db.delete_sign_sample("cli_pov_cam_on_1") is True
        assert len(db.list_sign_samples(mode="pov")) == 1

        # Telemetry & privacy-safe translation sessions
        db.record_telemetry({"fps": 58.9, "backend": "picamera2", "cpu_temp_c": 51.2, "botmode": False})
        assert len(db.list_telemetry(limit=5)) == 1

        db.record_session({"mode": "pov", "gloss_tokens": ["toi", "can_nuoc"], "sentence_vi": "Tôi muốn uống nước", "confidence": 0.93})
        assert len(db.list_sessions()) == 1
        cleared = db.clear_sessions()
        assert cleared == 1
        assert len(db.list_sessions()) == 0
    finally:
        db.close()


def test_http_and_ws_full_database_api_and_discovery(tmp_path):
    cfg = Rpi4EdgeConfig(db_path=str(tmp_path / "api_test.sqlite3"))
    cam = CameraService(
        cfg.camera,
        frame_provider=lambda: generate_synthetic_jpeg(640, 480, 70, 11),
    )
    cam.start()
    disp = St7735Display(cfg.display, hardware_enabled=False)
    audio = AlsaAudioService(cfg.audio, hardware_enabled=False)
    db = Rpi4EdgeDatabase(cfg.db_path)
    http_app = build_http_app(cfg, cam, disp, audio, db=db)
    ws_app = build_ws_app(cfg, cam, disp, audio, db=db)

    seq = [[0.05] * 162 for _ in range(35)]

    async def _exercise():
        async with TestClient(TestServer(http_app)) as client:
            # 1. Auto-discovery endpoint for Frontend scanNetwork()
            r_id = await client.get("/signcam_id")
            assert r_id.status == 200
            id_json = await r_id.json()
            assert id_json["device"] == "SignCam"
            assert id_json["sensor"] == "ov5647"
            assert id_json["ws_port"] == 81

            # 2. DB health & device config
            r_health = await client.get("/api/db/health")
            assert r_health.status == 200
            assert (await r_health.json())["ok"] is True

            r_bad_cfg = await client.put("/api/device/config", json={"cam_width": 1920, "cam_height": 1080})
            assert r_bad_cfg.status == 400

            r_put_cfg = await client.put("/api/device/config", json={"speaker_volume": 0.5, "jpeg_quality": 80})
            assert r_put_cfg.status == 200
            assert audio.volume == pytest.approx(0.5)

            # 3. Sync signs REST endpoint
            r_sync = await client.post(
                "/api/signs/sync",
                json={
                    "mode": "pov",
                    "since_ms": 0,
                    "samples": [
                        {
                            "id": "web_sync_sample_1",
                            "label": "giup_do",
                            "title": "Cần giúp đỡ",
                            "cameraView": "pov",
                            "updated_at_ms": 5000,
                            "sequence": seq,
                        }
                    ],
                },
            )
            assert r_sync.status == 200
            sync_data = await r_sync.json()
            assert sync_data["ok"] is True
            assert sync_data["accepted"] == 1
            assert len(sync_data["server_samples"]) == 1

            # 4. Lessons & Sessions endpoints
            r_les = await client.post(
                "/api/lessons",
                json={"lessons": [{"id": "lesson_nuoc", "sign_key": "can_nuoc", "title_vi": "Muốn uống nước", "youtube_id": "G_U4svXvlVg"}]},
            )
            assert r_les.status == 200
            assert (await (await client.get("/api/lessons")).json())["count"] == 1

            r_sess = await client.post("/api/sessions", json={"mode": "pov", "sentence_vi": "Cần giúp đỡ", "confidence": 0.91})
            assert r_sess.status == 200
            r_del_sess = await client.delete("/api/sessions")
            assert r_del_sess.status == 200
            assert (await r_del_sess.json())["cleared"] == 1

        async with TestClient(TestServer(ws_app)) as ws_client:
            async with ws_client.ws_connect("/ws") as ws:
                await ws.send_json({"cmd": "ping"})
                pong_msg = await ws.receive_json()
                assert pong_msg["type"] == "pong"
                assert pong_msg["board"] == "Raspberry Pi 4 Model B (4GB RAM)"
                assert pong_msg["sensor"] == "ov5647"

                await ws.send_json({"cmd": "status"})
                st_msg = await ws.receive_json()
                assert st_msg["type"] == "status"
                assert st_msg["database"]["ok"] is True

    try:
        _run(_exercise())
    finally:
        cam.stop()
        db.close()


def test_sqlite_auto_seeds_web_curriculum_24_lectures(tmp_path):
    db = Rpi4EdgeDatabase(tmp_path / "seed_test.sqlite3")
    try:
        seeded = db.seed_curriculum_if_empty("data/processed/web_curriculum_db_seed.json")
        assert seeded == 24
        # Calling again is idempotent (0 re-inserted when non-empty)
        assert db.seed_curriculum_if_empty("data/processed/web_curriculum_db_seed.json") == 0
        lessons = db.list_lessons()
        assert len(lessons) == 24
        assert all(item["has_template"] is True for item in lessons)
    finally:
        db.close()
