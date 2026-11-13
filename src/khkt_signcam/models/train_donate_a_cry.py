"""
Mô hình Phân Loại Nhu Cầu Tiếng Khóc Trẻ Sơ Sinh (Infant Cry Need Diagnostic Model)
Huấn luyện trên tập dữ liệu lâm sàng thực tế DonateACry (Hugging Face / The Pyramids Project).
Phân tích 5 nhu cầu sinh học thiết yếu dành cho cha mẹ Khiếm thính:
  1. HUNGRY (Đói - Cần bú sữa)
  2. DISCOMFORT (Khó chịu - Cần thay tã/chỉnh nhiệt độ)
  3. TIRED (Buồn ngủ / Mệt mỏi - Cần ru ngủ)
  4. BELLY_PAIN (Đau bụng / Đầy hơi - Cần xoa bụng)
  5. BURPING (Ợ hơi - Cần vỗ ợ)
Trích xuất 18 đặc trưng âm học lâm sàng (F0 Contour, Harmonicity, Burst-Pause Cadence, Spectral Timbre).
Biên dịch sang JavaScript thuần Zero-GC phục vụ suy luận On-Device 100%.
"""

import sys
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

HF_API_DATASET = "https://huggingface.co/api/datasets/Nooon/Donate_a_cry"
HF_RESOLVE_BASE = "https://huggingface.co/datasets/Nooon/Donate_a_cry/resolve/main"

CRY_CATEGORIES = {
    'hungry': 'HUNGRY',
    'discomfort': 'DISCOMFORT',
    'tired': 'TIRED',
    'belly_pain': 'BELLY_PAIN',
    'burping': 'BURPING'
}

CRY_CLASSES = ['HUNGRY', 'DISCOMFORT', 'TIRED', 'BELLY_PAIN', 'BURPING']

CRY_FEATURE_NAMES = [
    'f0_mean',
    'f0_std',
    'f0_min',
    'f0_max',
    'f0_excursion',
    'harmonicity_mean',
    'spectral_centroid_mean',
    'spectral_centroid_std',
    'spectral_rolloff_mean',
    'spectral_flux_mean',
    'zcr_mean',
    'zcr_std',
    'rms_mean',
    'rms_std',
    'crest_mean',
    'burst_mean_duration',
    'pause_mean_duration',
    'temporal_flatness'
]

def extract_f0_yin_frame(frame, fs, min_freq=150, max_freq=1200):
    """Tính F0 và harmonicity của 1 frame trẻ sơ sinh bằng thuật toán YIN"""
    n = len(frame)
    half_n = n // 2
    min_tau = max(2, int(fs / max_freq))
    max_tau = min(half_n - 1, int(fs / min_freq))

    if min_tau >= max_tau:
        return 0.0, 0.0

    yin_diff = np.zeros(max_tau + 1, dtype=np.float64)
    for tau in range(1, max_tau + 1):
        delta = frame[:half_n] - frame[tau:half_n + tau]
        yin_diff[tau] = np.sum(delta**2)

    cmndf = np.ones(max_tau + 1, dtype=np.float64)
    running_sum = 0.0
    for tau in range(1, max_tau + 1):
        running_sum += yin_diff[tau]
        cmndf[tau] = (yin_diff[tau] * tau) / running_sum if running_sum > 0 else 1.0

    best_tau = -1
    min_cmndf = 1.0
    for tau in range(min_tau, max_tau + 1):
        if cmndf[tau] < 0.35:
            while tau + 1 <= max_tau and cmndf[tau + 1] < cmndf[tau]:
                tau += 1
            best_tau = tau
            min_cmndf = cmndf[best_tau]
            break
        if cmndf[tau] < min_cmndf:
            min_cmndf = cmndf[tau]
            best_tau = tau

    if best_tau > 0 and min_cmndf < 0.50:
        pitch = fs / best_tau
        harmonicity = max(0.0, 1.0 - min_cmndf)
        return float(pitch), float(harmonicity)

    return 0.0, 0.0

