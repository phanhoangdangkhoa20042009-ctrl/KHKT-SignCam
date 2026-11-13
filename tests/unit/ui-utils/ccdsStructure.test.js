import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Cookiecutter Data Science (CCDS) Structure & Artifacts Audit', () => {
  const rootDir = path.resolve(process.cwd());

  it('xác thực thư mục data/ đầy đủ 4 tầng chuẩn CCDS', () => {
    const rawPath = path.join(rootDir, 'data', 'raw', 'sample_sign_raw_landmarks.json');
    const interimPath = path.join(rootDir, 'data', 'interim', 'normalized_gestures.json');
    const processedPath = path.join(rootDir, 'data', 'processed', 'baseline_vsl_vocabulary.json');
    const externalPath = path.join(rootDir, 'data', 'external', 'mediapipe_landmarks_spec.json');

    expect(fs.existsSync(rawPath)).toBe(true);
    expect(fs.existsSync(interimPath)).toBe(true);
    expect(fs.existsSync(processedPath)).toBe(true);
    expect(fs.existsSync(externalPath)).toBe(true);

    const rawData = JSON.parse(fs.readFileSync(rawPath, 'utf-8'));
    expect(rawData.samples.length).toBeGreaterThan(0);

    const processedData = JSON.parse(fs.readFileSync(processedPath, 'utf-8'));
    expect(processedData.numClasses).toBe(15);
    expect(processedData.classes.length).toBe(15);
  });

  it('xác thực models/model_registry.json quản lý đủ 5 mô hình Edge-AI', () => {
    const registryPath = path.join(rootDir, 'models', 'model_registry.json');
    expect(fs.existsSync(registryPath)).toBe(true);

    const registry = JSON.parse(fs.readFileSync(registryPath, 'utf-8'));
    expect(registry.models.length).toBe(5);

    const modelNames = registry.models.map(m => m.name);
    expect(modelNames).toContain('hand_landmarker');
    expect(modelNames).toContain('pose_landmarker');
    expect(modelNames).toContain('face_landmarker');
    expect(modelNames).toContain('gesture_recognizer');
    expect(modelNames).toContain('efficientdet_lite0');
  });

  it('xác thực notebooks/ chứa 3 sổ tay nghiên cứu đánh số thứ tự', () => {
    const nb1 = path.join(rootDir, 'notebooks', '01_dtw_clustering_exploration.ipynb');
    const nb2 = path.join(rootDir, 'notebooks', '02_speech_viseme_evaluation.ipynb');
    const nb3 = path.join(rootDir, 'notebooks', '03_primary_signer_pose_affinity.ipynb');

    expect(fs.existsSync(nb1)).toBe(true);
    expect(fs.existsSync(nb2)).toBe(true);
    expect(fs.existsSync(nb3)).toBe(true);
  });

  it('xác thực reports/figures/ chứa đầy đủ sơ đồ phần cứng và screenshots giao diện', () => {
    const figuresDir = path.join(rootDir, 'reports', 'figures');
    expect(fs.existsSync(figuresDir)).toBe(true);

    const files = fs.readdirSync(figuresDir);
    expect(files.some(f => f.includes('schematic'))).toBe(true);
    expect(files.some(f => f.includes('bright_theme'))).toBe(true);
    expect(files.length).toBeGreaterThanOrEqual(9);
  });

  it('xác thực package Python src/khkt_signcam/ đầy đủ các modules tái sử dụng', () => {
    const pkgDir = path.join(rootDir, 'src', 'khkt_signcam');
    expect(fs.existsSync(path.join(pkgDir, '__init__.py'))).toBe(true);
    expect(fs.existsSync(path.join(pkgDir, 'config.py'))).toBe(true);
    expect(fs.existsSync(path.join(pkgDir, 'data', 'make_dataset.py'))).toBe(true);
    expect(fs.existsSync(path.join(pkgDir, 'features', 'dtw_clustering.py'))).toBe(true);
    expect(fs.existsSync(path.join(pkgDir, 'models', 'predict_model.py'))).toBe(true);
    expect(fs.existsSync(path.join(pkgDir, 'utils', 'pose_affinity.py'))).toBe(true);
  });
});
