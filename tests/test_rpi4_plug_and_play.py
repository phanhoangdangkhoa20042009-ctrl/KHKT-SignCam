"""Comprehensive Plug-and-Play tests for Raspberry Pi 4B + OV5647 SignCam Edge.

Covers:
1. Idempotent provisioning script (`install_and_provision.sh`) + LF line endings + bash syntax lint.
2. Hardened systemd unit (`signcam-edge.service`) with Restart=always, WatchdogSec=30, ExecStartPre POST.
3. Hard electrical & pinout lock (docs/HARDWARE_SIGNCAM.md) + zero 1080p crop.
4. Boot POST (`selftest.py`) across all 5 subsystems + graceful unplugged-peripheral fault tolerance.
5. HTTP `/api/health/hardware` contract & CLI entrypoint.
"""

from __future__ import annotations

import asyncio
import json
import re
import shutil
import subprocess
import time
from pathlib import Path

import pytest
from aiohttp.test_utils import TestClient, TestServer

from scripts.rpi4_edge.audio_alsa import (
    AlsaAudioService,
    compute_pcm16_rms,
    generate_soft_beep_pcm16,
)
from scripts.rpi4_edge.camera_service import CameraService, generate_synthetic_jpeg
from scripts.rpi4_edge.config import CameraPovConfig, Rpi4EdgeConfig
from scripts.rpi4_edge.database import Rpi4EdgeDatabase
from scripts.rpi4_edge.display_st7735 import St7735Display
from scripts.rpi4_edge.selftest import main as selftest_main
from scripts.rpi4_edge.selftest import run_hardware_selftest
from scripts.rpi4_edge.server import build_http_app

REPO_ROOT = Path(__file__).resolve().parents[1]
PROVISION_SCRIPT = REPO_ROOT / "scripts" / "rpi4_edge" / "install_and_provision.sh"
SYSTEMD_UNIT = REPO_ROOT / "scripts" / "rpi4_edge" / "signcam-edge.service"
SEED_PATH = REPO_ROOT / "data" / "processed" / "web_curriculum_db_seed.json"


def _run(coro):
    return asyncio.run(coro)


def test_provision_script_and_service_have_lf_line_endings():
    raw_sh = PROVISION_SCRIPT.read_bytes()
    raw_svc = SYSTEMD_UNIT.read_bytes()
    assert b"\r\n" not in raw_sh, "install_and_provision.sh MUST use LF line endings for Linux"
    assert b"\r\n" not in raw_svc, "signcam-edge.service MUST use LF line endings for systemd"
    assert raw_sh.startswith(b"#!/usr/bin/env bash\n")


def test_provision_script_bash_syntax_and_required_directives():
    text = PROVISION_SCRIPT.read_text(encoding="utf-8")

    # Required /boot/firmware/config.txt directives
    for directive in (
        "camera_auto_detect=0",
        "dtoverlay=ov5647",
        "dtparam=spi=on",
        "dtparam=i2s=on",
        "dtoverlay=googlevoicehat-soundcard",
    ):
        assert directive in text, f"Missing boot config directive: {directive}"

    # Required NetworkManager AP + fallback + mDNS + groups + venv + systemd
    assert "SignCam-AI" in text
    assert "192.168.4.1/24" in text
    assert "12345678" in text
    assert 'AP_BAND_FALLBACK="bg"' in text
    assert "signcam" in text
    assert "avahi-daemon" in text
    assert "video spi gpio audio i2c" in text
    assert "python3 -m venv --system-site-packages" in text
    assert "signcam-edge.service" in text
    assert "scripts.rpi4_edge.selftest" in text
    assert "NEVER 5V" in text

    # Bash syntax lint when bash is installed (Git Bash / WSL / Linux)
    bash_bin = shutil.which("bash")
    if bash_bin:
        proc = subprocess.run([bash_bin, "-n", str(PROVISION_SCRIPT)], capture_output=True, text=True)
        assert proc.returncode == 0, f"bash -n failed: {proc.stderr}"


