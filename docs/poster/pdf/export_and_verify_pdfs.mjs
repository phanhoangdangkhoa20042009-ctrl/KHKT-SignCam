/**
 * M9 Zero-Dependency PDF Exporter, Metadata Scrubber, MediaBox/Font Verifier,
 * and Proportional A3 Preview Generator for SignCam Scientific Poster.
 *
 * Pure Node.js (built-in `zlib`, `fs`, `http`, `path`) + Playwright Chromium.
 * No external PDF libraries (`npm install` / `pip install` forbidden).
 *
 * Usage:
 *   node docs/poster/pdf/export_and_verify_pdfs.mjs --dry-check
 *   node docs/poster/pdf/export_and_verify_pdfs.mjs
 *   node docs/poster/pdf/export_and_verify_pdfs.mjs --panel=canh-trai
 */

import { chromium } from 'playwright';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { buildA3OverviewHtml, buildA3PerPanelHtml, buildFullCombinedHtml } from './a3_previews.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const POSTER_ROOT = path.resolve(__dirname, '..');
const PRINT_DIR = path.join(POSTER_ROOT, 'print');
const PDF_DIR = __dirname;
const FONTS_DIR = path.join(POSTER_ROOT, 'fonts');

const PT_PER_CM = 72 / 2.54; // 28.346456692913385
const TOLERANCE_MM = 1.0;
const TOLERANCE_PT = TOLERANCE_MM * (PT_PER_CM / 10); // 2.83465 pt

const PANEL_SPECS = [
  {
    id: 'canh-trai',
    label: 'Cánh trái',
    htmlFile: path.join(PRINT_DIR, 'canh-trai.html'),
    pdfFile: path.join(PDF_DIR, 'canh-trai.pdf'),
    widthCm: 45,
    heightCm: 150,
    expectedPages: 1
  },
  {
    id: 'tam-giua',
    label: 'Tấm giữa',
    htmlFile: path.join(PRINT_DIR, 'tam-giua.html'),
    pdfFile: path.join(PDF_DIR, 'tam-giua.pdf'),
    widthCm: 100,
    heightCm: 150,
    expectedPages: 1
  },
  {
    id: 'canh-phai',
    label: 'Cánh phải',
    htmlFile: path.join(PRINT_DIR, 'canh-phai.html'),
    pdfFile: path.join(PDF_DIR, 'canh-phai.pdf'),
    widthCm: 45,
    heightCm: 150,
    expectedPages: 1
  }
];

const A3_SPECS = [
  {
    id: 'preview-tong-quan-A3-ngang',
    label: 'Preview tổng quan A3 ngang (edge-to-edge 190:150)',
    pdfFile: path.join(PDF_DIR, 'preview-tong-quan-A3-ngang.pdf'),
    widthCm: 37.62,
    heightCm: 29.7,
    expectedPages: 1
  },
  {
    id: 'preview-tung-tam-A3-doc',
    label: 'Preview từng tấm A3 dọc',
    pdfFile: path.join(PDF_DIR, 'preview-tung-tam-A3-doc.pdf'),
    widthCm: 29.7,
    heightCm: 42.0,
    expectedPages: 3
  },
  {
    id: 'poster-tong-the-190x150',
    label: 'Poster tổng thể 1:1 (190 × 150 cm, edge-to-edge)',
    pdfFile: path.join(PDF_DIR, 'poster-tong-the-190x150.pdf'),
    widthCm: 190.0,
    heightCm: 150.0,
    expectedPages: 1
  }
];

const FORBIDDEN_PATTERNS = [
  { name: 'Chromium', regex: /chromium/i },
  { name: 'Playwright', regex: /playwright/i },
  { name: 'Skia', regex: /skia\/pdf|skia/i },
  { name: 'ADMIN', regex: /\badmin\b|C:\\Users\\ADMIN|C:\/Users\/ADMIN/i },
  { name: 'UsersPath', regex: /C:\\Users\\|C:\/Users\//i },
  { name: 'KhoaPhan', regex: /khoa\s*phan/i },
  { name: 'suachuadanhda', regex: /suachuadanhda/i },
  { name: 'luyentu', regex: /luyentu/i },
  { name: 'web.app', regex: /web\.app/i },
  { name: 'localhost', regex: /localhost|127\.0\.0\.1/i },
  { name: 'KHKT', regex: /\bkhkt\b/i }
];

const FORBIDDEN_FALLBACK_FONTS = [
  'Arial',
  'TimesNewRoman',
  'Times-Roman',
  'DejaVu',
  'Liberation',
  'Helvetica',
  'Courier',
  'SegoeUI',
  'Calibri',
  'Roboto',
  'NotoSans'
];

const METADATA_KEYS_TO_SCRUB = new Set([
  'Author',
  'Creator',
  'Title',
  'Producer',
  'Subject',
  'Keywords',
  'CreationDate',
  'ModDate'
]);

function log(msg) {
  console.log(`[M9-PDF] ${msg}`);
}

function cmToPt(cm) {
  return cm * PT_PER_CM;
}

function ptToCm(pt) {
  return pt / PT_PER_CM;
}

// ============================================================================
// Pure-Node PDF Parser, Object Stream Unpacker, Scrubber & Writer (zlib only)
// ============================================================================

function isPdfWhitespace(ch) {
  return ch === '\x00' || ch === '\t' || ch === '\n' || ch === '\f' || ch === '\r' || ch === ' ';
}

function isPdfDelimiter(ch) {
  return (
    ch === '(' ||
    ch === ')' ||
    ch === '<' ||
    ch === '>' ||
    ch === '[' ||
    ch === ']' ||
    ch === '{' ||
    ch === '}' ||
    ch === '/' ||
    ch === '%'
  );
}

function skipWsAndComments(str, pos) {
  const len = str.length;
  while (pos < len) {
    const ch = str[pos];
    if (isPdfWhitespace(ch)) {
      pos++;
    } else if (ch === '%') {
      while (pos < len && str[pos] !== '\n' && str[pos] !== '\r') pos++;
    } else {
      break;
    }
  }
  return pos;
}

function decodePdfLiteralString(rawBytesStr) {
  const out = [];
  for (let i = 0; i < rawBytesStr.length; i++) {
    const ch = rawBytesStr[i];
    if (ch !== '\\') {
      out.push(ch.charCodeAt(0));
      continue;
    }
    i++;
    if (i >= rawBytesStr.length) break;
    const esc = rawBytesStr[i];
    if (esc === 'n') out.push(0x0a);
    else if (esc === 'r') out.push(0x0d);
    else if (esc === 't') out.push(0x09);
    else if (esc === 'b') out.push(0x08);
    else if (esc === 'f') out.push(0x0c);
    else if (esc === '(' || esc === ')' || esc === '\\') out.push(esc.charCodeAt(0));
    else if (esc === '\r') {
      if (rawBytesStr[i + 1] === '\n') i++;
    } else if (esc === '\n') {
      // line continuation
    } else if (esc >= '0' && esc <= '7') {
      let oct = esc;
      if (i + 1 < rawBytesStr.length && rawBytesStr[i + 1] >= '0' && rawBytesStr[i + 1] <= '7') {
        oct += rawBytesStr[++i];
        if (i + 1 < rawBytesStr.length && rawBytesStr[i + 1] >= '0' && rawBytesStr[i + 1] <= '7') {
          oct += rawBytesStr[++i];
        }
      }
      out.push(parseInt(oct, 8) & 0xff);
    } else {
      out.push(esc.charCodeAt(0));
    }
  }
  return decodePdfBytesToText(Buffer.from(out));
}

function decodePdfHexBytes(hexStr) {
  const clean = hexStr.replace(/\s+/g, '');
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean;
  return Buffer.from(padded, 'hex');
}

function decodePdfBytesToText(buf) {
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    let text = '';
    for (let i = 2; i + 1 < buf.length; i += 2) {
      text += String.fromCharCode((buf[i] << 8) | buf[i + 1]);
    }
    return text;
  }
  return buf.toString('latin1');
}

