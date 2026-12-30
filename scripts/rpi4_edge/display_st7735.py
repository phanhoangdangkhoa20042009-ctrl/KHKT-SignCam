"""TFT ST7735 1.44 inch (128x128) Vietnamese Unicode & Avatar renderer via Hardware SPI0."""

from __future__ import annotations

import textwrap
from typing import Dict, Optional, Tuple

from PIL import Image, ImageDraw, ImageFont

from .config import SpiDisplayPins

try:
    import spidev  # type: ignore
except Exception:  # pragma: no cover
    spidev = None

try:
    import RPi.GPIO as GPIO  # type: ignore
except Exception:  # pragma: no cover
    GPIO = None


def rgb888_to_rgb565_bytes(img: Image.Image) -> bytes:
    """Convert an RGB PIL Image into big-endian RGB565 bytes for ST7735."""
    rgb = img.convert("RGB")
    raw = rgb.tobytes()
    out = bytearray((len(raw) // 3) * 2)
    j = 0
    for i in range(0, len(raw), 3):
        val = ((raw[i] & 0xF8) << 8) | ((raw[i + 1] & 0xFC) << 3) | (raw[i + 2] >> 3)
        out[j] = (val >> 8) & 0xFF
        out[j + 1] = val & 0xFF
        j += 2
    return bytes(out)


def _load_unicode_font(size: int) -> ImageFont.ImageFont:
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
        "arialbd.ttf",
        "DejaVuSans-Bold.ttf",
    ]
    for path in candidates:
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default()


class St7735Display:
    """Hardware SPI0 controller with in-memory framebuffer fallback for Windows/CI."""

    def __init__(self, pins: SpiDisplayPins = SpiDisplayPins(), hardware_enabled: bool = True) -> None:
        self.pins = pins
        self.botmode = False
        self.last_text = ""
        self.last_bot_frame_id = -1
        self.last_framebuffer: Image.Image = Image.new("RGB", (pins.width, pins.height), (8, 16, 32))
        self._spi = None
        self._hw_ready = False
        self.last_error: Optional[str] = None
        if hardware_enabled and spidev is not None and GPIO is not None:  # pragma: no cover
            try:
                self._init_hardware()
            except Exception as exc:
                self.last_error = f"ST7735 SPI0 init failed: {exc}"
                self._hw_ready = False

    @property
    def hardware_ready(self) -> bool:
        return self._hw_ready

    def _init_hardware(self) -> None:  # pragma: no cover
        GPIO.setmode(GPIO.BCM)
        GPIO.setwarnings(False)
        GPIO.setup(self.pins.dc_bcm, GPIO.OUT)
        GPIO.setup(self.pins.rst_bcm, GPIO.OUT)
        self._spi = spidev.SpiDev()
        self._spi.open(self.pins.bus, self.pins.device)
        self._spi.max_speed_hz = self.pins.spi_max_hz
        self._spi.mode = 0
        self._hw_ready = True

    def close(self) -> None:
        if self._spi is not None:  # pragma: no cover
            try:
                self._spi.close()
            except Exception:
                pass
            self._spi = None
        self._hw_ready = False

    def sanitize_text(self, text: str, max_len: int = 240) -> str:
        cleaned = " ".join(str(text or "").replace("\r", " ").replace("\n", " ").split())
        return cleaned[:max_len]

    def set_botmode(self, enabled: bool) -> None:
        self.botmode = bool(enabled)

    def render_text(self, text: str, title: str = "SIGNCAM PI4") -> Image.Image:
        """Render Vietnamese Unicode subtitles cleanly on 128x128 canvas."""
        clean = self.sanitize_text(text)
        self.last_text = clean
        w, h = self.pins.width, self.pins.height
        canvas = Image.new("RGB", (w, h), (10, 22, 42))
        draw = ImageDraw.Draw(canvas)
        draw.rectangle([(0, 0), (w - 1, h - 1)], outline=(56, 189, 248), width=2)
        draw.rectangle([(2, 2), (w - 3, 22)], fill=(14, 116, 144))

        font_hdr = _load_unicode_font(11)
        font_body = _load_unicode_font(14 if len(clean) <= 28 else 12)
        draw.text((6, 5), title[:16], fill=(255, 255, 255), font=font_hdr)

        lines = textwrap.wrap(clean or "Sẵn sàng...", width=13)[:5]
        y = 28
        for line in lines:
            draw.text((6, y), line, fill=(250, 204, 21), font=font_body)
            y += 18

        self.last_framebuffer = canvas
        self._push_framebuffer(canvas)
        return canvas

    def render_boot_status_table(
        self,
        statuses: Dict[str, str],
        title: str = "SIGNCAM POST",
    ) -> Image.Image:
        """Render a compact Vietnamese hardware boot status table on 128x128 TFT."""
        w, h = self.pins.width, self.pins.height
        canvas = Image.new("RGB", (w, h), (10, 22, 42))
        draw = ImageDraw.Draw(canvas)
        draw.rectangle([(0, 0), (w - 1, h - 1)], outline=(56, 189, 248), width=2)
        draw.rectangle([(2, 2), (w - 3, 20)], fill=(14, 116, 144))

        font_hdr = _load_unicode_font(10)
        font_row = _load_unicode_font(10)
        draw.text((6, 4), self.sanitize_text(title, 16), fill=(255, 255, 255), font=font_hdr)

        labels = [
            ("camera", "Cam OV5647"),
            ("display", "TFT ST7735"),
            ("microphone", "Mic INMP441"),
            ("speaker", "Loa MAX98357"),
            ("database", "CSDL SQLite"),
        ]
        badge_map = {
            "ok": ("OK", (74, 222, 128)),
            "degraded": ("SIM", (250, 204, 21)),
            "error": ("LỖI", (248, 113, 113)),
        }
        y = 25
        summary_parts = []
        for key, vi_label in labels:
            st = str(statuses.get(key, "error")).lower()
            badge_text, color = badge_map.get(st, ("LỖI", (248, 113, 113)))
            draw.text((5, y), vi_label, fill=(226, 232, 240), font=font_row)
            draw.text((92, y), badge_text, fill=color, font=font_row)
            summary_parts.append(f"{vi_label}:{badge_text}")
            y += 19

        self.last_text = self.sanitize_text(" | ".join(summary_parts))
        self.last_framebuffer = canvas
        self._push_framebuffer(canvas)
        return canvas

    def render_avatar_packet(self, payload: bytes) -> Tuple[bool, int]:
        """Accept binary RGB565 frame packet (compatible with TftAvatarStreamer)."""
        if not payload or len(payload) < 8:
            return False, -1
        # Minimal compatible header: first 4 bytes optional magic/frameId
        frame_id = int.from_bytes(payload[0:2], "little")
        self.last_bot_frame_id = frame_id
        self._push_framebuffer(self.last_framebuffer)
        return True, frame_id

    def _push_framebuffer(self, img: Image.Image) -> None:
        if not self._hw_ready or self._spi is None:
            return
        try:  # pragma: no cover
            data = rgb888_to_rgb565_bytes(img)
            chunk = 4096
            for idx in range(0, len(data), chunk):
                self._spi.xfer2(list(data[idx : idx + chunk]))
        except Exception as exc:  # pragma: no cover
            self.last_error = f"ST7735 SPI0 write failed: {exc}"
            self._hw_ready = False
