"""Process poster v2 images: crop away blocked/irrelevant areas, keep >=2K where source allows, save JPEG q90."""
import json
import os
from PIL import Image

BASE = os.path.dirname(os.path.abspath(__file__))
A = os.path.join(BASE, 'assets')
OUT = os.path.join(A, 'final')
os.makedirs(OUT, exist_ok=True)


def frac_crop(im, x0, y0, x1, y1):
    w, h = im.size
    return im.crop((int(w * x0), int(h * y0), int(w * x1), int(h * y1)))


def save(name, im, max_edge=2600):
    im = im.convert('RGB')
    if max(im.size) > max_edge:
        s = max_edge / max(im.size)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.Resampling.LANCZOS)
    p = os.path.join(OUT, name)
    im.save(p, 'JPEG', quality=90, optimize=True, subsampling=0)
    return {'file': name, 'w': im.width, 'h': im.height, 'kb': round(os.path.getsize(p) / 1024)}


jobs = {}
ui = lambda f: Image.open(os.path.join(A, 'ui', f))
ev = lambda f: Image.open(os.path.join(A, 'evidence', f))

jobs['robot_sentence.jpg'] = save('robot_sentence.jpg', ui('ui_robot_sentence.png'))
for key in ['xinchao', 'camon', 'yeuthuong', 'giupdo']:
    f = os.path.join(A, 'ui', f'ui_robot_pose_{key}.png')
    if os.path.exists(f):
        jobs[f'pose_{key}.jpg'] = save(f'pose_{key}.jpg', frac_crop(Image.open(f), 0.32, 0.10, 0.68, 0.92))
jobs['speech_mouth.jpg'] = save('speech_mouth.jpg', frac_crop(ui('ui_speech_mouth.png'), 0.0, 0.0, 0.49, 1.0))
jobs['speech_categories.jpg'] = save('speech_categories.jpg', ui('ui_speech_categories.png'))
jobs['learn_robot.jpg'] = save('learn_robot.jpg', frac_crop(ui('ui_learn_robot.png'), 0.0, 0.0, 1.0, 0.36))
jobs['radar_night.jpg'] = save('radar_night.jpg', ui('ui_blind_radar_night.png'))
if os.path.exists(os.path.join(A, 'ui', 'ui_hearing_dsp.png')):
    jobs['hearing_dsp.jpg'] = save('hearing_dsp.jpg', ui('ui_hearing_dsp.png'))
jobs['hat_design.jpg'] = save('hat_design.jpg', Image.open(os.path.join(A, 'hat_design.png')), max_edge=3600)

jobs['mp_hand.jpg'] = save('mp_hand.jpg', ev('mediapipe_hand_landmarks.png'))
jobs['wm_sign.jpg'] = save('wm_sign.jpg', frac_crop(ev('wm_sign_language_interpreter.jpg'), 0.12, 0.0, 0.88, 1.0), max_edge=2400)
jobs['wm_cane.jpg'] = save('wm_cane.jpg', ev('wm_blind_long_cane.jpg'))
jobs['wm_paving.jpg'] = save('wm_paving.jpg', frac_crop(ev('wm_tactile_paving_hanoi.jpg'), 0.0, 0.18, 1.0, 0.82), max_edge=2400)
jobs['news_ttxvn.jpg'] = save('news_ttxvn.jpg', ev('news_ttxvn_khiem_thinh_y_te.png').crop((40, 150, 670, 400)))
jobs['news_nhandan.jpg'] = save('news_nhandan.jpg', ev('news_nhandan_ngon_ngu_ky_hieu.png').crop((100, 120, 662, 600)))
jobs['news_qdnd.jpg'] = save('news_qdnd.jpg', ev('news_qdnd_via_he_khiem_thi.png').crop((85, 355, 725, 520)))

with open(os.path.join(OUT, 'final_manifest.json'), 'w', encoding='utf-8') as f:
    json.dump(jobs, f, indent=2)
for k, v in jobs.items():
    print(f"{k}: {v['w']}x{v['h']} {v['kb']}KB")

# Contact sheet for quick visual review
thumbs = []
for k in jobs:
    im = Image.open(os.path.join(OUT, k))
    im.thumbnail((420, 300))
    thumbs.append((k, im))
cols = 5
rows = (len(thumbs) + cols - 1) // cols
sheet = Image.new('RGB', (cols * 440, rows * 320), (230, 236, 245))
for i, (_, im) in enumerate(thumbs):
    sheet.paste(im, ((i % cols) * 440 + 10, (i // cols) * 320 + 10))
sheet.save(os.path.join(BASE, 'assets', '_contact_sheet.png'))
print('contact sheet:', len(thumbs), 'images')


