"""
Hệ thống tải và tiền xử lý dữ liệu thực tế từ tập dữ liệu ngôn ngữ ký hiệu Việt Nam (VOYA_VSL).
Nguồn dữ liệu: Hugging Face Kateht/VOYA_VSL
Phương pháp: HTTP Range Deflate Streaming (truy xuất nhanh trực tiếp các chuỗi video thực tế của người Điếc)
Chuẩn hóa: Chuyển đổi 1,605 chiều MediaPipe Holistic thành 162 chiều SignCam Observer Vector,
           resample 60 khung hình về 35 timesteps chuẩn hóa.
"""

import os
import sys
import json
import zlib
import struct
import math
import ast
import re
import unicodedata
import logging
from pathlib import Path
import numpy as np
from scipy.interpolate import interp1d
import requests

from ..config import (
    PROCESSED_DATA_DIR,
    RAW_DATA_DIR,
    INTERIM_DATA_DIR,
    TARGET_SEQUENCE_LENGTH,
)

logger = logging.getLogger(__name__)

HF_BASE_URL = "https://huggingface.co/datasets/Kateht/VOYA_VSL/resolve/main/Merged"
LABELS_URL = "https://huggingface.co/datasets/Kateht/VOYA_VSL/raw/main/labels.json"

def load_all_voya_classes():
    """Tải và phân loại toàn bộ 161 lớp từ vựng có sẵn từ Hugging Face VOYA_VSL"""
    resp = requests.get(LABELS_URL, timeout=15)
    labels_dict = resp.json()
    classes = []
    for i in range(1, 162):
        cid = f"class_{i:04d}"
        label_vi = labels_dict.get(cid, "")
        if not label_vi:
            continue
        dialect = "all"
        if "(bắc)" in label_vi:
            dialect = "north"
        elif "(nam)" in label_vi:
            dialect = "south"
        elif "(trung)" in label_vi:
            dialect = "central"
        
        clean_text = label_vi.replace("đ", "d").replace("Đ", "d")
        clean_text = unicodedata.normalize('NFKD', clean_text).encode('ASCII', 'ignore').decode('utf-8')
        name = re.sub(r'[^a-zA-Z0-9]+', '_', clean_text.lower()).strip('_')
        classes.append({
            "class_id": cid,
            "name": name,
            "label_vi": label_vi,
            "dialect": dialect
        })
    return classes

