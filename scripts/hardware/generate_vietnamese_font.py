import os
from pathlib import Path
from PIL import Image, ImageFont, ImageDraw

VIET_CHARS = (
    "áàảãạăắằẳẵặâấầẩẫậ"
    "ÁÀẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬ"
    "éèẻẽẹêếềểễệ"
    "ÉÈẺẼẸÊẾỀỂỄỆ"
    "íìỉĩị"
    "ÍÌỈĨỊ"
    "óòỏõọôốồổỗộơớờởỡợ"
    "ÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢ"
    "úùủũụưứừửữự"
    "ÚÙỦŨỤƯỨỪỬỮỰ"
    "ýỳỷỹỵ"
    "ÝỲỶỸỴ"
    "đĐ"
)

font_path = "C:/Windows/Fonts/segoeui.ttf"
if not os.path.exists(font_path):
    font_path = "C:/Windows/Fonts/tahoma.ttf"

font = ImageFont.truetype(font_path, 10)

def render_glyph(ch):
    img = Image.new("1", (8, 12), color=0)
    d = ImageDraw.Draw(img)
    d.text((0, 0), ch, font=font, fill=1)
    bytes_data = []
    for y in range(12):
        b = 0
        for x in range(8):
            if img.getpixel((x, y)):
                b |= (1 << (7 - x))
        bytes_data.append(b)
    return bytes_data

# 1. ASCII glyphs (32..126)
ascii_glyphs = {}
for i in range(32, 127):
    ascii_glyphs[i] = render_glyph(chr(i))

# 2. Vietnamese glyphs
viet_glyphs = {}
for ch in VIET_CHARS:
    cp = ord(ch)
    if cp not in viet_glyphs:
        viet_glyphs[cp] = render_glyph(ch)

# Sort vietnamese glyphs by codepoint for fast binary search
sorted_viet = sorted(viet_glyphs.items(), key=lambda x: x[0])

out_path = str(Path(__file__).resolve().parents[2] / "firmware" / "include" / "vietnamese_font.h")

