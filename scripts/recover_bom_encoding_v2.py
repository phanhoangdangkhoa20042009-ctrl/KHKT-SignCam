import pathlib

p = pathlib.Path(r'd:\Dowload\KHKT\docs\hardware_schematic_bom.md')
raw = p.read_bytes()
print('bytes:', len(raw))
print('first3:', raw[:3])
t = raw.decode('utf-8', errors='replace')
t = t.lstrip(chr(0xFEFF))
print('markers_before:', t.count('Ã'), t.count('Æ'), t.count('Ä'))
print('sample_before:', repr(t[:160]))

def reconstruct(s):
    out = bytearray()
    bad = []
    for ch in s:
        o = ord(ch)
        if o <= 0x9F:
            out.append(o)
        else:
            try:
                out.extend(ch.encode('cp1252'))
            except UnicodeEncodeError:
                bad.append(ch)
                out.extend(b'?')
    return bytes(out), bad

rec_bytes, bad = reconstruct(t)
print('unmapped_count:', len(bad))
print('unmapped_sample:', bad[:20])
try:
    rec = rec_bytes.decode('utf-8')
    print('decode_strict: OK')
    print('markers_after:', rec.count('Ã'), rec.count('Æ'), rec.count('Ä'))
    print('sample_after:', repr(rec[:200]))
    for kw in ['Sơ Đồ', 'Mũ Thông Minh', 'Powerbank 5V USB-C', 'ESP32-S3 N16R8 CAM', 'Không kết nối']:
        print('keyword', kw, rec.count(kw))
except UnicodeDecodeError as e:
    print('decode_strict: FAILED', e)
    rec = rec_bytes.decode('utf-8', errors='replace')
    print('sample_after_replace:', repr(rec[:200]))
print('diagnostic_only_no_write')
