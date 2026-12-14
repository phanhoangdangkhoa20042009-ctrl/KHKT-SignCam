with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Find the position after letter_d entry
import re
pattern = r"'letter_d': \{[^}]+\}\s*,"
match = re.search(pattern, content)
if match:
    pos = match.end()
    print(f'Found at position: {pos}')
    # Show context
    print(content[pos:pos+200])
else:
    print('Not found')