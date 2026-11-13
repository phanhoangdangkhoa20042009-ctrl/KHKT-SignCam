import base64

with open(r'd:\Dowload\KHKT\circuit_diagrams\camera_direct_test.jpg', 'rb') as f:
    b64 = base64.b64encode(f.read()).decode('utf-8')

html = f"""<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Ảnh Chụp Thật Từ Camera OV2640</title>
    <style>
        body {{
            background: #0d1117;
            color: #c9d1d9;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            margin: 0;
            padding: 24px;
            display: flex;
            flex-direction: column;
            align-items: center;
        }}
        .card {{
            background: #161b22;
            border: 1px solid #30363d;
            border-radius: 16px;
            padding: 20px;
            max-width: 720px;
            box-shadow: 0 8px 24px rgba(0,0,0,0.5);
        }}
        h1 {{
            color: #58a6ff;
            font-size: 22px;
            margin-top: 0;
            display: flex;
            align-items: center;
            gap: 10px;
        }}
        .badge {{
            background: #238636;
            color: #fff;
            padding: 4px 10px;
            border-radius: 999px;
            font-size: 13px;
        }}
        .img-container {{
            border-radius: 12px;
            overflow: hidden;
            border: 2px solid #30363d;
            background: #000;
            margin: 16px 0;
        }}
        img {{
            width: 100%;
            height: auto;
            display: block;
        }}
        .info-grid {{
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 12px;
            margin-top: 16px;
            font-size: 14px;
        }}
        .info-item {{
            background: #21262d;
            padding: 10px 14px;
            border-radius: 8px;
            border-left: 3px solid #58a6ff;
        }}
        .info-item span {{
            color: #8b949e;
            font-size: 12px;
            display: block;
        }}
        .info-item strong {{
            color: #f0f6fc;
            font-size: 15px;
        }}
    </style>
</head>
<body>
    <div class="card">
        <h1>
            <span>📸 Ảnh Chụp Từ Camera OV2640</span>
            <span class="badge">LIVE HARDWARE</span>
        </h1>
        <p style="color: #8b949e; margin: 0;">
            Dữ liệu thu được trực tiếp qua cáp USB từ bo mạch ESP32-S3 (COM11), độ phân giải chuẩn VGA 640x480.
        </p>

        <div class="img-container">
            <img src="data:image/jpeg;base64,{b64}" alt="Camera Capture" />
        </div>

        <div class="info-grid">
            <div class="info-item">
                <span>CẢM BIẾN</span>
                <strong>OmniVision OV2640</strong>
            </div>
            <div class="info-item">
                <span>ĐỘ PHÂN GIẢI</span>
                <strong>640 × 480 pixels (VGA)</strong>
            </div>
            <div class="info-item">
                <span>DUNG LƯỢNG ẢNH</span>
                <strong>25,447 bytes (~25 KB)</strong>
            </div>
            <div class="info-item">
                <span>KÊNH TRUYỀN DẪN</span>
                <strong>USB-Serial CDC (Full Speed)</strong>
            </div>
        </div>
    </div>
</body>
</html>"""

with open(r'd:\Dowload\KHKT\circuit_diagrams\xem_anh_camera.html', 'w', encoding='utf-8') as f:
    f.write(html)
print("Viewer generated successfully!")
