import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { InfraredObjectDetector, OBJECT_LABELS_VN } from '@/domains/blind-assist/detector/InfraredObjectDetector.js';
const SIMULATED_20 = ['bottle','cup','phone','chair','table','person','keys','wallet','backpack','cane','glasses','laptop','spoon','bowl','plate','door','stairs','watch','remote','medicine'];
const COCO_80 = ['person','bicycle','car','motorcycle','airplane','bus','train','truck','boat','traffic light','fire hydrant','stop sign','parking meter','bench','bird','cat','dog','horse','sheep','cow','elephant','bear','zebra','giraffe','backpack','umbrella','handbag','tie','suitcase','frisbee','skis','snowboard','sports ball','kite','baseball bat','baseball glove','skateboard','surfboard','tennis racket','bottle','wine glass','cup','fork','knife','spoon','bowl','banana','apple','sandwich','orange','broccoli','carrot','hot dog','pizza','donut','cake','chair','couch','potted plant','bed','dining table','toilet','tv','laptop','mouse','remote','keyboard','cell phone','microwave','oven','toaster','sink','refrigerator','book','clock','vase','scissors','teddy bear','hair drier','toothbrush'];
const alias = { phone: 'cell phone', table: 'dining table' };
function inCoco(l) { return COCO_80.includes(l) || (alias[l] && COCO_80.includes(alias[l])); }
describe('Blind detector honesty - Phase 5', () => {
  it('detector chua ready tra []', () => {
    const det = new InfraredObjectDetector();
    expect(det.isReady).toBe(false);
    expect(det.detectObjects({})).toEqual([]);
  });
  it('matrix ghi nhan trung thuc: 11/20 mon co trong COCO, 9 mon chua ho tro', () => {
    const uncovered = SIMULATED_20.filter((l) => !inCoco(l));
    const covered = SIMULATED_20.filter((l) => inCoco(l));
    expect(covered.length).toBe(11);
    expect(uncovered).toEqual(['keys', 'wallet', 'cane', 'glasses', 'plate', 'door', 'stairs', 'watch', 'medicine']);
  });
  it('mon ngoai COCO phai ghi nhan CHUA HO TRO - nhan VN co khong co nghia detector thay duoc', () => {
    expect(OBJECT_LABELS_VN.keys).toBeUndefined();
    expect(OBJECT_LABELS_VN.wallet).toBeUndefined();
    expect(OBJECT_LABELS_VN.cane).toBeUndefined();
    expect(OBJECT_LABELS_VN.glasses).toBeUndefined();
    expect(OBJECT_LABELS_VN.medicine).toBeUndefined();
    // door la bang chung nhan VN hua qua: co trong OBJECT_LABELS_VN nhung KHONG co class COCO 'door' nen EfficientDet Lite0 khong the tra ra no.
    expect(OBJECT_LABELS_VN.door).toBeDefined();
    expect(COCO_80.includes('door')).toBe(false);
  });
  it('0 blip = UNKNOWN, khong phai SAFE', () => {
    const mob = readFileSync('src/domains/blind-assist/mobilityAssistant.js', 'utf8');
    expect(mob).toContain('UNKNOWN');
    expect(mob).toContain('this.isSimulated = true');
    expect(mob).toContain('this.radarObstacles = []');
    expect(mob).toContain('this.nearestDistance = null');
  });
});
