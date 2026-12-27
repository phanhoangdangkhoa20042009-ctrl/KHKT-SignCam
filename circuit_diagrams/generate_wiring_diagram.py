"""Generate clean, minimalist Light-Theme Hardware & Wireless Architecture Tree Diagram
for SignCam Hat (Raspberry Pi 4 Model B + Camera OV5647 mounted on hat, wireless-only to Phone App + Web).

Outputs:
  - circuit_diagrams/so_do_dau_noi_rpi4_ov5647.png
  - reports/figures/signcam_rpi4_ov5647_wiring.png
"""
import os
import shutil
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_CIRCUIT = os.path.join(ROOT, "circuit_diagrams", "so_do_dau_noi_rpi4_ov5647.png")
OUT_REPORT = os.path.join(ROOT, "reports", "figures", "signcam_rpi4_ov5647_wiring.png")


def _font(size: int, bold: bool = False):
    candidates = (
        [r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf"]
        if bold
        else [r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\arial.ttf"]
    )
    for p in candidates:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def draw_arrow_h(draw: ImageDraw.ImageDraw, x1: int, y: int, x2: int, color, width: int = 4):
    draw.line([(x1, y), (x2, y)], fill=color, width=width)
    direction = 1 if x2 > x1 else -1
    ah = 11
    draw.polygon([(x2, y), (x2 - direction * ah, y - 7), (x2 - direction * ah, y + 7)], fill=color)


def draw_tree_branch(draw: ImageDraw.ImageDraw, x_trunk: int, y_node: int, x_target: int, color, width: int = 3):
    draw.line([(x_trunk, y_node), (x_target, y_node)], fill=color, width=width)
    draw.ellipse([(x_trunk - 5, y_node - 5), (x_trunk + 5, y_node + 5)], fill=color)
    draw.polygon([(x_target, y_node), (x_target - 9, y_node - 6), (x_target - 9, y_node + 6)], fill=color)


def generate_wiring_diagram():
    # Crisp 2200 x 1240 Light-Theme Canvas
    W, H = 2200, 1240
    img = Image.new("RGB", (W, H), "#FFFFFF")
    draw = ImageDraw.Draw(img)

    f_title = _font(40, bold=True)
    f_sub = _font(23, bold=False)
    f_sec = _font(26, bold=True)
    f_node_t = _font(23, bold=True)
    f_node_s = _font(19, bold=False)
    f_badge = _font(18, bold=True)
    f_pill = _font(20, bold=True)

    # Outer subtle border
    draw.rounded_rectangle([(24, 24), (W - 24, H - 24)], radius=22, fill="#FFFFFF", outline="#CBD5E1", width=2)

    # Header Banner (Clean Light Blue Strip)
    draw.rounded_rectangle([(48, 44), (W - 48, 162)], radius=16, fill="#EFF6FF", outline="#93C5FD", width=2)
    draw.text((84, 62), "SƠ ĐỒ THIẾT KẾ PHẦN CỨNG & KIẾN TRÚC KẾT NỐI KHÔNG DÂY — SIGNCAM HAT", fill="#1E3A8A", font=f_title)
    draw.text((84, 118), "Mũ thông minh gắn trực tiếp Raspberry Pi 4 Model B + Camera OV5647  ↔  Kết nối không dây Wi-Fi  ↔  App Điện thoại (Xử lý AI) & Web SignCam", fill="#334155", font=f_sub)

    # =========================================================================
    # LEFT PANEL: HARDWARE TREE ON HAT (x = 48 .. 1010)
    # =========================================================================
    lx, ly, lw, lh = 48, 192, 956, 980
    draw.rounded_rectangle([(lx, ly), (lx + lw, ly + lh)], radius=18, fill="#F8FAFC", outline="#93C5FD", width=2)
    draw.rounded_rectangle([(lx, ly), (lx + lw, ly + 62)], radius=18, fill="#1E3A8A")
    draw.rectangle([(lx, ly + 36), (lx + lw, ly + 62)], fill="#1E3A8A")
    draw.text((lx + 28, ly + 15), "1. HỆ THỐNG PHẦN CỨNG GẮN TRỰC TIẾP TRÊN MŨ SIGNCAM", fill="#FFFFFF", font=f_sec)

    # Root Node of Tree: Raspberry Pi 4 Model B + Nguồn cấp
    rx, ry, rw, rh = lx + 36, ly + 92, 884, 146
    draw.rounded_rectangle([(rx, ry), (rx + rw, ry + rh)], radius=14, fill="#FFFFFF", outline="#1E3A8A", width=3)
    draw.rounded_rectangle([(rx + 18, ry + 18), (rx + 216, ry + 54)], radius=18, fill="#DBEAFE")
    draw.text((rx + 38, ry + 24), "BỘ TRUNG TÂM", fill="#1E3A8A", font=f_badge)
    draw.text((rx + 236, ry + 20), "Raspberry Pi 4 Model B (4GB RAM) + Nguồn cấp", fill="#0F172A", font=f_sec)
    draw.text((rx + 22, ry + 68), "• Gắn trực tiếp trên mũ; thu ảnh Camera & tiếng Micro truyền không dây sang ĐT.", fill="#334155", font=f_node_s)
    draw.text((rx + 22, ry + 102), "• Nhận kết quả dịch từ điện thoại để hiển thị chữ tiếng Việt và phát ra loa mũ.", fill="#0E7490", font=f_node_s)

    # Tree Vertical Trunk Line
    trunk_x = lx + 92
    trunk_top = ry + rh
    leaf_centers_y = [ly + 324, ly + 494, ly + 664, ly + 834]
    draw.line([(trunk_x, trunk_top), (trunk_x, leaf_centers_y[-1])], fill="#2563EB", width=4)

    leaves = [
        ("Camera OV5647 (5MP góc rộng)", "Vị trí: Mép trước vành mũ", "Ghi hình bàn tay người đeo (dịch VSL) & vật cản phía trước (khiếm thị).", "#0E7490", "#ECFEFF"),
        ("Màn hình mini TFT ST7735 (1,44\")", "Vị trí: Mặt trước vành mũ", "Hiển thị chữ tiếng Việt có dấu trực quan cho người đối diện đọc ngay.", "#1E3A8A", "#EFF6FF"),
        ("Micro số INMP441", "Vị trí: Vành trước mũ", "Thu lời nói người đối diện gửi không dây sang ĐT tạo chữ lớn & Robot 3D.", "#0F766E", "#F0FDFA"),
        ("Loa mini MAX98357A", "Vị trí: Bên hông mũ", "Phát giọng nói tiếng Việt (kết quả dịch VSL) và cảnh báo vật cản cho người mù.", "#C2410C", "#FFF7ED"),
    ]

    leaf_x = lx + 152
    leaf_w = 768
    leaf_h = 138
    for idx, (title, pos, desc, col, bg) in enumerate(leaves):
        cy = leaf_centers_y[idx]
        top_y = cy - leaf_h // 2
        draw_tree_branch(draw, trunk_x, cy, leaf_x - 4, col, width=3)
        draw.rounded_rectangle([(leaf_x, top_y), (leaf_x + leaf_w, top_y + leaf_h)], radius=14, fill="#FFFFFF", outline=col, width=2)
        draw.rectangle([(leaf_x + 2, top_y + 12), (leaf_x + 12, top_y + leaf_h - 12)], fill=col)
        # Position pill on top-right
        draw.rounded_rectangle([(leaf_x + leaf_w - 310, top_y + 14), (leaf_x + leaf_w - 18, top_y + 48)], radius=16, fill=bg, outline=col, width=1)
        draw.text((leaf_x + leaf_w - 294, top_y + 20), pos, fill=col, font=f_badge)
        draw.text((leaf_x + 28, top_y + 18), title, fill=col, font=f_node_t)
        draw.text((leaf_x + 28, top_y + 62), desc, fill="#1E293B", font=f_node_s)
        # Small note bottom line
        note = "Đầu vào thị giác → gửi về Pi 4" if idx == 0 else (
            "Đầu ra hiển thị ← nhận từ Pi 4" if idx == 1 else (
                "Đầu vào âm thanh → gửi về Pi 4" if idx == 2 else "Đầu ra giọng nói ← nhận từ Pi 4"
            )
        )
        draw.text((leaf_x + 28, top_y + 98), note, fill="#64748B", font=f_badge)

    # =========================================================================
    # CENTER CONNECTOR: WIRELESS ONLY (x = 1012 .. 1228)
    # =========================================================================
    # Center Connector: Clean arrows ABOVE and BELOW the wireless badge (zero text overlap)
    cx1, cx2 = 1014, 1224
    # Top arrow: Hat -> Phone (Video & Mic)
    draw.text((cx1 + 26, 368), "Video & Mic", fill="#1E3A8A", font=f_badge)
    draw_arrow_h(draw, lx + lw + 6, 404, 1242, "#2563EB", width=5)

    # Clean center badge
    draw.rounded_rectangle([(cx1 + 10, 434), (cx2 - 10, 646)], radius=16, fill="#EFF6FF", outline="#2563EB", width=2)
    draw.text((cx1 + 32, 456), "KẾT NỐI", fill="#1E3A8A", font=f_pill)
    draw.text((cx1 + 22, 488), "KHÔNG DÂY", fill="#2563EB", font=f_pill)
    draw.text((cx1 + 52, 520), "(Wi-Fi)", fill="#0E7490", font=f_pill)
    draw.line([(cx1 + 26, 560), (cx2 - 26, 560)], fill="#BFDBFE", width=2)
    draw.text((cx1 + 24, 578), "Không dùng", fill="#475569", font=f_badge)
    draw.text((cx1 + 28, 604), "dây nối ĐT", fill="#475569", font=f_badge)

    # Bottom arrow: Phone -> Hat (Chữ & Loa)
    draw_arrow_h(draw, 1242, 682, lx + lw + 6, "#0E7490", width=5)
    draw.text((cx1 + 38, 696), "Chữ & Loa", fill="#0E7490", font=f_badge)

    # =========================================================================
    # RIGHT PANEL: SOFTWARE & AI LAYER (x = 1246 .. 2152)
    # =========================================================================
    px, py, pw, ph = 1246, 192, 906, 980
    draw.rounded_rectangle([(px, py), (px + pw, py + ph)], radius=18, fill="#F8FAFC", outline="#93C5FD", width=2)
    draw.rounded_rectangle([(px, py), (px + pw, py + 62)], radius=18, fill="#0E7490")
    draw.rectangle([(px, py + 36), (px + pw, py + 62)], fill="#0E7490")
    draw.text((px + 28, py + 15), "2. XỬ LÝ AI TRÊN ĐIỆN THOẠI & PHIÊN BẢN WEB MỞ RỘNG", fill="#FFFFFF", font=f_sec)

    # Block A: Phone App SignCam (Full AI Processing)
    ax, ay, aw, ah = px + 32, py + 92, pw - 64, 512
    draw.rounded_rectangle([(ax, ay), (ax + aw, ay + ah)], radius=16, fill="#FFFFFF", outline="#1E3A8A", width=3)
    draw.rounded_rectangle([(ax, ay), (ax + aw, ay + 54)], radius=16, fill="#DBEAFE")
    draw.rectangle([(ax, ay + 30), (ax + aw, ay + 54)], fill="#DBEAFE")
    draw.text((ax + 24, ay + 12), "APP SIGNCAM TRÊN ĐIỆN THOẠI (Xử lý toàn bộ AI ngoại tuyến)", fill="#1E3A8A", font=f_node_t)

    app_items = [
        ("A. Dịch Ngôn ngữ Ký hiệu VSL hai chiều (Chức năng lõi)",
         "• Dùng thư viện MediaPipe nhận diện khớp bàn tay và vai.\n• Dịch cử chỉ thành tiếng Việt (về loa/màn mũ); đổi lời nói thành Robot 3D (379 ký hiệu).",
         "#1E3A8A", "#EFF6FF"),
        ("B. Dẫn đường cảnh báo vật cản cho người mù (Chức năng lõi)",
         "• Nhận diện vật cản ngoại tuyến phía trước (11/20 đồ vật sinh hoạt phổ biến).\n• Cảnh báo bằng giọng nói tiếng Việt và nhịp rung định hướng theo khoảng cách.",
         "#0E7490", "#ECFEFF"),
        ("C. Chức năng bổ trợ tích hợp",
         "• Học ngôn ngữ ký hiệu VSL, luyện phát âm trực quan và trợ thính lọc tạp âm.",
         "#475569", "#F1F5F9"),
    ]
    cur_y = ay + 72
    for title, body, col, bg in app_items:
        box_h = 148 if "lõi" in title else 98
        draw.rounded_rectangle([(ax + 20, cur_y), (ax + aw - 20, cur_y + box_h)], radius=12, fill=bg, outline=col, width=1)
        draw.text((ax + 38, cur_y + 12), title, fill=col, font=f_node_t)
        draw.multiline_text((ax + 38, cur_y + 48), body, fill="#1E293B", font=f_node_s, spacing=8)
        cur_y += box_h + 16

    # Block B: Web SignCam (Open Browser Access Anytime)
    wx, wy, ww, wh = px + 32, ay + ah + 30, pw - 64, 316
    draw.rounded_rectangle([(wx, wy), (wx + ww, wy + wh)], radius=16, fill="#FFFFFF", outline="#0F766E", width=3)
    draw.rounded_rectangle([(wx, wy), (wx + ww, wy + 54)], radius=16, fill="#CCFBF1")
    draw.rectangle([(wx, wy + 30), (wx + ww, wy + 54)], fill="#CCFBF1")
    draw.text((wx + 24, wy + 12), "WEB SIGNCAM (Truy cập mọi lúc trên trình duyệt — Không cần cài App)", fill="#0F766E", font=f_node_t)

    web_items = [
        ("1. Dịch trực tiếp không cần thiết bị đeo",
         "Bất kỳ ai đều có thể mở trình duyệt, hướng camera vào người ký hiệu để dịch\nngay cả khi không cài App hoặc người khiếm thính không mang theo mũ."),
        ("2. Học ngôn ngữ ký hiệu & Luyện phát âm miễn phí",
         "Mọi người (gia đình, giáo viên, cộng đồng) có thể truy cập Web bất cứ lúc nào để tự học\nngôn ngữ ký hiệu VSL qua Robot 3D và luyện phát âm hoàn toàn miễn phí."),
    ]
    wy_cur = wy + 74
    for wt, wb in web_items:
        draw.rounded_rectangle([(wx + 20, wy_cur), (wx + ww - 20, wy_cur + 104)], radius=12, fill="#F0FDFA", outline="#5EEAD4", width=1)
        draw.text((wx + 36, wy_cur + 10), wt, fill="#0F766E", font=f_node_t)
        draw.multiline_text((wx + 36, wy_cur + 44), wb, fill="#1E293B", font=f_node_s, spacing=6)
        wy_cur += 118

    os.makedirs(os.path.dirname(OUT_CIRCUIT), exist_ok=True)
    img.save(OUT_CIRCUIT)
    os.makedirs(os.path.dirname(OUT_REPORT), exist_ok=True)
    shutil.copy2(OUT_CIRCUIT, OUT_REPORT)
    print(f"Generated Light-Theme Diagram: {OUT_CIRCUIT} ({os.path.getsize(OUT_CIRCUIT):,} bytes)")


if __name__ == "__main__":
    generate_wiring_diagram()
