with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Find letter_a entry
idx = content.find('letter_a')
if idx >= 0:
    print(content[idx:idx+500])
else:
    print('letter_a not found')