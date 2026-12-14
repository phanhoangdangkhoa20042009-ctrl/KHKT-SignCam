import json
import numpy as np
import pytest
import torch

from src.khkt_signcam.data.build_online_vsl_dataset import (
    assign_stratified_video_splits,
    check_split_nearest_neighbor_leakage,
    load_deduplicated_voya_vsl_records,
    partition_multi_signer_benchmark_and_gallery,
    save_benchmark_npz_and_metadata,
    save_gallery_npz_and_metadata,
)
from src.khkt_signcam.data.video_landmark_extractor import FEATURE_DIM, NMM_DIM, TIME_STEPS, VideoSampleRecord
from src.khkt_signcam.ml.backtest_video import backtest_video_file, run_backtest_on_arrays
from src.khkt_signcam.ml.finetune_online_vsl import _assert_zero_leakage, finetune_online_vsl
from src.khkt_signcam.ml.models.signnet import SignNet
from src.khkt_signcam.ml.train_signnet import train_signnet
from src.khkt_signcam.models.vsl_onnx_exporter import (
    export_signnet_bundle,
    verify_pytorch_onnx_parity,
)


def test_assign_stratified_video_splits_zero_leakage():
    records = []
    for word_idx in range(5):
        lbl = f"word_{word_idx}"
        for vid_idx in range(3):
            vid = f"vid_{word_idx}_{vid_idx}"
            # 2 segments per video
            for _ in range(2):
                records.append(
                    VideoSampleRecord(
                        video_id=vid,
                        signer_id=f"signer_{vid_idx}",
                        label=lbl,
                        frames=np.zeros((20, FEATURE_DIM), dtype=np.float32),
                        nmm_frames=np.zeros((20, NMM_DIM), dtype=np.float32),
                    )
                )

    split_recs = assign_stratified_video_splits(records)
    by_video = {}
    by_signer = {}
    split_vids = {"train": set(), "val": set(), "test": set()}
    split_signers = {"train": set(), "val": set(), "test": set()}
    for r in split_recs:
        by_video.setdefault(r.video_id, set()).add(r.split)
        by_signer.setdefault(r.signer_id, set()).add(r.split)
        split_vids[r.split].add(r.video_id)
        split_signers[r.split].add(r.signer_id)

    assert all(len(s) == 1 for s in by_video.values())
    assert all(len(s) == 1 for s in by_signer.values())
    assert split_vids["train"].isdisjoint(split_vids["test"])
    assert split_vids["train"].isdisjoint(split_vids["val"])
    assert split_vids["val"].isdisjoint(split_vids["test"])
    assert split_signers["train"].isdisjoint(split_signers["test"])
    assert split_signers["train"].isdisjoint(split_signers["val"])
    assert split_signers["val"].isdisjoint(split_signers["test"])
    for word_idx in range(5):
        lbl = f"word_{word_idx}"
        assert any(r.label == lbl and r.split == "train" for r in split_recs)
        assert any(r.label == lbl and r.split == "test" for r in split_recs)


