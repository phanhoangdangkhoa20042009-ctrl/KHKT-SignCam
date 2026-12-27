"""
Scrub all metadata from poster-dien-tu-4-trang.pdf (Info dict + any XMP Metadata)
and poster_dien_tu.pptx (docProps/core.xml + app.xml), rebuilding classic PDF xref cleanly.
Then run automated checks for page count, size, anonymity, numbers, and font embedding.
"""
import os
import re
import sys
import zlib
import zipfile
import xml.etree.ElementTree as ET

BASE = os.path.dirname(os.path.abspath(__file__))
PDF_PATH = os.path.abspath(os.path.join(BASE, '..', 'pdf', 'poster-dien-tu-4-trang.pdf'))
PPTX_PATH = os.path.join(BASE, 'poster_dien_tu.pptx')


def scrub_pptx_metadata(pptx_path: str):
    tmp_path = pptx_path + '.tmp'
    with zipfile.ZipFile(pptx_path, 'r') as zin, zipfile.ZipFile(tmp_path, 'w', zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename == 'docProps/core.xml':
                clean_core = (
                    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
                    'xmlns:dc="http://purl.org/dc/elements/1.1/">'
                    '<dc:title></dc:title><dc:creator></dc:creator><cp:lastModifiedBy></cp:lastModifiedBy>'
                    '</cp:coreProperties>'
                ).encode('utf-8')
                zout.writestr(item, clean_core)
            elif item.filename == 'docProps/app.xml':
                clean_app = (
                    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                    '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">'
                    '<Application></Application><Company></Company></Properties>'
                ).encode('utf-8')
                zout.writestr(item, clean_app)
            else:
                zout.writestr(item, data)
    os.replace(tmp_path, pptx_path)


def scrub_pdf_metadata(pdf_path: str):
    raw = open(pdf_path, 'rb').read()

    # Locate classic xref section
    xref_pos = raw.rfind(b'\nxref\n')
    if xref_pos == -1:
        xref_pos = raw.rfind(b'\rxref\r')
    if xref_pos == -1:
        xref_pos = raw.rfind(b'xref')
    body = raw[:xref_pos]
    tail = raw[xref_pos:]

    # Extract trailer dictionary
    tm = re.search(rb'trailer\s*<<(.*?)>>\s*startxref', tail, re.S)
    if not tm:
        raise RuntimeError('Could not parse classic PDF trailer')
    trailer_dict = tm.group(1)

    # Find /Info object number
    info_m = re.search(rb'/Info\s+(\d+)\s+0\s+R', trailer_dict)
    info_obj_num = int(info_m.group(1)) if info_m else None

    # Remove /Info from trailer
    new_trailer = re.sub(rb'/Info\s+\d+\s+0\s+R', b'', trailer_dict).strip()

    # Scrub Info object and any /Metadata XMP object in body
    def replace_obj(m):
        obj_num = int(m.group(1))
        obj_body = m.group(2)
        if info_obj_num is not None and obj_num == info_obj_num:
            return f'{obj_num} 0 obj\n<<>>\nendobj'.encode('latin1')
        if b'/Type /Metadata' in obj_body or b'/Subtype /XML' in obj_body:
            return f'{obj_num} 0 obj\n<<>>\nendobj'.encode('latin1')
        # Also remove /Metadata N 0 R reference inside Catalog
        if b'/Metadata ' in obj_body:
            obj_body = re.sub(rb'/Metadata\s+\d+\s+0\s+R', b'', obj_body)
        return f'{obj_num} 0 obj'.encode('latin1') + obj_body + b'endobj'

    new_body = re.sub(rb'(\d+)\s+0\s+obj(.*?)endobj', replace_obj, body, flags=re.S)

    # Rebuild classic xref table accurately
    offsets = {}
    for m in re.finditer(rb'(?:^|[\r\n])(\d+)\s+0\s+obj\b', new_body):
        obj_num = int(m.group(1))
        # Exact start offset of the object number
        start = m.start()
        if new_body[start:start + 1] in (b'\r', b'\n'):
            start += 1
        offsets[obj_num] = start

    max_obj = max(offsets.keys())
    if not new_body.endswith(b'\n'):
        new_body += b'\n'
    new_xref_offset = len(new_body)

    xref_lines = [f'xref\n0 {max_obj + 1}\n0000000000 65535 f \n'.encode('latin1')]
    for i in range(1, max_obj + 1):
        if i in offsets:
            xref_lines.append(f'{offsets[i]:010d} 00000 n \n'.encode('latin1'))
        else:
            xref_lines.append(b'0000000000 65535 f \n')

    # Ensure /Size matches max_obj + 1
    new_trailer = re.sub(rb'/Size\s+\d+', f'/Size {max_obj + 1}'.encode('latin1'), new_trailer)

    out = (
        new_body
        + b''.join(xref_lines)
        + b'trailer\n<<' + new_trailer + b'>>\nstartxref\n'
        + f'{new_xref_offset}\n%%EOF\n'.encode('latin1')
    )
    open(pdf_path, 'wb').write(out)


def extract_pptx_text(pptx_path: str) -> str:
    texts = []
    with zipfile.ZipFile(pptx_path, 'r') as z:
        for name in sorted(z.namelist()):
            if name.startswith('ppt/slides/slide') and name.endswith('.xml'):
                root = ET.fromstring(z.read(name))
                slide_txt = ''.join(root.itertext())
                texts.append(f'=== {name} ===\n{slide_txt}')
    return '\n'.join(texts)


def extract_pdf_unicode_text(pdf_bytes: bytes) -> str:
    """Decode actual Unicode text from PDF content streams using embedded ToUnicode CMaps."""
    # Parse ToUnicode CMap streams (CID -> Unicode)
    cmap = {}
    for m in re.finditer(rb'stream\r?\n(.*?)\r?\nendstream', pdf_bytes, re.S):
        try:
            dec = zlib.decompress(m.group(1))
        except Exception:
            continue
        if b'begincmap' in dec:
            txt = dec.decode('latin1', errors='ignore')
            for bm in re.finditer(r'<([0-9A-Fa-f]{4})>\s*<([0-9A-Fa-f]+)>', txt):
                cid = int(bm.group(1), 16)
                uhex = bm.group(2)
                try:
                    ch = bytes.fromhex(uhex).decode('utf-16-be')
                    cmap[cid] = ch
                except Exception:
                    pass
            for rm in re.finditer(r'<([0-9A-Fa-f]{4})>\s*<([0-9A-Fa-f]{4})>\s*<([0-9A-Fa-f]{4})>', txt):
                s_cid, e_cid, start_u = int(rm.group(1), 16), int(rm.group(2), 16), int(rm.group(3), 16)
                for offset in range(e_cid - s_cid + 1):
                    cmap[s_cid + offset] = chr(start_u + offset)

    # Extract hex text strings from page content streams
    pages_txt = []
    for m in re.finditer(rb'stream\r?\n(.*?)\r?\nendstream', pdf_bytes, re.S):
        try:
            dec = zlib.decompress(m.group(1))
        except Exception:
            continue
        if b'BT' in dec and b'ET' in dec and b'begincmap' not in dec:
            s = dec.decode('latin1', errors='ignore')
            out_chars = []
            for hm in re.finditer(r'<([0-9A-Fa-f]{4,})>', s):
                h = hm.group(1)
                if len(h) % 4 == 0:
                    for i in range(0, len(h), 4):
                        cid = int(h[i:i+4], 16)
                        if cid in cmap:
                            out_chars.append(cmap[cid])
            pages_txt.append(''.join(out_chars))
    return '\n'.join(pages_txt)


def verify():
    scrub_pptx_metadata(PPTX_PATH)
    scrub_pdf_metadata(PDF_PATH)

    pdf_bytes = open(PDF_PATH, 'rb').read()
    size_mb = len(pdf_bytes) / (1024 * 1024)
    mediaboxes = [m.decode('latin1') for m in re.findall(rb'/MediaBox\s*\[[^\]]+\]', pdf_bytes)]
    basefonts = sorted(set(m.decode('latin1') for m in re.findall(rb'/BaseFont\s*/([^\s/<>\[\]()]+)', pdf_bytes)))

    # Check metadata absence in PDF (scan outside binary stream bodies)
    pdf_no_streams = re.sub(rb'stream\r?\n.*?\r?\nendstream', b'stream\nendstream', pdf_bytes, flags=re.S)
    meta_keys = [b'/Author', b'/Creator', b'/Producer', b'/Subject', b'/Keywords', b'/Info', b'/Metadata', b'xmpmeta', b'WPS Presentation', b'Microsoft', b'PowerPoint']
    meta_hits = [k.decode('latin1') for k in meta_keys if k in pdf_no_streams]

    # Collect all searchable text from PPTX slides AND decoded Unicode text from PDF
    pptx_text = extract_pptx_text(PPTX_PATH)
    pdf_unicode_text = extract_pdf_unicode_text(pdf_bytes)

    forbidden_checks = [
        # Anonymity
        'KhoaPhan', 'Khoa Phan', 'suachuadanhda', 'luyentu', 'web.app', 'http://', 'https://',
        'C:\\Users', 'ADMIN', 'WPS Presentation',
        # Forbidden claims & old numbers
        '100% ngoại tuyến', 'Vitest', 'pytest', '1.039', '1,039', '1.154', '94,2%', '94.2%',
        '55–60', '55-60', '14,5 ms', '14.5 ms', '161 lớp', 'khảo sát người dùng',
        # Forbidden internal jargon & dropped items
        'BACKLOG', 'vid33', 'Gate', 'DTW', '162 chiều', 'SLERP', 'GPIO', 'PSRAM', 'BLE', 'SPI', 'I2S',
        # Cost criterion (GIA_LINH_KIEN not provided) & old/dropped concepts
        'Chi phí', 'CẤP QUỐC GIA', 'Split-Wearable', 'tách khối', '35g', 'đeo hông',
        'NÓI THAY', 'NGHE THAY', 'NHÌN THAY', 'bảo vệ riêng tư', 'cam kết riêng tư',
    ]

    hits_pptx = []
    hits_pdf = []
    for kw in forbidden_checks:
        if re.search(re.escape(kw), pptx_text, re.I):
            hits_pptx.append(kw)
        if re.search(re.escape(kw), pdf_unicode_text, re.I):
            hits_pdf.append(kw)

    # Check 56 FPS always paired with headless note
    fps_matches = re.findall(r'.{0,25}56\s*FPS.{0,45}', pptx_text, re.I)

    print('=== PDF & PPTX VERIFICATION REPORT ===')
    print(f'PDF Path          : {PDF_PATH}')
    print(f'PDF Size          : {len(pdf_bytes):,} bytes ({size_mb:.3f} MB) | Limit <= 20 MB -> {"PASS" if size_mb <= 20 else "FAIL"}')
    print(f'Page Count        : {len(mediaboxes)} | MediaBoxes: {mediaboxes}')
    print(f'Embedded Fonts    : {basefonts}')
    only_bvp = all('BeVietnamPro' in f for f in basefonts) and len(basefonts) > 0
    print(f'Only BeVietnamPro : {"PASS" if only_bvp else "FAIL"}')
    print(f'PDF Metadata Hits : {meta_hits} -> {"PASS" if not meta_hits else "FAIL"}')
    print(f'Decoded PDF chars : {len(pdf_unicode_text)} chars extracted via ToUnicode CMap')
    print(f'Forbidden (PPTX)  : {hits_pptx} -> {"PASS" if not hits_pptx else "FAIL"}')
    print(f'Forbidden (PDF)   : {hits_pdf} -> {"PASS" if not hits_pdf else "FAIL"}')
    print(f'56 FPS Contexts   : {fps_matches}')

    all_ok = (len(mediaboxes) == 4 and size_mb <= 20 and only_bvp and not meta_hits and not hits_pptx and not hits_pdf and len(pdf_unicode_text) > 500)
    print(f'OVERALL AUTOMATED CHECK: {"PASS" if all_ok else "FAIL"}')
    sys.exit(0 if all_ok else 1)


if __name__ == '__main__':
    verify()
