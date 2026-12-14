/**
 * Create a minimal VRM humanoid model programmatically
 * Usage: node scripts/data/create-vrm-model.mjs
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as THREE from 'three';
import { VRM } from '@pixiv/three-vrm';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VRM_DIR = path.join(__dirname, '..', '..', 'public', 'models', 'avatar', 'vrm');
const VRM_PATH = path.join(VRM_DIR, 'base.vrm');

async function createMinimalVRM() {
  console.log('Creating minimal VRM humanoid model...');
  
  const scene = new THREE.Scene();
  const humanoidRoot = createHumanoidSkeleton();
  scene.add(humanoidRoot);
  
  const bodyMesh = createBodyMesh();
  humanoidRoot.add(bodyMesh);
  
  console.log('Generating VRM...');
  const vrm = await VRM.from(scene);
  
  console.log('Humanoid bones mapped:', Object.keys(vrm.humanoid.humanBones).length);
  console.log('Blendshapes available:', Object.keys(vrm.blendShapeProxy?.blendShapeMap || {}).length);
  
  console.log('Exporting to VRM...');
  const exporter = new GLTFExporter();
  
  const glbArrayBuffer = await new Promise((resolve, reject) => {
    exporter.parse(vrm.scene, (gltf) => {
      addVRMExtensions(gltf, vrm);
      resolve(gltf);
    }, reject, { binary: true });
  });
  
  if (!fs.existsSync(VRM_DIR)) {
    fs.mkdirSync(VRM_DIR, { recursive: true });
  }
  
  fs.writeFileSync(VRM_PATH, Buffer.from(glbArrayBuffer));
  
  const stats = fs.statSync(VRM_PATH);
  const sizeMB = (stats.size / 1024 / 1024).toFixed(2);
  console.log(`\n✅ VRM model created: ${VRM_PATH} (${sizeMB} MB)`);
  
  if (stats.size > 4 * 1024 * 1024) {
    console.warn('⚠️ Model > 4MB - consider Draco compression for Android');
  }
}

function addVRMExtensions(gltf, vrm) {
  gltf.extensions = gltf.extensions || {};
  gltf.extensions.VRM = {
    specVersion: '1.0',
    meta: {
      title: 'SignCam Avatar',
      version: '1.0',
      author: 'SignCam',
      contactInformation: '',
      reference: '',
      texture: 0,
      allowedUserName: 'OnlyAuthor',
      violentUssageName: 'Disallow',
      sexualUssageName: 'Disallow',
      commercialUssageName: 'Disallow',
      otherPermissionUrl: '',
      licenseName: 'CC0',
      otherLicenseUrl: ''
    },
    humanoid: vrm.humanoid.toJSON(),
    firstPerson: vrm.firstPerson?.toJSON() || {},
    blendShapeMaster: vrm.blendShapeProxy?.toJSON() || {},
    lookAt: vrm.lookAt?.toJSON() || {},
    springBone: vrm.springBoneManager?.toJSON() || {},
    expression: vrm.expressionManager?.toJSON() || {},
    nodeConstraints: vrm.nodeConstraintManager?.toJSON() || {},
  };
}

function createHumanoidSkeleton() {
  const root = new THREE.Group();
  
  function createBone(name, y = 0) {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.y = y;
    return bone;
  }
  
  const hips = createBone('hips', 0);
  const spine = createBone('spine', 0.15);
  const chest = createBone('chest', 0.15);
  const upperChest = createBone('upperChest', 0.1);
  const neck = createBone('neck', 0.1);
  const head = createBone('head', 0.12);
  
  hips.add(spine);
  spine.add(chest);
  chest.add(upperChest);
  upperChest.add(neck);
  neck.add(head);
  
  // Left arm
  const leftShoulder = createBone('leftShoulder', 0);
  const leftUpperArm = createBone('leftUpperArm', -0.2);
  const leftLowerArm = createBone('leftLowerArm', -0.18);
  const leftHand = createBone('leftHand', -0.08);
  
  leftShoulder.add(leftUpperArm);
  leftUpperArm.add(leftLowerArm);
  leftLowerArm.add(leftHand);
  
  // Right arm
  const rightShoulder = createBone('rightShoulder', 0);
  const rightUpperArm = createBone('rightUpperArm', -0.2);
  const rightLowerArm = createBone('rightLowerArm', -0.18);
  const rightHand = createBone('rightHand', -0.08);
  
  rightShoulder.add(rightUpperArm);
  rightUpperArm.add(rightLowerArm);
  rightLowerArm.add(rightHand);
  
  // Left leg
  const leftUpperLeg = createBone('leftUpperLeg', -0.3);
  const leftLowerLeg = createBone('leftLowerLeg', -0.25);
  const leftFoot = createBone('leftFoot', -0.1);
  const leftToes = createBone('leftToes', -0.05);
  
  // Right leg
  const rightUpperLeg = createBone('rightUpperLeg', -0.3);
  const rightLowerLeg = createBone('rightLowerLeg', -0.25);
  const rightFoot = createBone('rightFoot', -0.1);
  const rightToes = createBone('rightToes', -0.05);
  
  hips.add(spine);
  spine.add(chest);
  chest.add(upperChest);
  upperChest.add(neck);
  neck.add(head);
  
  chest.add(leftShoulder);
  leftShoulder.add(leftUpperArm);
  leftUpperArm.add(leftLowerArm);
  leftLowerArm.add(leftHand);
  
  chest.add(rightShoulder);
  rightShoulder.add(rightUpperArm);
  rightUpperArm.add(rightLowerArm);
  rightLowerArm.add(rightHand);
  
  hips.add(leftUpperLeg);
  leftUpperLeg.add(leftLowerLeg);
  leftLowerLeg.add(leftFoot);
  leftFoot.add(leftToes);
  
  hips.add(rightUpperLeg);
  rightUpperLeg.add(rightLowerLeg);
  rightLowerLeg.add(rightFoot);
  rightFoot.add(rightToes);
  
  root.add(hips);
  
  return root;
}

function createBodyMesh() {
  const geometry = new THREE.CapsuleGeometry(0.15, 0.8, 8, 16);
  const material = new THREE.MeshStandardMaterial({
    color: 0x888888,
    roughness: 0.8,
    metalness: 0.1,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = 0.4;
  return mesh;
}

async function main() {
  try {
    const VRM_DIR = path.join(__dirname, '..', '..', 'public', 'models', 'avatar', 'vrm');
    const VRM_PATH = path.join(VRM_DIR, 'base.vrm');
    
    if (!fs.existsSync(VRM_DIR)) {
      fs.mkdirSync(VRM_DIR, { recursive: true });
    }
    
    await createMinimalVRM();
    
  } catch (error) {
    console.error('❌ Failed:', error.message);
    process.exit(1);
  }
}

main();