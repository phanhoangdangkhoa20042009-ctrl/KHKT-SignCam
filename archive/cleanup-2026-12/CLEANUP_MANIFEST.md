# Phase 2 Cleanup & Quarantine Manifest (`archive/cleanup-2026-12/`)

- **Executed (UTC):** 2026-12-14T09:24:02Z
- **Base Commit:** `7a35760`
- **Owner:** `@p2-root-quarantine`
- **Audit Basis:** `reports/repo-audit/CLEANUP_INVENTORY.md`, `_redteam/rt_cleanup_root.md`, `_redteam/rt_cleanup_sub.md`, `REDTEAM_SYNTHESIS.md`

## Summary

| Action | Entries | Files | Bytes | MB | Reversible |
|---|---:|---:|---:|---:|---|
| **DELETE** (regenerable caches only) | 22 dirs | 131 | 17,354,031 | 16.55 MB | Auto-regenerated (`pytest`, Playwright, Python) |
| **QUARANTINE** (`archive/cleanup-2026-12/`) | 97 entries | 130 | 28,287,605 | 26.98 MB | **100%** via `restore.ps1` + `MOVE_LOG.csv` |

## Quarantine Breakdown by Area

| Area | Entries | Files | Bytes | MB |
|---|---:|---:|---:|---:|
| Repo Root — Files (§2A) | 46 | 46 | 5,131,737 | 4.89 MB |
| Repo Root — Experimental Dirs (§2B) | 8 | 19 | 1,739,953 | 1.66 MB |
| `scripts/` Junk + Banned `install-agent-ecosystem.mjs` (§3A + RT-07) | 32 | 32 | 1,071,052 | 1.02 MB |
| `reports/` Synthetic Dumps & Unreferenced Captures (§4C) | 10 | 32 | 19,184,539 | 18.30 MB |
| `data/` Orphaned ONNX Sidecar (`data/processed/signnet.onnx.data`, §6A) | 1 | 1 | 1,160,324 | 1.11 MB |
| **TOTAL QUARANTINED** | **97** | **130** | **28,287,605** | **26.98 MB** |

## Deleted Regenerable Cache Directories

| # | Directory | Files | Bytes |
|---:|---|---:|---:|
| 1 | `.pytest_cache/` | 5 | 35,279 |
| 2 | `android/app/build/test-results/` | 8 | 1,162 |
| 3 | `firmware/__pycache__/` | 2 | 25,602 |
| 4 | `scripts/__pycache__/` | 1 | 1,860 |
| 5 | `scripts/esp32_bridge/__pycache__/` | 6 | 97,742 |
| 6 | `src/khkt_signcam/__pycache__/` | 2 | 1,462 |
| 7 | `src/khkt_signcam/benchmarks/__pycache__/` | 1 | 7,013 |
| 8 | `src/khkt_signcam/data/__pycache__/` | 8 | 300,301 |
| 9 | `src/khkt_signcam/features/__pycache__/` | 2 | 6,449 |
| 10 | `src/khkt_signcam/ml/__pycache__/` | 7 | 164,601 |
| 11 | `src/khkt_signcam/ml/datasets/__pycache__/` | 2 | 4,468 |
| 12 | `src/khkt_signcam/ml/lightning/__pycache__/` | 3 | 7,333 |
| 13 | `src/khkt_signcam/ml/models/__pycache__/` | 3 | 7,707 |
| 14 | `src/khkt_signcam/models/__pycache__/` | 20 | 252,314 |
| 15 | `src/khkt_signcam/models/dual_engine/__pycache__/` | 4 | 38,327 |
| 16 | `src/khkt_signcam/models/ontology/__pycache__/` | 7 | 43,121 |
| 17 | `src/khkt_signcam/tests/__pycache__/` | 34 | 792,459 |
| 18 | `src/khkt_signcam/utils/__pycache__/` | 1 | 201 |
| 19 | `src/khkt_signcam/video/__pycache__/` | 2 | 18,029 |
| 20 | `test-results/` | 3 | 14,933,608 |
| 21 | `tests/__pycache__/` | 1 | 67,838 |
| 22 | `tests/e2e_vsl_pipeline/__pycache__/` | 9 | 547,155 |

## Git & Rollback Guarantee

- Root `.gitignore` excludes `archive/cleanup-2026-12/*` while keeping `CLEANUP_MANIFEST.md`, `MOVE_LOG.csv`, and `restore.ps1` tracked in git.
- All 112 previously tracked quarantined files were unstaged from the git index via `git rm --cached` while preserving full local copies inside `archive/cleanup-2026-12/`.
- To preview rollback: `powershell -ExecutionPolicy Bypass -File archive/cleanup-2026-12/restore.ps1 -DryRun`
- To restore all files: `powershell -ExecutionPolicy Bypass -File archive/cleanup-2026-12/restore.ps1`
