"""
Post-Decode Unlocked Scorer & 6-Cause Root-Cause Attribution Engine.

STRICT BLIND PROTOCOL:
- This is the ONLY module permitted to unlock and read `hidden_subs/<yt_id>_subs.json`,
  and ONLY AFTER blind decoding has already produced frozen `BlindDecodeResult` objects.

Computes:
  1. Hand tracking coverage & continuity (%) (carried from BlindDecodeResult)
  2. Word Error Rate (WER) via exact Levenshtein distance on diacritic-preserving Vietnamese words
  3. Token / Gloss Recall (%), Precision (%), F1 (%)
  4. Continuous Sentence Semantic Match (%) (composite of Vietnamese content-word F1,
     character trigram cosine, and cue-aligned temporal semantic overlap)
  5. Per-error deterministic root-cause attribution across the 6 canonical classes:
       - TRACKING_DROP
       - SEGMENTATION_MISS
       - OUT_OF_VOCAB
       - ANGLE_SENSITIVITY
       - CLASSIFIER_CONFUSION
       - SENTENCE_DECODER_ERROR
  6. Actionable `file:line` fix diagnostics for `@retrainer`, `@sys-coder`, and `@auditor`.
"""

from __future__ import annotations

import json
import math
import re
import unicodedata
from collections import Counter
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple

import numpy as np

from . import ROOT_CAUSE_TAXONOMY
from .blind_decoder import BlindDecodeResult, DecodedWindowPrediction

_PUNCT_RE = re.compile(r"[^\w\sÀ-ỹà-ỹđĐ]+", re.UNICODE)
_MULTI_SPACE_RE = re.compile(r"\s+")

# Light Vietnamese function words excluded only when testing vocabulary coverage / content semantic weight
_VI_FUNCTION_WORDS: Set[str] = {
    "và", "là", "của", "các", "những", "một", "có", "được", "trong", "cho",
    "với", "để", "này", "đó", "thì", "mà", "ở", "từ", "rất", "cũng",
    "như", "khi", "nếu", "vì", "nhưng", "hoặc", "hay", "đã", "đang", "sẽ",
    "ạ", "nhé", "nha", "ơi", "vậy", "thế", "rồi",
}


@dataclass(frozen=True)
class GroundTruthCue:
    """Isolated ground-truth Vietnamese subtitle cue unlocked ONLY post-decode."""

    start_sec: float
    end_sec: float
    text: str

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def normalize_vi_text(text: str) -> str:
    """Normalize Vietnamese text preserving diacritics (homograph-safe: Lâu != Lẩu, Yêu != Yếu)."""
    cleaned = unicodedata.normalize("NFC", str(text or "")).strip().lower()
    cleaned = cleaned.replace("/", " ").replace("_", " ").replace("-", " ")
    cleaned = _PUNCT_RE.sub(" ", cleaned)
    cleaned = _MULTI_SPACE_RE.sub(" ", cleaned).strip()
    return cleaned


def tokenize_vi(text: str) -> List[str]:
    norm = normalize_vi_text(text)
    return [tok for tok in norm.split(" ") if tok]


def extract_content_tokens(text: str) -> List[str]:
    toks = tokenize_vi(text)
    content = [t for t in toks if t not in _VI_FUNCTION_WORDS]
    return content if content else toks


def load_hidden_subtitles(subs_path: Path) -> List[GroundTruthCue]:
    """Unlock and parse `hidden_subs/<yt_id>_subs.json` strictly AFTER blind decoding."""
    p = Path(subs_path)
    if not p.exists() or not p.is_file():
        raise FileNotFoundError(f"Hidden ground-truth subtitle file not found: {p}")

    raw = json.loads(p.read_text(encoding="utf-8"))
    entries: List[Dict[str, Any]] = []
    if isinstance(raw, list):
        entries = [e for e in raw if isinstance(e, dict)]
    elif isinstance(raw, dict):
        for key in ("cues", "subtitles", "segments", "captions", "items"):
            val = raw.get(key)
            if isinstance(val, list):
                entries = [e for e in val if isinstance(e, dict)]
                break

    cues: List[GroundTruthCue] = []
    for e in entries:
        text = str(
            e.get("text_vi")
            or e.get("text")
            or e.get("caption_vi")
            or e.get("caption")
            or e.get("vi")
            or e.get("sentence_vi")
            or ""
        ).strip()
        start_v = e.get("start_sec", e.get("start", e.get("start_time", 0.0)))
        end_v = e.get("end_sec", e.get("end", e.get("end_time", 0.0)))
        try:
            s_sec = float(start_v)
            e_sec = float(end_v)
        except (TypeError, ValueError):
            continue
        if text and e_sec > s_sec:
            cues.append(GroundTruthCue(start_sec=s_sec, end_sec=e_sec, text=text))

    if entries and not cues:
        raise ValueError(
            f"Hidden subtitle file '{p.name}' had {len(entries)} entries but 0 valid cues parsed "
            f"(sample keys: {sorted(entries[0].keys())})."
        )

    cues.sort(key=lambda c: (c.start_sec, c.end_sec))
    return cues


