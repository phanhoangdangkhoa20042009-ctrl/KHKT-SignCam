import { describe, it, expect } from 'vitest';
import {
  mapHandToArmPose,
  mapHandsToAvatar,
  solveFingerCurls,
  FINGER_ORDER,
  clamp
} from '../../../src/avatar/landmarkAvatarMapper.js';

function makeHand({ x = 0.5, y = 0.5, curl = 0 } = {}) {
  const lm = [{ x, y, z: 0 }];
  for (let f = 0; f < 5; f++) {
    const bx = x + (f - 2) * 0.035;
    const by = y - 0.09;
    lm.push({ x: bx, y: by, z: 0 });
    lm.push({ x: bx, y: by - 0.04, z: 0 });
    lm.push({ x: bx, y: by - 0.07, z: 0 });
    const tipY = curl > 0.5 ? by + 0.03 : by - 0.10;
    lm.push({ x: bx, y: tipY, z: 0 });
  }
  return lm;
}

describe('Landmark Avatar Mapper (MediaPipe -> avatar 3D)', () => {
  it('tra ve null khi landmark khong hop le', () => {
    expect(mapHandToArmPose(null)).toBeNull();
    expect(mapHandToArmPose([{ x: 0, y: 0 }])).toBeNull();
  });

  it('tra ve goc xoay vai/khuyu/cot tay + du 5 ngon', () => {
    const pose = mapHandToArmPose(makeHand({ x: 0.5, y: 0.4 }), { side: 'right' });
    expect(pose.side).toBe('right');
    expect(pose.shoulder.x).toBeLessThanOrEqual(-0.15);
    expect(pose.elbow.x).toBeLessThan(0);
    expect(pose.wrist.z).toBeTypeOf('number');
    expect(Object.keys(pose.fingers)).toHaveLength(5);
    expect(FINGER_ORDER).toEqual(['thumb', 'index', 'middle', 'ring', 'pinky']);
  });

  it('tay cao hon vai -> canh tay nang len (shoulder.x am hon)', () => {
    const high = mapHandToArmPose(makeHand({ x: 0.5, y: 0.15 }), { side: 'right' });
    const low = mapHandToArmPose(makeHand({ x: 0.5, y: 0.75 }), { side: 'right' });
    expect(high.shoulder.x).toBeLessThan(low.shoulder.x);
  });

  it('mirror doi chieu truc x', () => {
    const normal = mapHandToArmPose(makeHand({ x: 0.65, y: 0.4 }), { side: 'right' });
    const mirrored = mapHandToArmPose(makeHand({ x: 0.65, y: 0.4 }), { side: 'right', mirror: true });
    expect(normal.shoulder.z).not.toBeCloseTo(mirrored.shoulder.z, 5);
  });

  it('tay phai va tay trai co dau truc z doi chieu', () => {
    const right = mapHandToArmPose(makeHand({ x: 0.7, y: 0.4 }), { side: 'right' });
    const left = mapHandToArmPose(makeHand({ x: 0.3, y: 0.4 }), { side: 'left' });
    expect(Math.sign(right.shoulder.z)).toBe(-Math.sign(left.shoulder.z));
  });

  it('nam tay -> do cong ngon lon hon tay xoe', () => {
    const open = solveFingerCurls(makeHand({ x: 0.5, y: 0.4, curl: 0 }));
    const fist = solveFingerCurls(makeHand({ x: 0.5, y: 0.4, curl: 1 }));
    const avg = (obj) => Object.values(obj).reduce((s, v) => s + v, 0) / 5;
    expect(avg(fist)).toBeGreaterThan(avg(open));
  });

  it('mapHandsToAvatar tra ve 2 tay', () => {
    const out = mapHandsToAvatar({ left: makeHand({ x: 0.4 }), right: makeHand({ x: 0.6 }) });
    expect(out.left.side).toBe('left');
    expect(out.right.side).toBe('right');
  });

  it('clamp gioi han gia tri', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(0.5, 0, 1)).toBe(0.5);
  });
});