with open(out_path, "w", encoding="utf-8") as f:
    f.write("""#pragma once
#include <Arduino.h>
#include <Adafruit_ST7735.h>

// ==============================================================================
// SIGNCAM V2.0 — HIGH-PERFORMANCE 8x12 VIETNAMESE BITMAP FONT
// Hỗ trợ 100% đầy đủ dấu tiếng Việt: Sắc, Huyền, Hỏi, Ngã, Nặng, Mũ, Râu, Đ/đ
// ==============================================================================

struct VietGlyph {
  uint16_t codepoint;
  uint8_t bitmap[12];
};

""")
    
    # Write ASCII table
    f.write(f"// ASCII standard glyphs 32..126 ({len(ascii_glyphs)} glyphs)\n")
    f.write("static const uint8_t ASCII_FONT_8x12[95][12] PROGMEM = {\n")
    for i in range(32, 127):
        b_list = ascii_glyphs[i]
        b_str = ", ".join(f"0x{b:02X}" for b in b_list)
        f.write(f"  {{ {b_str} }}, // '{chr(i) if i != 92 and i != 34 else ' '}' (0x{i:02X})\n")
    f.write("};\n\n")

    # Write Vietnamese table
    f.write(f"// Vietnamese accented glyphs ({len(sorted_viet)} glyphs)\n")
    f.write(f"static const VietGlyph VIETNAMESE_GLYPHS[{len(sorted_viet)}] PROGMEM = {{\n")
    for cp, b_list in sorted_viet:
        b_str = ", ".join(f"0x{b:02X}" for b in b_list)
        f.write(f"  {{ 0x{cp:04X}, {{ {b_str} }} }}, // '{chr(cp)}'\n")
    f.write("};\n\n")

    f.write("""// UTF-8 Helper: Trích xuất codepoint tiếp theo từ chuỗi UTF-8
inline uint32_t nextUtf8Char(const char*& ptr) {
  if (!ptr || !*ptr) return 0;
  uint8_t c = (uint8_t)*ptr++;
  if (c < 0x80) return c;
  if ((c & 0xE0) == 0xC0) {
    if (!*ptr) return c;
    uint8_t c2 = (uint8_t)*ptr++;
    return ((c & 0x1F) << 6) | (c2 & 0x3F);
  }
  if ((c & 0xF0) == 0xE0) {
    if (!*ptr) return c;
    uint8_t c2 = (uint8_t)*ptr++;
    if (!*ptr) return c;
    uint8_t c3 = (uint8_t)*ptr++;
    return ((c & 0x0F) << 12) | ((c2 & 0x3F) << 6) | (c3 & 0x3F);
  }
  return c;
}

// Tìm kiếm bitmap 12 bytes cho ký tự (ASCII hoặc Unicode tiếng Việt)
inline const uint8_t* getGlyph8x12(uint32_t cp, uint8_t* local_buf) {
  if (cp >= 32 && cp <= 126) {
    memcpy_P(local_buf, ASCII_FONT_8x12[cp - 32], 12);
    return local_buf;
  }
  // Binary search trong mảng VIETNAMESE_GLYPHS
  int low = 0, high = """ + str(len(sorted_viet) - 1) + """;
  while (low <= high) {
    int mid = (low + high) / 2;
    uint16_t mid_cp = pgm_read_word(&VIETNAMESE_GLYPHS[mid].codepoint);
    if (mid_cp == cp) {
      memcpy_P(local_buf, VIETNAMESE_GLYPHS[mid].bitmap, 12);
      return local_buf;
    }
    if (mid_cp < cp) low = mid + 1;
    else high = mid - 1;
  }
  // Ký tự không có trong bảng mã: vẽ ô vuông hoặc khoảng trắng
  memset(local_buf, 0, 12);
  return local_buf;
}

// Vẽ 1 ký tự lên màn hình ST7735 (hỗ trợ size 1 hoặc size 2)
inline void drawVietChar8x12(Adafruit_ST7735& tft, int16_t x, int16_t y, uint32_t cp, uint16_t color, uint16_t bg, uint8_t size = 1) {
  uint8_t buf[12];
  getGlyph8x12(cp, buf);

  for (int8_t row = 0; row < 12; row++) {
    uint8_t line = buf[row];
    for (int8_t col = 0; col < 8; col++) {
      bool on = (line & (0x80 >> col)) != 0;
      if (on) {
        if (size == 1) {
          tft.drawPixel(x + col, y + row, color);
        } else {
          tft.fillRect(x + col * size, y + row * size, size, size, color);
        }
      } else if (bg != color) {
        if (size == 1) {
          tft.drawPixel(x + col, y + row, bg);
        } else {
          tft.fillRect(x + col * size, y + row * size, size, size, bg);
        }
      }
    }
  }
}

// Tính tổng độ rộng pixel của chuỗi UTF-8 tiếng Việt
inline int16_t getVietStringWidth(const char* str, uint8_t size = 1) {
  if (!str) return 0;
  int16_t width = 0;
  const char* ptr = str;
  while (*ptr) {
    uint32_t cp = nextUtf8Char(ptr);
    if (cp == 0) break;
    width += 8 * size;
  }
  return width;
}

// Vẽ chuỗi tiếng Việt có dấu hoàn chỉnh lên ST7735
inline void drawVietString(Adafruit_ST7735& tft, int16_t x, int16_t y, const char* str, uint16_t color, uint16_t bg, uint8_t size = 1) {
  if (!str) return;
  const char* ptr = str;
  int16_t cur_x = x;
  int16_t cur_y = y;

  while (*ptr) {
    if (*ptr == '\\n') {
      ptr++;
      cur_x = x;
      cur_y += 13 * size;
      continue;
    }
    uint32_t cp = nextUtf8Char(ptr);
    if (cp == 0) break;

    // Tự động ngắt dòng nếu vượt quá chiều ngang màn hình 128px
    if (cur_x + 8 * size > 126) {
      cur_x = x;
      cur_y += 13 * size;
    }

    drawVietChar8x12(tft, cur_x, cur_y, cp, color, bg, size);
    cur_x += 8 * size;
  }
}

// Vẽ chuỗi tiếng Việt căn giữa màn hình
inline void drawVietCentered(Adafruit_ST7735& tft, int16_t y, const char* str, uint16_t color, uint16_t bg, uint8_t size = 1) {
  int16_t w = getVietStringWidth(str, size);
  int16_t x = max(2, (128 - w) / 2);
  drawVietString(tft, x, y, str, color, bg, size);
}
""")

print("Successfully generated:", out_path)
print("ASCII count:", len(ascii_glyphs))
print("Vietnamese count:", len(sorted_viet))