def compute_wer(ref_tokens: Sequence[str], hyp_tokens: Sequence[str]) -> Dict[str, Any]:
    """Exact Word Error Rate (Levenshtein S + D + I / N_ref) on Vietnamese word tokens."""
    n = len(ref_tokens)
    m = len(hyp_tokens)
    if n == 0:
        wer_val = 0.0 if m == 0 else 1.0
        return {
            "substitutions": 0,
            "deletions": 0,
            "insertions": m,
            "ref_words": 0,
            "hyp_words": m,
            "wer": round(wer_val, 4),
            "wer_pct": round(wer_val * 100.0, 2),
            "word_accuracy_pct": round(max(0.0, 1.0 - wer_val) * 100.0, 2),
        }

    # DP table storing (cost, sub, del, ins)
    dp = [[(0, 0, 0, 0) for _ in range(m + 1)] for _ in range(n + 1)]
    for i in range(1, n + 1):
        dp[i][0] = (i, 0, i, 0)
    for j in range(1, m + 1):
        dp[0][j] = (j, 0, 0, j)

    for i in range(1, n + 1):
        r_tok = ref_tokens[i - 1]
        for j in range(1, m + 1):
            h_tok = hyp_tokens[j - 1]
            if r_tok == h_tok:
                dp[i][j] = dp[i - 1][j - 1]
            else:
                sub_c = dp[i - 1][j - 1]
                del_c = dp[i - 1][j]
                ins_c = dp[i][j - 1]
                best = min(
                    (sub_c[0] + 1, sub_c[1] + 1, sub_c[2], sub_c[3]),
                    (del_c[0] + 1, del_c[1], del_c[2] + 1, del_c[3]),
                    (ins_c[0] + 1, ins_c[1], ins_c[2], ins_c[3] + 1),
                    key=lambda x: x[0],
                )
                dp[i][j] = best

    edits, subs, dels, ins = dp[n][m]
    wer_val = edits / float(n)
    return {
        "substitutions": int(subs),
        "deletions": int(dels),
        "insertions": int(ins),
        "ref_words": int(n),
        "hyp_words": int(m),
        "wer": round(wer_val, 4),
        "wer_pct": round(wer_val * 100.0, 2),
        "word_accuracy_pct": round(max(0.0, 1.0 - wer_val) * 100.0, 2),
    }


def compute_token_recall(ref_tokens: Sequence[str], hyp_tokens: Sequence[str]) -> Dict[str, float]:
    """Multiset token recall, precision, and F1 preserving Vietnamese diacritics."""
    ref_c = Counter(ref_tokens)
    hyp_c = Counter(hyp_tokens)
    n_ref = sum(ref_c.values())
    n_hyp = sum(hyp_c.values())
    if n_ref == 0:
        return {"token_recall_pct": 100.0 if n_hyp == 0 else 0.0, "token_precision_pct": 100.0 if n_hyp == 0 else 0.0, "token_f1_pct": 100.0 if n_hyp == 0 else 0.0}
    matched = sum(min(ref_c[k], hyp_c[k]) for k in ref_c)
    rec = (matched / n_ref) * 100.0
    prec = (matched / n_hyp) * 100.0 if n_hyp > 0 else 0.0
    f1 = (2.0 * prec * rec / (prec + rec)) if (prec + rec) > 0.0 else 0.0
    return {
        "token_recall_pct": round(rec, 2),
        "token_precision_pct": round(prec, 2),
        "token_f1_pct": round(f1, 2),
    }