function parsePdfValue(str, pos) {
  pos = skipWsAndComments(str, pos);
  if (pos >= str.length) return { value: null, nextPos: pos };
  const ch = str[pos];

  if (ch === '<' && str[pos + 1] === '<') {
    pos += 2;
    const map = new Map();
    while (pos < str.length) {
      pos = skipWsAndComments(str, pos);
      if (str[pos] === '>' && str[pos + 1] === '>') {
        pos += 2;
        return { value: { __type: 'dict', map }, nextPos: pos };
      }
      const keyRes = parsePdfValue(str, pos);
      if (!keyRes.value || keyRes.value.__type !== 'name') {
        throw new Error(`Expected PDF dict key name at offset ${pos}`);
      }
      const valRes = parsePdfValue(str, keyRes.nextPos);
      map.set(keyRes.value.name, valRes.value);
      pos = valRes.nextPos;
    }
    throw new Error('Unterminated PDF dictionary');
  }

  if (ch === '<') {
    const end = str.indexOf('>', pos + 1);
    if (end === -1) throw new Error(`Unterminated hex string at ${pos}`);
    const hexRaw = str.slice(pos + 1, end);
    const bytes = decodePdfHexBytes(hexRaw);
    return {
      value: { __type: 'hex', raw: hexRaw, bytes, decoded: decodePdfBytesToText(bytes) },
      nextPos: end + 1
    };
  }

  if (ch === '(') {
    let depth = 1;
    let i = pos + 1;
    while (i < str.length && depth > 0) {
      const c = str[i];
      if (c === '\\') {
        i += 2;
        continue;
      }
      if (c === '(') depth++;
      else if (c === ')') depth--;
      i++;
    }
    if (depth !== 0) throw new Error(`Unterminated literal string at ${pos}`);
    const raw = str.slice(pos + 1, i - 1);
    return {
      value: { __type: 'string', raw, decoded: decodePdfLiteralString(raw) },
      nextPos: i
    };
  }

  if (ch === '[') {
    pos++;
    const items = [];
    while (pos < str.length) {
      pos = skipWsAndComments(str, pos);
      if (str[pos] === ']') {
        return { value: { __type: 'array', items }, nextPos: pos + 1 };
      }
      const itemRes = parsePdfValue(str, pos);
      items.push(itemRes.value);
      pos = itemRes.nextPos;
    }
    throw new Error('Unterminated PDF array');
  }

  if (ch === '/') {
    let i = pos + 1;
    while (i < str.length && !isPdfWhitespace(str[i]) && !isPdfDelimiter(str[i])) i++;
    const rawName = str.slice(pos + 1, i);
    const decodedName = rawName.replace(/#([0-9A-Fa-f]{2})/g, (_, h) =>
      String.fromCharCode(parseInt(h, 16))
    );
    return { value: { __type: 'name', name: decodedName }, nextPos: i };
  }

  // Token (number, indirect ref `N G R`, boolean, null, or keyword)
  let i = pos;
  while (i < str.length && !isPdfWhitespace(str[i]) && !isPdfDelimiter(str[i])) i++;
  const tok = str.slice(pos, i);
  if (tok === 'true') return { value: true, nextPos: i };
  if (tok === 'false') return { value: false, nextPos: i };
  if (tok === 'null') return { value: null, nextPos: i };

  if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(tok)) {
    const num = Number(tok);
    if (Number.isInteger(num) && num >= 0) {
      const savePos = i;
      const p2 = skipWsAndComments(str, i);
      let j = p2;
      while (j < str.length && !isPdfWhitespace(str[j]) && !isPdfDelimiter(str[j])) j++;
      const tok2 = str.slice(p2, j);
      if (/^\d+$/.test(tok2)) {
        const p3 = skipWsAndComments(str, j);
        if (str[p3] === 'R' && (p3 + 1 >= str.length || isPdfWhitespace(str[p3 + 1]) || isPdfDelimiter(str[p3 + 1]))) {
          return { value: { __type: 'ref', id: num, gen: Number(tok2) }, nextPos: p3 + 1 };
        }
      }
      i = savePos;
    }
    return { value: num, nextPos: i };
  }

  return { value: { __type: 'keyword', word: tok }, nextPos: i };
}

function serializePdfValue(val) {
  if (val === null || val === undefined) return 'null';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (typeof val === 'number') return Number.isInteger(val) ? String(val) : String(val);
  if (val.__type === 'ref') return `${val.id} ${val.gen} R`;
  if (val.__type === 'name') {
    const enc = val.name.replace(/[^\x21-\x7e]|[#()<>[\]{}\/%]/g, (c) =>
      `#${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`
    );
    return `/${enc}`;
  }
  if (val.__type === 'string') return `(${val.raw})`;
  if (val.__type === 'hex') return `<${val.raw}>`;
  if (val.__type === 'array') return `[${val.items.map(serializePdfValue).join(' ')}]`;
  if (val.__type === 'dict') {
    const parts = [];
    for (const [k, v] of val.map.entries()) {
      parts.push(`/${k} ${serializePdfValue(v)}`);
    }
    return `<<${parts.join('\n')}>>`;
  }
  if (val.__type === 'keyword') return val.word;
  return String(val);
}

function applyPngPredictor(rawBuf, columns, colors = 1, bpc = 8) {
  const bytesPerPixel = Math.max(1, Math.ceil((colors * bpc) / 8));
  const rowBytes = Math.ceil((columns * colors * bpc) / 8);
  const stride = rowBytes + 1;
  if (rawBuf.length % stride !== 0) {
    throw new Error(`PNG predictor buffer size ${rawBuf.length} not divisible by stride ${stride}`);
  }
  const rows = rawBuf.length / stride;
  const out = Buffer.alloc(rows * rowBytes);

  for (let r = 0; r < rows; r++) {
    const filter = rawBuf[r * stride];
    const srcOff = r * stride + 1;
    const dstOff = r * rowBytes;
    const prevOff = (r - 1) * rowBytes;
    for (let c = 0; c < rowBytes; c++) {
      const x = rawBuf[srcOff + c];
      const a = c >= bytesPerPixel ? out[dstOff + c - bytesPerPixel] : 0;
      const b = r > 0 ? out[prevOff + c] : 0;
      const cc = r > 0 && c >= bytesPerPixel ? out[prevOff + c - bytesPerPixel] : 0;
      let val = x;
      if (filter === 0) val = x;
      else if (filter === 1) val = (x + a) & 0xff;
      else if (filter === 2) val = (x + b) & 0xff;
      else if (filter === 3) val = (x + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - cc;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - cc);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : cc;
        val = (x + pr) & 0xff;
      }
      out[dstOff + c] = val;
    }
  }
  return out;
}

function decodeStreamBytes(dictMap, rawStreamBuf) {
  const filterVal = dictMap.get('Filter');
  const filters = [];
  if (filterVal?.__type === 'name') filters.push(filterVal.name);
  else if (filterVal?.__type === 'array') {
    for (const item of filterVal.items) {
      if (item?.__type === 'name') filters.push(item.name);
    }
  }
  let data = rawStreamBuf;
  for (const f of filters) {
    if (f === 'FlateDecode' || f === 'Fl') {
      data = zlib.inflateSync(data);
      const parms = dictMap.get('DecodeParms');
      if (parms?.__type === 'dict') {
        const predictor = parms.map.get('Predictor') ?? 1;
        if (predictor >= 10) {
          const cols = parms.map.get('Columns') ?? 1;
          const colors = parms.map.get('Colors') ?? 1;
          const bpc = parms.map.get('BitsPerComponent') ?? 8;
          data = applyPngPredictor(data, cols, colors, bpc);
        }
      }
    }
  }
  return data;
}

function parseIndirectObjectAt(buf, src, offset) {
  let pos = skipWsAndComments(src, offset);
  const hdrMatch = /^(\d+)\s+(\d+)\s+obj\b/.exec(src.slice(pos, pos + 40));
  if (!hdrMatch) {
    throw new Error(`Invalid object header at offset ${offset}: ${JSON.stringify(src.slice(pos, pos + 32))}`);
  }
  const id = Number(hdrMatch[1]);
  const gen = Number(hdrMatch[2]);
  const bodyStart = skipWsAndComments(src, pos + hdrMatch[0].length);

  const valRes = parsePdfValue(src, bodyStart);
  let afterVal = skipWsAndComments(src, valRes.nextPos);

  let isStream = false;
  let streamBuf = null;
  let endobjPos = -1;

  if (src.startsWith('stream', afterVal)) {
    isStream = true;
    let streamDataStart = afterVal + 6;
    if (src[streamDataStart] === '\r' && src[streamDataStart + 1] === '\n') streamDataStart += 2;
    else if (src[streamDataStart] === '\n' || src[streamDataStart] === '\r') streamDataStart += 1;

    let streamLen = null;
    if (valRes.value?.__type === 'dict') {
      const lenEntry = valRes.value.map.get('Length');
      if (typeof lenEntry === 'number') streamLen = lenEntry;
    }

    let streamEnd;
    if (streamLen !== null && streamDataStart + streamLen <= buf.length) {
      streamEnd = streamDataStart + streamLen;
      streamBuf = buf.subarray(streamDataStart, streamEnd);
      const tailSearch = src.indexOf('endobj', streamEnd);
      if (tailSearch === -1) throw new Error(`Missing endobj after stream for ${id} ${gen} obj`);
      endobjPos = tailSearch;
    } else {
      // Fallback: find endstream followed by endobj
      const m = /\r?\n?endstream\s+endobj/.exec(src.slice(streamDataStart));
      if (!m) throw new Error(`Missing endstream/endobj for ${id} ${gen} obj`);
      streamEnd = streamDataStart + m.index;
      streamBuf = buf.subarray(streamDataStart, streamEnd);
      endobjPos = streamDataStart + m.index + m[0].length - 6;
    }
  } else {
    const m = /\bendobj\b/.exec(src.slice(afterVal));
    if (!m) throw new Error(`Missing endobj for ${id} ${gen} obj`);
    endobjPos = afterVal + m.index;
  }

  const rawBodyBuf = buf.subarray(bodyStart, endobjPos);
  return {
    id,
    gen,
    value: valRes.value,
    isStream,
    streamBuf,
    rawBodyBuf,
    offset
  };
}

