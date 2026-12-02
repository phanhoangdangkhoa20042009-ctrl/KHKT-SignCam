const fs = require('fs');

const part1 = `/**
 * VRMAvatarEngine: VRM 1.0 Humanoid Avatar Engine (standalone implementation)
 * Provides the interface expected by signAvatar.js
 * Uses Three.js directly for rendering a simple humanoid avatar
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const POSE_DURATION = 1.7;
const POSE_ALIASES = {
  'ok': 'tuyet_voi', 'tuyet_voi': 'tuyet_voi', 'thumb_up': 'dong_y', 'dong_y': 'dong_y', 'like': 'dong_y',
  'thumb_down': 'khong_dong_y', 'khong_dong_y': 'khong_dong_y', 'iloveyou': 'yeu_thuong', 'ily': 'yeu_thuong',
  'yeu_thuong': 'yeu_thuong', 'yeu_ban': 'yeu_thuong', 'toi_yeu_ban': 'yeu_thuong', 'call_me': 'khoe_khong',
  'can_nuoc': 'uong_nuoc', 'uong_nuoc': 'uong_nuoc', 'doi_bung': 'doi_bung', 'an_com': 'doi_bung', 'muon_an': 'doi_bung',
  'xinchao': 'chao_ban', 'xin chao': 'chao_ban', 'chao': 'chao_ban', 'xin_chao': 'chao_ban', 'hello': 'chao_ban',
  'chao_ban': 'chao_ban', 'camon': 'cam_on', 'cam on': 'cam_on', 'cam_on': 'cam_on', 'thank_you': 'cam_on',
  'thanks': 'cam_on', 'xinloi': 'xin_loi', 'xin loi': 'xin_loi', 'xin_loi': 'xin_loi', 'sorry': 'xin_loi',
  'tambiet': 'tam_biet', 'tam biet': 'tam_biet', 'tam_biet': 'tam_biet', 'goodbye': 'tam_biet', 'bye': 'tam_biet',
  'khoe_khong': 'khoe_khong', 'bankhoekhong': 'khoe_khong', 'ten_gi': 'ten_gi', 'tentoi': 'ten_gi',
  'rat_vui': 'rat_vui', 'ratvui': 'rat_vui', 've_sinh': 've_sinh', 'toilet': 've_sinh', 'wc': 've_sinh',
  'nghi_ngoi': 'nghi_ngoi', 'di_ngu': 'nghi_ngoi', 'sleep': 'nghi_ngoi', 'troi_nong': 'troi_nong',
  'hot': 'troi_nong', 'troi_lanh': 'troi_lanh', 'cold': 'troi_lanh', 'giup_do': 'giup_do', 'giupdo': 'giup_do',
  'can giup': 'giup_do', 'help': 'giup_do', 'cuu_toi': 'cuu_toi', 'cuutoi': 'cuu_toi', 'sos': 'cuu_toi',
  'dau_met': 'dau_met', 'dau_dau': 'dau_met', 'daumet': 'dau_met', 'sick': 'dau_met', 'uong_thuoc': 'uong_thuoc',
  'medicine': 'uong_thuoc', 'di_benh_vien': 'di_benh_vien', 'hospital': 'di_benh_vien', 'o_dau': 'o_dau',
  'where': 'o_dau', 'bao_nhieu_tien': 'bao_nhieu_tien', 'price': 'bao_nhieu_tien', 'dung_lai': 'dung_lai',
  'stop': 'dung_lai', 'co_len': 'co_len', 'fighting': 'co_len', 'binh_tinh': 'binh_tinh', 'calm': 'binh_tinh', 'bo_oi': 'bo_oi'
};

const POSE_DEFINITIONS = {
  chao_ban: { rShoulder: [-1.42, 0.18, -0.68], rUpperArm: [1.52, -0.10, 0], rLowerArm: [0.12, 0.04, 0], wave: 0.28 },
  cam_on: { rShoulder: [-0.82, 0.18, -0.38], rUpperArm: [1.78, 0, 0], rLowerArm: [-0.25, 0, 0], reach: 0.88 },
  xin_loi: { rShoulder: [-0.58, 0.28, -0.32], rUpperArm: [1.48, 0, 0], rLowerArm: [0.2, 0, 0], circle: true },
  tam_biet: { rShoulder: [-1.12, 0.10, -0.68], rUpperArm: [1.42, 0, 0], rLowerArm: [0, 0, 0], flap: 0.82 },
  khoe_khong: { rShoulder: [-0.82, 0.22, -0.32], rUpperArm: [1.28, 0, 0], lShoulder: [-0.82, -0.22, 0.32], lUpperArm: [1.28, 0, 0] },
  ten_gi: { rShoulder: [-0.78, 0.12, -0.32], rUpperArm: [1.32, 0, 0], rLowerArm: [0, 0, 0], finger: 1 },
  rat_vui: { rShoulder: [-0.72, 0.32, -0.18], rUpperArm: [1.48, 0, 0], lShoulder: [-0.72, -0.32, 0.18], lUpperArm: [1.48, 0, 0], clap: true },
  doi_bung: { rShoulder: [-0.72, 0.24, -0.28], rUpperArm: [1.68, 0, 0], rLowerArm: [-0.18, 0, 0], eat: 0.55 },
  uong_nuoc: { rShoulder: [-0.82, 0.22, -0.28], rUpperArm: [1.88, 0, 0], tip: 0.65 },
  yeu_thuong: { rShoulder: [-0.82, 0.12, -0.42], rUpperArm: [1.28, 0, 0], fingers: [0, 0, 1.35, 1.35, 0] },
  dong_y: { rShoulder: [-0.62, 0.12, -0.38], rUpperArm: [1.38, 0.18, 0], rLowerArm: [0, 0, 0], thumb: -0.32, fingers: 1.3 },
  khong_dong_y: { rShoulder: [-0.62, 0.12, -0.38], rUpperArm: [1.38, 0, 0], rLowerArm: [Math.PI, 0, 0], thumb: -0.32, fingers: 1.3 },
  tuyet_voi: { rShoulder: [-0.72, 0.18, -0.48], rUpperArm: [1.32, 0, 0], rLowerArm: [0, 0, 0], thumb: 0.82, index: 0.82, fingers: 0.05 },
  giup_do: { rShoulder: [-0.55, 0.25, -0.25], rUpperArm: [1.55, 0, 0], lShoulder: [-0.50, -0.20, 0.20], lUpperArm: [1.50, 0, 0], lift: 1.25 },
  cuu_toi: { rShoulder: [-1.18, 0.28, -0.42], rUpperArm: [1.48, 0, 0], lShoulder: [-1.18, -0.28, 0.42], lUpperArm: [1.48, 0, 0], wave: 0.12 },
  dau_met: { rShoulder: [-1.08, 0.28, -0.32], rUpperArm: [1.82, 0, 0], rLowerArm: [-0.25, 0, 0] }
};

const DEFAULT_ARM = {
  rShoulder: [-0.15, 0.04, -0.16], rUpperArm: [0.38, -0.05, 0.02], rLowerArm: [0.06, 0.08, 0],
  lShoulder: [-0.15, -0.04, 0.16], lUpperArm: [0.38, 0.05, -0.02], lLowerArm: [0.06, -0.08, 0]
};

export class VRMAvatarEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.vrm = null;
    this.loaded = false;
    this.playing = false;
    this.poseKey = null;
    this.poseProgress = 0;
    this.sequenceQueue = [];
    this.sequenceIndex = 0;
    this.onWordChange = null;
    this.onComplete = null;
    this.rafId = null;
    this.lastTime = 0;
    this.bones = {};
    this.modelPath = '/models/avatar/vrm/base.vrm';
  }
`;

fs.writeFileSync('src/avatar/VRMAvatarEngine.js', part1);
console.log('Part 1 written');