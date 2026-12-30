#!/usr/bin/env node
/**
 * Automated biomechanical ROM audit for SignCam 3D Robot Avatar.
 * Fails with exit code 1 if any procedural pose file or motion library clip exceeds human limits.
 */
import fs from 'node:fs';
import path from 'node:path';

const MAX_FOREARM_TWIST_RAD = 1.40; // ~80.2 deg (real human pronation/supination)
const MAX_FOREARM_TWIST_DEG = MAX_FOREARM_TWIST_RAD * 180 / Math.PI;
const POSES_DIR = path.resolve('src/avatar/poses');
const MOTION_LIB_PATH = path.resolve('public/models/vsl_robot_motion_library.json');

const poseFiles = ['corpusPoses.js', 'dailyNeedsPoses.js', 'greetingsPoses.js', 'medicalSosPoses.js'];
let poseViolations = 0;

console.log('=== 1. PROCEDURAL POSE FILES ===');
for (const file of poseFiles) {
  const fullPath = path.join(POSES_DIR, file);
  const txt = fs.readFileSync(fullPath, 'utf8');
  const matches = [...txt.matchAll(/twist\([^,]+,\s*(-?[0-9.]+)\)/g)];
  const bad = matches.map((m) => parseFloat(m[1])).filter((v) => !Number.isFinite(v) || Math.abs(v) > MAX_FOREARM_TWIST_RAD + 1e-6);
  poseViolations += bad.length;
  console.log(`  ${file}: total=${matches.length}, violations(>${MAX_FOREARM_TWIST_RAD}rad)=${bad.length}`);
}

console.log('\n=== 2. MOTION LIBRARY (vsl_robot_motion_library.json) ===');
const lib = JSON.parse(fs.readFileSync(MOTION_LIB_PATH, 'utf8'));
let clipViolations = 0;
let nanViolations = 0;
let minDeg = Infinity;
let maxDeg = -Infinity;

for (const poolName of ['signs', 'sentences']) {
  const pool = lib[poolName] || {};
  let poolBad = 0;
  for (const [, clip] of Object.entries(pool)) {
    let bad = false;
    for (const kf of clip.keyframes || []) {
      for (const side of ['rightArm', 'leftArm']) {
        const arm = kf[side];
        if (!arm) continue;
        const tw = arm.forearmTwistY;
        if (!Number.isFinite(tw)) {
          nanViolations++;
          bad = true;
          continue;
        }
        const deg = tw * 180 / Math.PI;
        if (deg < minDeg) minDeg = deg;
        if (deg > maxDeg) maxDeg = deg;
        if (Math.abs(tw) > MAX_FOREARM_TWIST_RAD + 1e-6) {
          bad = true;
        }
      }
    }
    if (bad) {
      poolBad++;
      clipViolations++;
    }
  }
  console.log(`  ${poolName}: total=${Object.keys(pool).length}, twistViolations(>${MAX_FOREARM_TWIST_DEG.toFixed(1)}deg)=${poolBad}`);
}

console.log(`  forearmTwistY deg range: [${Number.isFinite(minDeg) ? minDeg.toFixed(1) : 0}, ${Number.isFinite(maxDeg) ? maxDeg.toFixed(1) : 0}]`);
console.log(`  nanViolations: ${nanViolations}`);

const totalViolations = poseViolations + clipViolations + nanViolations;
console.log(`\nAUDIT_RESULT: ${totalViolations === 0 ? 'PASS' : 'FAIL'} (totalViolations=${totalViolations})`);
process.exit(totalViolations === 0 ? 0 : 1);
