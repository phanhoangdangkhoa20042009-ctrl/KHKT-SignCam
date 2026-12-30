"""Stage 04: Adversarial Query Verification Engine (Q1..Q4) & Verified Dataset Merger."""

from src.khkt_signcam.pipeline.s04_query_audit.merge_and_audit import (
    match_benchmark_class,
    merge_shards_and_run_audit,
    normalize_vsl_slug,
    update_clean_templates_bounded,
)
from src.khkt_signcam.pipeline.s04_query_audit.open_vocab_builder import (
    build_open_vocab_500_dataset,
    build_open_vocab_dataset,
    canonicalize_open_vocab_slug,
    is_clean_everyday_vsl_slug,
    is_clean_sentence_or_phrase_slug,
    load_blind_holdout_exclusions,
)
from src.khkt_signcam.pipeline.s04_query_audit.query_auditor import (
    KNOWN_CONFUSABLE_PAIRS,
    Q1AlignmentResult,
    Q2FidelityResult,
    audit_q1_alignment_batch,
    audit_q1_window,
    audit_q2_fidelity_batch,
    audit_q2_window,
    audit_q3_class_geometry,
    audit_q4_zero_leakage_and_signers,
    run_full_q1_q4_audit,
)

__all__ = [
    "KNOWN_CONFUSABLE_PAIRS",
    "Q1AlignmentResult",
    "Q2FidelityResult",
    "audit_q1_alignment_batch",
    "audit_q1_window",
    "audit_q2_fidelity_batch",
    "audit_q2_window",
    "audit_q3_class_geometry",
    "audit_q4_zero_leakage_and_signers",
    "build_open_vocab_500_dataset",
    "build_open_vocab_dataset",
    "canonicalize_open_vocab_slug",
    "is_clean_everyday_vsl_slug",
    "is_clean_sentence_or_phrase_slug",
    "load_blind_holdout_exclusions",
    "match_benchmark_class",
    "merge_shards_and_run_audit",
    "normalize_vsl_slug",
    "run_full_q1_q4_audit",
    "update_clean_templates_bounded",
]
