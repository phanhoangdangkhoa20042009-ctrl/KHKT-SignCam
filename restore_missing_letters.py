# Restore missing letters E-K
import re

with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Find the position after letter_d entry
pattern = r"'letter_d':\s*\{[^}]+\}\s*,"
match = re.search(pattern, content)
if not match:
    print("letter_d not found!")
    exit(1)

pos = match.end()

missing_letters = [
    ("letter_e", """  'letter_e': { name: 'Chữ E', description: 'Các ngón uốn cong, ngón cái chạm đầu ngón trỏ', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.CUP, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Uốn các ngón, ngón cái chạm đầu ngón trỏ' }] }"""),
    ("letter_f", """  'letter_f': { name: 'Chữ F', description: 'Ngón cái chạm đầu ngón trỏ tạo hình O, 3 ngón còn lại dựng', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.OK, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ngón cái chạm ngón trỏ, 3 ngón còn lại dựng' }] }"""),
    ("letter_g", """  'letter_g': { name: 'Chữ G', description: 'Ngón cái và ngón trỏ tạo hình L, các ngón còn lại nắm', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.POINTING, angle: -0.3, palmFacing: 'camera' }, duration: 500, hint: 'Ngón cái và trỏ tạo chữ L' }] }"""),
    ("letter_h", """  'letter_h': { name: 'Chữ H', description: 'Ngón trỏ và ngón giữa dựng song song, các ngón còn lại nắm', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Hai ngón trỏ, giữa dựng song song' }] }"""),
    ("letter_i", """  'letter_i': { name: 'Chữ I', description: 'Ngón út dựng thẳng, các ngón còn lại nắm', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0.3, palmFacing: 'camera' }, duration: 500, hint: 'Chỉ dựng ngón út' }] }"""),
    ("letter_j", """  'letter_j': { name: 'Chữ J', description: 'Ngón út dựng, vẽ hình J trong không gian', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0.3, palmFacing: 'camera' }, duration: 600, hint: 'Ngón út vẽ chữ J' }] }"""),
    ("letter_k", """  'letter_k': { name: 'Chữ K', description: 'Ngón trỏ và giữa dựng, ngón cái chạm giữa hai ngón', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ngón cái chạm giữa ngón trỏ và giữa' }] }"""),
]

# Find position after letter_d
pattern = r"'letter_d':\s*\{[^}]+\}\s*,"
match = re.search(pattern, content)
if match:
    pos = match.end()
    new_content = content[:pos]
    for key, value in missing_letters:
        new_content += ',\n' + value
    new_content += content[pos:]
    with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'w', encoding='utf-8') as f:
        f.write(new_content)
    print('Restored missing letters E-K!')
else:
    print('letter_d not found')