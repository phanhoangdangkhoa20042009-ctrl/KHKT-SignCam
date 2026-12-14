import re

with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Fix letter entries - they need an extra } before the comma
# Pattern: each letter entry ends with }] but should end with }]},
pattern = r"('letter_[a-z]':\s*\{[^}]+frames:\s*\[[^\]]+\]\s*\})\s*,"
matches = list(re.finditer(pattern, content, re.DOTALL))

print(f'Found {len(matches)} letter entries to fix')

# Replace each match
for match in reversed(matches):  # Reverse to preserve positions
    old = match.group(0)
    # Add the missing } before the comma
    new = old[:-1] + '}' + old[-1]
    content = content[:match.start()] + new + content[match.end():]

# Also check the last letter entry (z) which might not have a trailing comma
# The last entry should end with }]}; not }],

# Fix the last entry if needed
last_pattern = r"('letter_z':\s*\{[^}]+frames:\s*\[[^\]]+\]\s*\}\s*);"
match = re.search(last_pattern, content, re.DOTALL)
if match:
    old = match.group(0)
    if not old.endswith('}]};'):
        new = old.rstrip() + '}'
        content = content[:match.start()] + new + content[match.end():]
        print("Fixed letter_z ending")

with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'w', encoding='utf-8') as f:
    f.write(content)

print('Fixed letter entry braces!')