# Danh mục 45 lớp từ vựng thực tế đại diện giao tiếp, y tế, cảm xúc, gia đình, người Điếc và phương ngữ Bắc/Trung/Nam
TARGET_CLASSES = [
    # 1. Nhóm địa chỉ & phương ngữ
    {"class_id": "class_0001", "name": "dia_chi_bac", "label_vi": "địa chỉ (bắc)", "dialect": "north"},
    {"class_id": "class_0002", "name": "dia_chi_nam", "label_vi": "địa chỉ (nam)", "dialect": "south"},
    {"class_id": "class_0003", "name": "dia_chi_trung", "label_vi": "địa chỉ (trung)", "dialect": "central"},
    # 2. Giao tiếp cơ bản & hành chính
    {"class_id": "class_0005", "name": "tiep_tan", "label_vi": "tiếp tân", "dialect": "all"},
    {"class_id": "class_0006", "name": "nhan_vien", "label_vi": "nhân viên", "dialect": "all"},
    {"class_id": "class_0017", "name": "nguoi_nuoc_ngoai", "label_vi": "người nước ngoài", "dialect": "all"},
    # 3. Nhu cầu, khuyến nghị & phủ định
    {"class_id": "class_0041", "name": "khuyen_khich", "label_vi": "khuyến khích", "dialect": "all"},
    {"class_id": "class_0042", "name": "khong_nghe_loi_bac", "label_vi": "không nghe lời (bắc)", "dialect": "north"},
    {"class_id": "class_0043", "name": "khong_nghe_loi_nam", "label_vi": "không nghe lời (nam)", "dialect": "south"},
    {"class_id": "class_0044", "name": "khong_nghe_loi_trung", "label_vi": "không nghe lời (trung)", "dialect": "central"},
    {"class_id": "class_0045", "name": "ai_cho", "label_vi": "ai cho", "dialect": "all"},
    {"class_id": "class_0046", "name": "khong_cho", "label_vi": "không cho (bắc)", "dialect": "north"},
    {"class_id": "class_0049", "name": "khong_can", "label_vi": "không cần", "dialect": "all"},
    {"class_id": "class_0050", "name": "khong_nen_bac", "label_vi": "không nên (bắc)", "dialect": "north"},
    {"class_id": "class_0051", "name": "khong_nen_nam", "label_vi": "không nên (nam)", "dialect": "south"},
    {"class_id": "class_0052", "name": "khong_nen_trung", "label_vi": "không nên (trung)", "dialect": "central"},
    # 4. Trạng thái tâm lý & ý thức
    {"class_id": "class_0053", "name": "buc_minh", "label_vi": "bực mình", "dialect": "all"},
    {"class_id": "class_0054", "name": "tu_giac", "label_vi": "tự giác", "dialect": "all"},
    {"class_id": "class_0055", "name": "mu_chu", "label_vi": "mù chữ", "dialect": "all"},
    # 5. Cộng đồng người khuyết tật & Ngôn ngữ ký hiệu
    {"class_id": "class_0070", "name": "nguoi_khuyet_tat_bac", "label_vi": "ngày Người khuyết tật Việt Nam (bắc)", "dialect": "north"},
    {"class_id": "class_0071", "name": "nguoi_khuyet_tat_nam", "label_vi": "ngày Người khuyết tật Việt Nam (nam)", "dialect": "south"},
    {"class_id": "class_0072", "name": "nguoi_khuyet_tat_trung", "label_vi": "ngày Người khuyết tật Việt Nam (trung)", "dialect": "central"},
    {"class_id": "class_0088", "name": "ngon_ngu_ky_hieu_bac", "label_vi": "ngày Ngôn ngữ kí hiệu Quốc tế (bắc)", "dialect": "north"},
    {"class_id": "class_0089", "name": "ngon_ngu_ky_hieu_nam", "label_vi": "ngày Ngôn ngữ kí hiệu Quốc tế (nam)", "dialect": "south"},
    {"class_id": "class_0090", "name": "ngon_ngu_ky_hieu_trung", "label_vi": "ngày Ngôn ngữ kí hiệu Quốc tế (trung)", "dialect": "central"},
    {"class_id": "class_0091", "name": "tuan_le_nguoi_diec_bac", "label_vi": "tuần lễ người Điếc thế giới (bắc)", "dialect": "north"},
    {"class_id": "class_0092", "name": "tuan_le_nguoi_diec_nam", "label_vi": "tuần lễ người Điếc thế giới (nam)", "dialect": "south"},
    {"class_id": "class_0093", "name": "tuan_le_nguoi_diec_trung", "label_vi": "tuần lễ người Điếc thế giới (trung)", "dialect": "central"},
    # 6. Gia đình & Y tế
    {"class_id": "class_0094", "name": "ngay_cua_me", "label_vi": "ngày của Mẹ (bắc)", "dialect": "north"},
    {"class_id": "class_0097", "name": "ngay_cua_cha", "label_vi": "ngày của Cha (bắc)", "dialect": "north"},
    {"class_id": "class_0100", "name": "gia_dinh_bac", "label_vi": "ngày gia đình Việt Nam (bắc)", "dialect": "north"},
    {"class_id": "class_0101", "name": "gia_dinh_nam", "label_vi": "ngày gia đình Việt Nam (nam)", "dialect": "south"},
    {"class_id": "class_0103", "name": "thay_thuoc_bac", "label_vi": "ngày thầy thuốc Việt Nam (bắc)", "dialect": "north"},
    {"class_id": "class_0104", "name": "thay_thuoc_nam", "label_vi": "ngày thầy thuốc Việt Nam (nam)", "dialect": "south"},
    # 7. Cảm xúc vui buồn & nhầm lẫn
    {"class_id": "class_0031", "name": "cuoi_vo_bung", "label_vi": "cười vỡ bụng", "dialect": "all"},
    {"class_id": "class_0110", "name": "nham_bac", "label_vi": "nhầm (bắc)", "dialect": "north"},
    {"class_id": "class_0111", "name": "nham_nam", "label_vi": "nhầm (nam)", "dialect": "south"},
    {"class_id": "class_0116", "name": "buon_tham", "label_vi": "buồn thảm", "dialect": "all"},
    {"class_id": "class_0125", "name": "boi_roi", "label_vi": "bối rối", "dialect": "all"},
    {"class_id": "class_0126", "name": "hu_via", "label_vi": "hú vía", "dialect": "all"},
    {"class_id": "class_0127", "name": "suyt", "label_vi": "suỵt", "dialect": "all"},
    # 8. Sinh hoạt & Năng lực
    {"class_id": "class_0140", "name": "my_tom", "label_vi": "mỳ tôm (bắc)", "dialect": "north"},
    {"class_id": "class_0148", "name": "bun_cha", "label_vi": "bún chả", "dialect": "all"},
    {"class_id": "class_0160", "name": "kha_nang", "label_vi": "khả năng", "dialect": "all"},
    {"class_id": "class_0161", "name": "ky_nang", "label_vi": "kỹ năng", "dialect": "all"}
]

