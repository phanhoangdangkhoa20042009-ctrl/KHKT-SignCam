"""Stage 01: Reusable polite ingest & verify-before-delete contracts."""

from src.khkt_signcam.pipeline.s01_ingest.contracts import (
    MEDIA_EXTENSIONS,
    IngestConfig,
    ShardManifestSummary,
    VerifyBeforeDeleteResult,
    build_polite_yt_dlp_command,
    compute_file_sha256,
    discover_shard_artifacts,
    is_bot_block_error,
    list_leftover_media_files,
    safe_delete_raw_after_verify,
    verify_npz_before_delete,
)

__all__ = [
    "IngestConfig",
    "MEDIA_EXTENSIONS",
    "ShardManifestSummary",
    "VerifyBeforeDeleteResult",
    "build_polite_yt_dlp_command",
    "compute_file_sha256",
    "discover_shard_artifacts",
    "is_bot_block_error",
    "list_leftover_media_files",
    "safe_delete_raw_after_verify",
    "verify_npz_before_delete",
]
