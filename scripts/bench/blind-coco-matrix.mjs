import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const detSrc = readFileSync(join(REPO_ROOT, 'src/domains/blind-assist/detector/InfraredObjectDetector.js'), 'utf8');
const mobSrc = readFileSync(join(REPO_ROOT, 'src/domains/blind-assist/mobilityAssistant.js'), 'utf8');
const start = detSrc.indexOf('OBJECT_LABELS_VN = {');
const end = detSrc.indexOf('\n};', start);
const block = detSrc.slice(start, end);
const vnKeys = new Set();
for (const line of block.split('\n')) { const m = line.match(/^\s*'?([a-z][a-z ]+)'?\s*:/); if (m) vnKeys.add(m[1].trim()); }
const simStart = mobSrc.indexOf('simulatedDetections = [');
const simEnd = mobSrc.indexOf('];', simStart);
const simBlock = mobSrc.slice(simStart, simEnd);
const simLabels = [];
for (const m of simBlock.matchAll(/label: '([^']+)'/g)) simLabels.push(m[1]);
const COCO_80 = ['person','bicycle','car','motorcycle','airplane','bus','train','truck','boat','traffic light','fire hydrant','stop sign','parking meter','bench','bird','cat','dog','horse','sheep','cow','elephant','bear','zebra','giraffe','backpack','umbrella','handbag','tie','suitcase','frisbee','skis','snowboard','sports ball','kite','baseball bat','baseball glove','skateboard','surfboard','tennis racket','bottle','wine glass','cup','fork','knife','spoon','bowl','banana','apple','sandwich','orange','broccoli','carrot','hot dog','pizza','donut','cake','chair','couch','potted plant','bed','dining table','toilet','tv','laptop','mouse','remote','keyboard','cell phone','microwave','oven','toaster','sink','refrigerator','book','clock','vase','scissors','teddy bear','hair drier','toothbrush'];
const alias = { phone: 'cell phone', table: 'dining table' };
function inCoco(l) { return COCO_80.includes(l) || (alias[l] && COCO_80.includes(alias[l])); }
const covered = simLabels.filter((l) => inCoco(l));
const uncovered = simLabels.filter((l) => !inCoco(l));
const summary = { simulatedTotal: simLabels.length, coveredByCoco: covered.length, uncovered: uncovered.length, uncoveredList: uncovered, vnMapped: simLabels.filter((l) => vnKeys.has(l)).length, vnKeysTotal: vnKeys.size };
const lines = [];
lines.push('# Phase 5 - COCO coverage matrix');
lines.push('');
lines.push('COCO_SUMMARY=' + JSON.stringify(summary));
lines.push('');
lines.push('| mon | COCO | VN map | ket luan |');
lines.push('|---|---|---|---|');
for (const l of simLabels) { lines.push('| ' + l + ' | ' + (inCoco(l) ? 'CO' : 'KHONG') + ' | ' + (vnKeys.has(l) ? 'CO' : 'KHONG') + ' | ' + (inCoco(l) ? 'detector co the thay' : 'CHUA HO TRO - khong hua tim duoc') + ' |'); }
lines.push('');
lines.push('## CHUA DAT');
for (const l of uncovered) lines.push('- ' + l);
mkdirSync(join(REPO_ROOT, 'reports'), { recursive: true });
writeFileSync(join(REPO_ROOT, 'reports/phase5-coco-matrix.md'), lines.join('\n'));
console.log('COCO_SUMMARY=' + JSON.stringify(summary));