def dist3d(p1, p2):
    """Khoảng cách Euclid 3 chiều"""
    return math.sqrt((p1[0] - p2[0])**2 + (p1[1] - p2[1])**2 + (p1[2] - p2[2])**2)

def angle3d(a, b, c):
    """Góc không gian giữa 3 điểm a - b - c (đỉnh tại b)"""
    v1 = np.array([a[0] - b[0], a[1] - b[1], a[2] - b[2]], dtype=np.float32)
    v2 = np.array([c[0] - b[0], c[1] - b[1], c[2] - b[2]], dtype=np.float32)
    norm1 = np.linalg.norm(v1)
    norm2 = np.linalg.norm(v2)
    if norm1 < 1e-6 or norm2 < 1e-6:
        return 0.0
    cosine = np.dot(v1, v2) / (norm1 * norm2)
    cosine = max(-1.0, min(1.0, float(cosine)))
    return math.acos(cosine)

def extract_arm_features(shoulder, elbow, wrist):
    """
    Trích xuất vector 10 chiều cho 1 cánh tay chuẩn hóa theo observerFeatures.js:
    [presence, shoulder.x, shoulder.y, elbowRelX, elbowRelY, wristRelX, wristRelY, totalLen, elbowAngle/pi, shoulderAngle/pi]
    """
    upper_len = dist3d(shoulder, elbow) or 1e-4
    fore_len = dist3d(elbow, wrist) or 1e-4
    total = upper_len + fore_len

    elbow_rel_x = (elbow[0] - shoulder[0]) / total
    elbow_rel_y = (elbow[1] - shoulder[1]) / total
    wrist_rel_x = (wrist[0] - elbow[0]) / total
    wrist_rel_y = (wrist[1] - elbow[1]) / total

    elbow_angle = angle3d(shoulder, elbow, wrist)
    vertical = [shoulder[0], shoulder[1] + 1.0, shoulder[2]]
    shoulder_angle = angle3d(vertical, shoulder, elbow)

    return [
        1.0,
        float(shoulder[0]), float(shoulder[1]),
        float(elbow_rel_x), float(elbow_rel_y),
        float(wrist_rel_x), float(wrist_rel_y),
        float(total),
        float(elbow_angle / math.pi),
        float(shoulder_angle / math.pi)
    ]

def extract_hand_features(points):
    """
    Trích xuất vector 69 chiều cho 1 bàn tay chuẩn hóa theo handFeatures.js:
    - 21 điểm x,y,z tương đối theo cổ tay / palmScale (63 chiều)
    - 5 khoảng cách từ đầu ngón tới cổ tay / palmScale (5 chiều)
    - cờ hiện diện presence (1 chiều)
    """
    if points is None or np.all(points == 0):
        return [0.0] * 69

    wrist = points[0]
    middle_mcp = points[9]
    scale = dist3d(wrist, middle_mcp)
    if scale < 1e-4:
        scale = 0.1

    features = []
    # 1. 21 điểm mốc tương đối
    for pt in points:
        features.append(float((pt[0] - wrist[0]) / scale))
        features.append(float((pt[1] - wrist[1]) / scale))
        features.append(float((pt[2] - wrist[2]) / scale))

    # 2. 5 đầu ngón tay [4: thumb, 8: index, 12: middle, 16: ring, 20: pinky]
    tip_indices = [4, 8, 12, 16, 20]
    for tip in tip_indices:
        features.append(float(dist3d(points[tip], wrist) / scale))

    # 3. Presence
    features.append(1.0)
    return features