def _apply_ensure_config_line_py(lines: list[str], target: str) -> list[str]:
    """Exact Python mirror of ensure_config_line() in install_and_provision.sh for Windows CI."""
    key = target.split("=", 1)[0]
    if key == "camera_auto_detect":
        pat = re.compile(r"^#?\s*camera_auto_detect=.*$")
        if any(pat.match(ln) for ln in lines):
            return [target if pat.match(ln) else ln for ln in lines]
    elif target.startswith("dtparam="):
        param_name = target[len("dtparam="):].split("=", 1)[0]
        pat = re.compile(rf"^#?\s*dtparam={re.escape(param_name)}=.*$")
        if any(pat.match(ln) for ln in lines):
            return [target if pat.match(ln) else ln for ln in lines]

    if target in lines:
        return lines
    commented = re.compile(rf"^#\s*{re.escape(target)}$")
    if any(commented.match(ln) for ln in lines):
        return [target if commented.match(ln) else ln for ln in lines]
    return [*lines, target]


def test_provision_script_ensure_config_line_idempotency(tmp_path):
    """Verify Bookworm defaults (camera_auto_detect=1, dtparam=spi=off) are replaced in-place idempotently."""
    text = PROVISION_SCRIPT.read_text(encoding="utf-8")
    # Structural shell lint & Bookworm conflict-replacement rules
    assert "set -euo pipefail" in text
    assert "ensure_config_line()" in text
    assert 'grep -qE "^#?[[:space:]]*camera_auto_detect="' in text
    assert 'grep -qE "^#?[[:space:]]*dtparam=${param_name}="' in text
    assert 'grep -qxF "${line}" "${file}"' in text

    # Regression test against realistic Bookworm /boot/firmware/config.txt
    bookworm_initial = [
        "# Raspberry Pi OS Bookworm default config.txt",
        "camera_auto_detect=1",
        "dtparam=spi=off",
        "#dtparam=i2s=on",
        "arm_64bit=1",
    ]
    directives = [
        "camera_auto_detect=0",
        "dtoverlay=ov5647",
        "dtparam=spi=on",
        "dtparam=i2s=on",
        "dtoverlay=googlevoicehat-soundcard",
    ]
    out_lines = list(bookworm_initial)
    for _run_idx in range(2):
        for d in directives:
            out_lines = _apply_ensure_config_line_py(out_lines, d)

    assert "camera_auto_detect=1" not in out_lines
    assert "dtparam=spi=off" not in out_lines
    for required in directives:
        assert out_lines.count(required) == 1, f"Expected '{required}' once, got {out_lines}"

    # Execute actual bash idempotency run if bash is installed on host
    bash_bin = shutil.which("bash")
    if bash_bin:
        fake_cfg = tmp_path / "config.txt"
        fake_cfg.write_text("\n".join(bookworm_initial) + "\n", encoding="utf-8")
        cfg_posix = fake_cfg.as_posix()
        script_posix = PROVISION_SCRIPT.as_posix()
        cmd = (
            f'sudo() {{ "$@"; }}; '
            f'source "{script_posix}"; '
            f'CONFIG_TXT="{cfg_posix}"; '
            f'configure_boot_overlays; '
            f'configure_boot_overlays'
        )
        proc = subprocess.run([bash_bin, "-c", cmd], capture_output=True, text=True)
        assert proc.returncode == 0, f"idempotency test failed: {proc.stderr}"
        lines = [ln.strip() for ln in fake_cfg.read_text(encoding="utf-8").splitlines() if ln.strip()]
        assert "camera_auto_detect=1" not in lines
        assert "dtparam=spi=off" not in lines
        for required in directives:
            assert lines.count(required) == 1, f"Expected '{required}' exactly once, got {lines}"


def test_systemd_unit_hardening_and_ov5647_43_lock():
    svc = SYSTEMD_UNIT.read_text(encoding="utf-8")
    assert "Restart=always" in svc
    assert "RestartSec=3" in svc
    assert "WatchdogSec=30" in svc
    assert "ExecStartPre=-" in svc
    assert "scripts.rpi4_edge.selftest" in svc
    assert ".venv/bin/python -m scripts.rpi4_edge.server" in svc
    assert "SIGNCAM_RPI4_CAM_W=640" in svc
    assert "SIGNCAM_RPI4_CAM_H=480" in svc
    assert "SIGNCAM_RPI4_CAM_FPS=58.9" in svc
    assert "1920" not in svc and "1080" not in svc


