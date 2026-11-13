/**
 * MouthShapeInference: Web Runtime ONNX Inference Engine cho Speech Tutor
 * Nhận diện 12 nguyên âm tiếng Việt và 6 trạng thái khẩu hình từ chuỗi 15 frames x 40 tọa độ môi
 * Tối ưu hóa On-device 60 FPS cho người Điếc luyện phát âm và trợ thính
 */

export const VIETNAMESE_VOWELS = [
  'a', 'ă', 'â', 'e', 'ê', 'i', 'o', 'ô', 'ơ', 'u', 'ư', 'y'
];

export const MOUTH_SHAPE_CLASSES = [
  'OPEN_WIDE', 'ROUND_PUCKER', 'SPREAD_FLAT', 'LIP_CLOSED', 'LABIODENTAL', 'NEUTRAL_FLOW'
];

export function softmax(logits) {
  const n = logits.length;
  let maxVal = -Infinity;
  for (let i = 0; i < n; i++) {
    if (logits[i] > maxVal) maxVal = logits[i];
  }
  const exp = new Float32Array(n);
  let sum = 0.0;
  for (let i = 0; i < n; i++) {
    const val = Math.exp(logits[i] - maxVal);
    exp[i] = val;
    sum += val;
  }
  for (let i = 0; i < n; i++) {
    exp[i] /= sum;
  }
  return exp;
}

export class MouthShapeInference {
  constructor(options = {}) {
    this.sequenceLength = options.sequenceLength || 15;
    this.featureDim = options.featureDim || 40;
    this.vowels = options.vowels || VIETNAMESE_VOWELS;
    this.shapes = options.shapes || MOUTH_SHAPE_CLASSES;

    this.session = null;
    this.ort = options.ort || (typeof window !== 'undefined' ? window.ort : null);
    this.modelPath = options.modelPath || '/models/mouthnet_int8.onnx';
  }

  async loadModel(modelPath = this.modelPath, ortOverride = null) {
    const ort = ortOverride || this.ort;
    if (!ort || !ort.InferenceSession) {
      console.warn('[MouthShapeInference] ONNX Runtime chưa sẵn sàng. Dùng chế độ Fallback.');
      return false;
    }

    try {
      this.session = await ort.InferenceSession.create(modelPath, {
        executionProviders: ['wasm', 'webgl', 'cpu'],
      });
      this.modelPath = modelPath;
      return true;
    } catch (err) {
      console.error('[MouthShapeInference] Lỗi nạp mô hình:', err);
      return false;
    }
  }

  isReady() {
    return this.session !== null;
  }

  async predict(sequence) {
    if (!sequence || sequence.length !== this.sequenceLength) {
      throw new Error(`Kích thước chuỗi đầu vào không hợp lệ: Cần đúng ${this.sequenceLength} frames (hiện có: ${sequence ? sequence.length : 0})`);
    }

    const flatData = new Float32Array(this.sequenceLength * this.featureDim);
    for (let t = 0; t < this.sequenceLength; t++) {
      const frame = sequence[t];
      if (!frame || frame.length !== this.featureDim) {
        throw new Error(`Frame ${t} không đủ ${this.featureDim} đặc trưng.`);
      }
      for (let d = 0; d < this.featureDim; d++) {
        flatData[t * this.featureDim + d] = frame[d];
      }
    }

    let vowelLogits;
    let shapeLogits;
    let isFallback = false;

    if (this.session && this.session.run) {
      const tensor = this.ort && this.ort.Tensor
        ? new this.ort.Tensor('float32', flatData, [1, this.sequenceLength, this.featureDim])
        : { data: flatData, dims: [1, this.sequenceLength, this.featureDim], type: 'float32' };

      const output = await this.session.run({ lip_landmarks: tensor });
      vowelLogits = output.vowel_logits.data;
      shapeLogits = output.shape_logits.data;
    } else {
      isFallback = true;
      vowelLogits = new Float32Array(this.vowels.length).fill(0.1);
      vowelLogits[0] = 2.0; // Mặc định 'a'
      shapeLogits = new Float32Array(this.shapes.length).fill(0.1);
      shapeLogits[0] = 2.0; // Mặc định 'OPEN_WIDE'
    }

    const vowelProbs = softmax(vowelLogits);
    const shapeProbs = softmax(shapeLogits);

    let maxVowelIdx = 0;
    for (let i = 1; i < vowelProbs.length; i++) {
      if (vowelProbs[i] > vowelProbs[maxVowelIdx]) maxVowelIdx = i;
    }

    let maxShapeIdx = 0;
    for (let i = 1; i < shapeProbs.length; i++) {
      if (shapeProbs[i] > shapeProbs[maxShapeIdx]) maxShapeIdx = i;
    }

    const indexedVowels = Array.from(vowelProbs).map((prob, idx) => ({
      vowel: this.vowels[idx],
      prob: Number(prob.toFixed(4)),
    }));
    indexedVowels.sort((a, b) => b.prob - a.prob);

    return {
      vowel: this.vowels[maxVowelIdx],
      vowelIndex: maxVowelIdx,
      vowelConfidence: Number(vowelProbs[maxVowelIdx].toFixed(4)),
      shape: this.shapes[maxShapeIdx],
      shapeIndex: maxShapeIdx,
      shapeConfidence: Number(shapeProbs[maxShapeIdx].toFixed(4)),
      topVowels: indexedVowels.slice(0, 3),
      isFallback,
    };
  }
}
