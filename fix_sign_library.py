import re

# Read the current file
with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Extract all pose entries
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

# Find the start and end of the SIGN_AVATAR_POSES object
start_idx = content.find('export const SIGN_AVATAR_POSES = {')
end_idx = content.rfind('};') + 1

# Build new content
new_content = content[:start_idx] + 'export const SIGN_AVATAR_POSES = {\n'
for pose in unique_poses:
    new_content += '  ' + pose.strip() + '\n'
new_content += '};' + content[end_idx:]

with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'w', encoding='utf-8') as f:
    f.write(new_content)

print('Fixed duplicates!')