def convert_frame_1605_to_162(raw_1605):
    """
    Chuyển đổi 1 frame 1,605 chiều của VOYA_VSL sang 162 chiều của SignCam
    Layout VOYA_VSL:
      0..75: Pose upper body (25 landmarks x 3)
      75..1479: Face mesh (468 landmarks x 3)
      1479..1542: Left Hand (21 landmarks x 3)
      1542..1605: Right Hand (21 landmarks x 3)
    """
    pose = raw_1605[0:75].reshape((25, 3))
    lh_pts = raw_1605[1479:1542].reshape((21, 3))
    rh_pts = raw_1605[1542:1605].reshape((21, 3))

    # Left Arm: 11 (vai), 13 (khuỷu), 15 (cổ tay)
    # Right Arm: 12 (vai), 14 (khuỷu), 16 (cổ tay)
    left_arm = extract_arm_features(pose[11], pose[13], pose[15])
    right_arm = extract_arm_features(pose[12], pose[14], pose[16])

    left_hand = extract_hand_features(lh_pts)
    right_hand = extract_hand_features(rh_pts)

    # Inter-hand features (4 chiều)
    if np.any(lh_pts != 0) and np.any(rh_pts != 0):
        lw = lh_pts[0]
        rw = rh_pts[0]
        inter_hand = [
            float(rw[0] - lw[0]),
            float(rw[1] - lw[1]),
            float(rw[2] - lw[2]),
            float(dist3d(lw, rw))
        ]
    else:
        inter_hand = [0.0, 0.0, 0.0, 0.0]

    frame_162 = left_arm + right_arm + left_hand + right_hand + inter_hand
    return frame_162

def resample_sequence_60_to_35(seq_60x162, target_len=TARGET_SEQUENCE_LENGTH):
    """Resample chuỗi từ 60 khung hình về 35 timesteps chuẩn bằng nội suy tuyến tính"""
    x_old = np.linspace(0.0, 1.0, len(seq_60x162))
    x_new = np.linspace(0.0, 1.0, target_len)
    interpolator = interp1d(x_old, seq_60x162, axis=0, kind='linear')
    seq_35x162 = interpolator(x_new)
    return seq_35x162.astype(np.float32)

def stream_real_class_sequences(class_id, max_samples=30, byte_range=6500000):
    """
    Truy xuất trực tiếp các chuỗi video của người Điếc từ Hugging Face
    bằng HTTP Range Deflate Streaming.
    """
    url = f"{HF_BASE_URL}/{class_id}.npz"
    logger.info("Đang truy xuất chuỗi thực tế cho %s qua HTTP Range (kích thước tối đa %d bytes)...", class_id, byte_range)
    
    headers = {'Range': f'bytes=0-{byte_range - 1}'}
    resp = requests.get(url, headers=headers, timeout=30)
    if resp.status_code not in (200, 206):
        raise RuntimeError(f"Lỗi tải {url}: Mã trạng thái {resp.status_code}")

    data = resp.content
    # Đọc zip local header
    sig, ver, flag, comp, mtime, mdate, crc, csize, usize, nlen, elen = struct.unpack('<IHHHHHIIIHH', data[:30])
    offset = 30 + nlen + elen

    # Giải nén luồng zlib DEFLATE
    decompressor = zlib.decompressobj(-zlib.MAX_WBITS)
    raw_npy = decompressor.decompress(data[offset:])

    # Đọc NPY header
    magic, major, minor, hlen = struct.unpack('<6sBBH', raw_npy[:10])
    header_dict = ast.literal_eval(raw_npy[10:10+hlen].decode('latin1').strip())
    
    data_start = 10 + hlen
    seq_bytes = 60 * 1605 * 4  # Mỗi sequence có kích thước chính xác 385,200 bytes
    avail_sequences = (len(raw_npy) - data_start) // seq_bytes
    
    num_to_take = min(max_samples, avail_sequences)
    if num_to_take == 0:
        raise ValueError(f"Không giải nén đủ dữ liệu cho {class_id}, byte_range có thể quá nhỏ.")

    extracted_sequences = []
    for i in range(num_to_take):
        start_idx = data_start + i * seq_bytes
        end_idx = start_idx + seq_bytes
        seq = np.frombuffer(raw_npy[start_idx:end_idx], dtype=np.float32).reshape((60, 1605))
        
        # Kiểm tra tính toàn vẹn (không có NaN / Inf)
        if np.isnan(seq).any() or np.isinf(seq).any():
            continue
        extracted_sequences.append(seq)

    logger.info("Đã trích xuất thành công %d chuỗi video thực tế cho %s.", len(extracted_sequences), class_id)
    return extracted_sequences