def test_assign_stratified_video_splits_multi_label_video_and_many_signers(tmp_path):
    records = []
    # 6 signers across 5 words, plus a multi-label video shared by signer_0
    for signer_idx in range(6):
        for word_idx in range(5):
            vid = f"multi_vid_{signer_idx}" if word_idx < 2 else f"vid_{signer_idx}_{word_idx}"
            records.append(
                VideoSampleRecord(
                    video_id=vid,
                    signer_id=f"signer_{signer_idx}",
                    label=f"word_{word_idx}",
                    frames=np.zeros((20, FEATURE_DIM), dtype=np.float32),
                    nmm_frames=np.zeros((20, NMM_DIM), dtype=np.float32),
                )
            )

    split_recs = assign_stratified_video_splits(records, val_ratio=0.17, test_ratio=0.17)
    split_vids = {"train": set(), "val": set(), "test": set()}
    split_signers = {"train": set(), "val": set(), "test": set()}
    for r in split_recs:
        split_vids[r.split].add(r.video_id)
        split_signers[r.split].add(r.signer_id)

    assert split_vids["train"].isdisjoint(split_vids["val"])
    assert split_vids["train"].isdisjoint(split_vids["test"])
    assert split_vids["val"].isdisjoint(split_vids["test"])
    assert split_signers["train"].isdisjoint(split_signers["val"])
    assert split_signers["train"].isdisjoint(split_signers["test"])
    assert split_signers["val"].isdisjoint(split_signers["test"])

    saved, meta_path = save_benchmark_npz_and_metadata(
        split_recs,
        {f"word_{i}": f"Từ {i}" for i in range(5)},
        tmp_path,
    )
    assert "train" in saved and "val" in saved and "test" in saved
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    assert meta["0"]["num_signers"] == 6
    _assert_zero_leakage(str(saved["train"]), str(saved["val"]), str(saved["test"]))

    # Multi-signer sharing a video_id must stay in same component (zero video & signer leakage)
    coupled = [
        VideoSampleRecord("shared_vid", "s_a", "w0", np.zeros((15, FEATURE_DIM), np.float32), np.zeros((15, NMM_DIM), np.float32)),
        VideoSampleRecord("shared_vid", "s_b", "w1", np.zeros((15, FEATURE_DIM), np.float32), np.zeros((15, NMM_DIM), np.float32)),
        VideoSampleRecord("other_vid_a", "s_a", "w1", np.zeros((15, FEATURE_DIM), np.float32), np.zeros((15, NMM_DIM), np.float32)),
        VideoSampleRecord("indep_vid_1", "s_c", "w0", np.zeros((15, FEATURE_DIM), np.float32), np.zeros((15, NMM_DIM), np.float32)),
        VideoSampleRecord("indep_vid_2", "s_d", "w1", np.zeros((15, FEATURE_DIM), np.float32), np.zeros((15, NMM_DIM), np.float32)),
    ]
    coupled_splits = assign_stratified_video_splits(coupled)
    assert len({r.split for r in coupled_splits if r.signer_id in ("s_a", "s_b")}) == 1


def _write_dummy_npz(path, video_ids, signer_ids, num_classes=3):
    n = len(video_ids)
    np.savez_compressed(
        path,
        sequences=np.zeros((n, TIME_STEPS, FEATURE_DIM), dtype=np.float32),
        nmm_sequences=np.zeros((n, TIME_STEPS, NMM_DIM), dtype=np.float32),
        labels=np.array([i % num_classes for i in range(n)], dtype=np.int64),
        label_names=np.array([f"w_{i % num_classes}" for i in range(n)]),
        video_ids=np.array(video_ids),
        signer_ids=np.array(signer_ids),
    )


def test_assert_zero_leakage_enforces_signer_and_video_and_no_val_fallback(tmp_path):
    tr = tmp_path / "train.npz"
    va = tmp_path / "val.npz"
    te = tmp_path / "test.npz"
    meta = tmp_path / "meta.json"
    meta.write_text(json.dumps({"0": {"name": "w_0"}, "1": {"name": "w_1"}}), encoding="utf-8")

    # 1) Disjoint passes
    _write_dummy_npz(tr, ["v1"], ["s1"])
    _write_dummy_npz(va, ["v2"], ["s2"])
    _write_dummy_npz(te, ["v3"], ["s3"])
    _assert_zero_leakage(str(tr), str(va), str(te))

    # 2) Distinct video_ids but overlapping signer_id between train and test -> MUST fail
    _write_dummy_npz(te, ["v3"], ["s1"])
    with pytest.raises(RuntimeError):
        _assert_zero_leakage(str(tr), str(va), str(te))

    # 3) Overlapping signer_id between val and test -> MUST fail
    _write_dummy_npz(te, ["v3"], ["s2"])
    with pytest.raises(RuntimeError):
        _assert_zero_leakage(str(tr), str(va), str(te))

    # 4) Missing signer_ids key -> fail closed when require_group_ids=True
    np.savez_compressed(
        te,
        sequences=np.zeros((1, TIME_STEPS, FEATURE_DIM), dtype=np.float32),
        labels=np.array([0], dtype=np.int64),
        video_ids=np.array(["v3"]),
    )
    with pytest.raises(RuntimeError):
        _assert_zero_leakage(str(tr), str(va), str(te), require_group_ids=True)

    # 5) Missing val_npz in finetune_online_vsl -> MUST raise FileNotFoundError (no test_npz fallback)
    _write_dummy_npz(te, ["v3"], ["s3"])
    with pytest.raises(FileNotFoundError):
        finetune_online_vsl(
            train_npz=str(tr),
            val_npz=str(tmp_path / "missing_val.npz"),
            test_npz=str(te),
            metadata_json=str(meta),
            epochs=1,
        )


