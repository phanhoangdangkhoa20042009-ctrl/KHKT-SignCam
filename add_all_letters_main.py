import re

# Import the letter poses from parts
exec(open('c:/Users/ADMIN/Downloads/KHKT-SignCam/add_letters_part1.py', encoding='utf-8').read())
exec(open('c:/Users/ADMIN/Downloads/KHKT-SignCam/add_letters_part2.py', encoding='utf-8').read())

# Combine all letter poses
letter_poses = {**letter_poses, **letter_poses_part2}

# Read the current file
with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Find the position before the closing };
pos = content.rfind('};')
if pos == -1:
    print("Could not find closing };")
    exit(1)

# Build the new letters string
new_letters = []
for key in sorted(letter_poses.keys()):
    pose = letter_poses[key]
    frames_str = ''
    for frame in pose['frames']:
        frames_str += '      {\n'
        frames_str += "        lHand: " + str(frame['lHand']).replace("'", '"') + ",\n"
        frames_str += "        rHand: " + str(frame['rHand']).replace("'", '"') + ",\n"
        frames_str += "        duration: " + str(frame['duration']) + ",\n"
        frames_str += "        hint: '" + frame['hint'] + "'\n"
        frames_str += "      ,\n"
    frames_str = frames_str.rstrip(',\n') + '\n    ]'

    pose_str = f"  '{key}': {{ name: '{pose['name']}', description: '{pose['description']}', frames: [\n{frames_str}\n  ] }}"
    new_letters.append(pose_str)

new_letters_str = ',\n' + ',\n'.join(new_letters) + ',\n};'

# Insert at the position before the closing };
new_content = content[:pos] + new_letters_str + content[pos:]

with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'w', encoding='utf-8') as f:
    f.write(new_content)

print('Successfully added all 26 letter poses!')
print(f'Total poses: 36 + 26 = 62')