def test_pinout_safety_metadata_and_zero_1080p_crop(monkeypatch):
    # Reject ALL non-4:3 cropped resolutions (1080p, 720p, etc.)
    with pytest.raises(ValueError, match="Full FoV"):
        CameraPovConfig(width=1920, height=1080)
    with pytest.raises(ValueError, match="Full FoV"):
        CameraPovConfig(width=1280, height=720)

    monkeypatch.setenv("SIGNCAM_RPI4_CAM_W", "1280")
    monkeypatch.setenv("SIGNCAM_RPI4_CAM_H", "720")
    with pytest.raises(ValueError, match="Full FoV"):
        Rpi4EdgeConfig.from_env()
    monkeypatch.delenv("SIGNCAM_RPI4_CAM_W", raising=False)
    monkeypatch.delenv("SIGNCAM_RPI4_CAM_H", raising=False)

    cfg = Rpi4EdgeConfig()
    meta = cfg.pinout_safety_metadata()
    assert meta["camera_ov5647"]["forbid_1080p_crop"] is True
    assert meta["camera_ov5647"]["gpio_used"] == 0
    assert meta["display_st7735_spi0"]["scl_bcm"] == 11
    assert meta["display_st7735_spi0"]["sda_bcm"] == 10
    assert meta["display_st7735_spi0"]["cs_bcm"] == 8
    assert meta["display_st7735_spi0"]["dc_bcm"] == 25
    assert meta["display_st7735_spi0"]["res_bcm"] == 27
    assert meta["i2s_shared"]["bclk_bcm"] == 18
    assert meta["i2s_shared"]["ws_lrc_bcm"] == 19
    assert meta["mic_inmp441"]["sd_bcm"] == 20
    assert "3.3V" in meta["mic_inmp441"]["vdd_rail"]
    assert "NEVER 5V" in meta["mic_inmp441"]["vdd_rail"]
    assert meta["speaker_max98357a"]["din_bcm"] == 21
    assert "5V" in meta["speaker_max98357a"]["vin_rail"]
    assert meta["speaker_max98357a"]["decoupling_capacitor"] == "1000uF/6.3V"
    assert meta["speaker_max98357a"]["default_volume"] == pytest.approx(0.30)


def test_electrical_safety_ssot_parity_config_docs_and_cad_bom():
    """Lock 100% pinout & electrical safety parity across config.py <-> HARDWARE_SIGNCAM.md <-> CAD BOM."""
    cfg = Rpi4EdgeConfig()
    meta = cfg.pinout_safety_metadata()
    hw_doc = (REPO_ROOT / "docs" / "HARDWARE_SIGNCAM.md").read_text(encoding="utf-8")
    cad_bom = (REPO_ROOT / "cad" / "signcam_hat_v3" / "BOM_AND_WIRING_ASSEMBLY.md").read_text(encoding="utf-8")

    # Verify HARDWARE_SIGNCAM.md references the new turnkey provisioning & POST scripts
    assert "install_and_provision.sh" in hw_doc
    assert "selftest.py" in hw_doc
    assert "/api/health/hardware" in hw_doc

    # Verify all critical physical pins & electrical safety items exist in BOTH docs/HARDWARE_SIGNCAM.md AND CAD BOM
    for token in (
        "Pin 1", "Pin 6", "Pin 12", "Pin 13", "Pin 14", "Pin 17",
        "Pin 19", "Pin 22", "Pin 23", "Pin 24", "Pin 34", "Pin 35",
        "Pin 38", "Pin 39", "Pin 40", "Pin 2", "1000", "6.3V",
    ):
        assert token in hw_doc, f"docs/HARDWARE_SIGNCAM.md missing '{token}'"
        assert token in cad_bom, f"CAD BOM_AND_WIRING_ASSEMBLY.md missing '{token}'"

    # Verify config.py pinout_safety_metadata aligns 1-to-1 with physical pins in docs & BOM
    assert meta["display_st7735_spi0"]["scl_pin"] == 23
    assert meta["display_st7735_spi0"]["sda_pin"] == 19
    assert meta["display_st7735_spi0"]["cs_pin"] == 24
    assert meta["display_st7735_spi0"]["dc_pin"] == 22
    assert meta["display_st7735_spi0"]["res_pin"] == 13
    assert meta["display_st7735_spi0"]["gnd_pin"] == 6
    assert meta["i2s_shared"]["bclk_pin"] == 12
    assert meta["i2s_shared"]["ws_lrc_pin"] == 35
    assert meta["mic_inmp441"]["sd_pin"] == 38
    assert meta["mic_inmp441"]["gnd_pin"] == 39
    assert meta["speaker_max98357a"]["din_pin"] == 40
    assert meta["speaker_max98357a"]["gnd_pin"] == 14
    assert meta["speaker_max98357a"]["decoupling_capacitor"] == "1000uF/6.3V"


