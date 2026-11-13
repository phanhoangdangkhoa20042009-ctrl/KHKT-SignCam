"""
Mô hình huấn luyện Phân loại Âm học Môi trường Thực tế (Acoustic Guardian Training Pipeline)
Sử dụng tập dữ liệu âm thanh môi trường thực tế ESC-50 (GitHub - Karol Piczak).
Trích xuất 16 đặc trưng âm học vật lý (Spectral Centroid, Rolloff, Flux, ZCR, Crest, YIN F0, Harmonicity, Impulses, Flatness).
Huấn luyện mô hình Random Forest Ensemble trên thiết bị và biên dịch sang JavaScript thuần Zero-GC.
"""

import sys
import io
import csv
import json
import wave
import math
import logging
from pathlib import Path
import numpy as np
import scipy.signal
import requests
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, confusion_matrix, accuracy_score

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from ..config import PROCESSED_DATA_DIR, REPORTS_FIGURES_DIR

logger = logging.getLogger(__name__)

ESC50_CSV_URL = "https://raw.githubusercontent.com/karolpiczak/ESC-50/master/meta/esc50.csv"
ESC50_AUDIO_BASE = "https://raw.githubusercontent.com/karolpiczak/ESC-50/master/audio"

TARGET_CLASSES = [
    'AMBIENT',
    'INFANT_CRY',
    'FIRE_ALARM',
    'DOOR_KNOCK',
    'CAR_HORN',
    'GLASS_BREAK'
]

CATEGORY_MAP = {
    'vacuum_cleaner': 'AMBIENT',
    'dog': 'AMBIENT',
    'keyboard_typing': 'AMBIENT',
    'clock_tick': 'AMBIENT',
    'rain': 'AMBIENT',
    'footsteps': 'AMBIENT',
    'toilet_flush': 'AMBIENT',
    'washing_machine': 'AMBIENT',
    'crying_baby': 'INFANT_CRY',
    'siren': 'FIRE_ALARM',
    'clock_alarm': 'FIRE_ALARM',
    'door_wood_knock': 'DOOR_KNOCK',
    'door_wood_creaks': 'DOOR_KNOCK',
    'car_horn': 'CAR_HORN',
    'glass_breaking': 'GLASS_BREAK'
}

FEATURE_NAMES = [
    'rms_mean',
    'rms_std',
    'crest_max',
    'crest_mean',
    'zcr_mean',
    'zcr_std',
    'spec_centroid_mean',
    'spec_centroid_std',
    'spec_rolloff_mean',
    'spec_flux_mean',
    'f0_median',
    'f0_std',
    'harmonicity_mean',
    'voiced_ratio',
    'impulse_count',
    'temporal_flatness'
]

def compute_yin_f0_frame(buffer, sample_rate, min_freq=120, max_freq=3500):
    """Tính F0 và harmonicity của 1 frame bằng YIN"""
    n = len(buffer)
    half_n = n // 2
    min_tau = max(2, int(sample_rate / max_freq))
    max_tau = min(half_n - 1, int(sample_rate / min_freq))

    if min_tau >= max_tau:
        return 0.0, 0.0

    delta = buffer[:half_n, None] - buffer[np.arange(min_tau, max_tau + 1)[None, :] + np.arange(half_n)[:, None]]
    yin_diff = np.sum(delta**2, axis=0)

    # CMNDF
    running_sum = np.cumsum(yin_diff)
    tau_vals = np.arange(min_tau, max_tau + 1)
    cmndf = (yin_diff * tau_vals) / (running_sum + 1e-12)

    min_idx = np.argmin(cmndf)
    min_val = cmndf[min_idx]
    best_tau = tau_vals[min_idx]

    if min_val < 0.45:
        pitch = sample_rate / best_tau
        harmonicity = max(0.0, 1.0 - min_val)
        return float(pitch), float(harmonicity)

    return 0.0, 0.0

