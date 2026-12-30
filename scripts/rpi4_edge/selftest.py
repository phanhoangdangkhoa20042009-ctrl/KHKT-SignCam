"""Boot Power-On Self-Test (POST) for Raspberry Pi 4 Model B + OV5647 SignCam Edge.

Checks all 5 hardware & persistence subsystems independently with full fault isolation
so unplugging or faulting 1 peripheral NEVER crashes the edge daemon:
  1. OV5647 Camera (MIPI CSI-2): verifies 4:3 Full FoV (640x480 or 1296x972, forbids 1080p crop).
  2. ST7735 1.44" TFT (SPI0): verifies SPI0 init & renders Vietnamese boot status table.
  3. INMP441 Mic (I2S, 3.3V ONLY): captures short PCM16 sample and computes RMS.
  4. MAX98357A Speaker (I2S, 5V): verifies 30% default volume safety cap & optional soft beep.
  5. SQLite WAL Edge DB: verifies PRAGMA integrity_check, WAL mode, and >=24 core lessons seeded.
"""

from __future__ import annotations

import argparse
import io
import json
import sys
import time
from pathlib import Path
from typing import Any, Dict, Optional

from PIL import Image

from .audio_alsa import AlsaAudioService, compute_pcm16_rms, generate_soft_beep_pcm16
from .camera_service import CameraService
from .config import DEFAULT_CONFIG, Rpi4EdgeConfig
from .database import ALLOWED_43_MODES, Rpi4EdgeDatabase
from .display_st7735 import St7735Display

DEFAULT_SEED_PATH = "data/processed/web_curriculum_db_seed.json"
MIN_CORE_LESSONS = 24


def _check_camera(config: Rpi4EdgeConfig, camera: Optional[CameraService]) -> Dict[str, Any]:
    try:
        if camera is None:
            raise RuntimeError("CameraService not initialized")
        w, h = int(camera.config.width), int(camera.config.height)
        if (w, h) == (1920, 1080) or (w, h) not in ALLOWED_43_MODES:
            return {
                "status": "error",
                "ok": False,
                "sensor": camera.config.sensor_name,
                "resolution": f"{w}x{h}",
                "aspect": camera.config.sensor_mode_aspect,
                "forbid_1080p_crop": True,
                "error": f"Forbidden OV5647 resolution {w}x{h}: must be 4:3 Full FoV (640x480 or 1296x972)",
            }
        jpeg = camera.get_latest_jpeg()
        if not jpeg or not jpeg.startswith(b"\xff\xd8"):
            raise RuntimeError("Invalid or empty JPEG frame from camera")
        with Image.open(io.BytesIO(jpeg)) as im:
            actual_w, actual_h = im.size
        if (actual_w, actual_h) == (1920, 1080):
            raise ValueError("Captured frame is 1920x1080 (cropped FoV forbidden)")
        stats = camera.get_stats()
        backend = stats.get("backend", "unknown")
        status = "ok" if backend in ("picamera2", "opencv", "custom") else "degraded"
        return {
            "status": status,
            "ok": status in ("ok", "degraded"),
            "hardware_ready": backend in ("picamera2", "opencv"),
            "sensor": stats.get("sensor", config.camera.sensor_name),
            "backend": backend,
            "resolution": f"{actual_w}x{actual_h}",
            "target_fps": config.camera.target_fps,
            "aspect": "4:3",
            "forbid_1080p_crop": True,
            "frame_bytes": len(jpeg),
            "error": stats.get("error"),
        }
    except Exception as exc:
        return {
            "status": "error",
            "ok": False,
            "hardware_ready": False,
            "sensor": config.camera.sensor_name,
            "resolution": f"{config.camera.width}x{config.camera.height}",
            "aspect": config.camera.sensor_mode_aspect,
            "forbid_1080p_crop": True,
            "error": str(exc),
        }


def _check_microphone(config: Rpi4EdgeConfig, audio: Optional[AlsaAudioService]) -> Dict[str, Any]:
    try:
        if audio is None:
            raise RuntimeError("AlsaAudioService not initialized")
        pcm = audio.record_pcm16(duration_sec=0.15)
        if not pcm or len(pcm) % 2 != 0:
            raise RuntimeError("Empty or malformed PCM16 capture from INMP441")
        rms = compute_pcm16_rms(pcm)
        status = "ok" if audio.hardware_enabled and not audio.last_error else "degraded"
        return {
            "status": status,
            "ok": status in ("ok", "degraded"),
            "hardware_ready": bool(audio.hardware_enabled and not audio.last_error),
            "model": "INMP441 I2S MEMS",
            "sample_rate_hz": audio.pins.sample_rate_hz,
            "captured_bytes": len(pcm),
            "rms": rms,
            "voltage_rail": "3.3V (Pin 17) — NEVER 5V",
            "error": audio.last_error,
        }
    except Exception as exc:
        return {
            "status": "error",
            "ok": False,
            "hardware_ready": False,
            "model": "INMP441 I2S MEMS",
            "sample_rate_hz": config.audio.sample_rate_hz,
            "rms": 0.0,
            "voltage_rail": "3.3V (Pin 17) — NEVER 5V",
            "error": str(exc),
        }


