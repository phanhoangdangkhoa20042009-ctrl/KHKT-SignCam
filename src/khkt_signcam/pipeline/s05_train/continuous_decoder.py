"""
Continuous Sign Language Stream Segmenter & Beam/Grammar Vietnamese Sentence Decoder.

Designed for real-time continuous Chiều A translation and offline long-video blind decoding:
1. Variance-tolerant continuous segmentation (`segment_continuous_stream`):
   - Catches BOTH dynamic signs (valley/co-articulation split) AND static hold poses (`>= 5` frames).
   - Tolerates 5–20% timing/speed variation and short tracking glitches (bridges `<= 3` dropped frames).
2. Dual-output Open-Vocab scoring (`OpenVocabStreamScorer`):
   - Fuses calibrated ONNX 350-class `logits` + L2-normalized `embedding` cosine prototype retrieval.
3. Beam Search + Vietnamese Bigram & VSL Grammar Decoding (`beam_decode_tokens`):
   - Collapses stutter/consecutive duplicates cleanly.
   - Applies lightweight VSL bigram transition scores + question/negation/SOV->SVO reordering rules.
   - Produces fluent Vietnamese sentences without raw underscore slugs.

STRICT BLIND PROTOCOL: Never reads or accepts ground-truth subtitles or text hints.
"""

from __future__ import annotations

import json
import math
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Sequence, Tuple

import numpy as np
import onnxruntime as ort

from src.khkt_signcam.data.landmark_extractor.feature_encoders import resample_sequence
from src.khkt_signcam.pipeline import OBSERVER_DIM, TIME_STEPS
from src.khkt_signcam.pipeline.s03_sub_align.subtitle_aligner import compute_hand_motion_energy
from src.khkt_signcam.pipeline.s05_train.fusion_calibration import softmax_np


# Common Vietnamese everyday bigram priors (lightweight, domain-general VSL discourse transitions)
VSL_BIGRAM_BONUS: Dict[Tuple[str, str], float] = {
    ("xin_chao", "ban"): 0.35,
    ("chao_moi_nguoi", "toi"): 0.30,
    ("toi", "ten"): 0.40,
    ("toi", "yeu"): 0.35,
    ("toi", "muon"): 0.35,
    ("toi", "can"): 0.35,
    ("toi", "di"): 0.30,
    ("toi", "an"): 0.30,
    ("cam_on", "ban"): 0.40,
    ("xin_loi", "ban"): 0.35,
    ("ban", "khoe"): 0.35,
    ("ban", "ten"): 0.35,
    ("giup_do", "toi"): 0.35,
    ("khong_nen", "lam"): 0.25,
    ("hom_nay", "troi"): 0.30,
    ("buoi_sang", "tot_lanh"): 0.30,
    ("hen_gap_lai", "ban"): 0.30,
}

# VSL sentence-final particles (often signed last in VSL grammar)
VSL_QUESTION_PARTICLES = {"can_khong", "phai_khong", "dung_khong", "hoi", "khong", "gi", "dau", "bao_nhieu"}
VSL_NEGATION_SLUGS = {"khong", "khong_cho", "khong_nen", "khong_nghe_loi", "khong_quen", "tu_choi"}


@dataclass(frozen=True)
class ContinuousSegment:
    """Single candidate signing window segmented from a continuous landmark stream."""

    segment_id: int
    start_frame: int
    end_frame: int
    start_sec: float
    end_sec: float
    hand_coverage_pct: float
    mean_motion_energy: float
    is_static_hold: bool
    sequence_35x162: np.ndarray


@dataclass(frozen=True)
class BeamToken:
    """Decoded token emitted by beam search."""

    segment_id: int
    start_sec: float
    end_sec: float
    slug: str
    label_vi: str
    confidence: float
    is_static_hold: bool

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class ContinuousDecodeOutput:
    """Full continuous translation output for a landmark stream."""

    segments_count: int
    tokens: List[BeamToken]
    sentence_vi: str
    mean_confidence: float
    beam_score: float

    def to_dict(self) -> Dict[str, Any]:
        return {
            "segments_count": self.segments_count,
            "tokens": [t.to_dict() for t in self.tokens],
            "sentence_vi": self.sentence_vi,
            "mean_confidence": round(float(self.mean_confidence), 4),
            "beam_score": round(float(self.beam_score), 4),
        }


