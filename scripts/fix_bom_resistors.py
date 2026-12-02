import pathlib

p = pathlib.Path(r"d:\Dowload\KHKT\docs\hardware_schematic_bom.md")
raw = p.read_bytes()
print("bytes:", len(raw))
print("first3:", raw[:3])
t = raw.decode("utf-8", errors="replace")
for marker in ["[100kΩ]", "[100kÎ©]", "[100k"]:
    print(repr(marker), t.count(marker))
for i, line in enumerate(t.splitlines(), 1):
    if "100k" in line:
        print(i, repr(line))
t2 = t.replace("[100kΩ]", "[Khong lap]").replace("[100kÎ©]", "[Khong lap]")
if t2 != t:
    p.write_text(t2, encoding="utf-8")
    print("fixed_written")
else:
    print("no_change")
