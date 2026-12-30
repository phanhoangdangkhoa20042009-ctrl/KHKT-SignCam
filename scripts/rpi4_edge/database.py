"""Local SQLite WAL Database for Raspberry Pi 4 Model B (4GB) + Camera OV5647 Edge Daemon.

100% Local-Only (KHKT Privacy Standard):
- Stores hardware profile (OV5647 4:3 Full FoV, SPI0 ST7735, I2S INMP441/MAX98357A)
- Stores VSL lecture lessons & video metadata synced with the Web curriculum
- Stores 35x162 VSL sign sequences (POV & Observer) with bidirectional timestamp sync
- Stores device telemetry and ephemeral session logs (with instant privacy wipe)
"""

from __future__ import annotations

import json
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

from .config import Rpi4EdgeConfig

ALLOWED_43_MODES = {(320, 240), (640, 480), (1296, 972), (2592, 1944)}
MAX_SEQUENCE_FRAMES = 120
MAX_FEATURE_DIM = 256


def _now_ms() -> int:
    return int(time.time() * 1000)


def _validate_sequence(seq: Any) -> List[List[float]]:
    if not isinstance(seq, list) or not (1 <= len(seq) <= MAX_SEQUENCE_FRAMES):
        raise ValueError("Sign sample sequence must be a non-empty 2D list (1..120 frames).")
    first = seq[0]
    if not isinstance(first, list) or not (11 <= len(first) <= MAX_FEATURE_DIM):
        raise ValueError("Sign sample frame vector must have 11..256 numeric features.")
    dim = len(first)
    out: List[List[float]] = []
    for row in seq:
        if not isinstance(row, list) or len(row) != dim:
            raise ValueError("Inconsistent feature dimension across frames.")
        out.append([round(float(v), 5) for v in row])
    return out