def extract_audio_features(audio_samples, sample_rate=44100):
    """
    Trích xuất vector 16 đặc trưng âm học vật lý từ tín hiệu âm thanh
    """
    if len(audio_samples) < 2048:
        return np.zeros(len(FEATURE_NAMES), dtype=np.float32)

    # Chuẩn hóa biên độ
    peak = np.max(np.abs(audio_samples))
    if peak > 1e-6:
        sig = audio_samples / peak
    else:
        sig = audio_samples

    frame_size = 2048
    hop_size = 1024
    num_frames = (len(sig) - frame_size) // hop_size

    if num_frames <= 0:
        return np.zeros(len(FEATURE_NAMES), dtype=np.float32)

    rms_list = []
    crest_list = []
    zcr_list = []
    f0_list = []
    harm_list = []

    # 1. Trích xuất đặc trưng theo từng frame
    for i in range(num_frames):
        start = i * hop_size
        frame = sig[start:start + frame_size]

        rms = np.sqrt(np.mean(frame**2))
        rms_list.append(rms)

        peak_f = np.max(np.abs(frame))
        crest = (peak_f / (rms + 1e-6))
        crest_list.append(crest)

        # ZCR
        crossings = np.sum((frame[:-1] * frame[1:]) < 0) / (frame_size - 1)
        zcr_list.append(crossings)

        # YIN Pitch & Harmonicity
        f0, harm = compute_yin_f0_frame(frame, sample_rate)
        if f0 > 0:
            f0_list.append(f0)
            harm_list.append(harm)

    rms_arr = np.array(rms_list)
    crest_arr = np.array(crest_list)
    zcr_arr = np.array(zcr_list)

    rms_mean = float(np.mean(rms_arr))
    rms_std = float(np.std(rms_arr))
    crest_max = float(np.max(crest_arr))
    crest_mean = float(np.mean(crest_arr))
    zcr_mean = float(np.mean(zcr_arr))
    zcr_std = float(np.std(zcr_arr))

    # 2. Đặc trưng phổ qua STFT
    f, t_spec, Zxx = scipy.signal.stft(sig, fs=sample_rate, nperseg=frame_size, noverlap=frame_size - hop_size)
    mag = np.abs(Zxx) + 1e-12

    # Spectral Centroid
    centroids = np.sum(f[:, None] * mag, axis=0) / np.sum(mag, axis=0)
    spec_centroid_mean = float(np.mean(centroids))
    spec_centroid_std = float(np.std(centroids))

    # Spectral Rolloff (85%)
    cum_mag = np.cumsum(mag, axis=0)
    threshold = 0.85 * cum_mag[-1, :]
    rolloff_bins = np.argmax(cum_mag >= threshold[None, :], axis=0)
    rolloffs = f[rolloff_bins]
    spec_rolloff_mean = float(np.mean(rolloffs))

    # Spectral Flux
    diff = np.diff(mag, axis=1)
    diff = np.maximum(0, diff) # Half-wave rectification
    flux = np.sqrt(np.sum(diff**2, axis=0)) / (frame_size // 2)
    spec_flux_mean = float(np.mean(flux)) if len(flux) > 0 else 0.0

    # 3. Đặc trưng thanh điệu & F0
    if len(f0_list) > 0:
        f0_median = float(np.median(f0_list))
        f0_std = float(np.std(f0_list))
        harmonicity_mean = float(np.mean(harm_list))
        voiced_ratio = float(len(f0_list) / num_frames)
    else:
        f0_median = 0.0
        f0_std = 0.0
        harmonicity_mean = 0.0
        voiced_ratio = 0.0

    # 4. Đếm số xung đột ngột (Impulse count)
    impulse_thresh = rms_mean * 2.8
    impulse_count = float(np.sum((rms_arr > impulse_thresh) & (crest_arr > 3.5)))

    # 5. Temporal Flatness
    log_rms = np.log(rms_arr + 1e-6)
    geo_mean = np.exp(np.mean(log_rms))
    arith_mean = rms_mean + 1e-6
    temporal_flatness = float(min(1.0, geo_mean / arith_mean))

    features = [
        rms_mean,
        rms_std,
        crest_max,
        crest_mean,
        zcr_mean,
        zcr_std,
        spec_centroid_mean,
        spec_centroid_std,
        spec_rolloff_mean,
        spec_flux_mean,
        f0_median,
        f0_std,
        harmonicity_mean,
        voiced_ratio,
        impulse_count,
        temporal_flatness
    ]

    return np.array(features, dtype=np.float32)

def download_and_extract_dataset(samples_per_category=16):
    """
    Tải tệp âm thanh thực tế từ ESC-50 và trích xuất ma trận đặc trưng
    """
    logger.info("Đang nạp danh mục tệp từ ESC-50...")
    r = requests.get(ESC50_CSV_URL, timeout=15)
    reader = csv.DictReader(io.StringIO(r.text))

    cat_files = {cat: [] for cat in CATEGORY_MAP.keys()}
    for row in reader:
        c = row['category']
        if c in cat_files:
            cat_files[c].append(row['filename'])

    dataset_dir = PROCESSED_DATA_DIR / "audio_esc50_samples"
    dataset_dir.mkdir(parents=True, exist_ok=True)

    X = []
    y = []
    filenames = []

    for cat, files in cat_files.items():
        target_class = CATEGORY_MAP[cat]
        class_idx = TARGET_CLASSES.index(target_class)
        selected_files = files[:samples_per_category]

        logger.info("Nạp %d tệp cho nhóm %s -> lớp %s...", len(selected_files), cat, target_class)

        for fname in selected_files:
            local_wav = dataset_dir / fname
            if not local_wav.exists():
                wav_url = f"{ESC50_AUDIO_BASE}/{fname}"
                resp = requests.get(wav_url, timeout=20)
                with open(local_wav, 'wb') as f:
                    f.write(resp.content)

            with wave.open(str(local_wav), 'rb') as w:
                n_channels = w.getnchannels()
                sampwidth = w.getsampwidth()
                framerate = w.getframerate()
                n_frames = w.getnframes()
                raw_bytes = w.readframes(n_frames)

            if sampwidth == 2:
                samples = np.frombuffer(raw_bytes, dtype=np.int16).astype(np.float32) / 32768.0
            else:
                samples = np.frombuffer(raw_bytes, dtype=np.float32)

            if n_channels > 1:
                samples = samples[::n_channels]

            feats = extract_audio_features(samples, framerate)
            X.append(feats)
            y.append(class_idx)
            filenames.append(fname)

    X = np.array(X, dtype=np.float32)
    y = np.array(y, dtype=np.int32)
    logger.info("Đã hoàn tất trích xuất đặc trưng: X shape %s, y shape %s", X.shape, y.shape)

    return X, y, filenames

def export_forest_to_javascript(rf_model, class_names, feature_names):
    """
    Biên dịch mô hình Random Forest từ scikit-learn sang mã nguồn JavaScript thuần Zero-GC.
    """
    trees_json = []

    for est in rf_model.estimators_:
        tree = est.tree_
        nodes = []
        for i in range(tree.node_count):
            if tree.children_left[i] == -1 and tree.children_right[i] == -1:
                # Leaf node: lưu phân phối xác suất lớp
                vals = tree.value[i][0]
                prob = (vals / np.sum(vals)).round(4).tolist()
                nodes.append({
                    "is_leaf": True,
                    "probs": prob
                })
            else:
                nodes.append({
                    "is_leaf": False,
                    "feature": int(tree.feature[i]),
                    "threshold": round(float(tree.threshold[i]), 5),
                    "left": int(tree.children_left[i]),
                    "right": int(tree.children_right[i])
                })
        trees_json.append(nodes)

    js_code = f"""/**
 * Acoustic Guardian Trained Model
 * Mô hình Ensemble Cây Quyết định đã được huấn luyện trên dữ liệu âm thanh thực tế ESC-50.
 * 100% on-device, Zero-GC, không phụ thuộc thư viện ngoài.
 */

export const ACOUSTIC_TARGET_CLASSES = {json.dumps(class_names, ensure_ascii=False)};
export const ACOUSTIC_FEATURE_NAMES = {json.dumps(feature_names, ensure_ascii=False)};

export const ACOUSTIC_TREES = {json.dumps(trees_json, ensure_ascii=False)};

/**
 * Phân loại đặc trưng âm thanh theo mô hình Ensemble đã huấn luyện
 * @param {{Float32Array|number[]}} features - Vector 16 đặc trưng âm học
 * @returns {{{{ predictedClass: string, classIndex: number, confidence: number, probabilities: Object }}}}
 */
export function predictAcousticGuardian(features) {{
  const numClasses = ACOUSTIC_TARGET_CLASSES.length;
  const votes = new Float32Array(numClasses);
  const numTrees = ACOUSTIC_TREES.length;

  for (let t = 0; t < numTrees; t++) {{
    const nodes = ACOUSTIC_TREES[t];
    let curr = 0;
    while (!nodes[curr].is_leaf) {{
      const n = nodes[curr];
      if (features[n.feature] <= n.threshold) {{
        curr = n.left;
      }} else {{
        curr = n.right;
      }}
    }}
    const probs = nodes[curr].probs;
    for (let c = 0; c < numClasses; c++) {{
      votes[c] += probs[c];
    }}
  }}

  let bestIdx = 0;
  let maxScore = -1;
  const probabilities = {{}};

  for (let c = 0; c < numClasses; c++) {{
    const p = votes[c] / numTrees;
    probabilities[ACOUSTIC_TARGET_CLASSES[c]] = Math.round(p * 1000) / 1000;
    if (p > maxScore) {{
      maxScore = p;
      bestIdx = c;
    }}
  }}

  return {{
    predictedClass: ACOUSTIC_TARGET_CLASSES[bestIdx],
    classIndex: bestIdx,
    confidence: Math.round(maxScore * 1000) / 1000,
    probabilities
  }};
}}
"""
    return js_code, trees_json

def train_and_evaluate_audio_model():
    """
    Quy trình huấn luyện toàn diện mô hình phân loại âm học thực tế
    """
    X, y, filenames = download_and_extract_dataset(samples_per_category=20)

    # Phân chia Train/Test độc lập (stratified 70/30)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.30, random_state=42, stratify=y
    )

    logger.info("Huấn luyện trên %d mẫu, kiểm thử độc lập trên %d mẫu...", len(X_train), len(X_test))

    # Huấn luyện Random Forest 15 cây, độ sâu tối đa 7 với class_weight balanced
    rf = RandomForestClassifier(
        n_estimators=15,
        max_depth=7,
        min_samples_split=2,
        min_samples_leaf=1,
        class_weight='balanced',
        random_state=42
    )
    rf.fit(X_train, y_train)

    # Đánh giá trên tập kiểm thử độc lập (Held-out Test)
    y_pred = rf.predict(X_test)
    test_acc = accuracy_score(y_test, y_pred)
    cm = confusion_matrix(y_test, y_pred, labels=list(range(len(TARGET_CLASSES))))

    report_dict = classification_report(
        y_test, y_pred, target_names=TARGET_CLASSES, output_dict=True, zero_division=0
    )

    logger.info("Độ chính xác kiểm thử độc lập (Test Accuracy): %.2f%%", test_acc * 100)

    # Biên dịch sang JS
    js_source, trees_json = export_forest_to_javascript(rf, TARGET_CLASSES, FEATURE_NAMES)

    js_target = Path("src/audio/acousticGuardianTrainedModel.js")
    with open(js_target, 'w', encoding='utf-8') as f:
        f.write(js_source)
    logger.info("Đã xuất mô hình JavaScript sang: %s", js_target)

    # Xuất metadata JSON
    meta_target = PROCESSED_DATA_DIR / "acoustic_guardian_model.json"
    model_payload = {
        "dataset": "ESC-50 (Karol Piczak - GitHub)",
        "total_samples": len(X),
        "train_samples": len(X_train),
        "test_samples": len(X_test),
        "feature_dim": len(FEATURE_NAMES),
        "feature_names": FEATURE_NAMES,
        "classes": TARGET_CLASSES,
        "test_accuracy": round(float(test_acc), 4),
        "confusion_matrix": cm.tolist(),
        "classification_report": report_dict,
        "num_trees": len(trees_json)
    }

    with open(meta_target, 'w', encoding='utf-8') as f:
        json.dump(model_payload, f, ensure_ascii=False, indent=2)

    # Báo cáo kết quả ra console
    print("\n" + "=" * 80)
    print("      BÁO CÁO HUẤN LUYỆN ACOUSTIC GUARDIAN TRÊN DỮ LIỆU THỰC TẾ (ESC-50)")
    print("=" * 80)
    print(f"Tổng số bản ghi âm thực tế:       {len(X)} tệp (.wav)")
    print(f"Tập huấn luyện (Train):           {len(X_train)} tệp")
    print(f"Tập kiểm thử độc lập (Test):      {len(X_test)} tệp")
    print(f"Độ chính xác kiểm thử (Accuracy): {test_acc * 100:.2f}%")
    print(f"Macro F1-Score:                   {report_dict['macro avg']['f1-score'] * 100:.2f}%")
    print("-" * 80)
    print(f"{'Loại âm thanh':<16} | {'Hỗ trợ':<7} | {'Precision':<10} | {'Recall':<10} | {'F1-Score':<10}")
    print("-" * 80)
    for c in TARGET_CLASSES:
        m = report_dict.get(c, {})
        sup = m.get('support', 0)
        prec = m.get('precision', 0.0)
        rec = m.get('recall', 0.0)
        f1 = m.get('f1-score', 0.0)
        print(f"{c:<16} | {sup:<7} | {prec:<10.2f} | {rec:<10.2f} | {f1:<10.2f}")
    print("=" * 80 + "\n")

    return model_payload

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    train_and_evaluate_audio_model()
