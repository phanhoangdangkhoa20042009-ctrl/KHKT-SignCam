import re

# Read the current file
with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

# The issue is likely missing brackets. Let's parse and fix.
# First, let's find the SIGN_AVATAR_POSES object and ensure it's properly closed.

# Find the start of SIGN_AVATAR_POSES
start_idx = content.find('export const SIGN_AVATAR_POSES = {')
if start_idx == -1:
    print("SIGN_AVATAR_POSES not found!")
    exit(1)

# Find the matching closing brace for the object
brace_count = 0
in_string = False
escape_next = False
string_char = None
end_idx = -1

for i in range(start_idx, len(content)):
    char = content[i]
    
    if escape_next:
        escape_next = False
        continue
    
    if char == '\\':
        escape_next = True
        continue
    
    if in_string:
        if char == string_char:
            in_string = False
            string_char = None
        continue
    
    if char in ('"', "'", '`'):
        in_string = True
        string_char = char
        continue
    
    if char == '{':
        brace_count += 1
    elif char == '}':
        brace_count -= 1
        if brace_count == 0:
            end_idx = i
            break

if end_idx == -1:
    print("Could not find matching closing brace for SIGN_AVATAR_POSES")
    exit(1)

print(f"SIGN_AVATAR_POSES spans from {start_idx} to {end_idx}")

# Extract the object content
obj_content = content[start_idx:end_idx+1]

# Check if it ends properly with };
if not obj_content.rstrip().endswith('};'):
    print("Object doesn't end with };")
    # Fix it
    obj_content = obj_content.rstrip()
    if obj_content.endswith(','):
        obj_content = obj_content[:-1]
    obj_content += '\n};'

# Replace in content
new_content = content[:start_idx] + obj_content + content[end_idx+1:]

# Write back
with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'w', encoding='utf-8') as f:
    f.write(new_content)

print("Fixed syntax!")