"""Zero-lag Latest-Frame camera capture for OV5647 (Picamera2) with OpenCV/mock fallback."""

from __future__ import annotations

import io
import threading
import time
from typing import Callable, Optional

from PIL import Image, ImageDraw

from .config import CameraPovConfig

try:
    import cv2  # type: ignore
except Exception:  # pragma: no cover
    cv2 = None

try:
    from picamera2 import Picamera2  # type: ignore
except Exception:  # pragma: no cover
    Picamera2 = None


def encode_rgb_to_jpeg(rgb_array, quality: int = 75) -> bytes:
    """Encode an RGB numpy array or PIL Image to JPEG bytes."""
    if isinstance(rgb_array, Image.Image):
        img = rgb_array.convert("RGB")
    else:
        img = Image.fromarray(rgb_array).convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=max(30, min(95, int(quality))), optimize=False)
    return buf.getvalue()


def generate_synthetic_jpeg(width: int, height: int, quality: int = 75, frame_id: int = 0) -> bytes:
    """Create a lightweight synthetic JPEG frame for CI/offline diagnostics."""
    img = Image.new("RGB", (width, height), (18, 32, 54))
    draw = ImageDraw.Draw(img)
    draw.rectangle([(12, 12), (width - 12, height - 12)], outline=(56, 189, 248), width=2)
    draw.text((24, 24), f"SignCam RPi4 OV5647 {width}x{height} #{frame_id}", fill=(224, 242, 254))
    return encode_rgb_to_jpeg(img, quality=quality)


class CameraService:
    """Background Latest-Frame camera producer eliminating queued frame lag."""

    def __init__(
        self,
        config: CameraPovConfig = CameraPovConfig(),
        backend: str = "auto",
        frame_provider: Optional[Callable[[], bytes]] = None,
    ) -> None:
        self.config = config
        self.requested_backend = backend
        self.active_backend = "uninitialized"
        self.last_error: Optional[str] = None
        self._frame_provider = frame_provider
        self._lock = threading.Lock()
        self._latest_jpeg: Optional[bytes] = None
        self._latest_ts: float = 0.0
        self._frame_count: int = 0
        self._running = False
        self._thread: Optional[threading.Thread] = None
        self._picam = None
        self._cv_cap = None

    @property
    def is_ready(self) -> bool:
        return self._running or self._latest_jpeg is not None

    def start(self) -> str:
        """Start capture backend (Picamera2 -> OpenCV V4L2 -> synthetic fallback)."""
        if self._running:
            return self.active_backend

        if self._frame_provider is not None:
            self.active_backend = "custom"
        elif self.requested_backend in ("auto", "picamera2") and Picamera2 is not None:
            try:
                self._init_picamera2()
            except Exception as exc:
                self.last_error = f"picamera2 init failed: {exc}"
                if self.requested_backend == "auto" and cv2 is not None:
                    self._init_opencv()
                else:
                    self.active_backend = "synthetic"
        elif self.requested_backend in ("auto", "opencv") and cv2 is not None:
            try:
                self._init_opencv()
            except Exception as exc:
                self.last_error = f"opencv init failed: {exc}"
                self.active_backend = "synthetic"
        else:
            self.active_backend = "synthetic"

        self._running = True
        self._capture_once()
        self._thread = threading.Thread(target=self._capture_loop, name="ov5647-capture", daemon=True)
        self._thread.start()
        return self.active_backend

    def stop(self) -> None:
        """Stop capture thread and release camera handles cleanly."""
        self._running = False
        if self._thread is not None:
            self._thread.join(timeout=1.5)
            self._thread = None
        if self._picam is not None:
            try:
                self._picam.stop()
                self._picam.close()
            except Exception:
                pass
            self._picam = None
        if self._cv_cap is not None:
            try:
                self._cv_cap.release()
            except Exception:
                pass
            self._cv_cap = None

    def _init_picamera2(self) -> None:  # pragma: no cover (hardware Linux only)
        cam = Picamera2()
        cfg = cam.create_video_configuration(
            main={"size": (self.config.width, self.config.height), "format": "RGB888"},
            controls={"FrameRate": float(self.config.target_fps)},
        )
        cam.configure(cfg)
        cam.start()
        self._picam = cam
        self.active_backend = "picamera2"

    def _init_opencv(self) -> None:
        cap = cv2.VideoCapture(0)
        if not cap or not cap.isOpened():
            if cap:
                cap.release()
            self.active_backend = "synthetic"
            return
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, self.config.width)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, self.config.height)
        cap.set(cv2.CAP_PROP_FPS, self.config.target_fps)
        self._cv_cap = cap
        self.active_backend = "opencv"

    def _capture_once(self) -> bytes:
        if self._frame_provider is not None:
            jpeg = self._frame_provider()
        elif self.active_backend == "picamera2" and self._picam is not None:  # pragma: no cover
            rgb = self._picam.capture_array("main")
            if self.config.vflip:
                rgb = rgb[::-1, :, :]
            if self.config.hflip:
                rgb = rgb[:, ::-1, :]
            jpeg = encode_rgb_to_jpeg(rgb, self.config.jpeg_quality)
        elif self.active_backend == "opencv" and self._cv_cap is not None:
            ok, bgr = self._cv_cap.read()
            if ok and bgr is not None:
                if self.config.vflip and self.config.hflip:
                    bgr = cv2.flip(bgr, -1)
                elif self.config.vflip:
                    bgr = cv2.flip(bgr, 0)
                elif self.config.hflip:
                    bgr = cv2.flip(bgr, 1)
                ok_enc, enc = cv2.imencode(
                    ".jpg", bgr, [int(cv2.IMWRITE_JPEG_QUALITY), self.config.jpeg_quality]
                )
                jpeg = enc.tobytes() if ok_enc else generate_synthetic_jpeg(
                    self.config.width, self.config.height, self.config.jpeg_quality, self._frame_count
                )
            else:
                jpeg = generate_synthetic_jpeg(
                    self.config.width, self.config.height, self.config.jpeg_quality, self._frame_count
                )
        else:
            jpeg = generate_synthetic_jpeg(
                self.config.width, self.config.height, self.config.jpeg_quality, self._frame_count
            )

        with self._lock:
            self._latest_jpeg = jpeg
            self._latest_ts = time.monotonic()
            self._frame_count += 1
        return jpeg

    def _capture_loop(self) -> None:
        interval = max(1.0 / max(self.config.target_fps, 1.0), 0.012)
        while self._running:
            t0 = time.monotonic()
            try:
                self._capture_once()
            except Exception:
                time.sleep(0.05)
            elapsed = time.monotonic() - t0
            sleep_for = interval - elapsed
            if sleep_for > 0:
                time.sleep(sleep_for)

    def get_latest_jpeg(self) -> bytes:
        """Return the freshest JPEG frame immediately (Zero-Lag PULL model)."""
        with self._lock:
            if self._latest_jpeg is not None:
                return self._latest_jpeg
        return self._capture_once()

    def get_stats(self) -> dict:
        with self._lock:
            return {
                "ready": self.is_ready,
                "backend": self.active_backend,
                "sensor": self.config.sensor_name,
                "resolution": f"{self.config.width}x{self.config.height}",
                "target_fps": self.config.target_fps,
                "aspect": self.config.sensor_mode_aspect,
                "frames_captured": self._frame_count,
                "last_frame_bytes": len(self._latest_jpeg) if self._latest_jpeg else 0,
                "hardware_detected": self.active_backend in ("picamera2", "opencv"),
                "error": self.last_error,
            }