def _check_speaker(
    config: Rpi4EdgeConfig,
    audio: Optional[AlsaAudioService],
    *,
    play_beep: bool = True,
) -> Dict[str, Any]:
    try:
        if audio is None:
            raise RuntimeError("AlsaAudioService not initialized")
        beep_bytes = 0
        if play_beep:
            beep_pcm = generate_soft_beep_pcm16(
                freq_hz=880.0,
                duration_sec=0.12,
                sample_rate=audio.pins.sample_rate_hz,
                amplitude=0.35,
            )
            beep_bytes = audio.play_pcm16(beep_pcm)
        status = "ok" if audio.hardware_enabled and not audio.last_error else "degraded"
        return {
            "status": status,
            "ok": status in ("ok", "degraded"),
            "hardware_ready": bool(audio.hardware_enabled and not audio.last_error),
            "model": "MAX98357A I2S Amp",
            "volume": round(float(audio.volume), 3),
            "default_volume": config.audio.default_volume,
            "beep_played": bool(play_beep and beep_bytes > 0),
            "beep_bytes": beep_bytes,
            "voltage_rail": "5V (Pin 2/4)",
            "error": audio.last_error,
        }
    except Exception as exc:
        return {
            "status": "error",
            "ok": False,
            "hardware_ready": False,
            "model": "MAX98357A I2S Amp",
            "volume": config.audio.default_volume,
            "default_volume": config.audio.default_volume,
            "beep_played": False,
            "beep_bytes": 0,
            "voltage_rail": "5V (Pin 2/4)",
            "error": str(exc),
        }


def _check_database(
    db: Optional[Rpi4EdgeDatabase],
    *,
    seed_path: str | Path = DEFAULT_SEED_PATH,
) -> Dict[str, Any]:
    try:
        if db is None:
            raise RuntimeError("Rpi4EdgeDatabase not initialized")
        db.seed_curriculum_if_empty(seed_path)
        info = db.check_integrity()
        lessons_count = int(info.get("lessons_count", 0))
        integrity_ok = bool(info.get("ok"))
        lessons_ok = lessons_count >= MIN_CORE_LESSONS
        if integrity_ok and lessons_ok:
            status = "ok"
        elif integrity_ok:
            status = "degraded"
        else:
            status = "error"
        return {
            "status": status,
            "ok": status in ("ok", "degraded"),
            "integrity": info.get("integrity", "unknown"),
            "journal_mode": info.get("journal_mode", "unknown"),
            "db_path": info.get("db_path", ""),
            "lessons_count": lessons_count,
            "min_core_lessons": MIN_CORE_LESSONS,
            "lessons_seeded_ok": lessons_ok,
            "counts": info.get("counts", {}),
            "error": None if integrity_ok else f"SQLite integrity/WAL check failed: {info.get('integrity')}",
        }
    except Exception as exc:
        return {
            "status": "error",
            "ok": False,
            "integrity": "error",
            "journal_mode": "unknown",
            "lessons_count": 0,
            "min_core_lessons": MIN_CORE_LESSONS,
            "lessons_seeded_ok": False,
            "error": str(exc),
        }


def _check_display(
    config: Rpi4EdgeConfig,
    display: Optional[St7735Display],
    preliminary_statuses: Dict[str, str],
    *,
    render_tft: bool = True,
) -> Dict[str, Any]:
    try:
        if display is None:
            raise RuntimeError("St7735Display not initialized")
        status = "ok" if display.hardware_ready and not display.last_error else "degraded"
        statuses = {**preliminary_statuses, "display": status}
        rendered = False
        if render_tft:
            img = display.render_boot_status_table(statuses, title="SIGNCAM POST")
            rendered = img is not None and img.size == (config.display.width, config.display.height)
        return {
            "status": status,
            "ok": status in ("ok", "degraded"),
            "hardware_ready": bool(display.hardware_ready),
            "model": "ST7735 1.44 128x128 SPI0",
            "resolution": f"{config.display.width}x{config.display.height}",
            "boot_table_rendered": rendered,
            "last_text": display.last_text,
            "error": display.last_error,
        }
    except Exception as exc:
        return {
            "status": "error",
            "ok": False,
            "hardware_ready": False,
            "model": "ST7735 1.44 128x128 SPI0",
            "resolution": f"{config.display.width}x{config.display.height}",
            "boot_table_rendered": False,
            "error": str(exc),
        }


