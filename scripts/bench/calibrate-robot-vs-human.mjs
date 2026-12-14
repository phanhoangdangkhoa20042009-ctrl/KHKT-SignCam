#!/usr/bin/env node
/**
 * Quantitative Robot-vs-Human Kinematic Calibration & Benchmark
 *
 * Compares ThreeAvatarRenderer's 3D forward kinematics (shoulder/elbow/wrist world positions,
 * 3D shoulder elevation angle, 3D elbow interior angle, normalized lateral/vertical wrist
 * trajectory, and finger openness) against real human MediaPipe landmarks from
 * `data/interim/vid33/*.npz` matched via `data/processed/local_33_videos_captions.json`.
 *
 * Usage:
 *   node scripts/bench/calibrate-robot-vs-human.mjs --snapshot=before
 *   node scripts/bench/calibrate-robot-vs-human.mjs --snapshot=after
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { ThreeAvatarRenderer } from '../../src/avatar/threeAvatarRenderer.js';

const ROOT = process.cwd();
const CAPTIONS_PATH = path.join(ROOT, 'data', 'processed', 'local_33_videos_captions.json');
const VID33_DIR = path.join(ROOT, 'data', 'interim', 'vid33');
const REPORT_PATH = path.join(ROOT, 'data', 'processed', 'robot_vs_human_error_report.json');

const SAMPLE_STEPS = 16;
const RAD2DEG = 180 / Math.PI;

/**
 * Mapping from 33-video Vietnamese caption canonical_slug -> ThreeAvatarRenderer poseKey.
 * Covers core greeting, question, daily-life, nature, family, health, animal, and spatial signs.
 */
export const CORPUS_SLUG_TO_POSE_KEY = {
  chao_moi_nguoi: 'chao_ban',
  tam_biet: 'tam_biet',
  cam_on: 'cam_on',
  khoe_khong: 'khoe_khong',
  o_dau: 'o_dau',
  nha_ban_o_dau: 'o_dau',
  ban_di_dau_vay: 'di_dau',
  toi: 'toi',
  gia_dinh: 'gia_dinh',
  anh_trai: 'anh_trai',
  anh_em: 'anh_chi_em',
  con_ga: 'con_ga',
  con_bo: 'con_bo',
  con_chim: 'con_chim',
  con_meo: 'con_meo',
  con_heo: 'con_lon',
  mat_troi: 'mat_troi',
  may_dam_may: 'may_troi',
  cau_vong: 'cau_vong',
  mua: 'troi_mua',
  dau_bung: 'dau_bung',
  dau_dau: 'dau_met',
  met_moi: 'met_moi',
  benh_vien: 'di_benh_vien',
  yeu: 'yeu_thuong',
  ban_be_ban: 'ban_be',
  doi: 'cho_mot_chut',
  doi_dien: 'doi_dien',
  mua_dong: 'mua_dong',
  them: 'them',
  com: 'an',
  do_an: 'an',
  bua_com: 'doi_bung',
  ten_ky_hieu_cua_toi_la: 'ten_gi',
  '1_ly_ca_phe_gia_bao_nhieu_tien': 'bao_nhieu_tien',
};

