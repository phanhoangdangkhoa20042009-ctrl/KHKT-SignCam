"""ALSA I2S Full-Duplex audio service (INMP441 mic + MAX98357A speaker / 3.5mm fallback)."""

from __future__ import annotations

import array
import math
import shutil
import subprocess
from typing import Optional

from .config import I2sAudioPins


def compute_pcm16_rms(pcm_bytes: bytes) -> float:
    """Compute normalized RMS amplitude (0.0..1.0) of signed 16-bit little-endian PCM."""
    if not pcm_bytes or len(pcm_bytes) < 2 or len(pcm_bytes) % 2 != 0:
        return 0.0
    samples = array.array("h")
    samples.frombytes(pcm_bytes)
    if not samples:
        return 0.0
    mean_sq = sum(s * s for s in samples) / len(samples)
    return round(math.sqrt(mean_sq) / 32768.0, 6)


def generate_soft_beep_pcm16(
    freq_hz: float = 880.0,
    duration_sec: float = 0.12,
    sample_rate: int = 16000,
    amplitude: float = 0.35,
) -> bytes:
    """Generate a gentle sine-wave beep PCM16 buffer for MAX98357A boot POST."""
    amp = max(0.05, min(0.8, float(amplitude)))
    n_samples = max(1, int(sample_rate * max(0.02, min(1.0, float(duration_sec)))))
    samples = array.array("h")
    fade = max(1, min(n_samples // 6, 160))
    for i in range(n_samples):
        env = 1.0
        if i < fade:
            env = i / fade
        elif i >= n_samples - fade:
            env = (n_samples - 1 - i) / fade
        val = int(round(32767.0 * amp * env * math.sin(2.0 * math.pi * freq_hz * i / sample_rate)))
        samples.append(max(-32768, min(32767, val)))
    return samples.tobytes()


def scale_pcm16(pcm_bytes: bytes, volume: float) -> bytes:
    """Scale signed 16-bit little-endian PCM safely without clipping."""
    vol = max(0.0, min(1.0, float(volume)))
    if not pcm_bytes or len(pcm_bytes) % 2 != 0:
        raise ValueError("PCM16 payload must be non-empty and even byte length.")
    if vol == 1.0:
        return pcm_bytes
    samples = array.array("h")
    samples.frombytes(pcm_bytes)
    for i, s in enumerate(samples):
        scaled = int(round(s * vol))
        if scaled > 32767:
            scaled = 32767
        elif scaled < -32768:
            scaled = -32768
        samples[i] = scaled
    return samples.tobytes()


class AlsaAudioService:
    """Safe ALSA wrapper with software volume cap (default 30%) and CI mock support."""

    def __init__(
        self,
        pins: I2sAudioPins = I2sAudioPins(),
        alsa_device: str = "default",
        hardware_enabled: bool = True,
    ) -> None:
        self.pins = pins
        self.alsa_device = alsa_device
        self.volume = pins.default_volume
        self.hardware_enabled = hardware_enabled and (shutil.which("aplay") is not None)
        self.played_chunks: int = 0
        self.played_bytes: int = 0
        self.last_error: Optional[str] = None

    def set_volume(self, value: str | float) -> float:
        """Accept numeric 0.0..1.0 or 'MAX' (matching ESP32 VOL: protocol)."""
        if isinstance(value, str) and value.strip().upper() == "MAX":
            self.volume = 1.0
        else:
            self.volume = max(0.0, min(1.0, float(value)))
        return self.volume

    def play_pcm16(self, pcm_bytes: bytes, sample_rate: Optional[int] = None) -> int:
        """Play 16-bit mono PCM via ALSA aplay (no shell=True, safe argv list)."""
        scaled = scale_pcm16(pcm_bytes, self.volume)
        rate = int(sample_rate or self.pins.sample_rate_hz)
        if self.hardware_enabled:  # pragma: no cover (Linux ALSA device)
            cmd = [
                "aplay",
                "-q",
                "-D",
                self.alsa_device,
                "-f",
                "S16_LE",
                "-r",
                str(rate),
                "-c",
                str(self.pins.channels),
                "-t",
                "raw",
                "-",
            ]
            try:
                proc = subprocess.run(cmd, input=scaled, capture_output=True, check=False, timeout=15)
                if proc.returncode != 0:
                    self.last_error = (proc.stderr or b"aplay failed").decode("utf-8", errors="ignore").strip()
            except Exception as exc:
                self.last_error = f"aplay exception: {exc}"
        self.played_chunks += 1
        self.played_bytes += len(scaled)
        return len(scaled)

    def record_pcm16(self, duration_sec: float = 1.0) -> bytes:
        """Capture mono 16kHz PCM from INMP441 via ALSA arecord (returns silence in CI)."""
        dur = max(0.1, min(10.0, float(duration_sec)))
        expected_bytes = int(self.pins.sample_rate_hz * dur) * 2
        if self.hardware_enabled and shutil.which("arecord"):  # pragma: no cover
            cmd = [
                "arecord",
                "-q",
                "-D",
                self.alsa_device,
                "-f",
                "S16_LE",
                "-r",
                str(self.pins.sample_rate_hz),
                "-c",
                str(self.pins.channels),
                "-d",
                str(max(1, int(round(dur)))),
                "-t",
                "raw",
            ]
            try:
                proc = subprocess.run(cmd, capture_output=True, check=False, timeout=int(dur) + 5)
                if proc.returncode == 0 and proc.stdout:
                    return proc.stdout
                if proc.returncode != 0:
                    self.last_error = (proc.stderr or b"arecord failed").decode("utf-8", errors="ignore").strip()
            except Exception as exc:
                self.last_error = f"arecord exception: {exc}"
        return bytes(expected_bytes)