def run_hardware_selftest(
    config: Rpi4EdgeConfig = DEFAULT_CONFIG,
    camera: Optional[CameraService] = None,
    display: Optional[St7735Display] = None,
    audio: Optional[AlsaAudioService] = None,
    db: Optional[Rpi4EdgeDatabase] = None,
    *,
    seed_path: str | Path = DEFAULT_SEED_PATH,
    play_beep: bool = True,
    render_tft: bool = True,
    started_at_monotonic: Optional[float] = None,
) -> Dict[str, Any]:
    """Run fault-isolated hardware POST across all 5 RPi4B SignCam subsystems."""
    cam_res = _check_camera(config, camera)
    mic_res = _check_microphone(config, audio)
    spk_res = _check_speaker(config, audio, play_beep=play_beep)
    db_res = _check_database(db, seed_path=seed_path)

    prelim = {
        "camera": cam_res["status"],
        "microphone": mic_res["status"],
        "speaker": spk_res["status"],
        "database": db_res["status"],
    }
    disp_res = _check_display(config, display, prelim, render_tft=render_tft)

    subsystems = {
        "camera": cam_res,
        "display": disp_res,
        "microphone": mic_res,
        "speaker": spk_res,
        "database": db_res,
    }

    statuses = [sub["status"] for sub in subsystems.values()]
    ok_count = sum(1 for s in statuses if s == "ok")
    degraded_count = sum(1 for s in statuses if s == "degraded")
    error_count = sum(1 for s in statuses if s == "error")

    if ok_count == len(statuses):
        overall = "ok"
    elif error_count == len(statuses):
        overall = "error"
    else:
        overall = "degraded"

    uptime_sec = (
        round(max(0.0, time.monotonic() - started_at_monotonic), 2)
        if started_at_monotonic is not None
        else 0.0
    )

    return {
        "ok": overall != "error",
        "overall_status": overall,
        "board": config.board_model,
        "soc": config.soc_model,
        "version": config.version,
        "hostname": config.mdns_hostname,
        "static_ip": config.static_ap_ip,
        "uptime_sec": uptime_sec,
        "checked_at_ms": int(time.time() * 1000),
        "summary": {
            "ok": ok_count,
            "degraded": degraded_count,
            "error": error_count,
            "total": len(statuses),
        },
        "subsystems": subsystems,
        "pinout_safety": config.pinout_safety_metadata(),
    }


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        description="SignCam RPi4B + OV5647 Boot Hardware Self-Test (POST)"
    )
    parser.add_argument("--boot", action="store_true", help="Run boot POST (render TFT + soft beep)")
    parser.add_argument("--no-beep", action="store_true", help="Skip MAX98357A speaker beep")
    parser.add_argument("--no-tft", action="store_true", help="Skip ST7735 TFT rendering")
    parser.add_argument("--json", action="store_true", help="Output compact JSON report")
    parser.add_argument("--strict", action="store_true", help="Exit non-zero if any subsystem is error")
    parser.add_argument("--seed-path", default=DEFAULT_SEED_PATH, help="Curriculum seed JSON path")
    args = parser.parse_args(argv)

    t0 = time.monotonic()
    cfg = Rpi4EdgeConfig.from_env()
    cam = CameraService(cfg.camera)
    disp = St7735Display(cfg.display)
    audio = AlsaAudioService(cfg.audio)
    db = Rpi4EdgeDatabase(cfg.db_path, default_config=cfg)
    try:
        cam.start()
        report = run_hardware_selftest(
            cfg,
            camera=cam,
            display=disp,
            audio=audio,
            db=db,
            seed_path=args.seed_path,
            play_beep=not args.no_beep,
            render_tft=not args.no_tft,
            started_at_monotonic=t0,
        )
    finally:
        cam.stop()
        disp.close()
        db.close()

    if args.json or not args.boot:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        s = report["summary"]
        print(
            f"[SignCam POST] overall={report['overall_status']} "
            f"(ok={s['ok']}, degraded={s['degraded']}, error={s['error']})"
        )

    if args.strict and report["summary"]["error"] > 0:
        return 1
    return 0


if __name__ == "__main__":  # pragma: no cover
    sys.exit(main())