// -------------------- Pure-Node NPZ / NPY Reader --------------------
function readZipEntries(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Invalid ZIP/NPZ archive: EOCD not found');
  const cdCount = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const out = {};
  for (let i = 0; i < cdCount; i++) {
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const lfhOff = buf.readUInt32LE(off + 42);
    const name = buf.subarray(off + 46, off + 46 + nameLen).toString('utf8');
    const lNameLen = buf.readUInt16LE(lfhOff + 26);
    const lExtraLen = buf.readUInt16LE(lfhOff + 28);
    const dataOff = lfhOff + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(dataOff, dataOff + compSize);
    out[name] = method === 8 ? zlib.inflateRawSync(raw) : raw;
    off += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

function parseNpyFloat32(buf) {
  const major = buf[6];
  const hLen = major === 1 ? buf.readUInt16LE(8) : buf.readUInt32LE(8);
  const hOff = major === 1 ? 10 : 12;
  const header = buf.subarray(hOff, hOff + hLen).toString('latin1');
  const shapeM = header.match(/'shape':\s*\(([^)]*)\)/);
  const shape = shapeM[1].split(',').map((s) => s.trim()).filter(Boolean).map(Number);
  const dataBuf = buf.subarray(hOff + hLen);
  const aligned = Buffer.from(dataBuf);
  const data = new Float32Array(aligned.buffer, aligned.byteOffset, aligned.byteLength / 4);
  return { shape, data };
}

const npzCache = new Map();
function loadVid33Npz(videoId) {
  if (npzCache.has(videoId)) return npzCache.get(videoId);
  const filePath = path.join(VID33_DIR, `${videoId}.npz`);
  if (!fs.existsSync(filePath)) return null;
  const entries = readZipEntries(fs.readFileSync(filePath));
  const frames = parseNpyFloat32(entries['frames.npy']);
  const nmm = parseNpyFloat32(entries['nmm_frames.npy']);
  const result = { frames, nmm };
  npzCache.set(videoId, result);
  return result;
}

// -------------------- Human Kinematics Extraction --------------------
function resample1D(arr, targetLen) {
  if (arr.length === 0) return new Array(targetLen).fill(0);
  if (arr.length === 1) return new Array(targetLen).fill(arr[0]);
  const out = [];
  for (let i = 0; i < targetLen; i++) {
    const pos = (i / (targetLen - 1)) * (arr.length - 1);
    const i0 = Math.floor(pos);
    const i1 = Math.min(arr.length - 1, i0 + 1);
    const a = pos - i0;
    out.push(arr[i0] * (1 - a) + arr[i1] * a);
  }
  return out;
}

function extractHumanWindowKinematics(framesObj, startFrame, endFrame) {
  const [T, D] = framesObj.shape;
  const s = Math.max(0, Math.min(T - 1, startFrame));
  const e = Math.max(s + 1, Math.min(T, endFrame));
  const data = framesObj.data;

  // Determine active dominant arm (compare shoulder elevation + hand presence across window)
  const extractArmSeries = (offset, handOffset, isRightArm) => {
    const shDeg = [];
    const elDeg = [];
    const latOut = [];
    const vertUp = [];
    const handOpen = [];
    let presentCount = 0;
    let handPresentCount = 0;

    for (let f = s; f < e; f++) {
      const base = f * D;
      const pres = data[base + offset] > 0.5;
      const otherOff = offset === 0 ? 10 : 0;
      const otherPres = data[base + otherOff] > 0.5;
      if (!pres) continue;
      presentCount++;

      const shX = data[base + offset + 1];
      const otherShX = otherPres ? data[base + otherOff + 1] : 0.5;
      const outwardSign = shX >= otherShX ? 1 : -1;

      const elRelX = data[base + offset + 3];
      const elRelY = data[base + offset + 4];
      const wrRelX = data[base + offset + 5];
      const wrRelY = data[base + offset + 6];
      const elbowAngle = data[base + offset + 8] * 180;
      const shoulderAngle = data[base + offset + 9] * 180;

      const wristRelShX = elRelX + wrRelX;
      const wristRelShY = elRelY + wrRelY;

      shDeg.push(shoulderAngle);
      elDeg.push(elbowAngle);
      latOut.push(wristRelShX * outwardSign);
      vertUp.push(-wristRelShY); // invert image +Y (down) -> anatomical +Y (up)

      const hBase = base + handOffset;
      if (data[hBase + 68] > 0.5) {
        handPresentCount++;
        // Average of 5 fingertip-to-wrist distances / palm_scale: curled ~0.85, open ~1.85
        let avgTip = 0;
        for (let k = 0; k < 5; k++) avgTip += data[hBase + 63 + k];
        avgTip /= 5;
        handOpen.push(Math.max(0, Math.min(1, (avgTip - 0.85) / 1.0)));
      }
    }

    if (presentCount < 3) return null;
    const mean = (arr) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
    return {
      isRightArm,
      presentRatio: presentCount / (e - s),
      handPresentRatio: handPresentCount / (e - s),
      meanShoulderDeg: mean(shDeg),
      meanElbowDeg: mean(elDeg),
      meanLatOut: mean(latOut),
      meanVertUp: mean(vertUp),
      meanHandOpen: handOpen.length ? mean(handOpen) : 0.5,
      shCurve: resample1D(shDeg, SAMPLE_STEPS),
      elCurve: resample1D(elDeg, SAMPLE_STEPS),
      latCurve: resample1D(latOut, SAMPLE_STEPS),
      vertCurve: resample1D(vertUp, SAMPLE_STEPS),
    };
  };

  const lArm = extractArmSeries(0, 20, false);
  const rArm = extractArmSeries(10, 89, true);
  if (!lArm && !rArm) return null;

  // Choose dominant arm (prefer higher hand presence & arm elevation activity)
  let dom = rArm || lArm;
  let aux = lArm && rArm ? lArm : null;
  if (lArm && rArm) {
    const score = (a) => a.handPresentRatio * 100 + a.meanShoulderDeg + (180 - a.meanElbowDeg) * 0.5;
    if (score(lArm) > score(rArm) + 12) {
      dom = lArm;
      aux = rArm;
    }
  }
  const twoHanded = Boolean(lArm && rArm && lArm.handPresentRatio > 0.4 && rArm.handPresentRatio > 0.4 && lArm.meanShoulderDeg > 18 && rArm.meanShoulderDeg > 18);

  return { dominant: dom, auxiliary: aux, twoHanded, frameCount: e - s };
}

// -------------------- Headless ThreeAvatarRenderer Kinematics --------------------
function createHeadlessRobotRig() {
  const r = Object.create(ThreeAvatarRenderer.prototype);
  r.animDuration = 2.4;
  r.wordDuration = typeof ThreeAvatarRenderer.DEFAULT_WORD_DURATION === 'number'
    ? ThreeAvatarRenderer.DEFAULT_WORD_DURATION
    : 1.7;
  r.speedMultiplier = 1.0;
  r.currentNmmTag = 'neutral';
  r.scene = new THREE.Scene();
  r._buildHumanoidSkeleton();
  return r;
}

function angle3dDeg(a, b, c) {
  const ba = new THREE.Vector3().subVectors(a, b);
  const bc = new THREE.Vector3().subVectors(c, b);
  const na = ba.length();
  const nb = bc.length();
  if (na < 1e-6 || nb < 1e-6) return 0;
  const cos = Math.max(-1, Math.min(1, ba.dot(bc) / (na * nb)));
  return Math.acos(cos) * RAD2DEG;
}

function sampleRobotPoseKinematics(rig, poseKey) {
  const dur = rig.wordDuration || 1.5;
  const shCurve = [];
  const elCurve = [];
  const latCurve = [];
  const vertCurve = [];
  const openCurve = [];
  let minWristZ = Infinity;
  let maxElbowX = -Infinity;
  let torsoClipCount = 0;
  let totalFrames = 0;

  const shPos = new THREE.Vector3();
  const elPos = new THREE.Vector3();
  const wrPos = new THREE.Vector3();
  const lWrPos = new THREE.Vector3();

  const resolved = rig._resolvePoseKey(poseKey);

  for (let i = 0; i < SAMPLE_STEPS; i++) {
    const u = i / (SAMPLE_STEPS - 1);
    const t = u * dur;
    rig._applySignPose(resolved || poseKey, t);
    rig._applyMultiKeyframeMotion(resolved || poseKey, t);
    rig._enforceArmConstraints(rig.rightArm, 1);
    rig._enforceArmConstraints(rig.leftArm, -1);
    rig.rootGroup.updateMatrixWorld(true);

    rig.rightArm.group.getWorldPosition(shPos);
    rig.rightArm.elbowGroup.getWorldPosition(elPos);
    rig.rightArm.wristGroup.getWorldPosition(wrPos);
    rig.leftArm.wristGroup.getWorldPosition(lWrPos);

    const upperLen = shPos.distanceTo(elPos);
    const foreLen = elPos.distanceTo(wrPos);
    const totalLen = Math.max(1e-4, upperLen + foreLen);

    const downPt = new THREE.Vector3(shPos.x, shPos.y - 1.0, shPos.z);
    const shoulderDeg = angle3dDeg(downPt, shPos, elPos);
    const elbowDeg = angle3dDeg(shPos, elPos, wrPos);

    // rightArm sits at +x -> outward is +x, up is +y
    const latOut = (wrPos.x - shPos.x) / totalLen;
    const vertUp = (wrPos.y - shPos.y) / totalLen;

    // Average finger openness from proximal phalanx curl (0 rad = open 1.0, -1.25 rad = closed 0.0)
    let openSum = 0;
    for (const f of rig.rightArm.fingers) {
      const rx = f.phalanxes[0]?.rotation.x || 0;
      const curl = Math.max(0, Math.min(1.25, -rx / 1.05));
      openSum += Math.max(0, Math.min(1, 1 - curl / 1.15));
    }
    const openness = openSum / Math.max(1, rig.rightArm.fingers.length);

    shCurve.push(shoulderDeg);
    elCurve.push(elbowDeg);
    latCurve.push(latOut);
    vertCurve.push(vertUp);
    openCurve.push(openness);

    minWristZ = Math.min(minWristZ, wrPos.z, lWrPos.z);
    maxElbowX = Math.max(maxElbowX, rig.rightArm.elbowGroup.rotation.x, rig.leftArm.elbowGroup.rotation.x);

    // Torso clip check: chest cylinder radius ~0.22 at y in [-0.22, 0.22], centered at x=0, z=0
    for (const wp of [wrPos, lWrPos]) {
      totalFrames++;
      if (wp.z <= 0.14 || (Math.abs(wp.x) < 0.12 && wp.y > -0.20 && wp.y < 0.22 && wp.z < 0.17)) {
        torsoClipCount++;
      }
    }
  }

  const mean = (arr) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
  return {
    resolvedKey: resolved,
    shCurve,
    elCurve,
    latCurve,
    vertCurve,
    meanShoulderDeg: mean(shCurve),
    meanElbowDeg: mean(elCurve),
    meanLatOut: mean(latCurve),
    meanVertUp: mean(vertCurve),
    meanHandOpen: mean(openCurve),
    minWristZ,
    maxElbowX,
    torsoClipCount,
    totalFrames,
  };
}

function curveMae(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / Math.max(1, a.length);
}

function curveRmse(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum / Math.max(1, a.length));
}

