# Kho Tri Thức Giáo Trình VSL — `src/khkt_signcam/models/ontology/`

Gói Con tách riêng dữ liệu danh mục tĩnh và bộ dựng/xuất JSON từ `build_textbook_ontology.py` theo Giáo trình *Ngôn ngữ ký hiệu thực hành* (PGS.TS Trần Thị Thiệp, NXB ĐHSP Hà Nội).

## Cấu trúc tệp

| Tệp | Trách nhiệm duy nhất |
|---|---|
| `__init__.py` | Facade xuất công khai toàn bộ hằng số và hàm dựng/lưu Ontology |
| `themes_catalog.py` | Siêu dữ liệu 10 chủ đề (`TEXTBOOK_THEMES_METADATA`) và đặc tả phiên bản (`ONTOLOGY_METADATA_SPEC`) |
| `signs_basic_catalog.py` | 29 ký hiệu cơ sở Chủ đề 1–5 (Chữ cái, Bản thân, Gia đình, Trường học, Nghề nghiệp) |
| `signs_social_catalog.py` | 30 ký hiệu cơ sở Chủ đề 6–10 (Ẩm thực, Thời tiết, Động thực vật, Giao thông, Xã giao & SOS) |
| `signs_extended_catalog.py` | 43 ký hiệu mở rộng Chủ đề 1–9 |
| `signs_catalog.py` | Hợp nhất thành `TEXTBOOK_SIGNS_DATA` (102 ký hiệu), bảo toàn 100% thứ tự chỉ mục gốc |
| `builder.py` | `ONTOLOGY_OUTPUT_PATH`, `build_textbook_ontology()`, `save_textbook_ontology()` và điểm vào CLI |

## Tương thích ngược

`src/khkt_signcam/models/build_textbook_ontology.py` giữ nguyên vai trò shim tái xuất đầy đủ mọi hằng số/hàm công khai để toàn bộ module và test hiện hữu không cần đổi đường dẫn import.
