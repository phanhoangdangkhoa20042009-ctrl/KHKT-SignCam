import re
with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

pose_keys = re.findall(r"'([a-z_]+)': \{", content)
print(f'Total poses: {len(pose_keys)}')
letter_poses = [k for k in pose_keys if k.startswith('letter_')]
print(f'Letter poses: {len(letter_poses)}')
for k in sorted(letter_poses):
    print(f'  {k}')