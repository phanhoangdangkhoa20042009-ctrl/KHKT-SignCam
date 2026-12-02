import fs from 'node:fs';
const root = 'd:/Dowload/KHKT';
function read(p) { return fs.readFileSync(root + '/' + p, 'utf8'); }
function grab(text, re) { const out = []; let m; while ((m = re.exec(text)) !== null) { out.push(m[1]); } return [...new Set(out)]; }
const coco = ['person', 'bicycle', 'car', 'motorcycle', 'airplane', 'bus', 'train', 'truck', 'boat', 'traffic light', 'fire hydrant', 'stop sign', 'parking meter', 'bench', 'bird', 'cat', 'dog', 'horse', 'sheep', 'cow', 'elephant', 'bear', 'zebra', 'giraffe', 'backpack', 'umbrella', 'handbag', 'tie', 'suitcase', 'frisbee', 'skis', 'snowboard', 'sports ball', 'kite', 'baseball bat', 'baseball glove', 'skateboard', 'surfboard', 'tennis racket', 'bottle', 'wine glass', 'cup', 'fork', 'knife', 'spoon', 'bowl', 'banana', 'apple', 'sandwich', 'orange', 'broccoli', 'carrot', 'hot dog', 'pizza', 'donut', 'cake', 'chair', 'couch', 'potted plant', 'bed', 'dining table', 'toilet', 'tv', 'laptop', 'mouse', 'remote', 'keyboard', 'cell phone', 'microwave', 'oven', 'toaster', 'sink', 'refrigerator', 'book', 'clock', 'vase', 'scissors', 'teddy bear', 'hair drier', 'toothbrush'];
const detText = read('src/domains/blind-assist/detector/InfraredObjectDetector.js');
const labelsVn = new Set(grab(detText, /([a-z][a-z ]+): \{ name:/g));
const mobText = read('src/domains/blind-assist/mobilityAssistant.js');
const sim = grab(mobText, /label: '([a-z_]+)'/g);
const needs = ['bottle', 'cup', 'phone', 'chair', 'table', 'person', 'keys', 'wallet', 'backpack', 'cane', 'glasses', 'laptop', 'spoon', 'bowl', 'plate', 'door', 'stairs', 'watch', 'remote', 'medicine'];
const all = [...new Set([...sim, ...needs])].sort();
const rows = [['item', 'coco_class', 'in_labels_vn', 'in_simulated20', 'ket_luan']];
for (const t of all) { const cocoClass = t === 'phone' ? 'cell phone' : t === 'table' ? 'dining table' : t === 'medicine' ? 'medicine_bottle' : t; const inCoco = coco.includes(cocoClass); const inVn = labelsVn.has(cocoClass) || labelsVn.has(t) ? 1 : 0; const inSim = sim.includes(t) ? 1 : 0; rows.push([t, cocoClass, inVn, inSim, inCoco ? 'CO_CLASS' : 'KHONG_CO_CLASS']); }
fs.mkdirSync(root + '/reports/f1', { recursive: true });
fs.writeFileSync(root + '/reports/f1/detector-mapping.csv', rows.map(r => r.join(',')).join(String.fromCharCode(10)), 'utf8');
console.log('simulated=' + sim.length + ' labelsVn=' + labelsVn.size + ' items=' + all.length + ' co_class=' + rows.filter(r => r[4] === 'CO_CLASS').length + ' khong_co=' + rows.filter(r => r[4] === 'KHONG_CO_CLASS').length);
