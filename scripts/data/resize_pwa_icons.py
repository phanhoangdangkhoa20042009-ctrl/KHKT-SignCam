from PIL import Image
from pathlib import Path
import os

base = str(Path(__file__).resolve().parents[2] / 'public')
src_path = os.path.join(base, 'profile.png')
if not os.path.exists(src_path):
    src_path = os.path.join(base, 'icons', 'icon-512.png')

img = Image.open(src_path).convert('RGB')
print(f"Source: {src_path} size={img.size}")
w, h = img.size
side = min(w, h)
left = (w - side) // 2
top = (h - side) // 2
square = img.crop((left, top, left + side, top + side))
for size in (192, 512):
    out = square.resize((size, size), Image.LANCZOS)
    out_path = os.path.join(base, 'icons', f'icon-{size}.png')
    out.save(out_path, format='PNG', optimize=True)
    print(f"Saved: {out_path} size={out.size} bytes={os.path.getsize(out_path)}")
