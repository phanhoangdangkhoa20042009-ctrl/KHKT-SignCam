"""Stage s06_eval_gates: Gate 1-3 + Q5 Adversarial Evaluation Engine & Fail-Closed Promotion Gate."""

from .invariance import (
    build_q5_perturbation_suite,
    make_left_hand_mirrored_sequences,
    make_noisy_sequences,
    make_scaled_sequences,
    make_static_pose_sequences,
)
from .metrics import (
    benchmark_onnx_parity_and_latency,
    compute_confusion_matrix_report,
    compute_prediction_agreement,
    enrich_metrics_with_ece,
    evaluate_hand_angle_fidelity,
    identify_blocked_by_data_classes,
    predict_onnx_logits,
)
from .promotion_gate import (
    check_promotion_eligibility,
    promote_candidate_to_public,
)
from .multi_angle_eval import (
    build_multi_angle_stress_pack,
    evaluate_onnx_multi_angle,
)
from .q5_evaluator import run_q5_adversarial_evaluation

__all__ = [
    "benchmark_onnx_parity_and_latency",
    "build_multi_angle_stress_pack",
    "build_q5_perturbation_suite",
    "check_promotion_eligibility",
    "compute_confusion_matrix_report",
    "compute_prediction_agreement",
    "enrich_metrics_with_ece",
    "evaluate_hand_angle_fidelity",
    "evaluate_onnx_multi_angle",
    "identify_blocked_by_data_classes",
    "make_left_hand_mirrored_sequences",
    "make_noisy_sequences",
    "make_scaled_sequences",
    "make_static_pose_sequences",
    "predict_onnx_logits",
    "promote_candidate_to_public",
    "run_q5_adversarial_evaluation",
]