def test_audio_rms_and_soft_beep_helpers():
    beep = generate_soft_beep_pcm16(freq_hz=880.0, duration_sec=0.1, sample_rate=16000, amplitude=0.35)
    assert len(beep) == 1600 * 2
    rms = compute_pcm16_rms(beep)
    assert 0.1 < rms < 0.4
    assert compute_pcm16_rms(b"\x00" * 320) == 0.0


def test_selftest_all_5_subsystems_pass_and_render_vietnamese_tft(tmp_path):
    cfg = Rpi4EdgeConfig(db_path=str(tmp_path / "post_ok.sqlite3"))
    cam = CameraService(cfg.camera, frame_provider=lambda: generate_synthetic_jpeg(640, 480, 75, 1))
    cam.start()
    disp = St7735Display(cfg.display, hardware_enabled=False)
    audio = AlsaAudioService(cfg.audio, hardware_enabled=False)
    db = Rpi4EdgeDatabase(cfg.db_path, default_config=cfg)
    try:
        report = run_hardware_selftest(
            cfg,
            camera=cam,
            display=disp,
            audio=audio,
            db=db,
            seed_path=SEED_PATH,
            play_beep=True,
            render_tft=True,
            started_at_monotonic=time.monotonic() - 2.5,
        )
        assert report["ok"] is True
        assert report["uptime_sec"] >= 2.0
        assert report["summary"]["total"] == 5
        assert report["summary"]["error"] == 0

        subs = report["subsystems"]
        assert subs["camera"]["status"] == "ok"
        assert subs["camera"]["resolution"] == "640x480"
        assert subs["camera"]["forbid_1080p_crop"] is True
        assert subs["display"]["boot_table_rendered"] is True
        assert "Cam OV5647" in disp.last_text
        assert subs["microphone"]["captured_bytes"] > 0
        assert subs["microphone"]["rms"] == pytest.approx(0.0)
        assert subs["speaker"]["volume"] == pytest.approx(0.30)
        assert subs["speaker"]["beep_played"] is True
        assert audio.played_chunks == 1
        assert subs["database"]["status"] == "ok"
        assert subs["database"]["integrity"].lower() == "ok"
        assert subs["database"]["journal_mode"].lower() == "wal"
        assert subs["database"]["lessons_count"] >= 24
    finally:
        cam.stop()
        disp.close()
        db.close()


