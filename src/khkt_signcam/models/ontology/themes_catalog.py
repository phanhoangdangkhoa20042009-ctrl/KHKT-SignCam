"""
Chức năng duy nhất: Lưu trữ siêu dữ liệu 10 chủ đề chuẩn hóa từ Giáo trình Ngôn ngữ ký hiệu thực hành (PGS.TS Trần Thị Thiệp).
Đầu vào: Không có (dữ liệu danh mục tĩnh).
Đầu ra: Hằng số TEXTBOOK_THEMES_METADATA và ONTOLOGY_METADATA_SPEC phục vụ bộ dựng Ontology và giáo trình huấn luyện.
Phụ thuộc: Không có phụ thuộc nội bộ (chỉ typing chuẩn).
"""

from typing import Any, Dict, List

ONTOLOGY_METADATA_SPEC: Dict[str, str] = {
    "title": "VSL Master Curriculum Ontology (Giáo trình Ngôn ngữ Ký hiệu Thực hành)",
    "editor_in_chief": "PGS.TS Trần Thị Thiệp",
    "publisher": "NXB Đại học Sư Phạm Hà Nội",
    "version": "2.0.0",
    "standard_grammar": "SOV (Subject-Object-Verb), Time-first, Negation-final, Question-final",
}

TEXTBOOK_THEMES_METADATA: List[Dict[str, Any]] = [
    {
        "id": "theme_1_alphabet_numbers",
        "index": 1,
        "name_vi": "Bảng Chữ Cái & Chữ Số",
        "name_en": "Alphabet & Numbers",
        "page_start": 23,
        "page_end": 42,
        "difficulty": 1,
        "description": "Bảng chữ cái ngón tay tiếng Việt (29 chữ cái) và hệ thống chữ số (0 - 100)."
    },
    {
        "id": "theme_2_self_identity",
        "index": 2,
        "name_vi": "Bản Thân & Nhận Diện",
        "name_en": "Self & Personal Identity",
        "page_start": 43,
        "page_end": 60,
        "difficulty": 1,
        "description": "Đại từ xưng hô, nhận diện cá nhân, cảm xúc, sức khỏe và trạng thái thính lực."
    },
    {
        "id": "theme_3_family_relatives",
        "index": 3,
        "name_vi": "Gia Đình & Họ Hàng",
        "name_en": "Family & Relatives",
        "page_start": 61,
        "page_end": 80,
        "difficulty": 2,
        "description": "Các mối quan hệ gia tộc, xưng hô thế hệ: ông bà, bố mẹ, anh chị em, con cháu."
    },
    {
        "id": "theme_4_school_education",
        "index": 4,
        "name_vi": "Trường Học & Học Tập",
        "name_en": "School & Education",
        "page_start": 81,
        "page_end": 102,
        "difficulty": 2,
        "description": "Môi trường học đường, thầy cô giáo, bạn bè, đồ dùng học tập, phòng học và thi cử."
    },
    {
        "id": "theme_5_occupations_society",
        "index": 5,
        "name_vi": "Nghề Nghiệp & Xã Hội",
        "name_en": "Occupations & Society",
        "page_start": 103,
        "page_end": 124,
        "difficulty": 3,
        "description": "Các ngành nghề xã hội: bác sĩ, giáo viên, công nhân, công an, bộ đội, kỹ sư."
    },
    {
        "id": "theme_6_food_daily_living",
        "index": 6,
        "name_vi": "Ẩm Thực & Sinh Hoạt",
        "name_en": "Food & Daily Living",
        "page_start": 125,
        "page_end": 146,
        "difficulty": 2,
        "description": "Đồ ăn thức uống, nhu cầu sinh hoạt hàng ngày: đói, khát, vệ sinh, nghỉ ngơi, uống thuốc."
    },
    {
        "id": "theme_7_nature_weather",
        "index": 7,
        "name_vi": "Tự Nhiên & Thời Tiết",
        "name_en": "Nature & Weather",
        "page_start": 147,
        "page_end": 164,
        "difficulty": 3,
        "description": "Hiện tượng tự nhiên, thời tiết: mưa, nắng, gió bão, sấm chớp, nhiệt độ nóng lạnh."
    },
    {
        "id": "theme_8_animals_plants",
        "index": 8,
        "name_vi": "Động Vật & Thực Vật",
        "name_en": "Animals & Plants",
        "page_start": 165,
        "page_end": 182,
        "difficulty": 3,
        "description": "Các loài động vật nuôi, thú hoang dã, chim muông, hoa lá cây cối và bảo vệ thiên nhiên."
    },
    {
        "id": "theme_9_transport_places",
        "index": 9,
        "name_vi": "Giao Thông & Địa Điểm",
        "name_en": "Transport & Locations",
        "page_start": 183,
        "page_end": 198,
        "difficulty": 4,
        "description": "Phương tiện giao thông: xe máy, ô tô, xe đạp, bệnh viện, trạm xe buýt, câu hỏi ở đâu, bao nhiêu tiền."
    },
    {
        "id": "theme_10_homeland_social",
        "index": 10,
        "name_vi": "Quê Hương & Xã Giao",
        "name_en": "Homeland & Social Ethics",
        "page_start": 199,
        "page_end": 210,
        "difficulty": 2,
        "description": "Lời chào hỏi, cảm ơn, xin lỗi, cứu giúp khẩn cấp (SOS), hòa bình, đoàn kết và ứng xử xã hội."
    }
]
