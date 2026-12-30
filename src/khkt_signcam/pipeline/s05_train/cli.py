"""CLI runner for Stage s05_train reproducible SignNetGeo experiments."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .config import ExperimentConfig
from .trainer import run_training_experiment


def main() -> None:
    parser = argparse.ArgumentParser(description="Train SignNetGeo experiment branch")
    parser.add_argument("--config", type=str, default=None, help="Path to ExperimentConfig JSON")
    parser.add_argument("--name", type=str, default="signnet_geo_v5")
    parser.add_argument("--arch", type=str, default="signnet_geo_tcn", choices=["signnet_geo_tcn", "signnet_geo_bigru"])
    parser.add_argument("--train-npz", type=str, default="data/processed/online_vsl_train.npz")
    parser.add_argument("--val-npz", type=str, default="data/processed/online_vsl_val.npz")
    parser.add_argument("--test-npz", type=str, default="data/processed/online_vsl_test.npz")
    parser.add_argument("--metadata", type=str, default="data/processed/online_vsl_metadata.json")
    parser.add_argument("--extra-train-npz", type=str, default="data/processed/web_lecture_extra_train.npz")
    parser.add_argument("--output-dir", type=str, default="data/pipeline/experiments")
    parser.add_argument("--epochs", type=int, default=110)
    parser.add_argument("--hidden-dim", type=int, default=96)
    parser.add_argument("--repeats", type=int, default=10)
    parser.add_argument("--lr", type=float, default=1.5e-3)
    parser.add_argument("--weight-decay", type=float, default=2e-2)
    parser.add_argument("--dropout", type=float, default=0.25)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    if args.config:
        cfg = ExperimentConfig.load_json(Path(args.config))
    else:
        cfg = ExperimentConfig(
            experiment_name=args.name,
            architecture=args.arch,
            train_npz=args.train_npz,
            val_npz=args.val_npz,
            test_npz=args.test_npz,
            metadata_json=args.metadata,
            extra_train_npz=args.extra_train_npz if args.extra_train_npz else None,
            output_dir=args.output_dir,
            epochs=args.epochs,
            hidden_dim=args.hidden_dim,
            repeats_per_epoch=args.repeats,
            lr=args.lr,
            weight_decay=args.weight_decay,
            dropout=args.dropout,
            seed=args.seed,
        )

    res = run_training_experiment(cfg)
    print(json.dumps(res, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