def _char_ngram_cosine(text_a: str, text_b: str, n: int = 3) -> float:
    na = normalize_vi_text(text_a)
    nb = normalize_vi_text(text_b)
    if not na and not nb:
        return 1.0
    if not na or not nb:
        return 0.0
    ga = Counter(na[i : i + n] for i in range(max(1, len(na) - n + 1))) if len(na) >= n else Counter([na])
    gb = Counter(nb[i : i + n] for i in range(max(1, len(nb) - n + 1))) if len(nb) >= n else Counter([nb])
    dot = sum(ga[k] * gb[k] for k in ga if k in gb)
    norm_a = math.sqrt(sum(v * v for v in ga.values()))
    norm_b = math.sqrt(sum(v * v for v in gb.values()))
    if norm_a < 1e-9 or norm_b < 1e-9:
        return 0.0
    return float(dot / (norm_a * norm_b))


def compute_semantic_match(
    ref_text: str,
    hyp_text: str,
    cue_match_scores: Optional[Sequence[float]] = None,
) -> Dict[str, float]:
    """
    Compute honest Continuous Sentence Semantic Match (%):
    - Content-word F1 (diacritic-preserving Vietnamese content words)
    - Character 3-gram cosine (captures close Vietnamese phrasing variations without ignoring tone/diacritics)
    - Cue-aligned temporal semantic match (when cue-level alignments are available)
    """
    ref_c = extract_content_tokens(ref_text)
    hyp_c = extract_content_tokens(hyp_text)
    content_stats = compute_token_recall(ref_c, hyp_c)
    content_f1 = content_stats["token_f1_pct"]
    char_cos_pct = _char_ngram_cosine(ref_text, hyp_text, n=3) * 100.0

    if cue_match_scores:
        cue_mean_pct = float(np.mean(cue_match_scores)) * 100.0
        composite = 0.45 * content_f1 + 0.25 * char_cos_pct + 0.30 * cue_mean_pct
    else:
        cue_mean_pct = 0.0
        composite = 0.65 * content_f1 + 0.35 * char_cos_pct

    return {
        "content_word_f1_pct": round(content_f1, 2),
        "char_trigram_cosine_pct": round(char_cos_pct, 2),
        "cue_temporal_match_pct": round(cue_mean_pct, 2),
        "semantic_match_pct": round(composite, 2),
    }


def _temporal_overlap(a_start: float, a_end: float, b_start: float, b_end: float, pad_sec: float = 0.35) -> float:
    inter = max(0.0, min(a_end + pad_sec, b_end) - max(a_start - pad_sec, b_start))
    union = max(1e-6, max(a_end, b_end) - min(a_start, b_start))
    return inter / union


def _cue_matches_prediction(cue_text: str, pred_text: str) -> float:
    """Return semantic overlap ratio in [0, 1] between a ground-truth cue and predicted Vietnamese text."""
    ref_toks = set(extract_content_tokens(cue_text))
    pred_toks = set(extract_content_tokens(pred_text))
    if not ref_toks or not pred_toks:
        return 0.0
    # Exact phrase match
    if normalize_vi_text(cue_text) == normalize_vi_text(pred_text):
        return 1.0
    inter = ref_toks & pred_toks
    if not inter:
        return 0.0
    rec = len(inter) / len(ref_toks)
    prec = len(inter) / len(pred_toks)
    return (2.0 * rec * prec) / (rec + prec)


def _fold_vi_ascii(text: str) -> str:
    """Fold Vietnamese diacritics ONLY for secondary diagnostics & ASCII-only vocab lookup."""
    s = normalize_vi_text(text).replace("đ", "d")
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii")
    return _MULTI_SPACE_RE.sub(" ", s).strip()


def _has_vi_diacritics(text: str) -> bool:
    return any(ord(ch) > 127 for ch in text)


_NOISE_VOCAB_TOKENS: Set[str] = {"am", "nhac", "o0o", "u", "gt", "x", "so", "thu", "cau", "tu", "o", "a"}