function avgCurves(curves) {
  const n = curves[0].length;
  const out = new Array(n).fill(0);
  for (const c of curves) {
    for (let i = 0; i < n; i++) out[i] += c[i];
  }
  return out.map((v) => v / curves.length);
}

export function evaluateRobotVsHuman() {
  const caps = JSON.parse(fs.readFileSync(CAPTIONS_PATH, 'utf8'));
  const windowsByPose = new Map();

  for (const w of caps.windows) {
    if (w.is_intro_banner || !w.canonical_slug) continue;
    const poseKey = CORPUS_SLUG_TO_POSE_KEY[w.canonical_slug];
    if (!poseKey) continue;
    const npz = loadVid33Npz(w.video_id);
    if (!npz) continue;
    const kin = extractHumanWindowKinematics(npz.frames, w.start_frame, w.end_frame);
    if (!kin) continue;
    if (!windowsByPose.has(poseKey)) windowsByPose.set(poseKey, []);
    windowsByPose.get(poseKey).push({
      global_id: w.global_id,
      video_id: w.video_id,
      canonical_slug: w.canonical_slug,
      canonical_vi: w.canonical_vi,
      kin,
    });
  }

  const rig = createHeadlessRobotRig();
  const perSign = {};
  let sumShoulderErr = 0;
  let sumElbowErr = 0;
  let sumWristErr = 0;
  let sumHandOpenErr = 0;
  let totalValidWristFrames = 0;
  let totalCheckedFrames = 0;
  let totalTorsoClips = 0;
  let count = 0;

  for (const [poseKey, items] of [...windowsByPose.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const hShCurve = avgCurves(items.map((x) => x.kin.dominant.shCurve));
    const hElCurve = avgCurves(items.map((x) => x.kin.dominant.elCurve));
    const hLatCurve = avgCurves(items.map((x) => x.kin.dominant.latCurve));
    const hVertCurve = avgCurves(items.map((x) => x.kin.dominant.vertCurve));
    const hOpen = items.reduce((s, x) => s + x.kin.dominant.meanHandOpen, 0) / items.length;
    const twoHandedRatio = items.filter((x) => x.kin.twoHanded).length / items.length;

    const robot = sampleRobotPoseKinematics(rig, poseKey);

    const shoulderMaeDeg = curveMae(robot.shCurve, hShCurve);
    const elbowMaeDeg = curveMae(robot.elCurve, hElCurve);
    const meanAngularErrDeg = (shoulderMaeDeg + elbowMaeDeg) / 2;

    // 2D normalized wrist trajectory RMSE (lateral + vertical)
    let wrSqSum = 0;
    for (let i = 0; i < SAMPLE_STEPS; i++) {
      const dx = robot.latCurve[i] - hLatCurve[i];
      const dy = robot.vertCurve[i] - hVertCurve[i];
      wrSqSum += dx * dx + dy * dy;
    }
    const wristTrajRmse = Math.sqrt(wrSqSum / SAMPLE_STEPS);
    const handOpenMae = Math.abs(robot.meanHandOpen - hOpen);

    const hMeanSh = hShCurve.reduce((a, b) => a + b, 0) / SAMPLE_STEPS;
    const hMeanEl = hElCurve.reduce((a, b) => a + b, 0) / SAMPLE_STEPS;
    const hMeanLat = hLatCurve.reduce((a, b) => a + b, 0) / SAMPLE_STEPS;
    const hMeanVert = hVertCurve.reduce((a, b) => a + b, 0) / SAMPLE_STEPS;

    perSign[poseKey] = {
      matched_windows: items.length,
      corpus_slugs: [...new Set(items.map((x) => x.canonical_slug))],
      resolved_pose_key: robot.resolvedKey,
      human_two_handed_ratio: Number(twoHandedRatio.toFixed(2)),
      human_mean: {
        shoulder_deg: Number(hMeanSh.toFixed(2)),
        elbow_deg: Number(hMeanEl.toFixed(2)),
        wrist_lat_out: Number(hMeanLat.toFixed(3)),
        wrist_vert_up: Number(hMeanVert.toFixed(3)),
        hand_openness: Number(hOpen.toFixed(3)),
      },
      robot_mean: {
        shoulder_deg: Number(robot.meanShoulderDeg.toFixed(2)),
        elbow_deg: Number(robot.meanElbowDeg.toFixed(2)),
        wrist_lat_out: Number(robot.meanLatOut.toFixed(3)),
        wrist_vert_up: Number(robot.meanVertUp.toFixed(3)),
        hand_openness: Number(robot.meanHandOpen.toFixed(3)),
      },
      errors: {
        shoulder_mae_deg: Number(shoulderMaeDeg.toFixed(2)),
        elbow_mae_deg: Number(elbowMaeDeg.toFixed(2)),
        mean_angular_error_deg: Number(meanAngularErrDeg.toFixed(2)),
        wrist_trajectory_rmse: Number(wristTrajRmse.toFixed(4)),
        hand_openness_mae: Number(handOpenMae.toFixed(3)),
      },
      anatomical: {
        min_wrist_z: Number(robot.minWristZ.toFixed(4)),
        max_elbow_rot_x: Number(robot.maxElbowX.toFixed(4)),
        torso_clips: robot.torsoClipCount,
        valid_frames_pct: Number((((robot.totalFrames - robot.torsoClipCount) / robot.totalFrames) * 100).toFixed(2)),
      },
    };

    sumShoulderErr += shoulderMaeDeg;
    sumElbowErr += elbowMaeDeg;
    sumWristErr += wristTrajRmse;
    sumHandOpenErr += handOpenMae;
    totalCheckedFrames += robot.totalFrames;
    totalTorsoClips += robot.torsoClipCount;
    totalValidWristFrames += robot.totalFrames - robot.torsoClipCount;
    count++;
  }

  return {
    evaluated_at: new Date().toISOString(),
    corpus_source: 'data/processed/local_33_videos_captions.json + data/interim/vid33/*.npz',
    matched_signs_count: count,
    matched_windows_count: [...windowsByPose.values()].reduce((s, a) => s + a.length, 0),
    sample_steps_per_sign: SAMPLE_STEPS,
    summary: {
      mean_shoulder_error_deg: Number((sumShoulderErr / Math.max(1, count)).toFixed(2)),
      mean_elbow_error_deg: Number((sumElbowErr / Math.max(1, count)).toFixed(2)),
      mean_angular_error_deg: Number(((sumShoulderErr + sumElbowErr) / Math.max(1, 2 * count)).toFixed(2)),
      mean_wrist_trajectory_rmse: Number((sumWristErr / Math.max(1, count)).toFixed(4)),
      mean_hand_openness_mae: Number((sumHandOpenErr / Math.max(1, count)).toFixed(3)),
      anatomical_validity_pct: Number(((totalValidWristFrames / Math.max(1, totalCheckedFrames)) * 100).toFixed(2)),
      total_torso_clips: totalTorsoClips,
      total_checked_frames: totalCheckedFrames,
    },
    per_sign: perSign,
  };
}

// CLI entrypoint
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  const modeArg = process.argv.find((a) => a.startsWith('--snapshot='));
  const snapshot = modeArg ? modeArg.split('=')[1] : 'after';

  const current = evaluateRobotVsHuman();
  let report = {};
  if (fs.existsSync(REPORT_PATH)) {
    try {
      report = JSON.parse(fs.readFileSync(REPORT_PATH, 'utf8'));
    } catch {
      report = {};
    }
  }

  if (snapshot === 'before') {
    report = {
      schema_version: '1.0',
      before_calibration: current,
      after_calibration: report.after_calibration || null,
    };
  } else {
    report.schema_version = '1.0';
    report.after_calibration = current;
    if (report.before_calibration) {
      const b = report.before_calibration.summary;
      const a = current.summary;
      report.improvement = {
        mean_angular_error_deg_delta: Number((a.mean_angular_error_deg - b.mean_angular_error_deg).toFixed(2)),
        mean_angular_error_reduction_pct: Number((((b.mean_angular_error_deg - a.mean_angular_error_deg) / Math.max(1e-6, b.mean_angular_error_deg)) * 100).toFixed(2)),
        shoulder_error_deg_delta: Number((a.mean_shoulder_error_deg - b.mean_shoulder_error_deg).toFixed(2)),
        elbow_error_deg_delta: Number((a.mean_elbow_error_deg - b.mean_elbow_error_deg).toFixed(2)),
        wrist_trajectory_rmse_delta: Number((a.mean_wrist_trajectory_rmse - b.mean_wrist_trajectory_rmse).toFixed(4)),
        wrist_trajectory_reduction_pct: Number((((b.mean_wrist_trajectory_rmse - a.mean_wrist_trajectory_rmse) / Math.max(1e-6, b.mean_wrist_trajectory_rmse)) * 100).toFixed(2)),
        anatomical_validity_before_pct: b.anatomical_validity_pct,
        anatomical_validity_after_pct: a.anatomical_validity_pct,
        torso_clips_after: a.total_torso_clips,
      };
    }
  }

  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');

  console.log(`\n=== Robot-vs-Human Calibration (${snapshot.toUpperCase()}) ===`);
  console.log(`Matched signs: ${current.matched_signs_count} (${current.matched_windows_count} human windows from 33-video corpus)`);
  console.log('Summary:', JSON.stringify(current.summary, null, 2));
  if (report.improvement) {
    console.log('Improvement:', JSON.stringify(report.improvement, null, 2));
  }
  console.log('\nPer-sign breakdown (human -> robot | angErr deg | wristRMSE | minZ):');
  for (const [k, v] of Object.entries(current.per_sign)) {
    console.log(
      `  ${k.padEnd(16)} (${String(v.matched_windows).padStart(2)}w) ` +
      `sh: ${String(v.human_mean.shoulder_deg).padStart(5)}->${String(v.robot_mean.shoulder_deg).padStart(5)} ` +
      `el: ${String(v.human_mean.elbow_deg).padStart(5)}->${String(v.robot_mean.elbow_deg).padStart(5)} ` +
      `lat: ${String(v.human_mean.wrist_lat_out).padStart(6)}->${String(v.robot_mean.wrist_lat_out).padStart(6)} ` +
      `vert: ${String(v.human_mean.wrist_vert_up).padStart(6)}->${String(v.robot_mean.wrist_vert_up).padStart(6)} ` +
      `| angErr=${String(v.errors.mean_angular_error_deg).padStart(5)}° ` +
      `wrRMSE=${String(v.errors.wrist_trajectory_rmse).padStart(6)} ` +
      `minZ=${v.anatomical.min_wrist_z}`
    );
  }
}
