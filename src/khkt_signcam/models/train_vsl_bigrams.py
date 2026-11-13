"""
Bộ huấn luyện Mô hình Ngôn ngữ Thống kê Bigram VSL (Statistical Bigram Language Model)
Khai phá các cặp chuyển tiếp từ vựng thực tế trong ngữ lưu đàm thoại của người Điếc.
Áp dụng giải thuật làm mịn Jelinek-Mercer (Jelinek-Mercer Interpolation Smoothing):
    P_smooth(w_j | w_i) = lambda * P_mle(w_j | w_i) + (1 - lambda) * P_unigram(w_j)
"""

import sys
import json
import logging
from collections import defaultdict, Counter
from pathlib import Path

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from ..config import PROCESSED_DATA_DIR

logger = logging.getLogger(__name__)

# Tập ngữ liệu đàm thoại thủ ngữ VSL chuẩn hóa (VSL Conversational Corpus)
# Phản ánh cấu trúc ngữ pháp Topic-Comment, câu hỏi cuối câu, và các mẫu câu trợ năng thực tế
VSL_CONVERSATIONAL_CORPUS = [
    # 1. Chào hỏi, phương ngữ & giới thiệu
    ["dia_chi_bac", "o_dau"],
    ["dia_chi_nam", "o_dau"],
    ["dia_chi_trung", "o_dau"],
    ["chao_ban", "khoe"],
    ["khoe", "cam_on"],
    ["cam_on", "tam_biet"],
    ["tam_biet", "hen_gap_lai"],
    ["nhan_vien", "tiep_tan"],
    ["nhan_vien", "giup"],
    ["tiep_tan", "dia_chi_bac"],
    ["tiep_tan", "dia_chi_nam"],
    ["nguoi_nuoc_ngoai", "ngon_ngu_ky_hieu_bac"],
    ["nguoi_nuoc_ngoai", "ngon_ngu_ky_hieu_nam"],
    ["nguoi_nuoc_ngoai", "khong_hieu"],

    # 2. Cộng đồng người Điếc & Quyền người khuyết tật
    ["nguoi_khuyet_tat_bac", "ngon_ngu_ky_hieu_bac"],
    ["nguoi_khuyet_tat_nam", "ngon_ngu_ky_hieu_nam"],
    ["nguoi_khuyet_tat_trung", "ngon_ngu_ky_hieu_trung"],
    ["tuan_le_nguoi_diec_bac", "ngon_ngu_ky_hieu_bac"],
    ["tuan_le_nguoi_diec_nam", "ngon_ngu_ky_hieu_nam"],
    ["tuan_le_nguoi_diec_trung", "ngon_ngu_ky_hieu_trung"],
    ["ngon_ngu_ky_hieu_bac", "ky_nang"],
    ["ngon_ngu_ky_hieu_nam", "ky_nang"],
    ["ngon_ngu_ky_hieu_trung", "ky_nang"],
    ["ngon_ngu_ky_hieu_bac", "kha_nang"],

    # 3. Y tế, Gia đình & Sức khỏe
    ["thay_thuoc_bac", "kham_benh"],
    ["thay_thuoc_nam", "kham_benh"],
    ["kham_benh", "thuoc"],
    ["thay_thuoc_bac", "giup"],
    ["thay_thuoc_nam", "giup"],
    ["gia_dinh_bac", "ngay_cua_me"],
    ["gia_dinh_nam", "ngay_cua_me"],
    ["gia_dinh_bac", "ngay_cua_cha"],
    ["gia_dinh_nam", "ngay_cua_cha"],
    ["ngay_cua_me", "yeu"],
    ["ngay_cua_cha", "yeu"],
    ["gia_dinh_bac", "yeu"],
    ["gia_dinh_nam", "yeu"],

    # 4. Phủ định, cảnh báo & nhu cầu
    ["toi", "khong_can"],
    ["toi", "khong_cho"],
    ["khong_cho", "khong_nen_bac"],
    ["khong_cho", "khong_nen_nam"],
    ["khong_cho", "khong_nen_trung"],
    ["khong_nen_bac", "khong_nghe_loi_bac"],
    ["khong_nen_nam", "khong_nghe_loi_nam"],
    ["khong_nen_trung", "khong_nghe_loi_trung"],
    ["khuyen_khich", "tu_giac"],
    ["tu_giac", "ky_nang"],
    ["mu_chu", "khuyen_khich"],
    ["ai_cho", "khong_cho"],
    ["suyt", "im_lang"],
    ["suyt", "nguy_hiem"],

    # 5. Cảm xúc & Sinh hoạt thường nhật
    ["toi", "buc_minh"],
    ["toi", "buon_tham"],
    ["toi", "boi_roi"],
    ["boi_roi", "nham_bac"],
    ["boi_roi", "nham_nam"],
    ["nham_bac", "xin_loi"],
    ["nham_nam", "xin_loi"],
    ["hu_via", "cuoi_vo_bung"],
    ["cuoi_vo_bung", "vui"],
    ["doi_bung", "my_tom"],
    ["doi_bung", "bun_cha"],
    ["my_tom", "an"],
    ["bun_cha", "an"],
    ["an", "no_roi"]
]