def _is_cue_in_vocabulary(cue_text: str, vocab_vi: Dict[str, str]) -> bool:
    """
    Honestly check whether a ground-truth cue's Vietnamese content is substantially covered
    by clean lexical entries in the model's active vocabulary (>=50% content tokens or exact
    multi-word phrase match covering >=40% of the cue's content).
    """
    cue_norm = normalize_vi_text(cue_text)
    cue_content = [t for t in extract_content_tokens(cue_text) if not t.isdigit()]
    cue_content_set = set(cue_content)
    if not cue_content_set:
        return False

    vocab_phrases_exact: Set[str] = set()
    vocab_tokens_exact: Set[str] = set()
    vocab_phrases_ascii: Set[str] = set()
    vocab_tokens_ascii: Set[str] = set()

    for vi_val in vocab_vi.values():
        for part in re.split(r"[/|]", str(vi_val)):
            p_norm = normalize_vi_text(part)
            if not p_norm:
                continue
            p_toks = [t for t in extract_content_tokens(p_norm) if not t.isdigit() and len(t) >= 2]
            # Ignore long auto-caption fragments (>5 words) or noisy music/junk tags
            if not p_toks or len(p_toks) > 5:
                continue
            if any(t in _NOISE_VOCAB_TOKENS for t in p_toks) and len(p_toks) <= 2:
                continue
            if _has_vi_diacritics(p_norm):
                vocab_phrases_exact.add(p_norm)
                vocab_tokens_exact.update(p_toks)
            else:
                vocab_phrases_ascii.add(p_norm)
                vocab_tokens_ascii.update(p_toks)

    if cue_norm in vocab_phrases_exact:
        return True

    cue_folded = _fold_vi_ascii(cue_text)
    cue_folded_set = {
        t for t in cue_folded.split()
        if not t.isdigit() and len(t) >= 2 and t not in {_fold_vi_ascii(w) for w in _VI_FUNCTION_WORDS}
    }
    if cue_folded in vocab_phrases_ascii:
        return True

    # Count distinct cue content tokens present in clean lexical vocabulary
    exact_hits = cue_content_set & vocab_tokens_exact
    exact_folded = {_fold_vi_ascii(t) for t in exact_hits}
    ascii_hits = (cue_folded_set - exact_folded) & vocab_tokens_ascii
    total_hits = len(exact_hits) + len(ascii_hits)
    required = max(1, int(math.ceil(0.50 * len(cue_content_set))))
    return total_hits >= required


