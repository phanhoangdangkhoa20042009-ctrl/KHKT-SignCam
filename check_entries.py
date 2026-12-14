import re

with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Find all letter entries
pattern = r"'letter_[a-z]':\s*\{[^}]+\}\s*,"
matches = list(re.finditer(pattern, content, re.DOTALL))
print(f'Found {len(matches)} letter entries')

# Check each letter entry for brace balance
for i, match in enumerate(matches):
    entry = match.group(0)
    brace_count = entry.count('{') - entry.count('}')
    bracket_count = entry.count('[') - entry.count(']')
    if brace_count != 0 or bracket_count != 0:
        print(f'Entry {i}: braces={brace_count}, brackets={bracket_count}')
        print(f'  Entry: {entry[:200]}...')