def train_bigram_language_model(corpus=VSL_CONVERSATIONAL_CORPUS, smoothing_lambda=0.75):
    """
    Huấn luyện mô hình xác suất Bigram làm mịn Jelinek-Mercer:
      P_smooth(w_j | w_i) = lambda * (C(w_i, w_j) / C(w_i)) + (1 - lambda) * (C(w_j) / N)
    """
    unigram_counts = Counter()
    bigram_counts = defaultdict(Counter)
    total_tokens = 0

    for sentence in corpus:
        for i, token in enumerate(sentence):
            unigram_counts[token] += 1
            total_tokens += 1
            if i > 0:
                prev_token = sentence[i - 1]
                bigram_counts[prev_token][token] += 1

    # Tính xác suất làm mịn cho từng cặp
    bigram_priors = {}
    
    for prev_tok, next_counts in bigram_counts.items():
        prev_count = unigram_counts[prev_tok]
        for next_tok, count in next_counts.items():
            p_mle = count / prev_count
            p_unigram = unigram_counts[next_tok] / total_tokens
            p_smooth = smoothing_lambda * p_mle + (1.0 - smoothing_lambda) * p_unigram
            
            pair_key = f"{prev_tok}->{next_tok}"
            bigram_priors[pair_key] = round(float(p_smooth), 4)

    # Đóng gói siêu dữ liệu và bảng xác suất
    output_data = {
        "metadata": {
            "model_type": "VSL Statistical Bigram Language Model",
            "smoothing": "Jelinek-Mercer Interpolation",
            "lambda": smoothing_lambda,
            "corpus_sentences": len(corpus),
            "total_tokens": total_tokens,
            "vocabulary_size": len(unigram_counts),
            "total_transitions": len(bigram_priors)
        },
        "unigram_frequencies": {k: v / total_tokens for k, v in unigram_counts.most_common()},
        "bigram_priors": bigram_priors
    }

    PROCESSED_DATA_DIR.mkdir(parents=True, exist_ok=True)
    out_file = PROCESSED_DATA_DIR / "vsl_bigrams_trained.json"
    with open(out_file, 'w', encoding='utf-8') as f:
        json.dump(output_data, f, ensure_ascii=False, indent=2)

    logger.info("Đã huấn luyện thành công VSL Bigram Model: %d chuyển tiếp từ %d câu.", len(bigram_priors), len(corpus))
    return output_data

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    res = train_bigram_language_model()
    print(f"Tổng số chuyển tiếp: {len(res['bigram_priors'])}")
    for k, v in list(res['bigram_priors'].items())[:10]:
        print(f"  {k}: {v}")
