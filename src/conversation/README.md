# Phân hệ Cha: `src/conversation/` — Ghép Câu Tiếng Việt Tự Nhiên & Ngữ Pháp VSL Hai Chiều

## Vai trò phân hệ Cha
Chuyển đổi hai chiều giữa chuỗi ký hiệu thủ ngữ (VSL Gloss) và câu tiếng Việt tự nhiên chuẩn ngữ pháp: ghép câu từ ký hiệu nhận diện được để đọc to (TTS), gợi ý từ tiếp theo theo ngữ cảnh hội thoại và phân tích ngược câu nói tiếng Việt thành chuỗi gloss cho Robot 3D biểu diễn.

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `sentenceBuilder.js` | Bộ ghép câu hội thoại tiếng Việt (`SentenceBuilder`): biến chuỗi ký hiệu rời rạc thành câu tiếng Việt hoàn chỉnh, tự nhiên, giàu sắc thái biểu cảm. |
| `predictor.js` | Bộ gợi ý từ/câu tiếp theo theo ngữ cảnh hội thoại (`ConversationalPredictor`) giúp người điếc phản hồi siêu tốc. |
| `vietnameseToSignParser.js` | Bộ phân tích cú pháp tiếng Việt sang chuỗi VSL Gloss (`VietnameseToSignParser`) để Robot Avatar 3D/2D múa tay theo giọng nói/văn bản. |
| `vslGrammarEngine.js` | Động cơ chuyển ngữ văn bản tiếng Việt theo đúng trật tự ngữ pháp chuẩn của Ngôn ngữ Ký hiệu Việt Nam (VSL). |

*(Lưu ý: thư mục `gloss/` hiện là thư mục giữ chỗ trống.)*
