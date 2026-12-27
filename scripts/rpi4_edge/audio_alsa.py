"""ALSA I2S Full-Duplex audio service (INMP441 mic + MAX98357A speaker / 3.5mm fallback)."""

from __future__ import annotations

import array
import shutil
import subprocess
from typing import Optional

from .config import I2sAudioPins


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
            subprocess.run(cmd, input=scaled, check=False, timeout=15)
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
            proc = subprocess.run(cmd, capture_output=True, check=False, timeout=int(dur) + 5)
            if proc.stdout:
                return proc.stdout
        return bytes(expected_bytes)
