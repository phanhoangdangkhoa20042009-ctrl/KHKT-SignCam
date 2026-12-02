import pathlib

p = pathlib.Path(r"d:\Dowload\KHKT\docs\hardware_schematic_bom.md")
raw = p.read_bytes()
print("bytes:", len(raw))
print("first3:", raw[:3])
t = raw.decode("utf-8", errors="replace").lstrip(chr(0xFEFF))
print("markers_before:", t.count("Ã"), t.count("Æ"), t.count("Ä"))

def reconstruct(s):
    out = bytearray()
    for ch in s:
        o = ord(ch)
        if o <= 0x9F:
            out.append(o)
        else:
            out.extend(ch.encode("cp1252"))
    return bytes(out)

rec = reconstruct(t).decode("utf-8")
print("markers_after:", rec.count("Ã"), rec.count("Æ"), rec.count("Ä"))
print("sample_after:", repr(rec[:200]))
for kw in ["Sơ Đồ", "Mũ Thông Minh", "Powerbank 5V USB-C", "ESP32-S3 N16R8 CAM", "Không kết nối"]:
    print("keyword", kw, rec.count(kw))
p.write_bytes(bytes([0xEF, 0xBB, 0xBF]) + rec.encode("utf-8"))
print("bom_recovered_written")
