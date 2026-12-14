with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'r', encoding='utf-8') as f:
    content = f.read()

# The file should end with };
# Check the ending
print('Ends with };:', content.rstrip().endswith('};'))

# Check if it ends with }; but missing the closing } for the export
stripped = content.rstrip()
print('Ends with };:', stripped.endswith('};'))
print('Last 20 chars:', repr(stripped[-20:]))

# The file should end with }; for the SIGN_AVATAR_POSES object
# and then the file should end. But the export const SIGN_AVATAR_POSES = { ... };
# should be the end of the file.

# Check if there's a missing closing brace
# The structure is:
# export const SIGN_AVATAR_POSES = {
#   ...
# };
# (end of file)

# So it should end with };
# Let's ensure it ends properly

stripped = content.rstrip()
if not stripped.endswith('};'):
    # Add the missing };
    content = stripped + '\n};'
    with open('c:/Users/ADMIN/Downloads/KHKT-SignCam/src/data/signLibrary.js', 'w', encoding='utf-8') as f:
        f.write(content)
    print('Added missing };')
else:
    print('File already ends with };')