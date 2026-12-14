# Part 2: Complete the insertion
with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Position after letter_d entry (found earlier)
pos = 28704

# Part 2: letters L through Z
letters = []

letters.append("""  'letter_l': { name: 'Chữ L', description: 'Ngón cái và ngón trỏ tạo hình L', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.POINTING, angle: -0.5, palmFacing: 'camera' }, duration: 500, hint: 'Ngón cái và trỏ tạo chữ L' }] }""")

letters.append("""  'letter_m': { name: 'Chữ M', description: 'Ba ngón (trỏ, giữa, áp út) uốn ngón cái chạm', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ba ngón uốn, ngón cái chạm' }] }""")

letters.append("""  'letter_n': { name: 'Chữ N', description: 'Hai ngón (trỏ, giữa) uốn ngón cái chạm', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Hai ngón uốn, ngón cái chạm' }] }""")

letters.append("""  'letter_o': { name: 'Chữ O', description: 'Tất cả ngón uốn thành hình tròn O', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.OK, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Uốn các ngón thành hình tròn O' }] }""")

letters.append("""  'letter_p': { name: 'Chữ P', description: 'Tương tự K nhưng ngón trỏ, giữa cong xuống', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0.5, palmFacing: 'camera' }, duration: 500, hint: 'Ngón trỏ, giữa cong xuống' }] }""")

letters.append("""  'letter_q': { name: 'Chữ Q', description: 'Ngón trỏ, giữa cong xuống, ngón cái chạm', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0.5, palmFacing: 'camera' }, duration: 500, hint: 'Ngón trỏ, giữa cong, ngón cái chạm' }] }""")

letters.append("""  'letter_r': { name: 'Chữ R', description: 'Ngón trỏ và giữa uốn chéo nhau', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0.3, palmFacing: 'camera' }, duration: 500, hint: 'Hai ngón uốn chéo' }] }""")

letters.append("""  'letter_s': { name: 'Chữ S', description: 'Nắm tay chặt', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Nắm tay chặt' }] }""")

letters.append("""  'letter_t': { name: 'Chữ T', description: 'Ngón cái kẹp giữa ngón trỏ và giữa', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.FIST, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ngón cái kẹp giữa hai ngón' }] }""")

letters.append("""  'letter_u': { name: 'Chữ U', description: 'Ngón trỏ và giữa dựng sát nhau', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Hai ngón dựng sát nhau' }] }""")

letters.append("""  'letter_v': { name: 'Chữ V', description: 'Ngón trỏ và giữa dựng chữ V', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Hai ngón dựng chữ V' }] }""")

letters.append("""  'letter_w': { name: 'Chữ W', description: 'Ba ngón (trỏ, giữa, áp út) dựng', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.PEACE, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ba ngón dựng' }] }""")

letters.append("""  'letter_x': { name: 'Chữ X', description: 'Ngón trỏ uốn cong như móc', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.POINTING, angle: 0.5, palmFacing: 'camera' }, duration: 500, hint: 'Ngón trỏ uốn như móc' }] }""")

letters.append("""  'letter_y': { name: 'Chữ Y', description: 'Ngón cái và ngón út dựng', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.ILY, angle: 0, palmFacing: 'camera' }, duration: 500, hint: 'Ngón cái và út dựng (ký hiệu ILY)' }] }""")

letters.append("""  'letter_z': { name: 'Chữ Z', description: 'Ngón trỏ vẽ chữ Z trong không gian', frames: [{ lHand: { x: -0.3, y: 0.45, shape: HandShapes.REST, angle: 0 }, rHand: { x: 0.25, y: -0.15, shape: HandShapes.POINTING, angle: 0, palmFacing: 'camera' }, duration: 600, hint: 'Ngón trỏ vẽ chữ Z' }] }""")

# Build the new letters string
new_letters_str = ',\n' + ',\n'.join(letters) + ',\n};'

with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Insert at position 28704
new_content = content[:28704] + ',\n' + ',\n'.join(letters) + ',\n};' + content[28704:]

with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'w', encoding='utf-8') as f:
    f.write(new_content)

print('Successfully inserted letters E-Z!')