function readUIntBE(buf, offset, len) {
  let v = 0;
  for (let i = 0; i < len; i++) {
    v = v * 256 + buf[offset + i];
  }
  return v;
}

export function parsePdfBuffer(buf) {
  const src = buf.toString('latin1');
  if (!src.startsWith('%PDF-')) {
    throw new Error('Not a valid PDF file (missing %PDF- header)');
  }

  // Locate last startxref
  const tailSliceStart = Math.max(0, src.length - 4096);
  const tail = src.slice(tailSliceStart);
  const sxMatches = [...tail.matchAll(/startxref\s+(\d+)\s+%%EOF/g)];
  if (sxMatches.length === 0) {
    throw new Error('Missing startxref / %%EOF');
  }
  let nextXrefOffset = Number(sxMatches[sxMatches.length - 1][1]);

  const xrefEntries = new Map(); // id -> { type, field2, field3 }
  let primaryTrailer = null;
  const visitedOffsets = new Set();

  while (nextXrefOffset !== null && nextXrefOffset !== undefined) {
    if (visitedOffsets.has(nextXrefOffset)) {
      throw new Error(`Circular /Prev xref offset ${nextXrefOffset}`);
    }
    visitedOffsets.add(nextXrefOffset);

    let pos = skipWsAndComments(src, nextXrefOffset);
    if (src.startsWith('xref', pos)) {
      pos += 4;
      pos = skipWsAndComments(src, pos);
      while (pos < src.length && !src.startsWith('trailer', pos)) {
        const lineEnd = src.indexOf('\n', pos);
        const line = src.slice(pos, lineEnd === -1 ? src.length : lineEnd).trim();
        pos = lineEnd === -1 ? src.length : lineEnd + 1;
        if (!line) continue;
        const parts = line.split(/\s+/);
        if (parts.length !== 2) throw new Error(`Invalid xref subsection header: ${line}`);
        const startId = Number(parts[0]);
        const count = Number(parts[1]);
        for (let k = 0; k < count; k++) {
          // Each xref entry is 20 bytes (may have spaces/CRLF variations)
          const rowMatch = /^\s*(\d{10})\s+(\d{5})\s+([nf])\s*/.exec(src.slice(pos, pos + 25));
          if (!rowMatch) {
            throw new Error(`Malformed xref entry at offset ${pos}: ${JSON.stringify(src.slice(pos, pos + 22))}`);
          }
          const objId = startId + k;
          if (!xrefEntries.has(objId)) {
            xrefEntries.set(objId, {
              type: rowMatch[3] === 'n' ? 1 : 0,
              field2: Number(rowMatch[1]),
              field3: Number(rowMatch[2])
            });
          }
          pos += rowMatch[0].length;
        }
        pos = skipWsAndComments(src, pos);
      }
      if (!src.startsWith('trailer', pos)) {
        throw new Error(`Missing trailer after xref at ${pos}`);
      }
      const trRes = parsePdfValue(src, pos + 7);
      if (trRes.value?.__type !== 'dict') {
        throw new Error('Malformed trailer dictionary');
      }
      if (!primaryTrailer) primaryTrailer = trRes.value.map;
      const prev = trRes.value.map.get('Prev');
      nextXrefOffset = typeof prev === 'number' ? prev : null;
    } else {
      // Cross-reference stream (/Type /XRef)
      const xrefObj = parseIndirectObjectAt(buf, src, pos);
      if (xrefObj.value?.__type !== 'dict' || xrefObj.value.map.get('Type')?.name !== 'XRef') {
        throw new Error(`Expected xref table or /Type /XRef stream at offset ${nextXrefOffset}`);
      }
      const map = xrefObj.value.map;
      if (!primaryTrailer) primaryTrailer = map;
      const wArr = map.get('W')?.items || [];
      if (wArr.length !== 3) throw new Error('Invalid /W in XRef stream');
      const [w1, w2, w3] = wArr;
      const size = map.get('Size');
      const indexItems = map.get('Index')?.items || [0, size];
      const decoded = decodeStreamBytes(map, xrefObj.streamBuf);
      const entryLen = w1 + w2 + w3;
      let cursor = 0;
      for (let idx = 0; idx < indexItems.length; idx += 2) {
        const startId = indexItems[idx];
        const count = indexItems[idx + 1];
        for (let k = 0; k < count; k++) {
          const objId = startId + k;
          const type = w1 === 0 ? 1 : readUIntBE(decoded, cursor, w1);
          const f2 = w2 === 0 ? 0 : readUIntBE(decoded, cursor + w1, w2);
          const f3 = w3 === 0 ? 0 : readUIntBE(decoded, cursor + w1 + w2, w3);
          cursor += entryLen;
          if (!xrefEntries.has(objId)) {
            xrefEntries.set(objId, { type, field2: f2, field3: f3 });
          }
        }
      }
      const prev = map.get('Prev');
      nextXrefOffset = typeof prev === 'number' ? prev : null;
    }
  }

  const objects = new Map();
  // First pass: direct objects (type === 1)
  for (const [id, entry] of xrefEntries.entries()) {
    if (entry.type === 1 && entry.field2 > 0) {
      const obj = parseIndirectObjectAt(buf, src, entry.field2);
      objects.set(id, obj);
    }
  }

  // Second pass: unpack /Type /ObjStm (type === 2)
  const objStmIds = new Set();
  for (const [id, entry] of xrefEntries.entries()) {
    if (entry.type === 2) {
      const stmId = entry.field2;
      objStmIds.add(stmId);
      const stmObj = objects.get(stmId);
      if (!stmObj || !stmObj.isStream || stmObj.value?.map?.get('Type')?.name !== 'ObjStm') {
        throw new Error(`Missing ObjStm ${stmId} for object ${id}`);
      }
      if (!stmObj._unpacked) {
        const stmData = decodeStreamBytes(stmObj.value.map, stmObj.streamBuf).toString('latin1');
        const n = stmObj.value.map.get('N');
        const first = stmObj.value.map.get('First');
        const headerTokens = stmData.slice(0, first).trim().split(/\s+/).map(Number);
        const bodySlice = stmData.slice(first);
        stmObj._unpacked = new Map();
        for (let i = 0; i < n; i++) {
          const oId = headerTokens[i * 2];
          const oRel = headerTokens[i * 2 + 1];
          const nextRel = i + 1 < n ? headerTokens[(i + 1) * 2 + 1] : bodySlice.length;
          const chunk = bodySlice.slice(oRel, nextRel).trim();
          const parsed = parsePdfValue(chunk, 0);
          stmObj._unpacked.set(oId, {
            id: oId,
            gen: 0,
            value: parsed.value,
            isStream: false,
            streamBuf: null,
            rawBodyBuf: Buffer.from(chunk, 'latin1'),
            offset: -1
          });
        }
      }
      const extracted = stmObj._unpacked.get(id);
      if (extracted) objects.set(id, extracted);
    }
  }

  // Remove XRef stream objects & unpacked ObjStm containers if normalizing
  const xrefObjIds = new Set();
  for (const [id, obj] of objects.entries()) {
    if (obj.value?.__type === 'dict' && obj.value.map.get('Type')?.name === 'XRef') {
      xrefObjIds.add(id);
    }
  }

  return {
    buf,
    src,
    trailer: primaryTrailer,
    xrefEntries,
    objects,
    objStmIds,
    xrefObjIds
  };
}

/**
 * Scrubs metadata (/Info, /Metadata XMP, /PieceInfo) and writes a clean PDF
 * with standard 20-byte xref table and accurate byte offsets.
 */
