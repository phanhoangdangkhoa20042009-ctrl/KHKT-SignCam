"""Hardware and runtime configuration for Raspberry Pi 4 Model B (4GB) + OV5647."""

from dataclasses import dataclass, field
import os


@dataclass(frozen=True)
class SpiDisplayPins:
    """Header 40-pin BCM pinout for TFT ST7735 1.44 inch (Hardware SPI0)."""

    bus: int = 0
    device: int = 0
    sclk_bcm: int = 11  # Pin 23
    mosi_bcm: int = 10  # Pin 19
    ce0_bcm: int = 8    # Pin 24
    dc_bcm: int = 25    # Pin 22
    rst_bcm: int = 27   # Pin 13
    width: int = 128
    height: int = 128
    spi_max_hz: int = 16_000_000


@dataclass(frozen=True)
class I2sAudioPins:
    """Header 40-pin BCM pinout for I2S Full-Duplex (INMP441 + MAX98357A)."""

    bclk_bcm: int = 18     # Pin 12 (shared)
    lrclk_bcm: int = 19    # Pin 35 (shared)
    mic_din_bcm: int = 20  # Pin 38 (INMP441, 3.3V ONLY)
    spk_dout_bcm: int = 21 # Pin 40 (MAX98357A, 5V rail)
    sample_rate_hz: int = 16000
    channels: int = 1
    default_volume: float = 0.30


@dataclass(frozen=True)
class CameraPovConfig:
    """OV5647 5MP MIPI CSI-2 sensor binning config preserving 100% 4:3 Full FoV."""

    sensor_name: str = "ov5647"
    interface: str = "MIPI CSI-2 15-pin (0 GPIO)"
    width: int = 640
    height: int = 480
    target_fps: float = 58.9
    sensor_mode_aspect: str = "4:3"
    hflip: bool = True
    vflip: bool = True
    jpeg_quality: int = 75


@dataclass(frozen=True)
class Rpi4EdgeConfig:
    """Top-level configuration for SignCam Raspberry Pi 4 Model B Edge Daemon."""

    board_model: str = "Raspberry Pi 4 Model B (4GB RAM)"
    soc_model: str = "Broadcom BCM2711 Quad-Core Cortex-A72 1.5GHz"
    os_target: str = "Raspberry Pi OS Bookworm 64-bit"
    version: str = "2026-12-RPI4-OV5647"
    host: str = "0.0.0.0"
    static_ap_ip: str = "192.168.4.1"
    mdns_hostname: str = "signcam.local"
    http_port: int = 80
    ws_port: int = 81
    db_path: str = "data/rpi4_edge.sqlite3"
    max_text_len: int = 240
    max_pcm_bytes: int = 2 * 1024 * 1024  # 2 MB cap per utterance
    camera: CameraPovConfig = field(default_factory=CameraPovConfig)
    display: SpiDisplayPins = field(default_factory=SpiDisplayPins)
    audio: I2sAudioPins = field(default_factory=I2sAudioPins)

    @classmethod
    def from_env(cls) -> "Rpi4EdgeConfig":
        """Load runtime overrides from SIGNCAM_RPI4_* environment variables."""
        http_port = int(os.environ.get("SIGNCAM_RPI4_HTTP_PORT", "80"))
        ws_port = int(os.environ.get("SIGNCAM_RPI4_WS_PORT", "81"))
        host = os.environ.get("SIGNCAM_RPI4_HOST", "0.0.0.0")
        db_path = os.environ.get("SIGNCAM_RPI4_DB_PATH", "data/rpi4_edge.sqlite3")
        width = int(os.environ.get("SIGNCAM_RPI4_CAM_W", "640"))
        height = int(os.environ.get("SIGNCAM_RPI4_CAM_H", "480"))
        fps = float(os.environ.get("SIGNCAM_RPI4_CAM_FPS", "58.9"))
        quality = int(os.environ.get("SIGNCAM_RPI4_JPEG_Q", "75"))
        if width == 1920 and height == 1080:
            raise ValueError(
                "OV5647 1920x1080 mode crops the 4:3 sensor FoV; "
                "use 640x480@58.9fps or 1296x972@46fps for Full FoV POV."
            )
        return cls(
            host=host,
            http_port=http_port,
            ws_port=ws_port,
            db_path=db_path,
            camera=CameraPovConfig(
                width=width,
                height=height,
                target_fps=fps,
                jpeg_quality=max(30, min(95, quality)),
            ),
        )


DEFAULT_CONFIG = Rpi4EdgeConfig()
