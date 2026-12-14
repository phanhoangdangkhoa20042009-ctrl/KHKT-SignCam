import re
with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

pose_keys = re.findall(r"'([a-z_]+)': \{", content)
print(f'Total poses: {len(pose_keys)}')
for k in sorted(pose_keys):
    print(k)