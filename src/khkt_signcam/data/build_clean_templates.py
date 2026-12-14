"""
Clean Real VSL Template Builder (`public/models/vsl_clean_templates.json`).

Replaces the corrupted FaceMesh `real_vsl_templates.json` (M3) WITHOUT deleting it,
using ONLY clean MediaPipe-extracted sequences from the strict `train` split
(`data/processed/online_vsl_train.npz`, verified signer-disjoint & video-disjoint from `val`/`test`).

Produces compact (~1-2 MB) JSON containing both:
- `observer`: clean 162-dim `observer_162` MediaPipe sequences (length 35)
- `pov`: downward-pitch (45 deg canonical, plus optional 35/55 deg) `pov_162` perspective-projected templates
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Sequence

import numpy as np

from src.khkt_signcam.data.pov_projection import convert_observer_seq_to_pov


def _round_seq(seq: np.ndarray, decimals: int = 4) -> List[List[float]]:
    """Round (T, D) array compactly in Python float so float32 repr artifacts don't bloat JSON."""
    arr = np.nan_to_num(np.asarray(seq, dtype=np.float64), nan=0.0, posinf=0.0, neginf=0.0)
    out: List[List[float]] = []
    for row in arr.tolist():
        out.append([0 if abs(v) < 10.0 ** (-decimals - 1) else round(v, decimals) for v in row])
    return out


def verify_train_only_disjoint(
    train_npz: Path,
    val_npz: Path,
    test_npz: Path,
) -> Dict[str, Any]:
    with np.load(train_npz, allow_pickle=False) as tr, \
         np.load(val_npz, allow_pickle=False) as va, \
         np.load(test_npz, allow_pickle=False) as te:
        tr_s = set(str(x) for x in tr["signer_ids"].tolist())
        va_s = set(str(x) for x in va["signer_ids"].tolist())
        te_s = set(str(x) for x in te["signer_ids"].tolist())
        tr_v = set(str(x) for x in tr["video_ids"].tolist())
        va_v = set(str(x) for x in va["video_ids"].tolist())
        te_v = set(str(x) for x in te["video_ids"].tolist())

    holdout_s = va_s | te_s
    holdout_v = va_v | te_v
    if tr_s & holdout_s:
        raise RuntimeError(f"Signer leakage detected between train and holdout: {sorted(tr_s & holdout_s)}")
    if tr_v & holdout_v:
        raise RuntimeError(f"Video leakage detected between train and holdout: {sorted(tr_v & holdout_v)}")

    return {
        "train_signers": sorted(tr_s),
        "excluded_val_signers": sorted(va_s),
        "excluded_test_signers": sorted(te_s),
        "train_videos": len(tr_v),
        "signer_disjoint": True,
        "video_disjoint": True,
    }