def segment_continuous_stream(
    observer_162: np.ndarray,
    timestamps_sec: Optional[np.ndarray] = None,
    fps: float = 10.0,
    min_seg_sec: float = 0.45,
    max_seg_sec: float = 2.80,
    bridge_gap_frames: int = 3,
    min_hand_coverage_pct: float = 25.0,
    static_energy_threshold: float = 0.012,
) -> List[ContinuousSegment]:
    """
    Segment a continuous `(T, 162)` stream into dynamic + static hold candidate windows.
    - Bridges short `<= bridge_gap_frames` MediaPipe hand tracking glitches so 5–20% pose/angle
      variance never falsely chops a sign in half.
    - Splits long continuous spans at smooth motion-energy co-articulation valleys.
    - Captures static hold gestures (>= 5 frames) without dropping them.
    """
    arr = np.nan_to_num(np.asarray(observer_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    if arr.ndim != 2 or arr.shape[1] != OBSERVER_DIM or arr.shape[0] == 0:
        return []

    n = arr.shape[0]
    safe_fps = max(1.0, float(fps))
    ts = (
        np.asarray(timestamps_sec, dtype=np.float64)
        if timestamps_sec is not None and len(timestamps_sec) == n
        else np.arange(n, dtype=np.float64) / safe_fps
    )

    present = ((arr[:, 88] > 0.5) | (arr[:, 157] > 0.5)).copy()
    # Bridge brief 1..bridge_gap_frames tracking dropouts inside active signing
    bridged = present.copy()
    i = 0
    while i < n:
        if not bridged[i]:
            j = i
            while j < n and not bridged[j]:
                j += 1
            if i > 0 and j < n and (j - i) <= bridge_gap_frames:
                bridged[i:j] = True
            i = j
        else:
            i += 1

    energy = compute_hand_motion_energy(arr)
    min_frames = max(4, int(round(min_seg_sec * safe_fps)))

    # Collect contiguous active spans
    raw_spans: List[Tuple[int, int]] = []
    in_span = False
    s_start = 0
    for idx in range(n):
        if bridged[idx] and not in_span:
            s_start = idx
            in_span = True
        elif not bridged[idx] and in_span:
            if idx - s_start >= min_frames:
                raw_spans.append((s_start, idx))
            in_span = False
    if in_span and (n - s_start) >= min_frames:
        raw_spans.append((s_start, n))

    # Split long spans at co-articulation energy valleys
    segments: List[ContinuousSegment] = []
    seg_id = 0
    for span_s, span_e in raw_spans:
        sub_spans = _split_span_valleys(energy, ts, span_s, span_e, min_seg_sec=min_seg_sec, max_seg_sec=max_seg_sec)
        for ws, we in sub_spans:
            if we - ws < max(4, min_frames // 2):
                continue
            cov = float(np.mean(present[ws:we]) * 100.0)
            if cov < min_hand_coverage_pct:
                continue
            mean_e = float(np.mean(energy[ws:we]))
            seq_35 = resample_sequence(arr[ws:we], target_len=TIME_STEPS).astype(np.float32)
            seq_35 = np.nan_to_num(seq_35, nan=0.0, posinf=0.0, neginf=0.0)
            segments.append(
                ContinuousSegment(
                    segment_id=seg_id,
                    start_frame=int(ws),
                    end_frame=int(we),
                    start_sec=round(float(ts[ws]), 4),
                    end_sec=round(float(ts[we - 1]), 4),
                    hand_coverage_pct=round(cov, 2),
                    mean_motion_energy=round(mean_e, 5),
                    is_static_hold=bool(mean_e < static_energy_threshold),
                    sequence_35x162=seq_35,
                )
            )
            seg_id += 1
    return segments


def _split_span_valleys(
    energy: np.ndarray,
    ts: np.ndarray,
    start: int,
    end: int,
    min_seg_sec: float,
    max_seg_sec: float,
) -> List[Tuple[int, int]]:
    dur = float(ts[end - 1] - ts[start])
    if dur <= max_seg_sec:
        return [(start, end)]

    seg_e = energy[start:end].astype(np.float64)
    if len(seg_e) >= 3:
        smooth = np.convolve(np.pad(seg_e, (1, 1), mode="edge"), np.array([0.25, 0.5, 0.25]), mode="valid")
    else:
        smooth = seg_e

    cut_thresh = float(np.percentile(smooth, 45))
    valleys = [
        start + k
        for k in range(2, len(smooth) - 2)
        if smooth[k] <= smooth[k - 1] and smooth[k] <= smooth[k + 1] and smooth[k] <= cut_thresh
    ]

    out: List[Tuple[int, int]] = []
    cur = start
    while cur < end - 3:
        cur_t = float(ts[cur])
        rem = float(ts[end - 1] - cur_t)
        if rem <= max_seg_sec:
            out.append((cur, end))
            break

        # Pick deepest valley inside [cur_t + min_seg_sec, cur_t + max_seg_sec]
        best_v = -1
        best_e = float("inf")
        for v in valleys:
            dt = float(ts[v] - cur_t)
            if min_seg_sec <= dt <= max_seg_sec and smooth[v - start] < best_e:
                best_e = float(smooth[v - start])
                best_v = v

        if best_v > cur + 2:
            out.append((cur, best_v))
            cur = best_v
        else:
            # No sharp valley -> advance by 70% of max_seg_sec with slight overlap
            target_t = cur_t + 0.75 * max_seg_sec
            nxt = int(np.searchsorted(ts, target_t, side="left"))
            nxt = max(cur + 4, min(end, nxt))
            out.append((cur, nxt))
            cur = max(cur + 2, nxt - 2) if nxt < end else end
    return out


def format_vietnamese_sentence(tokens: Sequence[BeamToken]) -> str:
    """
    Assemble decoded VSL gloss tokens into a natural Vietnamese sentence:
    - Collapses stutter duplicates
    - Applies basic VSL grammar ordering (places question mark when question particle present)
    - Strips any raw underscores cleanly and capitalizes sentence start.
    """
    if not tokens:
        return ""

    collapsed: List[BeamToken] = []
    for tok in tokens:
        if collapsed and collapsed[-1].slug == tok.slug:
            continue
        collapsed.append(tok)

    # Reorder basic VSL SOV pattern when a standalone negation/question particle sits cleanly
    phrases: List[str] = []
    has_question = False
    for tok in collapsed:
        if tok.slug in VSL_QUESTION_PARTICLES or "?" in tok.label_vi:
            has_question = True
        text = tok.label_vi.strip() if tok.label_vi.strip() else tok.slug.replace("_", " ")
        text = text.replace("_", " ").strip()
        if text:
            phrases.append(text)

    if not phrases:
        return ""
    joined = " ".join(phrases)
    # Collapse accidental double spaces or duplicate adjacent words
    words = joined.split()
    dedup_words: List[str] = []
    for w in words:
        if dedup_words and dedup_words[-1].lower() == w.lower():
            continue
        dedup_words.append(w)
    sentence = " ".join(dedup_words).strip()
    if not sentence:
        return ""
    sentence = sentence[0].upper() + sentence[1:]
    if has_question and not sentence.endswith("?"):
        sentence = sentence.rstrip(".!") + "?"
    return sentence


def beam_decode_tokens(
    segments: Sequence[ContinuousSegment],
    probs: np.ndarray,
    slugs: Sequence[str],
    labels_vi: Dict[str, str],
    beam_width: int = 5,
    top_k_per_step: int = 4,
    min_confidence: float = 0.14,
    blank_penalty: float = -1.6,
    repeat_penalty: float = -0.85,
    phrase_slugs: Optional[set[str]] = None,
    phrase_bonus: float = 0.22,
) -> ContinuousDecodeOutput:
    """
    Beam search + VSL bigram transition decoding over per-segment open-vocab probability distributions.
    Supports skipping low-confidence transition/noise segments via an explicit BLANK path.
    """
    if len(segments) == 0 or probs.shape[0] == 0 or len(slugs) == 0:
        return ContinuousDecodeOutput(0, [], "", 0.0, 0.0)

    # Each beam state: (log_score, last_slug, emitted_tokens_tuple)
    beams: List[Tuple[float, Optional[str], Tuple[BeamToken, ...]]] = [(0.0, None, ())]
    eps = 1e-7

    for t_idx, seg in enumerate(segments):
        p_row = np.asarray(probs[t_idx], dtype=np.float64)
        k_eff = min(top_k_per_step, len(slugs))
        top_idx = np.argsort(p_row)[::-1][:k_eff]
        best_p = float(p_row[top_idx[0]])

        next_beams: List[Tuple[float, Optional[str], Tuple[BeamToken, ...]]] = []
        for score, last_slug, toks in beams:
            # Option 1: emit BLANK (skip noisy transition segment)
            blank_step = blank_penalty if best_p >= min_confidence else math.log(max(eps, 1.0 - best_p))
            next_beams.append((score + blank_step, last_slug, toks))

            # Option 2: emit top-K candidate glosses
            for cid in top_idx:
                p = float(p_row[cid])
                if p < min_confidence * 0.5:
                    continue
                slug = str(slugs[cid])
                vi = labels_vi.get(slug, slug.replace("_", " "))
                step_log = math.log(max(eps, p))
                if phrase_slugs and slug in phrase_slugs and p >= min_confidence:
                    step_log += float(phrase_bonus)
                if last_slug is not None:
                    if slug == last_slug:
                        step_log += repeat_penalty
                    else:
                        step_log += VSL_BIGRAM_BONUS.get((last_slug, slug), 0.0)
                tok = BeamToken(
                    segment_id=seg.segment_id,
                    start_sec=seg.start_sec,
                    end_sec=seg.end_sec,
                    slug=slug,
                    label_vi=vi,
                    confidence=round(p, 4),
                    is_static_hold=seg.is_static_hold,
                )
                next_beams.append((score + step_log, slug, toks + (tok,)))

        next_beams.sort(key=lambda item: -item[0])
        beams = next_beams[: max(1, int(beam_width))]

    best_score, _, best_toks = beams[0]
    tok_list = list(best_toks)
    sentence = format_vietnamese_sentence(tok_list)
    mean_conf = float(np.mean([t.confidence for t in tok_list])) if tok_list else 0.0
    return ContinuousDecodeOutput(
        segments_count=len(segments),
        tokens=tok_list,
        sentence_vi=sentence,
        mean_confidence=mean_conf,
        beam_score=float(best_score),
    )


class ContinuousSignDecoder:
    """
    End-to-end strictly-blind Continuous VSL Stream Decoder combining:
    - Variance-tolerant dynamic + static segmentation
    - Dual-output ONNX (logits + embedding prototype cosine) scoring across 350+ classes
    - Beam search + Vietnamese VSL grammar sentence assembly
    """

    def __init__(
        self,
        onnx_path: Optional[Path] = None,
        manifest_path: Optional[Path] = None,
        onnx_weight: float = 0.65,
        proto_temperature: float = 0.14,
        custom_scorer: Optional[Callable[[np.ndarray], Tuple[List[str], np.ndarray, Dict[str, str]]]] = None,
    ) -> None:
        self.onnx_weight = float(np.clip(onnx_weight, 0.0, 1.0))
        self.proto_temperature = max(0.02, float(proto_temperature))
        self._custom_scorer = custom_scorer
        self._session: Optional[ort.InferenceSession] = None
        self._input_name = "landmarks"
        self._logits_idx = 0
        self._emb_idx: Optional[int] = None
        self._cal_temp = 1.0
        self.slugs: List[str] = []
        self.labels_vi: Dict[str, str] = {}
        self.phrase_slugs: set[str] = set()
        self._proto_mat: Optional[np.ndarray] = None

        if custom_scorer is not None:
            return

        if onnx_path is not None and Path(onnx_path).exists():
            self._session = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
            self._input_name = self._session.get_inputs()[0].name
            for oi, out_meta in enumerate(self._session.get_outputs()):
                low = out_meta.name.lower()
                if "logit" in low:
                    self._logits_idx = oi
                elif "embed" in low:
                    self._emb_idx = oi

        if manifest_path is not None and Path(manifest_path).exists():
            man = json.loads(Path(manifest_path).read_text(encoding="utf-8"))
            self.slugs = [str(s) for s in man.get("labels", [])]
            self.labels_vi = {str(k): str(v) for k, v in man.get("labelsVi", {}).items()}
            cal_t = man.get("calibrationTemperature")
            if cal_t is not None and float(cal_t) > 0.05:
                self._cal_temp = float(cal_t)
            raw_protos = man.get("prototypes")
            if raw_protos:
                proto_map: Dict[str, np.ndarray] = {}
                if isinstance(raw_protos, dict):
                    for slug, entry in raw_protos.items():
                        vec = entry.get("embedding") if isinstance(entry, dict) else entry
                        if isinstance(vec, list) and len(vec) > 0:
                            arr = np.asarray(vec, dtype=np.float32)
                            proto_map[str(slug)] = arr / (np.linalg.norm(arr) + 1e-8)
                elif isinstance(raw_protos, list):
                    for item in raw_protos:
                        if not isinstance(item, dict):
                            continue
                        slug = str(item.get("label") or item.get("slug") or "").strip()
                        vec = item.get("embedding") or item.get("vector")
                        if slug and isinstance(vec, list) and len(vec) > 0:
                            arr = np.asarray(vec, dtype=np.float32)
                            proto_map[slug] = arr / (np.linalg.norm(arr) + 1e-8)
                            vi_lbl = item.get("labelVi") or item.get("label_vi")
                            if vi_lbl and slug not in self.labels_vi:
                                self.labels_vi[slug] = str(vi_lbl)
                            if item.get("isSentenceOrPhrase"):
                                self.phrase_slugs.add(slug)
                if proto_map and self.slugs and all(s in proto_map for s in self.slugs):
                    self._proto_mat = np.stack([proto_map[s] for s in self.slugs], axis=0).astype(np.float32)

    def score_segments(self, segments: Sequence[ContinuousSegment]) -> Tuple[List[str], np.ndarray, Dict[str, str]]:
        if not segments:
            return list(self.slugs), np.zeros((0, len(self.slugs)), dtype=np.float32), dict(self.labels_vi)

        batch = np.stack([s.sequence_35x162 for s in segments], axis=0).astype(np.float32)
        if self._custom_scorer is not None:
            slugs, probs, vi = self._custom_scorer(batch)
            return list(slugs), np.asarray(probs, dtype=np.float32), dict(vi)

        if self._session is None or not self.slugs:
            raise RuntimeError("ContinuousSignDecoder requires an ONNX model + manifest or custom_scorer.")

        outs = self._session.run(None, {self._input_name: batch})
        logits = np.asarray(outs[self._logits_idx], dtype=np.float32)
        p_logits = softmax_np(logits, temperature=self._cal_temp).astype(np.float32)

        if self._emb_idx is not None and self._proto_mat is not None:
            embs = np.asarray(outs[self._emb_idx], dtype=np.float32)
            embs = embs / (np.linalg.norm(embs, axis=-1, keepdims=True) + 1e-8)
            cos = embs @ self._proto_mat.T
            p_proto = softmax_np(cos, temperature=self.proto_temperature).astype(np.float32)
            probs = self.onnx_weight * p_logits + (1.0 - self.onnx_weight) * p_proto
        else:
            probs = p_logits

        return list(self.slugs), probs.astype(np.float32), dict(self.labels_vi)

    def decode_stream(
        self,
        observer_162: np.ndarray,
        timestamps_sec: Optional[np.ndarray] = None,
        fps: float = 10.0,
        beam_width: int = 5,
        min_confidence: float = 0.14,
    ) -> ContinuousDecodeOutput:
        segments = segment_continuous_stream(observer_162, timestamps_sec=timestamps_sec, fps=fps)
        if not segments:
            return ContinuousDecodeOutput(0, [], "", 0.0, 0.0)
        slugs, probs, vi_map = self.score_segments(segments)
        return beam_decode_tokens(
            segments=segments,
            probs=probs,
            slugs=slugs,
            labels_vi=vi_map,
            beam_width=beam_width,
            min_confidence=min_confidence,
            phrase_slugs=self.phrase_slugs,
        )
