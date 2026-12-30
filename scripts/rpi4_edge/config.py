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


ALLOWED_43_CAMERA_MODES = frozenset({(320, 240), (640, 480), (1296, 972), (2592, 1944)})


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

    def __post_init__(self) -> None:
        if (self.width, self.height) not in ALLOWED_43_CAMERA_MODES:
            raise ValueError(
                f"OV5647 {self.width}x{self.height} mode crops or violates 4:3 Full FoV; "
                "use 640x480@58.9fps or 1296x972@46fps for Full FoV POV."
            )

    @property
    def is_full_fov_4_3(self) -> bool:
        return (self.width, self.height) in ALLOWED_43_CAMERA_MODES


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

    def pinout_safety_metadata(self) -> dict:
        """Return locked BCM pinout & 3.3V/5V electrical safety contract (docs/HARDWARE_SIGNCAM.md)."""
        return {
            "source_of_truth": "docs/HARDWARE_SIGNCAM.md",
            "camera_ov5647": {
                "interface": self.camera.interface,
                "gpio_used": 0,
                "locked_mode": f"{self.camera.width}x{self.camera.height}@{self.camera.target_fps}fps",
                "aspect": self.camera.sensor_mode_aspect,
                "forbid_1080p_crop": True,
            },
            "display_st7735_spi0": {
                "scl_bcm": self.display.sclk_bcm,
                "scl_pin": 23,
                "sda_bcm": self.display.mosi_bcm,
                "sda_pin": 19,
                "cs_bcm": self.display.ce0_bcm,
                "cs_pin": 24,
                "dc_bcm": self.display.dc_bcm,
                "dc_pin": 22,
                "res_bcm": self.display.rst_bcm,
                "res_pin": 13,
                "vcc_blk_rail": "3.3V (Pin 1)",
                "gnd_pin": 6,
            },
            "i2s_shared": {
                "bclk_bcm": self.audio.bclk_bcm,
                "bclk_pin": 12,
                "ws_lrc_bcm": self.audio.lrclk_bcm,
                "ws_lrc_pin": 35,
            },
            "mic_inmp441": {
                "sd_bcm": self.audio.mic_din_bcm,
                "sd_pin": 38,
                "vdd_rail": "3.3V (Pin 17) — NEVER 5V",
                "lr_pin": "GND (Pin 34)",
                "gnd_pin": 39,
                "voltage_warning": "3.3V ONLY — connecting 5V will permanently destroy INMP441",
            },
            "speaker_max98357a": {
                "din_bcm": self.audio.spk_dout_bcm,
                "din_pin": 40,
                "vin_rail": "5V (Pin 2/4)",
                "gnd_pin": 14,
                "decoupling_capacitor": "1000uF/6.3V",
                "default_volume": self.audio.default_volume,
            },
        }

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
        if (width, height) not in ALLOWED_43_CAMERA_MODES:
            raise ValueError(
                f"OV5647 {width}x{height} mode crops or violates 4:3 Full FoV; "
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