def build_clean_templates(
    train_npz: Path = Path("data/processed/online_vsl_train.npz"),
    val_npz: Path = Path("data/processed/online_vsl_val.npz"),
    test_npz: Path = Path("data/processed/online_vsl_test.npz"),
    metadata_json: Path = Path("data/processed/online_vsl_metadata.json"),
    output_json: Path = Path("public/models/vsl_clean_templates.json"),
    pov_pitches_deg: Sequence[float] = (45.0,),
    decimals: int = 4,
    extra_train_records: Sequence[Dict[str, Any]] = (),
) -> Dict[str, Any]:
    proof = verify_train_only_disjoint(train_npz, val_npz, test_npz)
    meta = json.loads(metadata_json.read_text(encoding="utf-8"))

    sorted_ids = sorted(meta.keys(), key=lambda k: int(k))
    class_list = [
        {
            "class_index": int(k),
            "name": str(meta[k]["name"]),
            "label_vi": str(meta[k].get("label_vi", meta[k]["name"])),
        }
        for k in sorted_ids
    ]
    name_to_vi = {c["name"]: c["label_vi"] for c in class_list}
    name_to_idx = {c["name"]: c["class_index"] for c in class_list}

    with np.load(train_npz, allow_pickle=False) as tr:
        seqs = tr["sequences"].astype(np.float32)
        labels = tr["labels"].astype(np.int64)
        label_names = [str(x) for x in tr["label_names"].tolist()]
        video_ids = [str(x) for x in tr["video_ids"].tolist()]
        signer_ids = [str(x) for x in tr["signer_ids"].tolist()]

    observer_templates: List[Dict[str, Any]] = []
    pov_templates: List[Dict[str, Any]] = []

    for idx in range(len(labels)):
        seq = seqs[idx]
        lbl = label_names[idx]
        cls_idx = int(labels[idx])
        vid = video_ids[idx]
        sid = signer_ids[idx]
        label_vi = name_to_vi.get(lbl, lbl)

        observer_templates.append({
            "id": f"obs_clean_{lbl}_{idx:03d}",
            "class_index": cls_idx,
            "label": lbl,
            "label_vi": label_vi,
            "split": "train_only",
            "camera_view": "observer",
            "featureLayout": "observer_162",
            "signer_id": sid,
            "video_id": vid,
            "sequence": _round_seq(seq, decimals=decimals),
        })

        for pitch in pov_pitches_deg:
            pov_seq = convert_observer_seq_to_pov(
                seq,
                pitch_deg=float(pitch),
                yaw_deg=0.0,
                roll_deg=0.0,
                ego_mirror=True,
                auto_mirror_single_left=True,
            )
            pov_templates.append({
                "id": f"pov{int(round(pitch))}_clean_{lbl}_{idx:03d}",
                "class_index": cls_idx,
                "label": lbl,
                "label_vi": label_vi,
                "split": "train_only",
                "camera_view": "pov",
                "pov_pitch_deg": float(pitch),
                "featureLayout": "pov_162",
                "signer_id": sid,
                "video_id": vid,
                "sequence": _round_seq(pov_seq, decimals=decimals),
            })

    # Optional extra disjoint train records (e.g. newly harvested YouTube clips passing Gate 3)
    for e_idx, rec in enumerate(extra_train_records):
        seq = np.asarray(rec["sequence"], dtype=np.float32)
        if seq.shape != (35, 162):
            continue
        lbl = str(rec["label"])
        sid = str(rec["signer_id"])
        vid = str(rec["video_id"])
        if sid in set(proof["excluded_val_signers"]) | set(proof["excluded_test_signers"]):
            raise RuntimeError(f"Refusing extra train record with holdout signer {sid}")
        cls_idx = name_to_idx.get(lbl, -1)
        label_vi = str(rec.get("label_vi", name_to_vi.get(lbl, lbl)))
        observer_templates.append({
            "id": f"obs_yt_{lbl}_{e_idx:03d}",
            "class_index": cls_idx,
            "label": lbl,
            "label_vi": label_vi,
            "split": "train_only",
            "camera_view": "observer",
            "featureLayout": "observer_162",
            "signer_id": sid,
            "video_id": vid,
            "sequence": _round_seq(seq, decimals=decimals),
        })
        for pitch in pov_pitches_deg:
            pov_seq = convert_observer_seq_to_pov(seq, pitch_deg=float(pitch))
            pov_templates.append({
                "id": f"pov{int(round(pitch))}_yt_{lbl}_{e_idx:03d}",
                "class_index": cls_idx,
                "label": lbl,
                "label_vi": label_vi,
                "split": "train_only",
                "camera_view": "pov",
                "pov_pitch_deg": float(pitch),
                "featureLayout": "pov_162",
                "signer_id": sid,
                "video_id": vid,
                "sequence": _round_seq(pov_seq, decimals=decimals),
            })

    payload = {
        "metadata": {
            "version": "1.0.0-clean-mediapipe",
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "split": "train_only",
            "signer_disjoint": True,
            "video_disjoint": True,
            "featureLayout": {
                "observer": "observer_162",
                "pov": "pov_162",
            },
            "seqLen": 35,
            "featureDim": 162,
            "precisionDecimals": decimals,
            "numClasses": len(class_list),
            "observerTemplateCount": len(observer_templates),
            "povTemplateCount": len(pov_templates),
            "povPitchAnglesDeg": [float(p) for p in pov_pitches_deg],
            "trainSigners": proof["train_signers"],
            "excludedHoldoutSigners": sorted(set(proof["excluded_val_signers"]) | set(proof["excluded_test_signers"])),
            "source": "data/processed/online_vsl_train.npz (clean MediaPipe Hand+Pose, zero FaceMesh M3 corruption)",
            "replaces": "public/models/real_vsl_templates.json (kept on disk for backward compat; known M3 hand corruption)",
            "classes": class_list,
        },
        "observer": observer_templates,
        "pov": pov_templates,
    }

    output_json.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    output_json.write_text(raw, encoding="utf-8")
    size_bytes = output_json.stat().st_size
    return {
        "output_path": str(output_json.as_posix()),
        "size_bytes": size_bytes,
        "size_mb": round(size_bytes / (1024 * 1024), 3),
        "num_classes": len(class_list),
        "observer_templates": len(observer_templates),
        "pov_templates": len(pov_templates),
        "split": "train_only",
        "signer_disjoint": True,
        "video_disjoint": True,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Build clean MediaPipe Observer+POV VSL templates")
    parser.add_argument("--output", default="public/models/vsl_clean_templates.json")
    parser.add_argument("--decimals", type=int, default=4)
    parser.add_argument("--pitches", nargs="+", type=float, default=[45.0])
    args = parser.parse_args()
    summary = build_clean_templates(
        output_json=Path(args.output),
        pov_pitches_deg=args.pitches,
        decimals=args.decimals,
    )
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