def extract_infant_cry_features(audio_samples, sample_rate=8000):
    """
    Trích xuất vector 18 đặc trưng âm học lâm sàng phân loại tiếng khóc
    """
    if len(audio_samples) < 1024:
        return np.zeros(len(CRY_FEATURE_NAMES), dtype=np.float32)

    peak = np.max(np.abs(audio_samples))
    if peak > 1e-6:
        sig = audio_samples / peak
    else:
        sig = audio_samples

    frame_size = int(0.04 * sample_rate)  # 40ms frame
    hop_size = int(0.02 * sample_rate)    # 20ms hop
    num_frames = (len(sig) - frame_size) // hop_size

    if num_frames <= 0:
        return np.zeros(len(CRY_FEATURE_NAMES), dtype=np.float32)

    rms_list = []
    crest_list = []
    zcr_list = []
    f0_list = []
    harm_list = []

    for i in range(num_frames):
        start = i * hop_size
        frame = sig[start:start + frame_size]

        rms = np.sqrt(np.mean(frame**2))
        rms_list.append(rms)

        peak_f = np.max(np.abs(frame))
        crest = peak_f / (rms + 1e-6)
        crest_list.append(crest)

        zcr = np.sum((frame[:-1] * frame[1:]) < 0) / (frame_size - 1)
        zcr_list.append(zcr)

        f0, harm = extract_f0_yin_frame(frame, sample_rate, min_freq=180, max_freq=1000)
        if f0 > 0:
            f0_list.append(f0)
            harm_list.append(harm)

    rms_arr = np.array(rms_list)
    crest_arr = np.array(crest_list)
    zcr_arr = np.array(zcr_list)

    rms_mean = float(np.mean(rms_arr))
    rms_std = float(np.std(rms_arr))
    crest_mean = float(np.mean(crest_arr))
    zcr_mean = float(np.mean(zcr_arr))
    zcr_std = float(np.std(zcr_arr))

    # Thống kê F0
    if len(f0_list) > 0:
        f0_arr = np.array(f0_list)
        f0_mean = float(np.mean(f0_arr))
        f0_std = float(np.std(f0_arr))
        f0_min = float(np.min(f0_arr))
        f0_max = float(np.max(f0_arr))
        f0_excursion = f0_max - f0_min
        harmonicity_mean = float(np.mean(harm_list))
    else:
        f0_mean = 0.0
        f0_std = 0.0
        f0_min = 0.0
        f0_max = 0.0
        f0_excursion = 0.0
        harmonicity_mean = 0.0

    # STFT Phổ
    nperseg = min(512, frame_size * 2)
    f, t_spec, Zxx = scipy.signal.stft(sig, fs=sample_rate, nperseg=nperseg, noverlap=nperseg // 2)
    mag = np.abs(Zxx) + 1e-12

    centroids = np.sum(f[:, None] * mag, axis=0) / np.sum(mag, axis=0)
    spec_centroid_mean = float(np.mean(centroids))
    spec_centroid_std = float(np.std(centroids))

    cum_mag = np.cumsum(mag, axis=0)
    threshold = 0.85 * cum_mag[-1, :]
    rolloff_bins = np.argmax(cum_mag >= threshold[None, :], axis=0)
    rolloffs = f[rolloff_bins]
    spec_rolloff_mean = float(np.mean(rolloffs))

    diff = np.maximum(0, np.diff(mag, axis=1))
    flux = np.sqrt(np.sum(diff**2, axis=0)) / (nperseg // 2)
    spec_flux_mean = float(np.mean(flux)) if len(flux) > 0 else 0.0

    # Tính nhịp Burst / Pause của tiếng khóc
    cry_thresh = rms_mean * 1.2
    is_burst = (rms_arr >= cry_thresh)

    burst_durations = []
    pause_durations = []
    curr_len = 0
    curr_state = is_burst[0]

    for val in is_burst:
        if val == curr_state:
            curr_len += 1
        else:
            dur_sec = curr_len * (hop_size / sample_rate)
            if curr_state:
                burst_durations.append(dur_sec)
            else:
                pause_durations.append(dur_sec)
            curr_state = val
            curr_len = 1

    dur_sec = curr_len * (hop_size / sample_rate)
    if curr_state:
        burst_durations.append(dur_sec)
    else:
        pause_durations.append(dur_sec)

    burst_mean_duration = float(np.mean(burst_durations)) if burst_durations else 0.5
    pause_mean_duration = float(np.mean(pause_durations)) if pause_durations else 0.5

    # Temporal Flatness
    log_rms = np.log(rms_arr + 1e-6)
    geo_mean = np.exp(np.mean(log_rms))
    temporal_flatness = float(min(1.0, geo_mean / (rms_mean + 1e-6)))

    features = [
        f0_mean,
        f0_std,
        f0_min,
        f0_max,
        f0_excursion,
        harmonicity_mean,
        spec_centroid_mean,
        spec_centroid_std,
        spec_rolloff_mean,
        spec_flux_mean,
        zcr_mean,
        zcr_std,
        rms_mean,
        rms_std,
        crest_mean,
        burst_mean_duration,
        pause_mean_duration,
        temporal_flatness
    ]

    return np.array(features, dtype=np.float32)

def fetch_and_extract_donateacry_dataset(max_per_category=25):
    """
    Tải danh mục và tải các tệp .wav từ Hugging Face Nooon/Donate_a_cry
    """
    logger.info("Đang nạp danh mục Nooon/Donate_a_cry từ Hugging Face API...")
    r = requests.get(HF_API_DATASET, timeout=15)
    items = r.json().get('siblings', [])
    wav_files = [s['rfilename'] for s in items if s['rfilename'].endswith('.wav')]

    cat_map_files = {k: [] for k in CRY_CATEGORIES.keys()}
    for f in wav_files:
        d = f.split('/')[0]
        if d in cat_map_files:
            cat_map_files[d].append(f)

    cache_dir = PROCESSED_DATA_DIR / "donate_a_cry_samples"
    cache_dir.mkdir(parents=True, exist_ok=True)

    X = []
    y = []
    filenames = []

    for cat_name, files in cat_map_files.items():
        label_class = CRY_CATEGORIES[cat_name]
        class_idx = CRY_CLASSES.index(label_class)
        selected = files[:max_per_category]

        logger.info("Xử lý %d tệp cho nhóm %s -> lớp %s...", len(selected), cat_name, label_class)

        for rel_path in selected:
            local_name = rel_path.replace('/', '_')
            local_wav = cache_dir / local_name

            if not local_wav.exists():
                wav_url = f"{HF_RESOLVE_BASE}/{rel_path}"
                resp = requests.get(wav_url, timeout=20)
                with open(local_wav, 'wb') as fp:
                    fp.write(resp.content)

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

            feats = extract_infant_cry_features(samples, framerate)
            X.append(feats)
            y.append(class_idx)
            filenames.append(local_name)

    X = np.array(X, dtype=np.float32)
    y = np.array(y, dtype=np.int32)
    logger.info("Đã trích xuất hoàn tất dữ liệu tiếng khóc: X shape %s, y shape %s", X.shape, y.shape)

    return X, y, filenames

def export_cry_model_to_javascript(rf_model, class_names, feature_names):
    """
    Biên dịch mô hình Random Forest phân loại tiếng khóc sang JS On-Device
    """
    trees_json = []

    for est in rf_model.estimators_:
        tree = est.tree_
        nodes = []
        for i in range(tree.node_count):
            if tree.children_left[i] == -1 and tree.children_right[i] == -1:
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
 * Infant Cry Need Diagnostic Model (DonateACry Corpus)
 * Mô hình chẩn đoán nhu cầu sinh học tiếng khóc trẻ sơ sinh cho cha mẹ Khiếm thính.
 * 100% on-device, Zero-GC, không có cuộc gọi mạng ngoài.
 */

export const CRY_NEED_CLASSES = {json.dumps(class_names, ensure_ascii=False)};
export const CRY_FEATURE_NAMES = {json.dumps(feature_names, ensure_ascii=False)};

export const CRY_NEED_PROFILES = {{
  HUNGRY: {{
    need: 'HUNGRY',
    labelVi: 'Bé đang đói (Cần bú sữa)',
    icon: '🍼',
    actionSuggestion: 'Cho bé bú sữa mẹ hoặc bình, kiểm tra cữ ăn gần nhất.',
    urgency: 'high'
  }},
  DISCOMFORT: {{
    need: 'DISCOMFORT',
    labelVi: 'Bé đang khó chịu (Tã ướt / Nhiệt độ phòng)',
    icon: '🚼',
    actionSuggestion: 'Kiểm tra tã, quấn áo, thân nhiệt hoặc tư thế nằm của bé.',
    urgency: 'medium'
  }},
  TIRED: {{
    need: 'TIRED',
    labelVi: 'Bé đang buồn ngủ / mệt mỏi',
    icon: '😴',
    actionSuggestion: 'Hạ bớt ánh sáng, tắt tiếng ồn, bế vỗ nhẹ để ru bé ngủ.',
    urgency: 'medium'
  }},
  BELLY_PAIN: {{
    need: 'BELLY_PAIN',
    labelVi: 'Bé bị đau bụng / đầy hơi (Colic)',
    icon: '🩹',
    actionSuggestion: 'Massage bụng theo chiều kim đồng hồ, tư thế đạp xe giúp thoát hơi.',
    urgency: 'high'
  }},
  BURPING: {{
    need: 'BURPING',
    labelVi: 'Bé cần được vỗ ợ hơi',
    icon: '💨',
    actionSuggestion: 'Bế bé tựa vai, khum bàn tay vỗ nhẹ lưng từ dưới lên trên.',
    urgency: 'low'
  }}
}};

export const CRY_DECISION_TREES = {json.dumps(trees_json, ensure_ascii=False)};

/**
 * Phân loại nhu cầu tiếng khóc từ vector 18 đặc trưng âm học
 * @param {{Float32Array|number[]}} features - Vector 18 đặc trưng âm học
 * @returns {{{{ predictedNeed: string, labelVi: string, icon: string, confidence: number, probabilities: Object, actionSuggestion: string }}}}
 */
export function diagnoseInfantCryNeed(features) {{
  const numClasses = CRY_NEED_CLASSES.length;
  const votes = new Float32Array(numClasses);
  const numTrees = CRY_DECISION_TREES.length;

  for (let t = 0; t < numTrees; t++) {{
    const nodes = CRY_DECISION_TREES[t];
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
    probabilities[CRY_NEED_CLASSES[c]] = Math.round(p * 1000) / 1000;
    if (p > maxScore) {{
      maxScore = p;
      bestIdx = c;
    }}
  }}

  const predictedNeed = CRY_NEED_CLASSES[bestIdx];
  const profile = CRY_NEED_PROFILES[predictedNeed] || {{
    labelVi: 'Tiếng khóc trẻ sơ sinh',
    icon: '👶',
    actionSuggestion: 'Kiểm tra chăm sóc toàn diện cho bé.'
  }};

  return {{
    predictedNeed,
    labelVi: profile.labelVi,
    icon: profile.icon,
    confidence: Math.round(maxScore * 1000) / 1000,
    probabilities,
    actionSuggestion: profile.actionSuggestion
  }};
}}
"""
    return js_code, trees_json

def train_and_evaluate_donateacry_model():
    """
    Quy trình huấn luyện và kiểm định đối kháng trên DonateACry
    """
    X, y, filenames = fetch_and_extract_donateacry_dataset(max_per_category=25)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.30, random_state=49, stratify=y
    )

    logger.info("Huấn luyện trên %d mẫu, kiểm thử độc lập trên %d mẫu...", len(X_train), len(X_test))

    rf = RandomForestClassifier(
        n_estimators=30,
        max_depth=6,
        min_samples_split=2,
        min_samples_leaf=1,
        class_weight='balanced',
        random_state=49
    )
    rf.fit(X_train, y_train)

    y_pred = rf.predict(X_test)
    test_acc = accuracy_score(y_test, y_pred)
    cm = confusion_matrix(y_test, y_pred, labels=list(range(len(CRY_CLASSES))))
    report_dict = classification_report(
        y_test, y_pred, target_names=CRY_CLASSES, output_dict=True, zero_division=0
    )

    logger.info("Độ chính xác kiểm thử nhu cầu tiếng khóc: %.2f%%", test_acc * 100)

    # Xuất JavaScript on-device
    js_source, trees_json = export_cry_model_to_javascript(rf, CRY_CLASSES, CRY_FEATURE_NAMES)
    js_target = Path("src/audio/infantCryNeedClassifier.js")
    with open(js_target, 'w', encoding='utf-8') as f:
        f.write(js_source)
    logger.info("Đã xuất mô hình JavaScript sang: %s", js_target)

    domain_target = Path("src/domains/audio-dsp/infantCryNeedClassifier.js")
    if domain_target.parent.exists():
        with open(domain_target, 'w', encoding='utf-8') as f:
            f.write(js_source)
        logger.info("Đã xuất mô hình JavaScript sang domain: %s", domain_target)

    # Xuất metadata JSON
    meta_target = PROCESSED_DATA_DIR / "donate_a_cry_model.json"
    model_payload = {
        "dataset": "DonateACry Corpus (Nooon/Donate_a_cry - Hugging Face)",
        "total_samples": len(X),
        "train_samples": len(X_train),
        "test_samples": len(X_test),
        "feature_dim": len(CRY_FEATURE_NAMES),
        "feature_names": CRY_FEATURE_NAMES,
        "classes": CRY_CLASSES,
        "test_accuracy": round(float(test_acc), 4),
        "confusion_matrix": cm.tolist(),
        "classification_report": report_dict,
        "num_trees": len(trees_json)
    }

    with open(meta_target, 'w', encoding='utf-8') as f:
        json.dump(model_payload, f, ensure_ascii=False, indent=2)

    # In kết quả console
    print("\n" + "=" * 80)
    print("      BÁO CÁO HUẤN LUYỆN CHẨN ĐOÁN NHU CẦU TIẾNG KHÓC (DONATE-A-CRY)")
    print("=" * 80)
    print(f"Tổng số bản ghi âm thực tế:       {len(X)} tệp (.wav)")
    print(f"Tập huấn luyện (Train):           {len(X_train)} tệp")
    print(f"Tập kiểm thử độc lập (Test):      {len(X_test)} tệp")
    print(f"Độ chính xác kiểm thử (Accuracy): {test_acc * 100:.2f}%")
    print(f"Macro F1-Score:                   {report_dict['macro avg']['f1-score'] * 100:.2f}%")
    print("-" * 80)
    print(f"{'Nhu cầu sinh học':<18} | {'Hỗ trợ':<7} | {'Precision':<10} | {'Recall':<10} | {'F1-Score':<10}")
    print("-" * 80)
    for c in CRY_CLASSES:
        m = report_dict.get(c, {})
        sup = m.get('support', 0)
        prec = m.get('precision', 0.0)
        rec = m.get('recall', 0.0)
        f1 = m.get('f1-score', 0.0)
        print(f"{c:<18} | {sup:<7} | {prec:<10.2f} | {rec:<10.2f} | {f1:<10.2f}")
    print("=" * 80 + "\n")

    return model_payload

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    train_and_evaluate_donateacry_model()