export function scrubPdfBuffer(inputBuf) {
  const parsed = parsePdfBuffer(inputBuf);
  const rootRef = parsed.trailer.get('Root');
  if (!rootRef || rootRef.__type !== 'ref') {
    throw new Error('PDF trailer missing /Root reference');
  }

  const idsToDelete = new Set([...parsed.objStmIds, ...parsed.xrefObjIds]);

  const infoRef = parsed.trailer.get('Info');
  if (infoRef?.__type === 'ref') {
    idsToDelete.add(infoRef.id);
  }

  // Clean /Catalog (/Root): drop /Metadata and /PieceInfo if present
  const rootObj = parsed.objects.get(rootRef.id);
  if (!rootObj || rootObj.value?.__type !== 'dict') {
    throw new Error(`Missing Catalog object ${rootRef.id}`);
  }
  const mdRef = rootObj.value.map.get('Metadata');
  if (mdRef?.__type === 'ref') {
    idsToDelete.add(mdRef.id);
  }

  // Drop any orphan /Type /Metadata objects or /Info-like objects
  for (const [id, obj] of parsed.objects.entries()) {
    if (obj.value?.__type === 'dict') {
      if (obj.value.map.get('Type')?.name === 'Metadata') {
        idsToDelete.add(id);
      }
      if (obj.value.map.has('Metadata')) {
        const subMd = obj.value.map.get('Metadata');
        if (subMd?.__type === 'ref') idsToDelete.add(subMd.id);
        obj.value.map.delete('Metadata');
        if (!obj.isStream) {
          obj.rawBodyBuf = Buffer.from(serializePdfValue(obj.value), 'latin1');
        }
      }
      if (obj.value.map.has('PieceInfo')) {
        obj.value.map.delete('PieceInfo');
        if (!obj.isStream) {
          obj.rawBodyBuf = Buffer.from(serializePdfValue(obj.value), 'latin1');
        }
      }
      // Also scrub any dict directly carrying Producer/Creator/Author/Title/Subject/Keywords
      let touchedMeta = false;
      for (const k of METADATA_KEYS_TO_SCRUB) {
        if (obj.value.map.has(k)) {
          obj.value.map.delete(k);
          touchedMeta = true;
        }
      }
      if (touchedMeta && !obj.isStream) {
        obj.rawBodyBuf = Buffer.from(serializePdfValue(obj.value), 'latin1');
      }
    }
  }

  const maxId = Math.max(...parsed.objects.keys());
  const chunks = [];
  let cursor = 0;

  const pushChunk = (b) => {
    chunks.push(b);
    cursor += b.length;
  };

  pushChunk(Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1'));

  const newOffsets = new Map();
  for (let id = 1; id <= maxId; id++) {
    if (idsToDelete.has(id)) continue;
    const obj = parsed.objects.get(id);
    if (!obj) continue;
    newOffsets.set(id, cursor);
    pushChunk(Buffer.from(`${id} ${obj.gen} obj\n`, 'latin1'));
    pushChunk(obj.rawBodyBuf);
    pushChunk(Buffer.from('\nendobj\n', 'latin1'));
  }

  const xrefOffset = cursor;
  const xrefLines = [`xref\n0 ${maxId + 1}\n`, '0000000000 65535 f \n'];
  for (let id = 1; id <= maxId; id++) {
    if (newOffsets.has(id)) {
      const off = String(newOffsets.get(id)).padStart(10, '0');
      const gen = String(parsed.objects.get(id).gen).padStart(5, '0');
      xrefLines.push(`${off} ${gen} n \n`);
    } else {
      xrefLines.push('0000000000 65535 f \n');
    }
  }
  pushChunk(Buffer.from(xrefLines.join(''), 'latin1'));

  const trailerDict = new Map();
  trailerDict.set('Size', maxId + 1);
  trailerDict.set('Root', rootRef);
  const trailerStr = `trailer\n${serializePdfValue({ __type: 'dict', map: trailerDict })}\nstartxref\n${xrefOffset}\n%%EOF\n`;
  pushChunk(Buffer.from(trailerStr, 'latin1'));

  return Buffer.concat(chunks);
}

// ============================================================================
// ToUnicode CMap & Content Stream Text Extractor + Deep PDF Verifier
// ============================================================================

function parseToUnicodeCMap(cmapText) {
  const map = new Map();

  for (const m of cmapText.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    const pairs = [...m[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)];
    for (const p of pairs) {
      const srcCode = parseInt(p[1], 16);
      const dstBuf = Buffer.from(p[2], 'hex');
      let str = '';
      for (let i = 0; i + 1 < dstBuf.length; i += 2) {
        str += String.fromCharCode((dstBuf[i] << 8) | dstBuf[i + 1]);
      }
      if (!str && dstBuf.length === 1) str = String.fromCharCode(dstBuf[0]);
      map.set(srcCode, str);
    }
  }

  for (const m of cmapText.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    const lines = m[1].split(/\r?\n/);
    for (const line of lines) {
      const rangeArr = /^\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[([^\]]+)\]/.exec(line);
      if (rangeArr) {
        const start = parseInt(rangeArr[1], 16);
        const end = parseInt(rangeArr[2], 16);
        const dests = [...rangeArr[3].matchAll(/<([0-9A-Fa-f]+)>/g)];
        for (let c = start; c <= end && c - start < dests.length; c++) {
          const dstBuf = Buffer.from(dests[c - start][1], 'hex');
          let str = '';
          for (let i = 0; i + 1 < dstBuf.length; i += 2) {
            str += String.fromCharCode((dstBuf[i] << 8) | dstBuf[i + 1]);
          }
          map.set(c, str);
        }
        continue;
      }
      const rangeSingle = /^\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/.exec(line);
      if (rangeSingle) {
        const start = parseInt(rangeSingle[1], 16);
        const end = parseInt(rangeSingle[2], 16);
        let dst = parseInt(rangeSingle[3], 16);
        for (let c = start; c <= end; c++) {
          map.set(c, String.fromCodePoint(dst++));
        }
      }
    }
  }

  return map;
}

function collectFontResourceMaps(parsed, resourcesDict, fontMapsOut, visited = new Set()) {
  if (!resourcesDict || resourcesDict.__type !== 'dict') return;

  const fontDictRef = resourcesDict.map.get('Font');
  const fontDict =
    fontDictRef?.__type === 'ref' ? parsed.objects.get(fontDictRef.id)?.value : fontDictRef;

  if (fontDict?.__type === 'dict') {
    for (const [alias, fVal] of fontDict.map.entries()) {
      const fObj = fVal?.__type === 'ref' ? parsed.objects.get(fVal.id) : null;
      if (!fObj || fObj.value?.__type !== 'dict') continue;
      const tuRef = fObj.value.map.get('ToUnicode');
      if (tuRef?.__type === 'ref') {
        const tuObj = parsed.objects.get(tuRef.id);
        if (tuObj?.isStream) {
          try {
            const cmapText = decodeStreamBytes(tuObj.value.map, tuObj.streamBuf).toString('latin1');
            fontMapsOut.set(alias, parseToUnicodeCMap(cmapText));
          } catch {
            // ignore malformed CMap
          }
        }
      }
    }
  }

  const xobjRef = resourcesDict.map.get('XObject');
  const xobjDict =
    xobjRef?.__type === 'ref' ? parsed.objects.get(xobjRef.id)?.value : xobjRef;
  if (xobjDict?.__type === 'dict') {
    for (const xVal of xobjDict.map.values()) {
      if (xVal?.__type !== 'ref' || visited.has(xVal.id)) continue;
      visited.add(xVal.id);
      const xObj = parsed.objects.get(xVal.id);
      if (xObj?.value?.__type === 'dict' && xObj.value.map.get('Subtype')?.name === 'Form') {
        const subRes = xObj.value.map.get('Resources');
        const resolved = subRes?.__type === 'ref' ? parsed.objects.get(subRes.id)?.value : subRes;
        collectFontResourceMaps(parsed, resolved, fontMapsOut, visited);
      }
    }
  }
}