def test_run_backtest_on_arrays_with_temp_onnx(tmp_path):
    onnx_path = tmp_path / "tiny_signnet.onnx"
    meta_path = tmp_path / "meta.json"

    model = SignNet(num_classes=4)
    model.eval()
    torch.onnx.export(
        model,
        torch.randn(1, 35, FEATURE_DIM),
        str(onnx_path),
        input_names=["landmarks"],
        output_names=["logits"],
        dynamic_axes={"landmarks": {0: "batch_size"}, "logits": {0: "batch_size"}},
        opset_version=14,
        dynamo=False,
    )

    meta = {str(i): {"name": f"tu_{i}", "label_vi": f"Từ {i}"} for i in range(4)}
    meta_path.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")

    seq = np.zeros((75, FEATURE_DIM), dtype=np.float32)
    # Canonical window 1: right arm wrist [15:17] + right hand presence [157]
    seq[10:25, 10] = 1.0
    seq[10:25, 157] = 1.0
    for t in range(10, 25):
        seq[t, 15:17] = [0.4 + 0.03 * t, 0.5]
        seq[t, 92:95] = [0.1 + 0.01 * t, 0.2, -0.05]
    # Canonical window 2: left arm wrist [5:7] + left hand presence [88]
    seq[45:60, 0] = 1.0
    seq[45:60, 88] = 1.0
    for t in range(45, 60):
        seq[t, 5:7] = [0.2 + 0.03 * t, 0.4]
        seq[t, 23:26] = [0.1 + 0.01 * t, 0.3, -0.05]

    windows = run_backtest_on_arrays(
        seq,
        onnx_path=str(onnx_path),
        metadata_json=str(meta_path),
        fps=30.0,
        top_k=3,
        segment_active=True,
    )
    assert len(windows) == 2
    for w in windows:
        assert len(w["predictions"]) == 3
        total_conf = sum(p["confidence"] for p in w["predictions"])
        assert 0.0 < total_conf <= 100.05


def test_backtest_missing_video_raises(tmp_path):
    with pytest.raises(FileNotFoundError):
        backtest_video_file(str(tmp_path / "nonexistent.mp4"))


def test_partition_multi_signer_separates_single_signer_gallery(tmp_path):
    rng = np.random.default_rng(7)
    records = []
    # 3 multi-signer classes across 3 distinct signers (QIPEDC-like)
    for w in ("word_a", "word_b", "word_c"):
        for s in ("qipedc_B", "qipedc_N", "qipedc_T"):
            records.append(
                VideoSampleRecord(
                    video_id=f"vid_{w}_{s}",
                    signer_id=s,
                    label=w,
                    frames=rng.normal(0.0, 0.2, size=(20, FEATURE_DIM)).astype(np.float32),
                    nmm_frames=np.zeros((20, NMM_DIM), dtype=np.float32),
                )
            )
    # 2 two-signer classes across vid33 signers (signer_05 + signer_07)
    for w in ("vid33_multi_1", "vid33_multi_2"):
        for s in ("local_signer_05", "local_signer_07"):
            records.append(
                VideoSampleRecord(
                    video_id=f"vid_{w}_{s}",
                    signer_id=s,
                    label=w,
                    frames=rng.normal(0.5, 0.2, size=(20, FEATURE_DIM)).astype(np.float32),
                    nmm_frames=np.zeros((20, NMM_DIM), dtype=np.float32),
                )
            )
    # 2 single-signer classes (MUST go strictly to DTW retrieval gallery!)
    for w in ("single_only_1", "single_only_2"):
        records.append(
            VideoSampleRecord(
                video_id=f"vid_{w}_s1",
                signer_id="local_signer_01",
                label=w,
                frames=rng.normal(-0.5, 0.2, size=(20, FEATURE_DIM)).astype(np.float32),
                nmm_frames=np.zeros((20, NMM_DIM), dtype=np.float32),
            )
        )

    bench, gallery = partition_multi_signer_benchmark_and_gallery(records, min_signers=2)
    bench_labels = {r.label for r in bench}
    gallery_labels = {r.label for r in gallery}
    assert gallery_labels == {"single_only_1", "single_only_2"}
    assert bench_labels.isdisjoint(gallery_labels)
    assert len(bench_labels) == 5

    splits = assign_stratified_video_splits(bench, val_ratio=0.25, test_ratio=0.25, require_train_coverage=True)
    train_lbls = {r.label for r in splits if r.split == "train"}
    val_lbls = {r.label for r in splits if r.split == "val"}
    test_lbls = {r.label for r in splits if r.split == "test"}
    assert val_lbls <= train_lbls
    assert test_lbls <= train_lbls
    # Ensure local_signer_* is NOT dumped 100% into train
    vid33_splits = {r.split for r in splits if r.signer_id.startswith("local_signer_")}
    assert len(vid33_splits) >= 2

    g_npz, g_meta = save_gallery_npz_and_metadata(gallery, {w: w for w in gallery_labels}, tmp_path)
    assert g_npz is not None and g_npz.exists()
    assert g_meta is not None and g_meta.exists()

    nn_audit = check_split_nearest_neighbor_leakage(splits)
    assert "test" in nn_audit["splits"]
    assert nn_audit["splits"]["test"]["near_duplicate_count"] == 0


