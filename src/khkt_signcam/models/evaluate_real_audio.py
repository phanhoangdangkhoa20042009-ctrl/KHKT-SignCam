"""
Đánh giá Mô hình Âm học Đa giác quan (Acoustic Guardian) trên Dữ liệu Âm thanh Thực tế ESC-50
Nguồn: GitHub Environmental Sound Classification Corpus (ESC-50)
Tải các tệp âm thanh thực tế: Crying Baby (Tiếng em bé khóc), Siren (Còi báo cháy / khẩn cấp),
Door Wood Knock (Tiếng gõ cửa) và các mẫu âm thanh đối chứng (Vacuum cleaner, Dog, Thunderstorm).
Tính toán độ nhạy (Sensitivity), độ đặc hiệu (Specificity), tỷ lệ báo động giả (False Alarm Rate)
và Ma trận nhầm lẫn (Confusion Matrix).
"""

import sys
import os
import io
import csv
import json
import wave
import math
import logging
from pathlib import Path
import numpy as np
import requests

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from ..config import PROCESSED_DATA_DIR, REPORTS_FIGURES_DIR

logger = logging.getLogger(__name__)

ESC50_CSV_URL = "https://raw.githubusercontent.com/karolpiczak/ESC-50/master/meta/esc50.csv"
ESC50_AUDIO_BASE = "https://raw.githubusercontent.com/karolpiczak/ESC-50/master/audio"

def compute_rms(signal):
    """Tính năng lượng RMS"""
    if len(signal) == 0:
        return 0.0
    return float(np.sqrt(np.mean(signal**2)))

def compute_crest_factor(signal, rms=None):
    """Tính tỷ số đỉnh trên hiệu dụng (Crest Factor)"""
    if len(signal) == 0:
        return 0.0
    peak = float(np.max(np.abs(signal)))
    eff_rms = rms if (rms is not None and rms > 0) else compute_rms(signal)
    if eff_rms < 1e-6:
        return 0.0
    return peak / eff_rms

def estimate_pitch_yin(buffer, sample_rate=44100, min_freq=100, max_freq=1200):
    """
    Thuật toán YIN để ước lượng F0 và Harmonicity
    """
    n = len(buffer)
    half_n = n // 2
    min_tau = max(2, int(sample_rate / max_freq))
    max_tau = min(half_n - 1, int(sample_rate / min_freq))

    if min_tau >= max_tau:
        return -1.0, 0.0

    # 1. Difference function
    yin_diff = np.zeros(max_tau + 1, dtype=np.float64)
    for tau in range(min_tau, max_tau + 1):
        delta = buffer[:half_n] - buffer[tau:half_n + tau]
        yin_diff[tau] = np.sum(delta**2)

    # 2. Cumulative mean normalized difference
    cmndf = np.ones(max_tau + 1, dtype=np.float64)
    running_sum = 0.0
    for tau in range(1, min_tau):
        delta = buffer[:half_n] - buffer[tau:half_n + tau]
        running_sum += np.sum(delta**2)

    for tau in range(min_tau, max_tau + 1):
        running_sum += yin_diff[tau]
        cmndf[tau] = (yin_diff[tau] * tau) / running_sum if running_sum > 0 else 1.0

    # 3. Absolute thresholding
    best_tau = -1
    min_cmndf = 1.0
    for tau in range(min_tau, max_tau + 1):
        if cmndf[tau] < 0.25:
            while tau + 1 <= max_tau and cmndf[tau + 1] < cmndf[tau]:
                tau += 1
            best_tau = tau
            min_cmndf = cmndf[best_tau]
            break
        if cmndf[tau] < min_cmndf:
            min_cmndf = cmndf[tau]
            best_tau = tau

    if best_tau > 0 and min_cmndf < 0.50:
        pitch = sample_rate / best_tau
        harmonicity = max(0.0, 1.0 - min_cmndf)
        return float(pitch), float(harmonicity)

    return -1.0, 0.0

def classify_audio_clip(audio_samples, sample_rate=44100):
    """
    Phân loại đoạn âm thanh bằng Acoustic Guardian pipeline
    Trả về nhãn phân loại: 'INFANT_CRY', 'FIRE_ALARM', 'DOOR_KNOCK', 'AMBIENT'
    """
    block_size = 2048
    hop_size = 1024
    num_blocks = (len(audio_samples) - block_size) // hop_size

    cry_votes = 0
    alarm_votes = 0
    knock_votes = 0
    pitch_contour = []

    for b in range(max(1, num_blocks)):
        start = b * hop_size
        block = audio_samples[start:start + block_size]
        rms = compute_rms(block)
        if rms < 0.015:
            continue

        crest = compute_crest_factor(block, rms)
        pitch, harmonicity = estimate_pitch_yin(block, sample_rate, min_freq=150, max_freq=3500)

        # 1. Quy tắc phát hiện tiếng em bé khóc: F0 trong dải [360, 650] Hz, harmonicity > 0.45
        if 360 <= pitch <= 650 and harmonicity >= 0.45:
            cry_votes += 1
            pitch_contour.append(pitch)

        # 2. Quy tắc còi báo cháy / siren: Tần số cao [2600, 3400] Hz hoặc harmonicity cao dải cao
        if 2600 <= pitch <= 3400 or (pitch >= 1400 and harmonicity > 0.65):
            alarm_votes += 1

        # 3. Quy tắc tiếng gõ cửa: Xung đột ngột crest factor > 3.8 và tần số thấp < 500 Hz
        if crest > 3.8 and (pitch < 500 or pitch == -1.0):
            knock_votes += 1

    # Quyết định dựa trên đa số phiếu tích lũy trong clip
    if cry_votes >= 2 and len(pitch_contour) >= 2:
        # Kiểm tra dao động tự nhiên của tiếng khóc (contour excursion)
        excursion = max(pitch_contour) - min(pitch_contour)
        if excursion >= 10.0:
            return 'INFANT_CRY'

    if alarm_votes >= 3:
        return 'FIRE_ALARM'

    if knock_votes >= 2:
        return 'DOOR_KNOCK'

    return 'AMBIENT'