def attribute_cue_errors(
    cues: Sequence[GroundTruthCue],
    decode_result: BlindDecodeResult,
    observer_162: np.ndarray,
    timestamps_sec: np.ndarray,
    front_baseline_cue_results: Optional[Sequence[Dict[str, Any]]] = None,
    match_threshold: float = 0.50,
    tracking_drop_threshold_pct: float = 40.0,
) -> Tuple[List[Dict[str, Any]], Dict[str, int]]:
    """
    Deterministically attribute EVERY missed or wrong subtitle cue to exactly one root cause in:
      TRACKING_DROP | SEGMENTATION_MISS | OUT_OF_VOCAB | ANGLE_SENSITIVITY |
      CLASSIFIER_CONFUSION | SENTENCE_DECODER_ERROR
    """
    arr = np.asarray(observer_162, dtype=np.float32)
    ts = np.asarray(timestamps_sec, dtype=np.float64)
    hand_present = (arr[:, 88] > 0.5) | (arr[:, 157] > 0.5)

    counts: Dict[str, int] = {k: 0 for k in ROOT_CAUSE_TAXONOMY}
    cue_reports: List[Dict[str, Any]] = []
    front_by_idx = (
        {int(r["cue_index"]): r for r in front_baseline_cue_results}
        if front_baseline_cue_results is not None
        else {}
    )

    for idx, cue in enumerate(cues):
        # 1. Measure hand tracking coverage inside this cue's ground-truth span
        s_i = int(np.searchsorted(ts, cue.start_sec, side="left"))
        e_i = int(np.searchsorted(ts, cue.end_sec, side="right"))
        s_i = max(0, min(len(ts), s_i))
        e_i = max(s_i, min(len(ts), e_i))
        cue_cov_pct = float(np.mean(hand_present[s_i:e_i]) * 100.0) if e_i > s_i else 0.0

        # 2. Find overlapping raw segmented predictions and overlapping final decoded tokens
        overlapping_raw: List[DecodedWindowPrediction] = [
            p for p in decode_result.raw_window_predictions
            if _temporal_overlap(cue.start_sec, cue.end_sec, p.start_sec, p.end_sec, pad_sec=0.40) > 0.05
        ]
        overlapping_decoded: List[Dict[str, Any]] = [
            t for t in decode_result.decoded_tokens
            if _temporal_overlap(cue.start_sec, cue.end_sec, float(t["start_sec"]), float(t["end_sec"]), pad_sec=0.45) > 0.05
        ]

        decoded_span_text = " ".join(str(t["text_vi"]) for t in overlapping_decoded).strip()
        decoded_score = _cue_matches_prediction(cue.text, decoded_span_text)
        best_raw_top1_score = max(
            (_cue_matches_prediction(cue.text, p.top1_vi) for p in overlapping_raw),
            default=0.0,
        )
        raw_top5_hit = any(
            _cue_matches_prediction(cue.text, str(c.get("label_vi", ""))) >= match_threshold
            for p in overlapping_raw
            for c in p.top5_candidates
        )
        in_vocab = _is_cue_in_vocabulary(cue.text, decode_result.vocabulary_vi)

        matched = bool(decoded_score >= match_threshold)
        root_cause: Optional[str] = None

        if not matched:
            front_info = front_by_idx.get(idx)
            front_matched = bool(front_info and front_info.get("matched", False))

            if cue_cov_pct < tracking_drop_threshold_pct:
                root_cause = "TRACKING_DROP"
            elif len(overlapping_raw) == 0:
                root_cause = "SEGMENTATION_MISS"
            elif not in_vocab:
                root_cause = "OUT_OF_VOCAB"
            elif best_raw_top1_score >= match_threshold:
                # Classifier got Top-1 right inside the span, but sentence decoder/thresholding dropped it!
                root_cause = "SENTENCE_DECODER_ERROR"
            elif decode_result.viewpoint != "front_0deg" and front_matched:
                # Succeeded cleanly at 0 deg front baseline, failed under rotated/POV/noisy camera!
                root_cause = "ANGLE_SENSITIVITY"
            else:
                root_cause = "CLASSIFIER_CONFUSION"

            counts[root_cause] += 1

        best_raw_pred = (
            max(overlapping_raw, key=lambda p: p.top1_confidence)
            if overlapping_raw
            else None
        )
        cue_reports.append(
            {
                "cue_index": idx,
                "start_sec": round(cue.start_sec, 3),
                "end_sec": round(cue.end_sec, 3),
                "expected_text_vi": cue.text,
                "decoded_span_vi": decoded_span_text,
                "cue_semantic_score": round(decoded_score, 4),
                "matched": matched,
                "in_vocabulary": in_vocab,
                "cue_tracking_coverage_pct": round(cue_cov_pct, 2),
                "overlapping_windows": len(overlapping_raw),
                "raw_top1_vi": best_raw_pred.top1_vi if best_raw_pred else "",
                "raw_top1_confidence": best_raw_pred.top1_confidence if best_raw_pred else 0.0,
                "raw_top5_hit": bool(raw_top5_hit),
                "root_cause": root_cause,
            }
        )

    return cue_reports, counts