def build_real_vsl_dataset(classes=None, samples_per_class=18, train_ratio=0.67):
    """
    Quy trình tích hợp hoàn chỉnh:
    1. Tải các chuỗi video ký hiệu thực tế cho từng lớp từ vựng.
    2. Chuyển đổi và resample sang chuẩn SignCam (35 x 162).
    3. Phân chia Train/Test tập chuẩn nghiêm ngặt (không chồng lấn).
    4. Lưu vào data/processed/real_vsl_train.npz và real_vsl_test.npz.
    """
    if classes is None:
        target_list = TARGET_CLASSES
    elif classes == 'all':
        target_list = load_all_voya_classes()
    else:
        target_list = classes

    PROCESSED_DATA_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DATA_DIR.mkdir(parents=True, exist_ok=True)

    train_data = []
    train_labels = []
    test_data = []
    test_labels = []
    class_metadata = {}

    for idx, cls in enumerate(target_list):
        class_id = cls["class_id"]
        class_name = cls["name"]
        logger.info("[%d/%d] Xử lý lớp: %s (%s)", idx + 1, len(target_list), class_name, cls["label_vi"])

        raw_seqs = stream_real_class_sequences(class_id, max_samples=samples_per_class)
        
        converted_seqs = []
        for raw_seq in raw_seqs:
            # 1. Chuyển đổi từng frame 1605 -> 162
            converted_frames = [convert_frame_1605_to_162(f) for f in raw_seq]
            # 2. Resample 60 -> 35 timesteps
            resampled = resample_sequence_60_to_35(np.array(converted_frames, dtype=np.float32))
            converted_seqs.append(resampled)

        num_samples = len(converted_seqs)
        num_train = int(num_samples * train_ratio)
        
        cls_train = converted_seqs[:num_train]
        cls_test = converted_seqs[num_train:]

        for s in cls_train:
            train_data.append(s)
            train_labels.append(idx)

        for s in cls_test:
            test_data.append(s)
            test_labels.append(idx)

        class_metadata[idx] = {
            "class_id": class_id,
            "name": class_name,
            "label_vi": cls["label_vi"],
            "dialect": cls["dialect"],
            "train_samples": len(cls_train),
            "test_samples": len(cls_test)
        }

    train_data_arr = np.array(train_data, dtype=np.float32)
    train_labels_arr = np.array(train_labels, dtype=np.int32)
    test_data_arr = np.array(test_data, dtype=np.float32)
    test_labels_arr = np.array(test_labels, dtype=np.int32)

    train_file = PROCESSED_DATA_DIR / "real_vsl_train.npz"
    test_file = PROCESSED_DATA_DIR / "real_vsl_test.npz"
    meta_file = PROCESSED_DATA_DIR / "real_vsl_metadata.json"

    np.savez_compressed(train_file, sequences=train_data_arr, labels=train_labels_arr)
    np.savez_compressed(test_file, sequences=test_data_arr, labels=test_labels_arr)
    
    with open(meta_file, 'w', encoding='utf-8') as f:
        json.dump(class_metadata, f, ensure_ascii=False, indent=2)

    logger.info("Hoàn tất đóng gói dữ liệu thực tế:")
    logger.info("  - Tập Huấn Luyện (Train): %s | Shape: %s", train_file, train_data_arr.shape)
    logger.info("  - Tập Kiểm Thử (Test):   %s | Shape: %s", test_file, test_data_arr.shape)
    logger.info("  - Siêu dữ liệu Metadata: %s", meta_file)

    return {
        "train_file": str(train_file),
        "test_file": str(test_file),
        "meta_file": str(meta_file),
        "train_shape": train_data_arr.shape,
        "test_shape": test_data_arr.shape,
        "classes": class_metadata
    }

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    target = 'all' if '--all' in sys.argv else None
    build_real_vsl_dataset(classes=target)
