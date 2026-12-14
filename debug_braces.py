with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

start_idx = content.find('export const SIGN_AVATAR_POSES = {')
print('Start index:', start_idx)

# Count braces
brace_count = 0
in_string = False
escape_next = False
string_char = None

for i in range(start_idx, len(content)):
    char = content[i]
    
    if char == '\\' and not escape_next:
        escape_next = True
        continue
    
    if escape_next:
        escape_next = False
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
            print(f'Found matching brace at index {i}')
            print('Context:', repr(content[max(0,i-20):i+20]))
            break

print('Final brace count:', brace_count)