class Rpi4EdgeDatabase:
    """Thread-safe SQLite WAL persistence layer for SignCam RPi4B Edge."""

    def __init__(
        self,
        db_path: str | Path = "data/rpi4_edge.sqlite3",
        default_config: Optional[Rpi4EdgeConfig] = None,
    ) -> None:
        self.db_path = str(db_path)
        self._cfg = default_config or Rpi4EdgeConfig()
        self._lock = threading.RLock()
        if self.db_path != ":memory:":
            Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._init_schema()

    def _init_schema(self) -> None:
        with self._lock:
            cur = self._conn.cursor()
            if self.db_path != ":memory:":
                cur.execute("PRAGMA journal_mode=WAL;")
            cur.execute("PRAGMA synchronous=NORMAL;")
            cur.execute("PRAGMA foreign_keys=ON;")
            cur.executescript(
                """
                CREATE TABLE IF NOT EXISTS device_profiles (
                    profile_id TEXT PRIMARY KEY,
                    board_model TEXT NOT NULL,
                    soc_model TEXT NOT NULL,
                    camera_sensor TEXT NOT NULL,
                    cam_width INTEGER NOT NULL,
                    cam_height INTEGER NOT NULL,
                    cam_fps REAL NOT NULL,
                    jpeg_quality INTEGER NOT NULL,
                    hflip INTEGER NOT NULL,
                    vflip INTEGER NOT NULL,
                    spi_pins_json TEXT NOT NULL,
                    i2s_pins_json TEXT NOT NULL,
                    speaker_volume REAL NOT NULL,
                    static_ip TEXT NOT NULL,
                    mdns_host TEXT NOT NULL,
                    updated_at_ms INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS vsl_lessons (
                    id TEXT PRIMARY KEY,
                    sign_key TEXT NOT NULL,
                    title_vi TEXT NOT NULL,
                    category TEXT NOT NULL DEFAULT '',
                    youtube_id TEXT NOT NULL DEFAULT '',
                    video_url TEXT NOT NULL DEFAULT '',
                    start_sec REAL,
                    end_sec REAL,
                    has_template INTEGER NOT NULL DEFAULT 0,
                    updated_at_ms INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS vsl_sign_samples (
                    id TEXT PRIMARY KEY,
                    label TEXT NOT NULL,
                    title TEXT NOT NULL,
                    spoken_vi TEXT NOT NULL,
                    mode TEXT NOT NULL CHECK(mode IN ('pov', 'observer')),
                    cluster TEXT NOT NULL DEFAULT '',
                    source TEXT NOT NULL DEFAULT 'custom',
                    is_custom INTEGER NOT NULL DEFAULT 1,
                    frame_count INTEGER NOT NULL,
                    feature_dim INTEGER NOT NULL,
                    sequence_json TEXT NOT NULL,
                    updated_at_ms INTEGER NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_sign_samples_mode_updated
                    ON vsl_sign_samples(mode, updated_at_ms);

                CREATE TABLE IF NOT EXISTS device_telemetry (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    recorded_at_ms INTEGER NOT NULL,
                    fps REAL NOT NULL DEFAULT 0,
                    backend TEXT NOT NULL DEFAULT 'unknown',
                    cpu_temp_c REAL,
                    botmode INTEGER NOT NULL DEFAULT 0,
                    extra_json TEXT NOT NULL DEFAULT '{}'
                );

                CREATE TABLE IF NOT EXISTS translation_sessions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at_ms INTEGER NOT NULL,
                    mode TEXT NOT NULL DEFAULT 'pov',
                    gloss_json TEXT NOT NULL DEFAULT '[]',
                    sentence_vi TEXT NOT NULL DEFAULT '',
                    confidence REAL NOT NULL DEFAULT 0
                );
                """
            )
            self._seed_default_profile(cur)
            self._conn.commit()

    def _seed_default_profile(self, cur: sqlite3.Cursor) -> None:
        row = cur.execute("SELECT profile_id FROM device_profiles WHERE profile_id = 'default'").fetchone()
        if row is not None:
            return
        cfg = self._cfg
        spi_json = json.dumps(
            {
                "sclk": cfg.display.sclk_bcm,
                "mosi": cfg.display.mosi_bcm,
                "ce0": cfg.display.ce0_bcm,
                "dc": cfg.display.dc_bcm,
                "rst": cfg.display.rst_bcm,
            }
        )
        i2s_json = json.dumps(
            {
                "bclk": cfg.audio.bclk_bcm,
                "lrclk": cfg.audio.lrclk_bcm,
                "mic_din": cfg.audio.mic_din_bcm,
                "spk_dout": cfg.audio.spk_dout_bcm,
            }
        )
        cur.execute(
            """
            INSERT INTO device_profiles (
                profile_id, board_model, soc_model, camera_sensor,
                cam_width, cam_height, cam_fps, jpeg_quality, hflip, vflip,
                spi_pins_json, i2s_pins_json, speaker_volume, static_ip, mdns_host, updated_at_ms
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "default",
                cfg.board_model,
                cfg.soc_model,
                cfg.camera.sensor_name,
                cfg.camera.width,
                cfg.camera.height,
                cfg.camera.target_fps,
                cfg.camera.jpeg_quality,
                1 if cfg.camera.hflip else 0,
                1 if cfg.camera.vflip else 0,
                spi_json,
                i2s_json,
                cfg.audio.default_volume,
                cfg.static_ap_ip,
                cfg.mdns_hostname,
                _now_ms(),
            ),
        )

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    def get_health(self) -> Dict[str, Any]:
        with self._lock:
            tables = (
                "device_profiles",
                "vsl_lessons",
                "vsl_sign_samples",
                "device_telemetry",
                "translation_sessions",
            )
            counts = {
                t: int(self._conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0])
                for t in tables
            }
            mode = str(self._conn.execute("PRAGMA journal_mode;").fetchone()[0])
            return {"ok": True, "db_path": self.db_path, "journal_mode": mode, "counts": counts}

    def check_integrity(self) -> Dict[str, Any]:
        """Run SQLite PRAGMA integrity_check and return WAL & lesson seeding status."""
        with self._lock:
            integrity = str(self._conn.execute("PRAGMA integrity_check;").fetchone()[0])
            health = self.get_health()
            is_wal = health["journal_mode"].lower() == "wal" or self.db_path == ":memory:"
            lessons_count = int(health["counts"].get("vsl_lessons", 0))
            return {
                "ok": integrity.lower() == "ok" and is_wal,
                "integrity": integrity,
                "journal_mode": health["journal_mode"],
                "db_path": self.db_path,
                "lessons_count": lessons_count,
                "counts": health["counts"],
            }

    def get_device_profile(self) -> Dict[str, Any]:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM device_profiles WHERE profile_id = 'default'"
            ).fetchone()
            data = dict(row)
            data["spi_pins"] = json.loads(data.pop("spi_pins_json"))
            data["i2s_pins"] = json.loads(data.pop("i2s_pins_json"))
            data["hflip"] = bool(data["hflip"])
            data["vflip"] = bool(data["vflip"])
            return data

    def update_device_profile(self, patch: Dict[str, Any]) -> Dict[str, Any]:
        if not isinstance(patch, dict):
            raise ValueError("Device config patch must be a JSON object.")
        current = self.get_device_profile()
        width = int(patch.get("cam_width", current["cam_width"]))
        height = int(patch.get("cam_height", current["cam_height"]))
        if (width, height) == (1920, 1080) or (width, height) not in ALLOWED_43_MODES:
            raise ValueError(
                f"OV5647 resolution {width}x{height} rejected: must preserve 4:3 Full FoV "
                "(640x480@58.9fps or 1296x972@46fps)."
            )
        fps = max(5.0, min(90.0, float(patch.get("cam_fps", current["cam_fps"]))))
        jpeg_q = max(30, min(95, int(patch.get("jpeg_quality", current["jpeg_quality"]))))
        vol = max(0.0, min(1.0, float(patch.get("speaker_volume", current["speaker_volume"]))))
        hflip = 1 if bool(patch.get("hflip", current["hflip"])) else 0
        vflip = 1 if bool(patch.get("vflip", current["vflip"])) else 0

        with self._lock:
            self._conn.execute(
                """
                UPDATE device_profiles
                SET cam_width = ?, cam_height = ?, cam_fps = ?, jpeg_quality = ?,
                    speaker_volume = ?, hflip = ?, vflip = ?, updated_at_ms = ?
                WHERE profile_id = 'default'
                """,
                (width, height, fps, jpeg_q, vol, hflip, vflip, _now_ms()),
            )
            self._conn.commit()
        return self.get_device_profile()

    def upsert_lessons(self, lessons: Sequence[Dict[str, Any]]) -> int:
        count = 0
        ts = _now_ms()
        with self._lock:
            for item in lessons:
                if not isinstance(item, dict):
                    continue
                lid = str(item.get("id") or "").strip()
                skey = str(item.get("sign_key") or item.get("signKey") or lid).strip()
                title = str(item.get("title_vi") or item.get("title") or skey).strip()
                if not lid or not skey:
                    continue
                self._conn.execute(
                    """
                    INSERT INTO vsl_lessons (
                        id, sign_key, title_vi, category, youtube_id, video_url,
                        start_sec, end_sec, has_template, updated_at_ms
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        sign_key = excluded.sign_key,
                        title_vi = excluded.title_vi,
                        category = excluded.category,
                        youtube_id = excluded.youtube_id,
                        video_url = excluded.video_url,
                        start_sec = excluded.start_sec,
                        end_sec = excluded.end_sec,
                        has_template = excluded.has_template,
                        updated_at_ms = excluded.updated_at_ms
                    """,
                    (
                        lid[:120],
                        skey[:120],
                        title[:200],
                        str(item.get("category") or item.get("topic") or "")[:120],
                        str(item.get("youtube_id") or item.get("youtubeId") or "")[:32],
                        str(item.get("video_url") or item.get("videoUrl") or "")[:300],
                        float(item["start_sec"]) if item.get("start_sec") is not None else None,
                        float(item["end_sec"]) if item.get("end_sec") is not None else None,
                        1 if item.get("has_template", False) else 0,
                        int(item.get("updated_at_ms") or ts),
                    ),
                )
                count += 1
            self._conn.commit()
        return count

    def list_lessons(self, category: Optional[str] = None) -> List[Dict[str, Any]]:
        with self._lock:
            if category:
                rows = self._conn.execute(
                    "SELECT * FROM vsl_lessons WHERE category = ? ORDER BY id", (category,)
                ).fetchall()
            else:
                rows = self._conn.execute("SELECT * FROM vsl_lessons ORDER BY id").fetchall()
            out = []
            for r in rows:
                d = dict(r)
                d["has_template"] = bool(d["has_template"])
                out.append(d)
            return out

    def upsert_sign_sample(self, sample: Dict[str, Any]) -> bool:
        if not isinstance(sample, dict):
            raise ValueError("Sign sample must be an object.")
        sid = str(sample.get("id") or "").strip()
        label = str(sample.get("label") or "").strip()
        if not sid or not label:
            raise ValueError("Sign sample requires non-empty 'id' and 'label'.")
        raw_mode = str(sample.get("mode") or sample.get("cameraView") or "pov").lower()
        mode = "observer" if "obs" in raw_mode else "pov"
        title = str(sample.get("title") or sample.get("label_vi") or label).strip()
        spoken_vi = str(sample.get("spoken_vi") or sample.get("spokenVi") or title).strip()
        cluster = str(sample.get("cluster") or "")[:64]
        source = str(sample.get("source") or "custom")[:64]
        is_custom = 1 if sample.get("isCustom", True) else 0
        updated_ms = int(sample.get("updated_at_ms") or sample.get("updatedAtMs") or _now_ms())
        seq = _validate_sequence(sample.get("sequence"))

        with self._lock:
            existing = self._conn.execute(
                "SELECT updated_at_ms FROM vsl_sign_samples WHERE id = ?", (sid,)
            ).fetchone()
            if existing is not None and int(existing["updated_at_ms"]) > updated_ms:
                return False
            self._conn.execute(
                """
                INSERT INTO vsl_sign_samples (
                    id, label, title, spoken_vi, mode, cluster, source, is_custom,
                    frame_count, feature_dim, sequence_json, updated_at_ms
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    label = excluded.label,
                    title = excluded.title,
                    spoken_vi = excluded.spoken_vi,
                    mode = excluded.mode,
                    cluster = excluded.cluster,
                    source = excluded.source,
                    is_custom = excluded.is_custom,
                    frame_count = excluded.frame_count,
                    feature_dim = excluded.feature_dim,
                    sequence_json = excluded.sequence_json,
                    updated_at_ms = excluded.updated_at_ms
                """,
                (
                    sid[:140],
                    label[:120],
                    title[:200],
                    spoken_vi[:200],
                    mode,
                    cluster,
                    source,
                    is_custom,
                    len(seq),
                    len(seq[0]),
                    json.dumps(seq, separators=(",", ":")),
                    updated_ms,
                ),
            )
            self._conn.commit()
            return True

    def list_sign_samples(
        self,
        mode: Optional[str] = None,
        since_ms: int = 0,
        limit: int = 500,
    ) -> List[Dict[str, Any]]:
        lim = max(1, min(2000, int(limit)))
        with self._lock:
            if mode in ("pov", "observer"):
                rows = self._conn.execute(
                    """
                    SELECT * FROM vsl_sign_samples
                    WHERE mode = ? AND updated_at_ms >= ?
                    ORDER BY updated_at_ms DESC LIMIT ?
                    """,
                    (mode, int(since_ms), lim),
                ).fetchall()
            else:
                rows = self._conn.execute(
                    """
                    SELECT * FROM vsl_sign_samples
                    WHERE updated_at_ms >= ?
                    ORDER BY updated_at_ms DESC LIMIT ?
                    """,
                    (int(since_ms), lim),
                ).fetchall()

            result: List[Dict[str, Any]] = []
            for r in rows:
                result.append(
                    {
                        "id": r["id"],
                        "label": r["label"],
                        "title": r["title"],
                        "spokenVi": r["spoken_vi"],
                        "cameraView": r["mode"],
                        "featureLayout": r["mode"],
                        "cluster": r["cluster"],
                        "source": r["source"],
                        "isCustom": bool(r["is_custom"]),
                        "updated_at_ms": int(r["updated_at_ms"]),
                        "sequence": json.loads(r["sequence_json"]),
                    }
                )
            return result

    def delete_sign_sample(self, sample_id: str) -> bool:
        with self._lock:
            cur = self._conn.execute("DELETE FROM vsl_sign_samples WHERE id = ?", (str(sample_id),))
            self._conn.commit()
            return cur.rowcount > 0

    def sync_sign_samples(
        self,
        client_samples: Sequence[Dict[str, Any]],
        mode: Optional[str] = None,
        since_ms: int = 0,
    ) -> Dict[str, Any]:
        accepted = 0
        skipped_older = 0
        norm_mode = "observer" if mode == "observer" else ("pov" if mode == "pov" else None)
        for item in client_samples[:500]:
            payload = dict(item)
            if norm_mode and not payload.get("mode") and not payload.get("cameraView"):
                payload["mode"] = norm_mode
            if self.upsert_sign_sample(payload):
                accepted += 1
            else:
                skipped_older += 1
        server_samples = self.list_sign_samples(mode=norm_mode, since_ms=since_ms, limit=1000)
        return {
            "ok": True,
            "accepted": accepted,
            "skipped_older": skipped_older,
            "server_samples": server_samples,
            "synced_at_ms": _now_ms(),
        }

    def record_telemetry(self, entry: Dict[str, Any]) -> int:
        with self._lock:
            extra = {
                k: v
                for k, v in entry.items()
                if k not in ("fps", "backend", "cpu_temp_c", "botmode")
            }
            cur = self._conn.execute(
                """
                INSERT INTO device_telemetry (recorded_at_ms, fps, backend, cpu_temp_c, botmode, extra_json)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    _now_ms(),
                    float(entry.get("fps") or 0.0),
                    str(entry.get("backend") or "unknown")[:48],
                    float(entry["cpu_temp_c"]) if entry.get("cpu_temp_c") is not None else None,
                    1 if entry.get("botmode") else 0,
                    json.dumps(extra, ensure_ascii=False),
                ),
            )
            self._conn.commit()
            return int(cur.lastrowid)

    def list_telemetry(self, limit: int = 50) -> List[Dict[str, Any]]:
        lim = max(1, min(500, int(limit)))
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM device_telemetry ORDER BY id DESC LIMIT ?", (lim,)
            ).fetchall()
            out = []
            for r in rows:
                d = dict(r)
                d["botmode"] = bool(d["botmode"])
                d["extra"] = json.loads(d.pop("extra_json"))
                out.append(d)
            return out

    def record_session(self, entry: Dict[str, Any]) -> int:
        tokens = entry.get("gloss_tokens") or []
        if not isinstance(tokens, list):
            tokens = []
        with self._lock:
            cur = self._conn.execute(
                """
                INSERT INTO translation_sessions (created_at_ms, mode, gloss_json, sentence_vi, confidence)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    _now_ms(),
                    "observer" if str(entry.get("mode", "")).lower() == "observer" else "pov",
                    json.dumps([str(t)[:80] for t in tokens[:50]], ensure_ascii=False),
                    str(entry.get("sentence_vi") or "")[:300],
                    max(0.0, min(1.0, float(entry.get("confidence") or 0.0))),
                ),
            )
            self._conn.commit()
            return int(cur.lastrowid)

    def list_sessions(self, limit: int = 50) -> List[Dict[str, Any]]:
        lim = max(1, min(200, int(limit)))
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM translation_sessions ORDER BY id DESC LIMIT ?", (lim,)
            ).fetchall()
            out = []
            for r in rows:
                d = dict(r)
                d["gloss_tokens"] = json.loads(d.pop("gloss_json"))
                out.append(d)
            return out

    def clear_sessions(self) -> int:
        with self._lock:
            cur = self._conn.execute("DELETE FROM translation_sessions")
            self._conn.commit()
            return int(cur.rowcount)

    def seed_curriculum_if_empty(
        self,
        seed_path: str | Path = "data/processed/web_curriculum_db_seed.json",
    ) -> int:
        """Auto-seed Web VSL curriculum lessons into SQLite if `vsl_lessons` is currently empty."""
        p = Path(seed_path)
        if not p.exists():
            return 0
        with self._lock:
            cnt = int(self._conn.execute("SELECT COUNT(*) FROM vsl_lessons").fetchone()[0])
            if cnt > 0:
                return 0
        data = json.loads(p.read_text(encoding="utf-8"))
        lessons = data.get("lessons", data) if isinstance(data, dict) else data
        if not isinstance(lessons, list):
            return 0
        return self.upsert_lessons(lessons)