def test_voya_records_never_create_fake_modulo_signers(tmp_path):
    rng = np.random.default_rng(11)
    x = rng.normal(0.0, 0.3, size=(20, TIME_STEPS, FEATURE_DIM)).astype(np.float32)
    y = np.array([0] * 10 + [1] * 10, dtype=np.int64)
    np.savez_compressed(tmp_path / "real_vsl_train.npz", sequences=x[:14], labels=y[:14])
    np.savez_compressed(tmp_path / "real_vsl_test.npz", sequences=x[14:], labels=y[14:])
    (tmp_path / "real_vsl_metadata.json").write_text(
        json.dumps({"0": {"name": "a", "label_vi": "A"}, "1": {"name": "b", "label_vi": "B"}}),
        encoding="utf-8",
    )
    recs, _vi = load_deduplicated_voya_vsl_records(processed_dir=tmp_path, min_unique_per_class=4, num_signers=8)
    assert len(recs) > 0
    unique_signers = {r.signer_id for r in recs}
    assert unique_signers == {"voya_unattributed_gallery"}
    bench, gallery = partition_multi_signer_benchmark_and_gallery(recs, min_signers=2)
    assert bench == []
    assert len(gallery) == len(recs)


def test_train_signnet_rejects_test_as_val_and_uses_disjoint_val(tmp_path):
    rng = np.random.default_rng(19)
    tr_path = tmp_path / "tr.npz"
    te_path = tmp_path / "te.npz"
    np.savez_compressed(
        tr_path,
        sequences=rng.normal(0.0, 0.5, size=(12, TIME_STEPS, FEATURE_DIM)).astype(np.float32),
        labels=np.array([i % 3 for i in range(12)], dtype=np.int64),
        video_ids=np.array([f"tr_v{i}" for i in range(12)]),
        signer_ids=np.array([f"tr_s{i % 4}" for i in range(12)]),
    )
    np.savez_compressed(
        te_path,
        sequences=rng.normal(0.0, 0.5, size=(6, TIME_STEPS, FEATURE_DIM)).astype(np.float32),
        labels=np.array([i % 3 for i in range(6)], dtype=np.int64),
        video_ids=np.array([f"te_v{i}" for i in range(6)]),
        signer_ids=np.array([f"te_s{i % 2}" for i in range(6)]),
    )

    # Passing test_npz as val_npz MUST raise ValueError
    with pytest.raises(ValueError):
        train_signnet(
            train_npz=str(tr_path),
            val_npz=str(te_path),
            test_npz=str(te_path),
            epochs=1,
            checkpoint_dir=str(tmp_path / "ckpt"),
            export_onnx=str(tmp_path / "m.onnx"),
            log_json=str(tmp_path / "log.json"),
        )

    # With val_npz=None, carves validation solely from train_npz (test_used_for_validation=False)
    hist = train_signnet(
        train_npz=str(tr_path),
        val_npz=None,
        test_npz=str(te_path),
        epochs=2,
        batch_size=4,
        checkpoint_dir=str(tmp_path / "ckpt"),
        export_onnx=str(tmp_path / "m.onnx"),
        log_json=str(tmp_path / "log.json"),
    )
    assert hist["test_used_for_validation"] is False
    assert "final_heldout_test_metrics" in hist
    assert "gate2_overfitting" in hist
    assert (tmp_path / "m.onnx").exists()
    assert not (tmp_path / "m.onnx.data").exists()


