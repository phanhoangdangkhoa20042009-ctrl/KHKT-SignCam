import fs from 'node:fs';
const root = 'd:/Dowload/KHKT';
function read(p){ return fs.readFileSync(root + '/' + p, 'utf8'); }
function uniq(a){ return [...new Set(a)]; }
function grab(text, re){ const out=[]; let m; while((m=re.exec(text))!==null){ out.push(m[1]); } return uniq(out); }
const vslText = read('src/domains/sign-recognition/signNetInference.js');
const vslBlock = vslText.slice(vslText.indexOf('VSL_161_LABELS'), vslText.indexOf('];', vslText.indexOf('VSL_161_LABELS')));
const vsl = new Set(grab(vslBlock, /"([a-z0-9_]+)"/g));
const realText = read('src/data/realVslTemplates.js');
const real = new Set(grab(realText, /"([a-z0-9_]+)": \{/g));
const base = new Set(grab(read('src/data/defaultDataset.js'), /label: '([a-z0-9_]+)'/g));
const stat = new Set(grab(read('src/recognition/staticSigns.js'), /label: '([a-z0-9_]+)'/g));
const curr = new Set(grab(read('src/data/signCurriculum.js'), /signKey: '([a-z0-9_]+)'/g));
const vocab = new Set(grab(read('src/data/vocabulary.js'), /label: '([a-z0-9_]+)'/g));
const all = uniq([...vsl, ...real, ...base, ...stat, ...curr, ...vocab]).sort();
const rows = [['token','type','in_vsl161','in_real161','in_baseline93','in_static8','in_curriculum24','in_vocab','recognizer','ket_luan']];
for (const t of all) {
  const isStatic = stat.has(t);
  const isFinger = t.startsWith('letter_') || t.startsWith('so_');
  const type = isStatic ? 'tinh' : (isFinger ? 'danh_van' : 'dong_dtw');
  const rec = isStatic ? 'STATIC_HEURISTIC' : (base.has(t) ? 'DTW' : (vsl.has(t) ? 'ONNX_CHUA_NOI' : 'KHONG_CO'));
  const ok = isStatic || base.has(t);
  rows.push([t, type, vsl.has(t)?1:0, real.has(t)?1:0, base.has(t)?1:0, isStatic?1:0, curr.has(t)?1:0, vocab.has(t)?1:0, rec, ok ? 'CO_THE_TRA' : 'CHUA_DICH_DUOC']);
}
fs.mkdirSync(root + '/reports/f1', { recursive: true });
fs.writeFileSync(root + '/reports/f1/coverage-matrix.csv', rows.map(r => r.join(',')).join('\n'), 'utf8');
console.log('tokens=' + all.length + ' vsl=' + vsl.size + ' real=' + real.size + ' baseline=' + base.size + ' static=' + stat.size + ' curriculum=' + curr.size + ' vocab=' + vocab.size);
console.log('co_the_tra=' + rows.filter(r => r[9]==='CO_THE_TRA').length + ' chua_dich_duoc=' + rows.filter(r => r[9]==='CHUA_DICH_DUOC').length);