function extractTextFromContentStream(streamText, fontMaps) {
  let out = '';
  let currentFont = null;
  const tokens = streamText.matchAll(
    /\/([A-Za-z0-9_+#.-]+)\s+[0-9.]+\s+Tf|<([0-9A-Fa-f]+)>\s*Tj|\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj|\[([^\]]+)\]\s*TJ/g
  );
  for (const m of tokens) {
    if (m[1]) {
      currentFont = fontMaps.get(m[1]) || null;
    } else if (m[2]) {
      out += decodeGlyphHex(m[2], currentFont);
    } else if (m[3]) {
      out += decodePdfLiteralString(m[3]);
    } else if (m[4]) {
      for (const part of m[4].matchAll(/<([0-9A-Fa-f]+)>|\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)) {
        if (part[1]) out += decodeGlyphHex(part[1], currentFont);
        else if (part[2]) out += decodePdfLiteralString(part[2]);
      }
      out += ' ';
    }
  }
  return out;
}

function decodeGlyphHex(hex, cmap) {
  if (!cmap || cmap.size === 0) {
    return decodePdfBytesToText(decodePdfHexBytes(hex));
  }
  let res = '';
  for (let i = 0; i + 3 < hex.length; i += 4) {
    const code = parseInt(hex.slice(i, i + 4), 16);
    if (cmap.has(code)) res += cmap.get(code);
  }
  return res;
}

function collectPages(parsed, nodeRef, inheritedMediaBox = null, pagesOut = []) {
  const node = parsed.objects.get(nodeRef.id);
  if (!node || node.value?.__type !== 'dict') {
    throw new Error(`Invalid /Pages node ${nodeRef.id}`);
  }
  const map = node.value.map;
  const typeName = map.get('Type')?.name;
  const mediaBox = map.get('MediaBox') || inheritedMediaBox;

  if (typeName === 'Pages') {
    const kids = map.get('Kids')?.items || [];
    for (const kid of kids) {
      if (kid?.__type === 'ref') {
        collectPages(parsed, kid, mediaBox, pagesOut);
      }
    }
  } else if (typeName === 'Page') {
    pagesOut.push({
      id: node.id,
      dict: map,
      mediaBox
    });
  }
  return pagesOut;
}

function scanStringValuesInPdfAst(val, outStrings) {
  if (!val || typeof val !== 'object') return;
  if (val.__type === 'string' || val.__type === 'hex') {
    outStrings.push(val.decoded);
  } else if (val.__type === 'array') {
    for (const item of val.items) scanStringValuesInPdfAst(item, outStrings);
  } else if (val.__type === 'dict') {
    for (const [k, v] of val.map.entries()) {
      outStrings.push(k);
      scanStringValuesInPdfAst(v, outStrings);
    }
  }
}

export function verifyPdfFile(pdfPath, spec) {
  const buf = fs.readFileSync(pdfPath);
  const parsed = parsePdfBuffer(buf);

  const errors = [];

  // 1. Metadata scrub verification
  if (parsed.trailer.has('Info')) {
    errors.push('Trailer still contains /Info reference');
  }
  const rootRef = parsed.trailer.get('Root');
  const catalog = parsed.objects.get(rootRef.id);
  if (!catalog || catalog.value?.__type !== 'dict' || catalog.value.map.get('Type')?.name !== 'Catalog') {
    errors.push('Missing or invalid /Catalog object');
  } else {
    if (catalog.value.map.has('Metadata')) {
      errors.push('/Catalog still contains /Metadata XMP reference');
    }
  }

  for (const [id, obj] of parsed.objects.entries()) {
    if (obj.value?.__type === 'dict') {
      if (obj.value.map.get('Type')?.name === 'Metadata') {
        errors.push(`Orphan /Type /Metadata object ${id} still present`);
      }
      for (const k of METADATA_KEYS_TO_SCRUB) {
        if (obj.value.map.has(k)) {
          errors.push(`Object ${id} still contains metadata key /${k}`);
        }
      }
    }
  }

  // 2. /Pages /Count & /MediaBox verification
  const pagesRef = catalog?.value?.map?.get('Pages');
  if (!pagesRef || pagesRef.__type !== 'ref') {
    errors.push('/Catalog missing /Pages reference');
  }
  const pagesRoot = pagesRef ? parsed.objects.get(pagesRef.id) : null;
  const pageCountHeader = pagesRoot?.value?.map?.get('Count');
  if (pageCountHeader !== spec.expectedPages) {
    errors.push(`/Pages /Count is ${pageCountHeader}, expected ${spec.expectedPages}`);
  }

  const pageNodes = pagesRef ? collectPages(parsed, pagesRef) : [];
  if (pageNodes.length !== spec.expectedPages) {
    errors.push(`Resolved page nodes count is ${pageNodes.length}, expected ${spec.expectedPages}`);
  }

  const expectedWidthPt = cmToPt(spec.widthCm);
  const expectedHeightPt = cmToPt(spec.heightCm);
  const pageMetrics = [];

  for (let i = 0; i < pageNodes.length; i++) {
    const p = pageNodes[i];
    const mb = p.mediaBox?.items;
    if (!mb || mb.length !== 4) {
      errors.push(`Page ${i + 1} (obj ${p.id}) missing valid /MediaBox`);
      continue;
    }
    const widthPt = Number(mb[2]) - Number(mb[0]);
    const heightPt = Number(mb[3]) - Number(mb[1]);
    const widthCm = ptToCm(widthPt);
    const heightCm = ptToCm(heightPt);
    const dw = Math.abs(widthPt - expectedWidthPt);
    const dh = Math.abs(heightPt - expectedHeightPt);
    if (dw > TOLERANCE_PT || dh > TOLERANCE_PT) {
      errors.push(
        `Page ${i + 1} MediaBox ${widthPt.toFixed(2)}x${heightPt.toFixed(2)} pt (${widthCm.toFixed(2)}x${heightCm.toFixed(2)} cm) exceeds ±${TOLERANCE_PT.toFixed(3)} pt (±1 mm) of target ${expectedWidthPt.toFixed(2)}x${expectedHeightPt.toFixed(2)} pt (${spec.widthCm}x${spec.heightCm} cm)`
      );
    }
    pageMetrics.push({
      page: i + 1,
      widthPt: Number(widthPt.toFixed(2)),
      heightPt: Number(heightPt.toFixed(2)),
      widthCm: Number(widthCm.toFixed(2)),
      heightCm: Number(heightCm.toFixed(2)),
      deltaPt: [Number(dw.toFixed(3)), Number(dh.toFixed(3))],
      deltaMm: [
        Number((dw / (PT_PER_CM / 10)).toFixed(3)),
        Number((dh / (PT_PER_CM / 10)).toFixed(3))
      ]
    });
  }

  // 3. Embedded Font verification
  const fontNames = new Set();
  const descriptorFonts = new Set();
  const fallbackFontGlyphs = {};
  for (const obj of parsed.objects.values()) {
    if (obj.value?.__type !== 'dict') continue;
    const type = obj.value.map.get('Type')?.name;
    if (type === 'Font') {
      const bf = obj.value.map.get('BaseFont')?.name;
      if (bf) {
        fontNames.add(bf);
        const isFb = FORBIDDEN_FALLBACK_FONTS.some((fb) => new RegExp(fb, 'i').test(bf));
        if (isFb) {
          const tuRef = obj.value.map.get('ToUnicode');
          if (tuRef?.__type === 'ref') {
            const tuObj = parsed.objects.get(tuRef.id);
            if (tuObj?.isStream) {
              try {
                const cmapText = decodeStreamBytes(tuObj.value.map, tuObj.streamBuf).toString('latin1');
                const cmap = parseToUnicodeCMap(cmapText);
                fallbackFontGlyphs[bf] = [...cmap.values()].map((ch) => ({
                  char: ch,
                  codePoints: [...ch].map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`)
                }));
              } catch {
                // ignore
              }
            }
          }
        }
      }
    } else if (type === 'FontDescriptor') {
      const fn = obj.value.map.get('FontName')?.name;
      if (fn) descriptorFonts.add(fn);
      const hasEmbeddedStream =
        obj.value.map.has('FontFile') ||
        obj.value.map.has('FontFile2') ||
        obj.value.map.has('FontFile3');
      if (!hasEmbeddedStream) {
        errors.push(`FontDescriptor ${fn || '(unknown)'} has no embedded FontFile stream`);
      }
    }
  }

  const allFonts = [...new Set([...fontNames, ...descriptorFonts])];
  const hasBeVietnamPro = allFonts.some((f) => /BeVietnamPro/i.test(f));
  if (!hasBeVietnamPro) {
    errors.push(`No embedded BeVietnamPro font found (found: ${allFonts.join(', ') || 'none'})`);
  }
  for (const f of allFonts) {
    for (const fb of FORBIDDEN_FALLBACK_FONTS) {
      if (new RegExp(fb, 'i').test(f)) {
        errors.push(`Fallback font detected in PDF: ${f}`);
      }
    }
  }

  // 4. Decompress all non-binary-font/image FlateDecode streams + reconstruct ToUnicode text + scan for leaks
  const scanChunks = [];
  for (const obj of parsed.objects.values()) {
    const astStrings = [];
    scanStringValuesInPdfAst(obj.value, astStrings);
    if (astStrings.length > 0) scanChunks.push(astStrings.join(' '));

    if (obj.isStream && obj.value?.__type === 'dict') {
      const isFontBinary = obj.value.map.has('Length1');
      const isImage = obj.value.map.get('Subtype')?.name === 'Image';
      if (!isFontBinary && !isImage) {
        try {
          const decodedBuf = decodeStreamBytes(obj.value.map, obj.streamBuf);
          scanChunks.push(decodedBuf.toString('latin1'));
          scanChunks.push(decodedBuf.toString('utf8'));
        } catch (err) {
          errors.push(`Failed to inflate stream in obj ${obj.id}: ${err.message}`);
        }
      }
    }
  }

  const fontResourceMaps = new Map();
  for (const p of pageNodes) {
    const resRef = p.dict.get('Resources');
    const resDict = resRef?.__type === 'ref' ? parsed.objects.get(resRef.id)?.value : resRef;
    collectFontResourceMaps(parsed, resDict, fontResourceMaps);
  }

  let reconstructedText = '';
  for (const p of pageNodes) {
    const contentsVal = p.dict.get('Contents');
    const contentRefs =
      contentsVal?.__type === 'ref'
        ? [contentsVal]
        : contentsVal?.__type === 'array'
          ? contentsVal.items
          : [];
    for (const ref of contentRefs) {
      if (ref?.__type !== 'ref') continue;
      const cObj = parsed.objects.get(ref.id);
      if (cObj?.isStream) {
        const textStream = decodeStreamBytes(cObj.value.map, cObj.streamBuf).toString('latin1');
        reconstructedText += extractTextFromContentStream(textStream, fontResourceMaps) + '\n';
      }
    }
  }
  scanChunks.push(reconstructedText);

  const combinedScanText = scanChunks.join('\n');
  const leaks = [];
  for (const pat of FORBIDDEN_PATTERNS) {
    const m = combinedScanText.match(pat.regex);
    if (m) {
      leaks.push({ pattern: pat.name, match: m[0] });
    }
  }
  if (leaks.length > 0) {
    errors.push(`Forbidden strings detected in PDF streams/metadata: ${JSON.stringify(leaks)}`);
  }

  return {
    ok: errors.length === 0,
    file: path.relative(POSTER_ROOT, pdfPath),
    bytes: buf.length,
    pages: pageMetrics,
    embeddedFonts: allFonts,
    fallbackFontGlyphs,
    reconstructedTextChars: reconstructedText.trim().length,
    leaks,
    errors
  };
}

// ============================================================================
// DOM Layout, Font, Overlap & Image DPI Audit (inside Playwright)
// ============================================================================

async function auditPanelDom(page, spec) {
  const vpWidth = Math.ceil((spec.widthCm * 96) / 2.54);
  const vpHeight = Math.ceil((spec.heightCm * 96) / 2.54);
  await page.setViewportSize({ width: vpWidth, height: vpHeight });
  await page.evaluate(async () => {
    await Promise.all([400, 500, 700, 800].map((w) => document.fonts.load(`${w} 24px "Be Vietnam Pro"`)));
    await document.fonts.ready;
  });

  const weights = [400, 500, 700, 800];
  const fontChecks = {};
  for (const w of weights) {
    fontChecks[w] = await page.evaluate(
      (weight) => document.fonts.check(`${weight} 24px "Be Vietnam Pro"`),
      w
    );
  }

  const audit = await page.evaluate(
    ({ expectedWidthCm, expectedHeightCm }) => {
      const PX_PER_CM = 96 / 2.54;
      const PX_TO_PT = 0.75;

      const rootEl = document.querySelector('.poster-panel, main, body') || document.documentElement;
      const docOverflow = {
        docScrollW: document.documentElement.scrollWidth,
        docClientW: document.documentElement.clientWidth,
        docScrollH: document.documentElement.scrollHeight,
        docClientH: document.documentElement.clientHeight,
        rootScrollW: rootEl.scrollWidth,
        rootClientW: rootEl.clientWidth,
        rootScrollH: rootEl.scrollHeight,
        rootClientH: rootEl.clientHeight,
        expectedPxW: Number((expectedWidthCm * PX_PER_CM).toFixed(1)),
        expectedPxH: Number((expectedHeightCm * PX_PER_CM).toFixed(1))
      };

      const overflowOk =
        docOverflow.docScrollH <= docOverflow.docClientH + 2 &&
        docOverflow.docScrollW <= docOverflow.docClientW + 2 &&
        docOverflow.rootScrollH <= docOverflow.rootClientH + 2 &&
        docOverflow.rootScrollW <= docOverflow.rootClientW + 2;

      // HTML text font sizes (exclude SVG internals, measured separately via CTM)
      const htmlFontSizesPt = [];
      const bodyFontSizesPt = [];
      const below14Pt = [];
      const titleEls = [...document.querySelectorAll('.poster-title, h1')];
      const titlePts = titleEls.map((el) => Number((parseFloat(getComputedStyle(el).fontSize) * PX_TO_PT).toFixed(2)));
      const kpiEls = [...document.querySelectorAll('.kpi-value')];
      const kpiPts = kpiEls.map((el) => ({
        text: (el.innerText || '').trim(),
        pt: Number((parseFloat(getComputedStyle(el).fontSize) * PX_TO_PT).toFixed(2))
      }));

      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const seenHtmlEls = new Set();
      let node;
      while ((node = walker.nextNode())) {
        if (!node.nodeValue || !node.nodeValue.trim()) continue;
        const el = node.parentElement;
        if (!el || el.closest('svg') || seenHtmlEls.has(el)) continue;
        seenHtmlEls.add(el);
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const pt = Number((parseFloat(cs.fontSize) * PX_TO_PT).toFixed(2));
        htmlFontSizesPt.push(pt);
        const isCaptionLike = Boolean(
          el.closest('.caption-text, .figure-caption, .kpi-label, .bottom-safe-zone, .safe-note-card, figcaption, small')
        );
        if (!isCaptionLike) {
          bodyFontSizesPt.push(pt);
        }
        if (pt < 14) {
          below14Pt.push({
            tag: el.tagName.toLowerCase(),
            cls: el.className,
            pt,
            sample: node.nodeValue.trim().slice(0, 40)
          });
        }
      }

      // Inlined SVG <text> rendered font sizes using CTM scale
      const svgFontSizesPt = [];
      const svgBelow10Pt = [];
      for (const svgText of document.querySelectorAll('svg text')) {
        const txt = (svgText.textContent || '').trim();
        if (!txt) continue;
        const cs = getComputedStyle(svgText);
        const rawPx = parseFloat(cs.fontSize) || 12;
        const ctm = svgText.getScreenCTM();
        const scale = ctm ? Math.hypot(ctm.a, ctm.b) : 1;
        const renderedPt = Number((rawPx * scale * PX_TO_PT).toFixed(2));
        svgFontSizesPt.push(renderedPt);
        if (renderedPt < 10) {
          svgBelow10Pt.push({ text: txt.slice(0, 30), rawPx, scale: Number(scale.toFixed(2)), renderedPt });
        }
      }

      // Overlap check among visible leaf HTML text blocks (non-ancestor, non-inline-sibling)
      const textBoxes = [];
      for (const el of seenHtmlEls) {
        const r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) continue;
        textBoxes.push({
          el,
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          sample: (el.innerText || '').trim().slice(0, 35)
        });
      }
      const overlaps = [];
      for (let i = 0; i < textBoxes.length; i++) {
        for (let j = i + 1; j < textBoxes.length; j++) {
          const a = textBoxes[i];
          const b = textBoxes[j];
          if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
          const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ix > 3 && iy > 3) {
            overlaps.push({ a: a.sample, b: b.sample, ix: Number(ix.toFixed(1)), iy: Number(iy.toFixed(1)) });
          }
        }
      }

      // Raster <img> DPI check (skip .svg vector images)
      const rasterImages = [];
      const lowDpiImages = [];
      for (const img of document.querySelectorAll('img')) {
        const srcAttr = (img.getAttribute('src') || '').trim();
        if (/\.svg(\?.*)?$/i.test(srcAttr) || srcAttr.startsWith('data:image/svg+xml')) {
          continue;
        }
        const r = img.getBoundingClientRect();
        const widthCm = r.width / PX_PER_CM;
        const heightCm = r.height / PX_PER_CM;
        const dpiX = widthCm > 0 ? img.naturalWidth / (widthCm / 2.54) : 0;
        const dpiY = heightCm > 0 ? img.naturalHeight / (heightCm / 2.54) : 0;
        const effDpi = Number(Math.min(dpiX, dpiY).toFixed(1));
        const info = {
          src: srcAttr,
          natural: `${img.naturalWidth}x${img.naturalHeight}`,
          placedCm: `${widthCm.toFixed(1)}x${heightCm.toFixed(1)}`,
          effDpi
        };
        rasterImages.push(info);
        if (img.naturalWidth === 0 || effDpi < 150) {
          lowDpiImages.push(info);
        }
      }

      // Gate #8 (user full-height balanced layout rule):
      // Footer anchored inside 3 cm bottom safe margin, gap between .main-column bottom
      // and footer top <= 2.5 cm (no dead blank void), max inter-section gap <= 2.5 cm,
      // and 0 clipped containers.
      const clippedContainers = [];
      for (const el of document.querySelectorAll(
        '.main-column, .card, .mode-card, .kpi-card, .sec8-part, .refs-card, .safe-note-card, .bottom-safe-zone, .sheet-wing, .sheet-center'
      )) {
        if (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2) {
          clippedContainers.push({
            cls: el.className,
            scrollH: el.scrollHeight,
            clientH: el.clientHeight,
            scrollW: el.scrollWidth,
            clientW: el.clientWidth
          });
        }
      }

      const mainCol = document.querySelector('.main-column');
      const footerEl = document.querySelector('.bottom-safe-zone');
      let layoutBalance = { checked: false, ok: true, clippedContainers, issues: [] };
      if (mainCol && footerEl) {
        const mcChildren = [...mainCol.children];
        const bzChildren = [...footerEl.children];
        const lastMainBottomCm = mcChildren.length
          ? Math.max(...mcChildren.map((c) => c.getBoundingClientRect().bottom)) / PX_PER_CM
          : mainCol.getBoundingClientRect().bottom / PX_PER_CM;
        const footerTopCm = bzChildren.length
          ? Math.min(...bzChildren.map((c) => c.getBoundingClientRect().top)) / PX_PER_CM
          : footerEl.getBoundingClientRect().top / PX_PER_CM;
        const footerBottomCm = bzChildren.length
          ? Math.max(...bzChildren.map((c) => c.getBoundingClientRect().bottom)) / PX_PER_CM
          : footerEl.getBoundingClientRect().bottom / PX_PER_CM;
        const mainToFooterGapCm = Number((footerTopCm - lastMainBottomCm).toFixed(2));

        const interSectionGapsCm = [];
        for (let idx = 1; idx < mcChildren.length; idx++) {
          const prevBottom = mcChildren[idx - 1].getBoundingClientRect().bottom / PX_PER_CM;
          const curTop = mcChildren[idx].getBoundingClientRect().top / PX_PER_CM;
          interSectionGapsCm.push(Number((curTop - prevBottom).toFixed(2)));
        }
        const maxInterSectionGapCm = interSectionGapsCm.length ? Math.max(...interSectionGapsCm) : 0;

        const issues = [];
        const maxFooterBottomCm = expectedHeightCm - 3.0 + 0.15;
        const minFooterBottomCm = expectedHeightCm - 3.0 - 0.5;
        if (footerBottomCm > maxFooterBottomCm) {
          issues.push(`Footer bottom ${footerBottomCm.toFixed(2)} cm violates 3 cm bottom safe margin (max ${maxFooterBottomCm.toFixed(2)} cm)`);
        }
        if (footerBottomCm < minFooterBottomCm) {
          issues.push(`Footer bottom ${footerBottomCm.toFixed(2)} cm not anchored at bottom safe margin (~${(expectedHeightCm - 3.0).toFixed(1)} cm)`);
        }
        if (mainToFooterGapCm < 0.5) {
          issues.push(`Main-to-footer gap ${mainToFooterGapCm} cm too tight/overlapping (< 0.5 cm)`);
        }
        if (mainToFooterGapCm > 2.5) {
          issues.push(`Dead blank void detected above footer: gap ${mainToFooterGapCm} cm > 2.5 cm`);
        }
        if (maxInterSectionGapCm > 2.5) {
          issues.push(`Dead blank void detected between sections: max gap ${maxInterSectionGapCm} cm > 2.5 cm`);
        }
        if (clippedContainers.length > 0) {
          issues.push(`${clippedContainers.length} clipped container(s) detected`);
        }

        layoutBalance = {
          checked: true,
          ok: issues.length === 0,
          lastMainBottomCm: Number(lastMainBottomCm.toFixed(2)),
          footerTopCm: Number(footerTopCm.toFixed(2)),
          footerBottomCm: Number(footerBottomCm.toFixed(2)),
          mainToFooterGapCm,
          interSectionGapsCm,
          maxInterSectionGapCm,
          clippedContainers,
          issues
        };
      }

      return {
        overflowOk,
        docOverflow,
        layoutBalance,
        htmlFontStats: {
          count: htmlFontSizesPt.length,
          minAllPt: htmlFontSizesPt.length ? Math.min(...htmlFontSizesPt) : null,
          minBodyPt: bodyFontSizesPt.length ? Math.min(...bodyFontSizesPt) : null,
          maxPt: htmlFontSizesPt.length ? Math.max(...htmlFontSizesPt) : null,
          titlePt: titlePts.length ? Math.max(...titlePts) : null,
          kpiPts,
          below14Pt
        },
        svgFontStats: {
          count: svgFontSizesPt.length,
          minPt: svgFontSizesPt.length ? Math.min(...svgFontSizesPt) : null,
          maxPt: svgFontSizesPt.length ? Math.max(...svgFontSizesPt) : null,
          svgBelow10Pt
        },
        overlapCount: overlaps.length,
        overlaps: overlaps.slice(0, 10),
        rasterImages,
        lowDpiImages,
        innerText: document.body.innerText || ''
      };
    },
    { expectedWidthCm: spec.widthCm, expectedHeightCm: spec.heightCm }
  );

  const domLeaks = [];
  for (const pat of FORBIDDEN_PATTERNS) {
    const m = audit.innerText.match(pat.regex);
    if (m) domLeaks.push({ pattern: pat.name, match: m[0] });
  }

  return {
    panel: spec.id,
    fontChecks,
    allWeightsLoaded: Object.values(fontChecks).every(Boolean),
    overflowOk: audit.overflowOk,
    docOverflow: audit.docOverflow,
    layoutBalance: audit.layoutBalance,
    htmlFontStats: audit.htmlFontStats,
    svgFontStats: audit.svgFontStats,
    overlapCount: audit.overlapCount,
    overlaps: audit.overlaps,
    rasterImages: audit.rasterImages,
    lowDpiImages: audit.lowDpiImages,
    domLeaks
  };
}

// ============================================================================
// Local Ephemeral Static HTTP Server for Offline Asset/Font Serving
// ============================================================================

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.html') return 'text/html; charset=utf-8';
  if (ext === '.css') return 'text/css; charset=utf-8';
  if (ext === '.js' || ext === '.mjs') return 'application/javascript; charset=utf-8';
  if (ext === '.svg') return 'image/svg+xml; charset=utf-8';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.ttf') return 'font/ttf';
  if (ext === '.woff2') return 'font/woff2';
  if (ext === '.json') return 'application/json; charset=utf-8';
  return 'application/octet-stream';
}

async function startPosterServer(virtualRoutes = new Map()) {
  const server = http.createServer((req, res) => {
    const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
    if (virtualRoutes.has(reqPath)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(virtualRoutes.get(reqPath));
      return;
    }
    const safeRel = reqPath.replace(/^\/+/, '');
    const target = path.resolve(POSTER_ROOT, safeRel);
    if (!target.startsWith(POSTER_ROOT) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': getMimeType(target) });
    fs.createReadStream(target).pipe(res);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return { server, baseUrl: `http://127.0.0.1:${port}` };
}

// ============================================================================
// Dry-Check Mode & Main Export Pipeline
// ============================================================================

async function runDryCheck() {
  log('Running --dry-check (environment, fonts, print HTML readiness, and PDF scrubber self-test)...');

  // 1. Check local font files
  const requiredFonts = [
    'fonts.css',
    'BeVietnamPro-Regular.ttf',
    'BeVietnamPro-Medium.ttf',
    'BeVietnamPro-Bold.ttf',
    'BeVietnamPro-ExtraBold.ttf'
  ];
  const missingFonts = requiredFonts.filter((f) => !fs.existsSync(path.join(FONTS_DIR, f)));
  if (missingFonts.length > 0) {
    throw new Error(`Missing local font files in docs/poster/fonts/: ${missingFonts.join(', ')}`);
  }
  log(`Local font pack verified: ${requiredFonts.length}/5 files present.`);

  // 2. Check status of print HTMLs (informational only in --dry-check)
  const panelStatus = PANEL_SPECS.map((s) => ({
    id: s.id,
    exists: fs.existsSync(s.htmlFile),
    path: path.relative(POSTER_ROOT, s.htmlFile)
  }));
  log(`Print HTML status: ${JSON.stringify(panelStatus)}`);

  // 3. End-to-end self-test of Playwright -> PDF Scrubber -> Verifier
  const sampleHtml = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <title>SignCam Hat Dry-Check Sample</title>
  <link rel="stylesheet" href="/fonts/fonts.css">
  <style>
    @page { size: 45cm 150cm; margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      width: 45cm;
      height: 150cm;
      background: #FAF7F0;
      font-family: 'Be Vietnam Pro', sans-serif;
      color: #1F3A5F;
      overflow: hidden;
    }
    .panel {
      width: 45cm;
      height: 150cm;
      padding: 3cm;
      display: flex;
      flex-direction: column;
      gap: 1.5cm;
    }
    h1 { font-size: 48pt; font-weight: 800; margin: 0; color: #0E7490; }
    p { font-size: 26pt; font-weight: 400; margin: 0; }
    .medium { font-weight: 500; }
    .bold { font-weight: 700; }
    svg { width: 30cm; height: auto; }
  </style>
</head>
<body>
  <main class="panel">
    <h1>SignCam Hat — Kiểm Tra Xuất PDF Khổ Thật</h1>
    <p>Văn bản chuẩn độ đậm 400 hiển thị đầy đủ dấu tiếng Việt.</p>
    <p class="medium">Hệ sinh thái trợ lý AI đa giác quan xử lý trực tiếp trên thiết bị.</p>
    <p class="bold">Kiểm định bộ chữ Be Vietnam Pro đủ bốn độ đậm.</p>
    <svg viewBox="0 0 600 120" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="600" height="120" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
      <text x="24" y="72" font-family="Be Vietnam Pro, sans-serif" font-size="18" font-weight="700" fill="#1F3A5F">Sơ đồ kiểm thử vector nội tuyến</text>
    </svg>
  </main>
</body>
</html>`;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'signcam-m9-dry-'));
  const rawPdfPath = path.join(tmpDir, 'dry-raw.pdf');
  const scrubbedPdfPath = path.join(tmpDir, 'dry-scrubbed.pdf');
  const { server, baseUrl } = await startPosterServer(new Map([['/dry-test.html', sampleHtml]]));
  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage();
    await page.goto(`${baseUrl}/dry-test.html`, { waitUntil: 'networkidle' });
    const domAudit = await auditPanelDom(page, PANEL_SPECS[0]);
    if (!domAudit.allWeightsLoaded) {
      throw new Error(`Font check failed in dry-check: ${JSON.stringify(domAudit.fontChecks)}`);
    }
    if (!domAudit.overflowOk) {
      throw new Error(`Overflow check failed in dry-check: ${JSON.stringify(domAudit.docOverflow)}`);
    }

    const rawBuf = await page.pdf({
      scale: 1,
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: false
    });
    fs.writeFileSync(rawPdfPath, rawBuf);
    const scrubbedBuf = scrubPdfBuffer(rawBuf);
    fs.writeFileSync(scrubbedPdfPath, scrubbedBuf);

    const verification = verifyPdfFile(scrubbedPdfPath, PANEL_SPECS[0]);
    if (!verification.ok) {
      throw new Error(`PDF self-test verification failed: ${JSON.stringify(verification.errors)}`);
    }

    log(`Dry-check PASS:`);
    log(`  DOM font checks (400/500/700/800): ${JSON.stringify(domAudit.fontChecks)}`);
    log(`  SVG CTM font min/max pt: ${domAudit.svgFontStats.minPt}..${domAudit.svgFontStats.maxPt} pt`);
    log(`  Raw PDF bytes: ${rawBuf.length} -> Scrubbed PDF bytes: ${scrubbedBuf.length}`);
    log(`  Verified MediaBox: ${JSON.stringify(verification.pages)}`);
    log(`  Verified Embedded Fonts: ${JSON.stringify(verification.embeddedFonts)}`);
    log(`  Leaks: ${verification.leaks.length}`);
    if (panelStatus.some((p) => !p.exists)) {
      log('NOTE: Not all docs/poster/print/*.html files exist yet — PDFs NOT exported yet.');
    }
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function runExport(targetPanelId = null) {
  const specsToRun = targetPanelId
    ? PANEL_SPECS.filter((s) => s.id === targetPanelId)
    : PANEL_SPECS;

  if (specsToRun.length === 0) {
    throw new Error(`Unknown --panel=${targetPanelId}. Expected one of: ${PANEL_SPECS.map((s) => s.id).join(', ')}`);
  }

  const missing = specsToRun.filter((s) => !fs.existsSync(s.htmlFile));
  if (missing.length > 0) {
    throw new Error(
      `Missing print HTML file(s): ${missing.map((m) => path.relative(POSTER_ROOT, m.htmlFile)).join(', ')}. Wait for all print HTML panels before running full export.`
    );
  }

  const virtualRoutes = new Map();
  const canExportA3 = !targetPanelId && PANEL_SPECS.every((s) => fs.existsSync(s.htmlFile));
  if (canExportA3) {
    virtualRoutes.set(
      '/__a3_overview.html',
      buildA3OverviewHtml({
        leftUrl: '/print/canh-trai.html',
        centerUrl: '/print/tam-giua.html',
        rightUrl: '/print/canh-phai.html',
        fontsCssUrl: '/fonts/fonts.css'
      })
    );
    virtualRoutes.set(
      '/__a3_per_panel.html',
      buildA3PerPanelHtml({
        leftUrl: '/print/canh-trai.html',
        centerUrl: '/print/tam-giua.html',
        rightUrl: '/print/canh-phai.html',
        fontsCssUrl: '/fonts/fonts.css'
      })
    );
    virtualRoutes.set(
      '/__full_combined.html',
      buildFullCombinedHtml({
        leftUrl: '/print/canh-trai.html',
        centerUrl: '/print/tam-giua.html',
        rightUrl: '/print/canh-phai.html',
        fontsCssUrl: '/fonts/fonts.css'
      })
    );
  }

  const { server, baseUrl } = await startPosterServer(virtualRoutes);
  const browser = await chromium.launch({ headless: true });
  const domAudits = [];
  const pdfVerifications = [];
  const blockingErrors = [];

  try {
    const page = await browser.newPage();

    // 1. Export & verify full-scale vector PDFs
    for (const spec of specsToRun) {
      log(`Rendering ${spec.id} (${spec.widthCm} x ${spec.heightCm} cm)...`);
      await page.goto(`${baseUrl}/print/${spec.id}.html`, { waitUntil: 'networkidle' });
      const domAudit = await auditPanelDom(page, spec);
      domAudits.push(domAudit);

      if (!domAudit.allWeightsLoaded) {
        blockingErrors.push(`${spec.id}: Missing Be Vietnam Pro weights: ${JSON.stringify(domAudit.fontChecks)}`);
      }
      if (domAudit.domLeaks.length > 0) {
        blockingErrors.push(`${spec.id}: Forbidden strings in DOM: ${JSON.stringify(domAudit.domLeaks)}`);
      }
      if (domAudit.lowDpiImages.length > 0) {
        blockingErrors.push(`${spec.id}: Raster image < 150 DPI or broken: ${JSON.stringify(domAudit.lowDpiImages)}`);
      }
      if (!domAudit.overflowOk) {
        blockingErrors.push(`${spec.id}: DOM overflow detected: ${JSON.stringify(domAudit.docOverflow)}`);
      }
      if (domAudit.layoutBalance?.checked && !domAudit.layoutBalance.ok) {
        blockingErrors.push(`${spec.id}: Gate #8 layout balance failed: ${JSON.stringify(domAudit.layoutBalance.issues)}`);
      }
      if (domAudit.htmlFontStats.below14Pt.length > 0) {
        log(`WARNING ${spec.id}: HTML text < 14 pt: ${JSON.stringify(domAudit.htmlFontStats.below14Pt)}`);
      }
      if (domAudit.overlapCount > 0) {
        log(`WARNING ${spec.id}: ${domAudit.overlapCount} overlapping text box(es): ${JSON.stringify(domAudit.overlaps)}`);
      }

      const rawBuf = await page.pdf({
        scale: 1,
        preferCSSPageSize: true,
        printBackground: true,
        displayHeaderFooter: false
      });
      const scrubbedBuf = scrubPdfBuffer(rawBuf);
      fs.writeFileSync(spec.pdfFile, scrubbedBuf);

      const verification = verifyPdfFile(spec.pdfFile, spec);
      pdfVerifications.push(verification);
      if (!verification.ok) {
        blockingErrors.push(`${spec.id}.pdf verification failed: ${JSON.stringify(verification.errors)}`);
      }
      log(`Exported & verified ${spec.id}.pdf (${scrubbedBuf.length} bytes, ok=${verification.ok}, ${JSON.stringify(verification.pages[0])})`);
    }

    // 2. Export & verify proportional A3 previews + 1:1 combined 190x150 poster (only when all 3 panels exported)
    if (canExportA3) {
      const a3Targets = [
        { route: '/__a3_overview.html', spec: A3_SPECS[0] },
        { route: '/__a3_per_panel.html', spec: A3_SPECS[1] },
        { route: '/__full_combined.html', spec: A3_SPECS[2] }
      ];

      for (const { route, spec } of a3Targets) {
        log(`Rendering ${spec.id} (${spec.widthCm} x ${spec.heightCm} cm)...`);
        const vpW = Math.ceil((spec.widthCm * 96) / 2.54);
        const vpH = Math.ceil((spec.heightCm * 96) / 2.54);
        await page.setViewportSize({ width: vpW, height: vpH });
        await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
          await document.fonts.ready;
          for (const frame of document.querySelectorAll('iframe')) {
            if (frame.contentDocument) {
              await Promise.all(
                [400, 500, 700, 800].map((w) =>
                  frame.contentDocument.fonts.load(`${w} 24px "Be Vietnam Pro"`)
                )
              );
              await frame.contentDocument.fonts.ready;
            }
          }
        });

        const rawBuf = await page.pdf({
          scale: 1,
          preferCSSPageSize: true,
          printBackground: true,
          displayHeaderFooter: false
        });
        const scrubbedBuf = scrubPdfBuffer(rawBuf);
        fs.writeFileSync(spec.pdfFile, scrubbedBuf);

        const verification = verifyPdfFile(spec.pdfFile, spec);
        pdfVerifications.push(verification);
        if (!verification.ok) {
          blockingErrors.push(`${spec.id}.pdf verification failed: ${JSON.stringify(verification.errors)}`);
        }
        log(`Exported & verified ${spec.id}.pdf (${scrubbedBuf.length} bytes, ok=${verification.ok}, pages=${verification.pages.length}, ${JSON.stringify(verification.pages[0])})`);
      }
    }

    const status = blockingErrors.length === 0 ? 'PASS' : 'FAIL';
    console.log(JSON.stringify({ status, blockingErrors, domAudits, pdfVerifications }, null, 2));
    if (blockingErrors.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    server.close();
  }
}

// ============================================================================
// CLI Entrypoint
// ============================================================================

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const args = process.argv.slice(2);
  const isDryCheck = args.includes('--dry-check');
  const panelArg = args.find((a) => a.startsWith('--panel='));
  const targetPanelId = panelArg ? panelArg.split('=')[1] : null;

  try {
    if (isDryCheck) {
      await runDryCheck();
    } else {
      await runExport(targetPanelId);
    }
  } catch (err) {
    console.error(`[M9-PDF ERROR] ${err.stack || err.message}`);
    process.exit(1);
  }
}
