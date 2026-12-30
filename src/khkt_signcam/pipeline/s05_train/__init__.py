"""Stage s05_train: Geometry-aware SignNetGeo, dual-view dataset, calibration & DTW+ONNX fusion."""

from .config import ExperimentConfig
from .dataset import (
    DualViewGeoDataset,
    extract_peak_static_hold,
    mirror_sequence_left_right,
    scale_sequence_coords,
)
from .fusion_calibration import (
    FusionParams,
    GeometryDtwMatcher,
    TemperatureScaler,
    WeightedDtwOnnxFusion,
    compute_ece,
    softmax_np,
)
from .geometry_features import (
    DYNAMIC_GEO_DIM,
    STATIC_GEO_DIM,
    DifferentiableGeometryExtractor,
    extract_geometry_features_np,
)
from .signnet_geo import (
    CosineClassifierHead,
    SignNetGeo,
    SignNetGeoEnsemble,
    StaticPoseClassifierHead,
)
from .trainer import build_and_export_ensemble, load_verified_splits, run_training_experiment

__all__ = [
    "CosineClassifierHead",
    "DYNAMIC_GEO_DIM",
    "DifferentiableGeometryExtractor",
    "DualViewGeoDataset",
    "ExperimentConfig",
    "FusionParams",
    "GeometryDtwMatcher",
    "STATIC_GEO_DIM",
    "SignNetGeo",
    "SignNetGeoEnsemble",
    "StaticPoseClassifierHead",
    "TemperatureScaler",
    "WeightedDtwOnnxFusion",
    "build_and_export_ensemble",
    "compute_ece",
    "extract_geometry_features_np",
    "extract_peak_static_hold",
    "load_verified_splits",
    "mirror_sequence_left_right",
    "run_training_experiment",
    "scale_sequence_coords",
    "softmax_np",
]
