# Rebuild signLibrary.js from scratch with proper formatting
import re

# Read the current file to extract pose data
with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Extract all pose entries using regex
pose_pattern = r"'([a-z_]+)':\s*\{[^}]+\}\s*,"
matches = list(re.finditer(r"'([a-z_]+)':\s*\{[^}]+\}\s*,", content, re.DOTALL))

# Extract unique poses (keep first occurrence of each)
seen = set()
unique_poses = []
for match in matches:
    key = match.group(1)
    if key not in seen:
        seen.add(key)
        unique_poses.append(match.group(0))

# Define all required letter poses (A-Z) - ensure they're all present
required_letters = {f'letter_{chr(ord("a") + i)}' for i in range(26)}
existing_letters = {key for key in seen if key.startswith('letter_')}
missing_letters = required_letters - existing_letters

print(f"Found {len(unique_poses)} unique poses")
print(f"Existing letters: {sorted(existing_letters)}")
print(f"Missing letters: {sorted(missing_letters)}")

# Build the new file content
new_content = '''/**
 * Sign Library for Articulated Kinematic Robot Avatar
 * Cung cấp dữ liệu tư thế khung xương chi tiết từng ngón tay (Hand & Finger Articulation)
 * phục vụ việc mô phỏng chuẩn xác ngôn ngữ ký hiệu cho người câm điếc.
 */

export const HandShapes = {
  REST: 'REST',
  OPEN: 'OPEN',
  FIST: 'FIST',
  THUMB_UP: 'THUMB_UP',
  POINTING: 'POINTING',
  OK: 'OK',
  PEACE: 'PEACE',
  ILY: 'ILY',
  CUP: 'CUP',
  FLAT: 'FLAT',
  WAVE: 'WAVE',
  PALM_UP: 'PALM_UP'
};

export const SIGN_AVATAR_POSES = {
'''

# Add all poses
for pose in unique_poses:
    new_content += '  ' + pose.strip() + '\n'

new_content += '};'

# Write the file
with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'w', encoding='utf-8') as f:
    f.write(new_content)

print(f'Rebuilt signLibrary.js with {len(unique_poses)} unique poses')
print(f'Letters: {sorted([k for k in seen if k.startswith("letter_")])}')