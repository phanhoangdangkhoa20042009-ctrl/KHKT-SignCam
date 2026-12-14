with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Find letter_a entry end
idx = content.find("'letter_a'")
end_idx = content.find("'letter_b'", idx)
if end_idx > idx:
    print(repr(content[idx:end_idx+100]))