def test_finetune_gate1_gate2_and_paired_onnx_manifest(tmp_path):
    rng = np.random.default_rng(23)
    num_classes = 6
    meta = {str(i): {"name": f"sign_{i}", "label_vi": f"Ký hiệu {i}"} for i in range(num_classes)}
    meta_path = tmp_path / "meta.json"
    meta_path.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")

    def _mk_split(path, signers, n_per_signer=6):
        seqs = []
        lbls = []
        vids = []
        sids = []
        for s in signers:
            for c in range(n_per_signer):
                base = np.full((TIME_STEPS, FEATURE_DIM), float(c) * 0.1, dtype=np.float32)
                seqs.append(base + rng.normal(0.0, 0.05, size=(TIME_STEPS, FEATURE_DIM)).astype(np.float32))
                lbls.append(c % num_classes)
                vids.append(f"{s}_v_{c}")
                sids.append(s)
        np.savez_compressed(
            path,
            sequences=np.stack(seqs),
            nmm_sequences=np.zeros((len(seqs), TIME_STEPS, NMM_DIM), dtype=np.float32),
            labels=np.array(lbls, dtype=np.int64),
            video_ids=np.array(vids),
            signer_ids=np.array(sids),
        )

    tr_p = tmp_path / "tr.npz"
    va_p = tmp_path / "va.npz"
    te_p = tmp_path / "te.npz"
    _mk_split(tr_p, ["s_tr_1", "s_tr_2"])
    _mk_split(va_p, ["s_va_1"])
    _mk_split(te_p, ["s_te_1"])

    manifest_p = tmp_path / "signnet_vsl_manifest.json"
    fp32_p = tmp_path / "signnet_vsl_fp32.onnx"
    int8_p = tmp_path / "signnet_vsl_int8.onnx"

    report = finetune_online_vsl(
        train_npz=str(tr_p),
        val_npz=str(va_p),
        test_npz=str(te_p),
        metadata_json=str(meta_path),
        pretrained_ckpt=str(tmp_path / "nonexistent_ckpt.pth"),
        checkpoint_out=str(tmp_path / "best.pth"),
        export_onnx=str(tmp_path / "online.onnx"),
        log_json=str(tmp_path / "log.json"),
        eval_json=str(tmp_path / "eval.json"),
        epochs=3,
        batch_size=4,
        public_fp32_onnx=str(fp32_p),
        public_int8_onnx=str(int8_p),
        public_manifest_json=str(manifest_p),
        parity_tol=1e-3,
    )

    assert report["zero_leakage_verified"] is True
    assert report["onnx_parity"]["passed"] is True
    assert report["onnx_parity"]["max_abs_diff"] < 1e-3
    assert "gate1_signer_independent" in report
    assert "before" in report["gate1_signer_independent"]
    assert "after" in report["gate1_signer_independent"]
    assert "top5_accuracy" in report["gate1_signer_independent"]["after"]
    assert "s_te_1" in report["gate1_signer_independent"]["per_signer_test"]
    assert "gate2_overfitting" in report
    assert "train_val_acc_gap" in report["gate2_overfitting"]
    assert "train_test_acc_gap" in report["gate2_overfitting"]

    assert fp32_p.exists() and int8_p.exists() and manifest_p.exists()
    manifest = json.loads(manifest_p.read_text(encoding="utf-8"))
    assert manifest["inputName"] == "landmarks"
    assert manifest["outputName"] == "logits"
    assert manifest["featureDim"] == 162
    assert manifest["seqLen"] == 35
    assert manifest["featureLayout"] == "observer_162"
    assert manifest["labels"] == [f"sign_{i}" for i in range(num_classes)]
    assert manifest["fp32Parity"]["max_abs_diff"] < 1e-3


def test_export_signnet_bundle_parity_standalone(tmp_path):
    model = SignNet(num_classes=5)
    model.eval()
    bundle = export_signnet_bundle(
        model=model,
        labels=["a", "b", "c", "d", "e"],
        fp32_path=tmp_path / "s_fp32.onnx",
        int8_path=tmp_path / "s_int8.onnx",
        manifest_path=tmp_path / "s_manifest.json",
        max_abs_tol=1e-3,
    )
    assert bundle["fp32_parity"]["passed"] is True
    assert bundle["fp32_parity"]["max_abs_diff"] < 1e-3
    parity_recheck = verify_pytorch_onnx_parity(model, tmp_path / "s_fp32.onnx", max_abs_tol=1e-3)
    assert parity_recheck["passed"] is True
