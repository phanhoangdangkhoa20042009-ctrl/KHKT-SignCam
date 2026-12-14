with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Find letter_a entry with quote
idx = content.find("'letter_a'")
if idx >= 0:
    print(content[idx:idx+500])
else:
    print('Not found with single quote')
    # Try without quote
    idx = content.find('letter_a')
    if idx >= 0:
        print(content[idx:idx+500])
    else:
        print('Not found at all')