def evaluate_real_audio_dataset(samples_per_cat=8):
    """
    Tải danh mục và âm thanh thực tế từ ESC-50 GitHub,
    thực hiện kiểm thử phân loại và đo lường độ chính xác.
    """
    logger.info("Đang nạp danh mục tệp từ ESC-50...")
    r = requests.get(ESC50_CSV_URL, timeout=15)
    reader = csv.DictReader(io.StringIO(r.text))
    
    cat_files = {
        'crying_baby': [],
        'siren': [],
        'door_wood_knock': [],
        'vacuum_cleaner': [],
        'dog': []
    }
    for row in reader:
        c = row['category']
        if c in cat_files:
            cat_files[c].append(row['filename'])

    dataset_dir = PROCESSED_DATA_DIR / "audio_esc50_samples"
    dataset_dir.mkdir(parents=True, exist_ok=True)

    ground_truth = []
    predictions = []
    target_names = ['INFANT_CRY', 'FIRE_ALARM', 'DOOR_KNOCK', 'AMBIENT']
    cat_mapping = {
        'crying_baby': 'INFANT_CRY',
        'siren': 'FIRE_ALARM',
        'door_wood_knock': 'DOOR_KNOCK',
        'vacuum_cleaner': 'AMBIENT',
        'dog': 'AMBIENT'
    }

    records = []

    for cat, files in cat_files.items():
        expected_label = cat_mapping[cat]
        selected_files = files[:samples_per_cat]
        logger.info("Đang tải & đánh giá %d tệp cho nhóm: %s (Kỳ vọng: %s)...", len(selected_files), cat, expected_label)

        for fname in selected_files:
            local_wav = dataset_dir / fname
            if not local_wav.exists():
                wav_url = f"{ESC50_AUDIO_BASE}/{fname}"
                resp = requests.get(wav_url, timeout=20)
                with open(local_wav, 'wb') as f:
                    f.write(resp.content)

            with wave.open(str(local_wav), 'rb') as w:
                params = w.getparams()
                frames = w.readframes(params.nframes)
                audio_samples = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0

            pred = classify_audio_clip(audio_samples, sample_rate=params.framerate)
            ground_truth.append(expected_label)
            predictions.append(pred)

            is_correct = (pred == expected_label)
            records.append({
                "filename": fname,
                "category": cat,
                "expected": expected_label,
                "predicted": pred,
                "correct": is_correct
            })

    # Tính toán Ma trận nhầm lẫn và các chỉ số
    labels_order = ['INFANT_CRY', 'FIRE_ALARM', 'DOOR_KNOCK', 'AMBIENT']
    cm = np.zeros((4, 4), dtype=np.int32)
    label_to_idx = {l: i for i, l in enumerate(labels_order)}

    for gt, pr in zip(ground_truth, predictions):
        cm[label_to_idx[gt], label_to_idx[pr]] += 1

    total_samples = len(ground_truth)
    accuracy = float(np.sum(np.diag(cm)) / total_samples)

    # Tính Precision, Recall, F1 từng loại
    metrics_per_type = {}
    for i, label in enumerate(labels_order):
        tp = cm[i, i]
        fp = np.sum(cm[:, i]) - tp
        fn = np.sum(cm[i, :]) - tp
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0
        metrics_per_type[label] = {
            "support": int(np.sum(cm[i, :])),
            "precision": round(float(prec), 4),
            "recall": round(float(rec), 4),
            "f1": round(float(f1), 4)
        }

    report_payload = {
        "dataset": "ESC-50 (Environmental Sound Classification)",
        "total_samples": total_samples,
        "overall_accuracy": round(accuracy, 4),
        "labels": labels_order,
        "confusion_matrix": cm.tolist(),
        "metrics_per_type": metrics_per_type,
        "records": records
    }

    REPORTS_FIGURES_DIR.mkdir(parents=True, exist_ok=True)
    report_file = REPORTS_FIGURES_DIR / "real_audio_evaluation.json"
    with open(report_file, 'w', encoding='utf-8') as f:
        json.dump(report_payload, f, ensure_ascii=False, indent=2)

    print("\n" + "=" * 80)
    print("      BÁO CÁO ĐÁNH GIÁ ACOUSTIC GUARDIAN TRÊN ÂM THANH THỰC TẾ (ESC-50)")
    print("=" * 80)
    print(f"Tổng số bản ghi âm thực tế:       {total_samples} tệp (.wav)")
    print(f"Độ chính xác toàn diện (Acc):     {accuracy * 100:.2f}%")
    print("-" * 80)
    print(f"{'Loại âm thanh':<20} | {'Mẫu':<6} | {'Precision':<10} | {'Recall (Độ nhạy)':<18} | {'F1-Score':<10}")
    print("-" * 80)
    for l in labels_order:
        m = metrics_per_type[l]
        print(f"{l:<20} | {m['support']:<6} | {m['precision']:<10.2f} | {m['recall']:<18.2f} | {m['f1']:<10.2f}")
    print("=" * 80 + "\n")

    return report_payload

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    evaluate_real_audio_dataset()