def test_selftest_graceful_unplugged_peripheral_fault_tolerance(tmp_path):
    """Unplugging or faulting any 1 peripheral must NEVER crash POST or other subsystems."""
    cfg = Rpi4EdgeConfig(db_path=str(tmp_path / "fault.sqlite3"))

    class BrokenCamera:
        config = cfg.camera

        def get_latest_jpeg(self):
            raise RuntimeError("OV5647 CSI-2 ribbon unplugged")

        def get_stats(self):
            return {"ready": False, "backend": "uninitialized"}

    class BrokenDisplay:
        pins = cfg.display
        hardware_ready = False
        last_error = "SPI0 CE0 not responding"
        last_text = ""

        def render_boot_status_table(self, *_args, **_kwargs):
            raise OSError("ST7735 SPI0 bus unplugged")

    class BrokenAudio:
        pins = cfg.audio
        volume = 0.30
        hardware_enabled = True
        last_error = "ALSA I2S device missing"

        def record_pcm16(self, duration_sec=0.15):
            raise OSError("INMP441 I2S unplugged")

        def play_pcm16(self, pcm_bytes):
            raise OSError("MAX98357A I2S unplugged")

    db = Rpi4EdgeDatabase(cfg.db_path, default_config=cfg)
    disp_ok = St7735Display(cfg.display, hardware_enabled=False)
    audio_ok = AlsaAudioService(cfg.audio, hardware_enabled=False)
    cam_ok = CameraService(cfg.camera, frame_provider=lambda: generate_synthetic_jpeg(640, 480, 75, 2))
    cam_ok.start()

    try:
        # Case 1: Only camera unplugged
        r_cam = run_hardware_selftest(cfg, camera=BrokenCamera(), display=disp_ok, audio=audio_ok, db=db, seed_path=SEED_PATH)
        assert r_cam["ok"] is True
        assert r_cam["overall_status"] == "degraded"
        assert r_cam["subsystems"]["camera"]["status"] == "error"
        assert r_cam["subsystems"]["database"]["status"] == "ok"
        assert r_cam["subsystems"]["display"]["boot_table_rendered"] is True

        # Case 2: Only display unplugged
        r_disp = run_hardware_selftest(cfg, camera=cam_ok, display=BrokenDisplay(), audio=audio_ok, db=db, seed_path=SEED_PATH)
        assert r_disp["ok"] is True
        assert r_disp["subsystems"]["display"]["status"] == "error"
        assert r_disp["subsystems"]["camera"]["status"] == "ok"

        # Case 3: Audio unplugged (mic + speaker)
        r_aud = run_hardware_selftest(cfg, camera=cam_ok, display=disp_ok, audio=BrokenAudio(), db=db, seed_path=SEED_PATH)
        assert r_aud["ok"] is True
        assert r_aud["subsystems"]["microphone"]["status"] == "error"
        assert r_aud["subsystems"]["speaker"]["status"] == "error"
        assert r_aud["subsystems"]["camera"]["status"] == "ok"
        assert r_aud["subsystems"]["database"]["status"] == "ok"

        # Case 4: Camera returns forbidden 1080p frame -> flagged as error, daemon stays alive
        cam_1080 = CameraService(cfg.camera, frame_provider=lambda: generate_synthetic_jpeg(1920, 1080, 70, 3))
        cam_1080.start()
        try:
            r_crop = run_hardware_selftest(cfg, camera=cam_1080, display=disp_ok, audio=audio_ok, db=db, seed_path=SEED_PATH)
            assert r_crop["subsystems"]["camera"]["status"] == "error"
            assert "1920x1080" in r_crop["subsystems"]["camera"]["error"]
        finally:
            cam_1080.stop()
    finally:
        cam_ok.stop()
        disp_ok.close()
        db.close()


def test_http_api_health_hardware_endpoint_contract(tmp_path):
    cfg = Rpi4EdgeConfig(db_path=str(tmp_path / "http_hw.sqlite3"))
    cam = CameraService(cfg.camera, frame_provider=lambda: generate_synthetic_jpeg(640, 480, 75, 5))
    cam.start()
    disp = St7735Display(cfg.display, hardware_enabled=False)
    audio = AlsaAudioService(cfg.audio, hardware_enabled=False)
    db = Rpi4EdgeDatabase(cfg.db_path, default_config=cfg)
    db.seed_curriculum_if_empty(SEED_PATH)
    app = build_http_app(cfg, cam, disp, audio, db=db, started_at_monotonic=time.monotonic() - 1.0)

    async def _exercise():
        async with TestClient(TestServer(app)) as client:
            resp = await client.get("/api/health/hardware")
            assert resp.status == 200
            assert resp.headers.get("Access-Control-Allow-Origin") == "*"
            body = await resp.json()
            assert body["ok"] is True
            assert body["overall_status"] in ("ok", "degraded")
            assert body["uptime_sec"] >= 0.5
            assert set(body["subsystems"].keys()) == {
                "camera",
                "display",
                "microphone",
                "speaker",
                "database",
            }
            assert body["subsystems"]["camera"]["resolution"] == "640x480"
            assert body["subsystems"]["database"]["lessons_count"] >= 24
            assert body["pinout_safety"]["mic_inmp441"]["sd_bcm"] == 20
            assert audio.played_chunks == 0  # Passive health poll does not beep by default

    try:
        _run(_exercise())
    finally:
        cam.stop()
        disp.close()
        db.close()


def test_selftest_cli_boot_entrypoint(tmp_path, monkeypatch, capsys):
    monkeypatch.setenv("SIGNCAM_RPI4_DB_PATH", str(tmp_path / "cli_post.sqlite3"))
    rc = selftest_main(["--no-beep", "--json", "--seed-path", str(SEED_PATH)])
    assert rc == 0
    out = capsys.readouterr().out
    parsed = json.loads(out)
    assert parsed["summary"]["total"] == 5
    assert parsed["subsystems"]["database"]["lessons_count"] >= 24
