import pathlib

p = pathlib.Path(r"d:\Dowload\KHKT\docs\hardware_schematic_bom.md")
raw = p.read_bytes()
print('bytes:', len(raw))
print('first3:', raw[:3])
t = raw.decode('utf-8', errors='replace')
print('mojibake_markers_before:', t.count('Ã'), t.count('Æ'), t.count('Ä'))
print('sample_before:', repr(t[:200]))
body = t.lstrip('\ufeff')
for enc in ['cp1252', 'windows-1252', 'latin1']:
    try:
        rec = body.encode(enc).decode('utf-8')
        print(enc, 'OK markers:', rec.count('Ã'), rec.count('Æ'), rec.count('Ä'))
        print(enc, 'sample:', repr(rec[:200]))
    except Exception as e:
        print(enc, 'FAILED:', type(e).__name__, str(e)[:200])
print('diagnostic_only_no_write')
