/**
 * AudioMelInference: Web Runtime ONNX Inference Engine cho Audio DSP
 * Nhận diện 15 nhóm âm thanh môi trường & y tế trẻ em từ Log-Mel Spectrogram (1 x 128 x 64)
 * Tự động gắn cờ cảnh báo khẩn cấp (Emergency Alert) và hỗ trợ rung xúc giác (Haptic)
 */

export const AUDIO_15_CLASSES = [
  'siren', 'fire_alarm', 'car_horn', 'glass_break', 'dog_bark',
  'door_knock', 'footsteps', 'rain', 'thunder', 'speech',
  'cry_hunger', 'cry_pain', 'cry_tired', 'cry_burp', 'cry_belly_pain'
];

export const EMERGENCY_CLASSES = new Set([
  'siren', 'fire_alarm', 'car_horn', 'glass_break', 'cry_pain'
]);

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

export class AudioMelInference {
  constructor(options = {}) {
    this.classes = options.classes || AUDIO_15_CLASSES;
    this.numClasses = this.classes.length;
    this.freqBins = options.freqBins || 128;
    this.timeSteps = options.timeSteps || 64;
    this.totalElements = this.freqBins * this.timeSteps; // 8192

    this.session = null;
    this.ort = options.ort || (typeof window !== 'undefined' ? window.ort : null);
    this.modelPath = options.modelPath || '/models/audionet_int8.onnx';
  }

  async loadModel(modelPath = this.modelPath, ortOverride = null) {
    const ort = ortOverride || this.ort;
    if (!ort || !ort.InferenceSession) {
      console.warn('[AudioMelInference] ONNX Runtime chưa sẵn sàng. Dùng chế độ Fallback.');
      return false;
    }

    try {
      this.session = await ort.InferenceSession.create(modelPath, {
        executionProviders: ['wasm', 'webgl', 'cpu'],
      });
      this.modelPath = modelPath;
      return true;
    } catch (err) {
      console.error('[AudioMelInference] Lỗi nạp mô hình:', err);
      return false;
    }
  }

  isReady() {
    return this.session !== null;
  }

  async predict(spectrogramData) {
    if (!spectrogramData || spectrogramData.length !== this.totalElements) {
      throw new Error(`Kích thước phổ âm thanh không hợp lệ: Cần đúng ${this.totalElements} giá trị (${this.freqBins}x${this.timeSteps})`);
    }

    let flatArray;
    if (spectrogramData instanceof Float32Array) {
      flatArray = spectrogramData;
    } else {
      flatArray = new Float32Array(spectrogramData);
    }

    let logits;
    let isFallback = false;

    if (this.session && this.session.run) {
      const tensor = this.ort && this.ort.Tensor
        ? new this.ort.Tensor('float32', flatArray, [1, 1, this.freqBins, this.timeSteps])
        : { data: flatArray, dims: [1, 1, this.freqBins, this.timeSteps], type: 'float32' };

      const output = await this.session.run({ audio_spectrogram: tensor });
      logits = output.class_logits.data;
    } else {
      isFallback = true;
      logits = new Float32Array(this.numClasses).fill(0.1);
      logits[0] = 2.0; // Mặc định 'siren'
    }

    const probs = softmax(logits);

    let maxIdx = 0;
    for (let i = 1; i < probs.length; i++) {
      if (probs[i] > probs[maxIdx]) maxIdx = i;
    }

    const top3 = Array.from(probs)
      .map((prob, idx) => ({
        className: this.classes[idx],
        classIndex: idx,
        prob: Number(prob.toFixed(4)),
      }))
      .sort((a, b) => b.prob - a.prob)
      .slice(0, 3);

    const chosenClass = this.classes[maxIdx];
    const isEmergency = EMERGENCY_CLASSES.has(chosenClass);

    return {
      className: chosenClass,
      classIndex: maxIdx,
      confidence: Number(probs[maxIdx].toFixed(4)),
      isEmergency,
      top3,
      isFallback,
    };
  }
}