def score_blind_decode_result(
    decode_result: BlindDecodeResult,
    cues: Sequence[GroundTruthCue],
    observer_162: np.ndarray,
    timestamps_sec: np.ndarray,
    front_baseline_cue_results: Optional[Sequence[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Score one frozen `BlindDecodeResult` against post-decode unlocked ground-truth cues."""
    ref_full_text = " ".join(c.text.strip() for c in cues if c.text.strip()).strip()
    hyp_full_text = decode_result.decoded_sentence_vi.strip()

    ref_tokens = tokenize_vi(ref_full_text)
    hyp_tokens = tokenize_vi(hyp_full_text)

    wer_report = compute_wer(ref_tokens, hyp_tokens)
    recall_report = compute_token_recall(ref_tokens, hyp_tokens)
    cue_reports, root_causes = attribute_cue_errors(
        cues=cues,
        decode_result=decode_result,
        observer_162=observer_162,
        timestamps_sec=timestamps_sec,
        front_baseline_cue_results=front_baseline_cue_results,
    )
    cue_scores = [float(r["cue_semantic_score"]) for r in cue_reports]
    semantic_report = compute_semantic_match(ref_full_text, hyp_full_text, cue_match_scores=cue_scores)
    cue_recall_pct = (
        float(sum(1 for r in cue_reports if r["matched"])) / max(1, len(cue_reports)) * 100.0
    )
    # Honest active-hand + in-vocabulary diagnostic slice (separates addressable model errors from OOV/no-hand video frames)
    active_invocab_cues = [
        r for r in cue_reports
        if float(r["cue_tracking_coverage_pct"]) >= 40.0 and bool(r["in_vocabulary"])
    ]
    active_invocab_recall_pct = (
        float(sum(1 for r in active_invocab_cues if r["matched"])) / len(active_invocab_cues) * 100.0
        if active_invocab_cues
        else 0.0
    )
    active_invocab_top5_pct = (
        float(sum(1 for r in active_invocab_cues if r["matched"] or r["raw_top5_hit"])) / len(active_invocab_cues) * 100.0
        if active_invocab_cues
        else 0.0
    )

    return {
        "video_id": decode_result.video_id,
        "viewpoint": decode_result.viewpoint,
        "duration_sec": round(decode_result.duration_sec, 3),
        "tracking": decode_result.tracking.to_dict(),
        "windows_segmented": decode_result.windows_segmented,
        "decoded_token_count": len(decode_result.decoded_tokens),
        "inference_latency_ms_per_window": decode_result.inference_latency_ms_per_window,
        "vocabulary_size": decode_result.vocabulary_size,
        "reference_text_vi": ref_full_text,
        "decoded_sentence_vi": hyp_full_text,
        "wer": wer_report,
        "token_metrics": recall_report,
        "semantic_metrics": semantic_report,
        "cue_match_recall_pct": round(cue_recall_pct, 2),
        "active_invocab_slice": {
            "cue_count": len(active_invocab_cues),
            "matched_count": int(sum(1 for r in active_invocab_cues if r["matched"])),
            "recall_pct": round(active_invocab_recall_pct, 2),
            "raw_top5_recall_pct": round(active_invocab_top5_pct, 2),
        },
        "total_cues": len(cue_reports),
        "matched_cues": int(sum(1 for r in cue_reports if r["matched"])),
        "root_cause_counts": root_causes,
        "cue_details": cue_reports,
    }


def build_actionable_diagnostics(
    overall_semantic_match_pct: float,
    root_cause_totals: Dict[str, int],
    per_angle_summary: Dict[str, Dict[str, Any]],
    target_pct: float = 90.0,
) -> List[Dict[str, Any]]:
    """
    Generate concrete `file:line` diagnostic items targeted at `@retrainer`, `@sys-coder`,
    and `@auditor` whenever blind backtest performance is below `target_pct`.
    """
    diagnostics: List[Dict[str, Any]] = []
    if overall_semantic_match_pct >= target_pct and sum(root_cause_totals.values()) == 0:
        return diagnostics

    total_errors = max(1, sum(root_cause_totals.values()))

    if root_cause_totals.get("OUT_OF_VOCAB", 0) > 0:
        cnt = root_cause_totals["OUT_OF_VOCAB"]
        diagnostics.append(
            {
                "root_cause": "OUT_OF_VOCAB",
                "error_count": cnt,
                "share_pct": round(cnt / total_errors * 100.0, 2),
                "owner": "@auditor + @retrainer",
                "targets": [
                    "src/khkt_signcam/pipeline/s04_query_audit/open_vocab_builder.py:1",
                    "src/khkt_signcam/pipeline/s05_train/open_vocab_signnet.py:1",
                ],
                "recommendation": (
                    "Ground-truth Vietnamese glosses in blind videos are absent from the active model vocabulary. "
                    "Expand open-vocab classes/prototypes beyond the 36-class cap using verified_shard_pool + shards_ext."
                ),
            }
        )

    if root_cause_totals.get("ANGLE_SENSITIVITY", 0) > 0:
        cnt = root_cause_totals["ANGLE_SENSITIVITY"]
        worst_angle = min(
            ((k, v.get("mean_semantic_match_pct", 0.0)) for k, v in per_angle_summary.items() if k != "front_0deg"),
            key=lambda x: x[1],
            default=("ov5647_pov45", 0.0),
        )
        diagnostics.append(
            {
                "root_cause": "ANGLE_SENSITIVITY",
                "error_count": cnt,
                "share_pct": round(cnt / total_errors * 100.0, 2),
                "owner": "@retrainer + @sys-coder",
                "targets": [
                    "src/khkt_signcam/pipeline/s05_train/geometry_features.py:121",
                    "src/khkt_signcam/pipeline/s05_train/dataset.py:1",
                    "src/recognition/features/povFeatures.js:1",
                ],
                "recommendation": (
                    f"Signs decoded correctly at front_0deg degraded under rotated/POV viewpoints "
                    f"(worst: {worst_angle[0]} = {worst_angle[1]:.2f}%). Increase 3D yaw +-20/30 deg + "
                    "OV5647 POV45 + 5-15% pose jitter augmentation and torso-frame canonicalization."
                ),
            }
        )

    if root_cause_totals.get("SEGMENTATION_MISS", 0) > 0:
        cnt = root_cause_totals["SEGMENTATION_MISS"]
        diagnostics.append(
            {
                "root_cause": "SEGMENTATION_MISS",
                "error_count": cnt,
                "share_pct": round(cnt / total_errors * 100.0, 2),
                "owner": "@sys-coder + @retrainer",
                "targets": [
                    "src/khkt_signcam/data/landmark_extractor/window_segmentation.py:21",
                    "src/khkt_signcam/pipeline/s08_blind_backtest/blind_decoder.py:187",
                    "src/recognition/SignSegmenter.js:1",
                ],
                "recommendation": (
                    "Hands were tracked (>=40% coverage) but active sign window segmentation missed the cue. "
                    "Lower motion onset threshold for static/subtle signs and use finer valley/sliding stride."
                ),
            }
        )

    if root_cause_totals.get("CLASSIFIER_CONFUSION", 0) > 0:
        cnt = root_cause_totals["CLASSIFIER_CONFUSION"]
        diagnostics.append(
            {
                "root_cause": "CLASSIFIER_CONFUSION",
                "error_count": cnt,
                "share_pct": round(cnt / total_errors * 100.0, 2),
                "owner": "@retrainer",
                "targets": [
                    "src/khkt_signcam/pipeline/s05_train/signnet_geo.py:123",
                    "src/khkt_signcam/pipeline/s05_train/fusion_calibration.py:194",
                ],
                "recommendation": (
                    "In-vocabulary cues were tracked and segmented but misclassified even at front_0deg. "
                    "Improve cosine/ArcFace prototype margin, hard-negative mining, and hybrid prototype fusion."
                ),
            }
        )

    if root_cause_totals.get("SENTENCE_DECODER_ERROR", 0) > 0:
        cnt = root_cause_totals["SENTENCE_DECODER_ERROR"]
        diagnostics.append(
            {
                "root_cause": "SENTENCE_DECODER_ERROR",
                "error_count": cnt,
                "share_pct": round(cnt / total_errors * 100.0, 2),
                "owner": "@retrainer + @sys-coder",
                "targets": [
                    "src/khkt_signcam/pipeline/s08_blind_backtest/blind_decoder.py:445",
                    "src/conversation/ConversationEngine.js:1",
                ],
                "recommendation": (
                    "Window classifier predicted the right Top-1 gloss, but post-classifier confidence gating "
                    "or duplicate collapse dropped it. Calibrate temperature and lower acceptance floor / beam prune."
                ),
            }
        )

    if root_cause_totals.get("TRACKING_DROP", 0) > 0:
        cnt = root_cause_totals["TRACKING_DROP"]
        diagnostics.append(
            {
                "root_cause": "TRACKING_DROP",
                "error_count": cnt,
                "share_pct": round(cnt / total_errors * 100.0, 2),
                "owner": "@sys-coder",
                "targets": [
                    "src/khkt_signcam/data/landmark_extractor/dual_video_reader.py:1",
                    "src/vision/HandTracker.js:1",
                ],
                "recommendation": (
                    "Hand landmark coverage dropped below 40% during ground-truth signing cues. "
                    "Tune MediaPipe hand detection/tracking confidence and short-gap interpolation."
                ),
            }
        )

    diagnostics.sort(key=lambda d: (-int(d["error_count"]), d["root_cause"]))
    return diagnostics
