/**
 * Copy MediaPipe WASM runtime vào public/wasm để chạy OFFLINE và khởi động nhanh
 * (không phụ thuộc CDN jsDelivr, không lệch phiên bản giữa JS và WASM).
 * Chạy tự động sau `npm install` (postinstall) và trước `npm run build`.
 */
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const dst = join(root, 'public', 'wasm');

if (!existsSync(src)) {
  console.warn('[copy-wasm] Không tìm thấy', src, '- hãy chạy npm install trước.');
  process.exit(0);
}
mkdirSync(dst, { recursive: true });
// Chỉ cần bản SIMD (mọi trình duyệt hiện đại) + bản nosimd dự phòng
const wanted = readdirSync(src).filter((f) => !f.includes('module_internal'));
for (const f of wanted) cpSync(join(src, f), join(dst, f));
console.log(`[copy-wasm] Đã copy ${wanted.length} file → public/wasm`);

// ONNX Runtime Web: copy file wasm (.wasm + .mjs) sang public/ort-wasm/
// Ly do: ORT mac dinh tim wasm o cung thu muc bundle; dev server tra HTML fallback
// (text/html, magic <!DO) cho /assets/ort-wasm-*.wasm nen InferenceSession.create()
// bao 'no available backend found'. Chi chay khi co node_modules/onnxruntime-web.
const ortSrc = join(root, 'node_modules', 'onnxruntime-web', 'dist');
const ortDst = join(root, 'public', 'ort-wasm');
if (existsSync(ortSrc)) {
  mkdirSync(ortDst, { recursive: true });
  const ortWanted = readdirSync(ortSrc).filter((f) => f.startsWith('ort-wasm-'));
  for (const f of ortWanted) cpSync(join(ortSrc, f), join(ortDst, f));
  console.log(`[copy-wasm] Đã copy ${ortWanted.length} file ORT → public/ort-wasm`);
} else {
  console.warn('[copy-wasm] Không tìm thấy', ortSrc, '- bo qua copy ORT wasm.');
}

// APK Android cho nut "Cai dat APK" trong UI.
// - APK 101MB > 5MB nen KHONG commit vao git.
// - Firebase Hosting goi Spark (free) CAM file thuc thi (.apk) => deploy that bai.
//   => chi copy khi co bien moi SIGNCAM_INCLUDE_APK=1 (da nang cap len goi Blaze).
// - Mac dinh: nut tro ve GitHub Release (repo PRIVATE => can dang nhap de tai).
const includeApk = process.env.SIGNCAM_INCLUDE_APK === '1';
if (includeApk) {
  const apkCandidates = [
    join(root, 'apk', 'SignCamHat.apk'),
    join(root, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
  ];
  const apkSrc = apkCandidates.find((p) => existsSync(p));
  if (apkSrc) {
    const apkDst = join(root, 'public', 'SignCamHat.apk');
    mkdirSync(dirname(apkDst), { recursive: true });
    cpSync(apkSrc, apkDst);
    console.log(`[copy-wasm] Da copy APK -> public/SignCamHat.apk (tu ${apkSrc.replace(root, '.')})`);
  } else {
    console.warn('[copy-wasm] Khong tim thay APK Android (SIGNCAM_INCLUDE_APK=1).');
  }
} else {
  console.log('[copy-wasm] Bo qua copy APK (Spark plan cam file thuc thi). Dat SIGNCAM_INCLUDE_APK=1 neu da len Blaze.');
}

