/**
 * EssentialVisionInference: Web Runtime ONNX Inference Engine cho Blind Assist
 * Nhận diện 6 mệnh giá tiền Polymer VN (10k-500k) và 20 vật thể thiết yếu FPV (vạch qua đường, chướng ngại vật, đồ dùng)
 * Tích hợp đọc kết quả bằng giọng nói (TTS) và hỗ trợ định hướng không gian cho người khiếm thị
 */

export const POLYMER_AND_OBJECT_26_CLASSES = [
  // 6 Mệnh giá tiền Polymer Việt Nam (0 - 5)
  'vnd_10k', 'vnd_20k', 'vnd_50k', 'vnd_100k', 'vnd_200k', 'vnd_500k',
  // 20 Vật thể & Dấu hiệu đời sống cho người khiếm thị (6 - 25)
  'crosswalk', 'obstacle', 'traffic_light_red', 'traffic_light_green', 'door',
  'stairs', 'chair', 'table', 'water_bottle', 'cup',
  'spoon', 'plate', 'smartphone', 'laptop', 'medicine_bottle',
  'keys', 'wallet', 'cane', 'bus_stop', 'elevator_button'
];

export const CURRENCY_VALUES = {
  'vnd_10k': 10000,
  'vnd_20k': 20000,
  'vnd_50k': 50000,
  'vnd_100k': 100000,
  'vnd_200k': 200000,
  'vnd_500k': 500000,
};

// Phase 3: nguong tin cay toi thieu cho ket qua VisionNet. Fallback mac dinh vnd_10k chi dat confidence softmax ~0.21 nen khong dat nguong nay.
export const ESSENTIAL_VISION_MIN_CONFIDENCE = 0.5;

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

export class EssentialVisionInference {
  constructor(options = {}) {
    this.classes = options.classes || POLYMER_AND_OBJECT_26_CLASSES;
    this.numClasses = this.classes.length;
    this.inputDim = options.inputDim || 32;

    this.session = null;
    this.ort = options.ort || (typeof window !== 'undefined' ? window.ort : null);
    this.modelPath = options.modelPath || '/models/visionnet_int8.onnx';
  }

  async loadModel(modelPath = this.modelPath, ortOverride = null) {
    const ort = ortOverride || this.ort;
    if (!ort || !ort.InferenceSession) {
      console.warn('[EssentialVisionInference] ONNX Runtime chưa sẵn sàng. Dùng chế độ Fallback.');
      return false;
    }

    try {
      this.session = await ort.InferenceSession.create(modelPath, {
        executionProviders: ['wasm', 'webgl', 'cpu'],
      });
      this.modelPath = modelPath;
      return true;
    } catch (err) {
      console.error('[EssentialVisionInference] Lỗi nạp mô hình:', err);
      return false;
    }
  }

  isReady() {
    return this.session !== null;
  }

  async predict(features) {
    if (!features || features.length !== this.inputDim) {
      throw new Error(`Độ dài vector đặc trưng không hợp lệ: Cần đúng ${this.inputDim} chiều (hiện có: ${features ? features.length : 0})`);
    }

    let flatArray;
    if (features instanceof Float32Array) {
      flatArray = features;
    } else {
      flatArray = new Float32Array(features);
    }

    let logits;
    let isFallback = false;

    if (this.session && this.session.run) {
      const tensor = this.ort && this.ort.Tensor
        ? new this.ort.Tensor('float32', flatArray, [1, this.inputDim])
        : { data: flatArray, dims: [1, this.inputDim], type: 'float32' };

      const output = await this.session.run({ vision_features: tensor });
      logits = output.object_currency_logits.data;
    } else {
      isFallback = true;
      logits = new Float32Array(this.numClasses).fill(0.1);
      logits[0] = 2.0; // Mặc định 'vnd_10k'
    }

    const probs = softmax(logits);

    let maxIdx = 0;
    for (let i = 1; i < probs.length; i++) {
      if (probs[i] > probs[maxIdx]) maxIdx = i;
    }

    const chosenLabel = this.classes[maxIdx];
    const isCurrency = chosenLabel.startsWith('vnd_');
    const currencyValue = isCurrency ? CURRENCY_VALUES[chosenLabel] || 0 : 0;

    const top3 = Array.from(probs)
      .map((prob, idx) => ({
        label: this.classes[idx],
        classIndex: idx,
        prob: Number(prob.toFixed(4)),
        isCurrency: this.classes[idx].startsWith('vnd_'),
      }))
      .sort((a, b) => b.prob - a.prob)
      .slice(0, 3);

    return {
      label: chosenLabel,
      classIndex: maxIdx,
      confidence: Number(probs[maxIdx].toFixed(4)),
      isCurrency,
      currencyValue,
      top3,
      isFallback,
      reliable: !isFallback && probs[maxIdx] >= ESSENTIAL_VISION_MIN_CONFIDENCE,
    };
  }
}
