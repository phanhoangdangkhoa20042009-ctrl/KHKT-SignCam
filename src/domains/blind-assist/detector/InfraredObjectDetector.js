/**
 * InfraredObjectDetector
 * Bộ nhận diện vật thể dành riêng cho camera thị giác máy tính và camera hồng ngoại (NoIR 850nm).
 * Hỗ trợ nhận diện con người, xe cộ, động vật và các chướng ngại vật phổ biến.
 * Tích hợp MediaPipe Vision Tasks ObjectDetector với bộ dịch nhãn tiếng Việt & biểu tượng trực quan.
 */
import { ObjectDetector, FilesetResolver } from '@mediapipe/tasks-vision';

// Từ điển nhãn nhận diện tiếng Việt và icon tương ứng
export const OBJECT_LABELS_VN = {
  person: { name: 'Người đi bộ', icon: '🚶', category: 'human', dangerWeight: 1.0 },
  car: { name: 'Ô tô', icon: '🚗', category: 'vehicle', dangerWeight: 1.8 },
  motorcycle: { name: 'Xe máy', icon: '🏍️', category: 'vehicle', dangerWeight: 1.6 },
  bicycle: { name: 'Xe đạp', icon: '🚲', category: 'vehicle', dangerWeight: 1.2 },
  bus: { name: 'Xe buýt', icon: '🚌', category: 'vehicle', dangerWeight: 2.2 },
  truck: { name: 'Xe tải', icon: '🚚', category: 'vehicle', dangerWeight: 2.5 },
  dog: { name: 'Chó / Thú cưng', icon: '🐕', category: 'animal', dangerWeight: 1.1 },
  cat: { name: 'Mèo', icon: '🐈', category: 'animal', dangerWeight: 0.8 },
  horse: { name: 'Ngựa', icon: '🐎', category: 'animal', dangerWeight: 1.5 },
  chair: { name: 'Ghế ngồi', icon: '🪑', category: 'obstacle', dangerWeight: 0.9 },
  couch: { name: 'Sofa / Băng ghế', icon: '🛋️', category: 'obstacle', dangerWeight: 1.0 },
  bench: { name: 'Ghế đá công viên', icon: '🪑', category: 'obstacle', dangerWeight: 1.0 },
  'dining table': { name: 'Bàn ăn / Bàn làm việc', icon: '🪵', category: 'obstacle', dangerWeight: 0.9 },
  table: { name: 'Bàn', icon: '🪵', category: 'obstacle', dangerWeight: 0.9 },
  bed: { name: 'Giường ngủ', icon: '🛏️', category: 'obstacle', dangerWeight: 0.9 },
  'traffic light': { name: 'Đèn giao thông', icon: '🚦', category: 'traffic', dangerWeight: 0.7 },
  'stop sign': { name: 'Biển dừng lại', icon: '🛑', category: 'traffic', dangerWeight: 0.8 },
  'fire hydrant': { name: 'Trụ cứu hỏa / Cột sắt', icon: '💈', category: 'obstacle', dangerWeight: 1.3 },
  'potted plant': { name: 'Chậu cây cảnh', icon: '🪴', category: 'obstacle', dangerWeight: 0.9 },
  bottle: { name: 'Chai nước', icon: '🍾', category: 'item', dangerWeight: 0.4 },
  cup: { name: 'Ly / Tách uống nước', icon: '☕', category: 'item', dangerWeight: 0.4 },
  'cell phone': { name: 'Điện thoại di động', icon: '📱', category: 'item', dangerWeight: 0.3 },
  phone: { name: 'Điện thoại', icon: '📱', category: 'item', dangerWeight: 0.3 },
  laptop: { name: 'Máy tính xách tay', icon: '💻', category: 'item', dangerWeight: 0.5 },
  mouse: { name: 'Chuột máy tính', icon: '🖱️', category: 'item', dangerWeight: 0.3 },
  keyboard: { name: 'Bàn phím', icon: '⌨️', category: 'item', dangerWeight: 0.4 },
  book: { name: 'Quyển sách / Vở', icon: '📖', category: 'item', dangerWeight: 0.3 },
  clock: { name: 'Đồng hồ', icon: '⏰', category: 'item', dangerWeight: 0.3 },
  scissors: { name: 'Cái kéo', icon: '✂️', category: 'item', dangerWeight: 1.2 },
  knife: { name: 'Dao sắc nhọn', icon: '🔪', category: 'obstacle', dangerWeight: 2.0 },
  spoon: { name: 'Muỗng / Thìa', icon: '🥄', category: 'item', dangerWeight: 0.3 },
  fork: { name: 'Cái nĩa', icon: '🍴', category: 'item', dangerWeight: 0.5 },
  bowl: { name: 'Bát / Chén ăn', icon: '🥣', category: 'item', dangerWeight: 0.4 },
  tv: { name: 'Màn hình Tivi', icon: '📺', category: 'item', dangerWeight: 0.7 },
  remote: { name: 'Điều khiển từ xa', icon: '📟', category: 'item', dangerWeight: 0.3 },
  vase: { name: 'Bình hoa / Lọ hoa', icon: '🏺', category: 'item', dangerWeight: 0.6 },
  sink: { name: 'Bồn rửa tay', icon: '🚰', category: 'obstacle', dangerWeight: 0.8 },
  toilet: { name: 'Bồn vệ sinh', icon: '🚽', category: 'obstacle', dangerWeight: 0.8 },
  refrigerator: { name: 'Tủ lạnh', icon: '🧊', category: 'obstacle', dangerWeight: 1.2 },
  backpack: { name: 'Balo / Cặp xách', icon: '🎒', category: 'item', dangerWeight: 0.5 },
  umbrella: { name: 'Dù che', icon: '☂️', category: 'item', dangerWeight: 0.6 },
  handbag: { name: 'Túi xách', icon: '👜', category: 'item', dangerWeight: 0.4 },
  suitcase: { name: 'Vali hành lý', icon: '🧳', category: 'obstacle', dangerWeight: 0.8 },
  door: { name: 'Cánh cửa', icon: '🚪', category: 'obstacle', dangerWeight: 0.8 },
  stairs: { name: 'Bậc tam cấp / Bậc thang', icon: '🪜', category: 'obstacle', dangerWeight: 2.0 },
  pole: { name: 'Cột điện / Trụ chắn', icon: '💈', category: 'obstacle', dangerWeight: 1.7 }
};

export class InfraredObjectDetector {
  constructor(options = {}) {
    this.scoreThreshold = options.scoreThreshold || 0.40;
    this.maxResults = options.maxResults || 8;
    this.detector = null;
    this.isReady = false;
    this.isLoading = false;
    this.lastTimestamp = -1;
  }

  /**
   * Khởi tạo MediaPipe ObjectDetector
   */
  async init() {
    if (this.isReady || this.isLoading) return;

    const isTestEnv = typeof process !== 'undefined' && Boolean(process.env.VITEST || process.env.NODE_ENV === 'test');
    if (isTestEnv || typeof window === 'undefined') {
      this.isReady = false;
      this.isLoading = false;
      return;
    }

    this.isLoading = true;

    try {
      console.log('[InfraredObjectDetector] Đang khởi tạo MediaPipe ObjectDetector...');
      // Ưu tiên load WASM từ thư mục local public/wasm
      const vision = await FilesetResolver.forVisionTasks('/wasm');

      this.detector = await ObjectDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: '/models/efficientdet_lite0.tflite',
          delegate: 'GPU'
        },
        scoreThreshold: this.scoreThreshold,
        maxResults: this.maxResults,
        runningMode: 'VIDEO'
      });

      this.isReady = true;
      console.log('✓ [InfraredObjectDetector] Khởi tạo thành công model ObjectDetector');
    } catch (err) {
      console.error('❌ [InfraredObjectDetector] Load local model that bai, KHONG fallback CDN (offline-first):', err.message);
      this.isReady = false;
    } finally {
      this.isLoading = false;
    }
  }

  /**
   * Nhận diện các vật thể từ khung hình video hoặc canvas tiền xử lý
   * @param {HTMLVideoElement|HTMLCanvasElement} inputSource
   * @param {number} timestamp
   * @returns {Array<Object>}
   */
  detectObjects(inputSource, timestamp = performance.now()) {
    if (!this.isReady || !this.detector) {
      return [];
    }

    // Đảm bảo timestamp luôn tăng dần cho VIDEO runningMode
    if (timestamp <= this.lastTimestamp) {
      timestamp = this.lastTimestamp + 16.6;
    }
    this.lastTimestamp = timestamp;

    try {
      const results = this.detector.detectForVideo(inputSource, timestamp);
      if (!results || !results.detections) return [];

      const width = inputSource.videoWidth || inputSource.width || 640;
      const height = inputSource.videoHeight || inputSource.height || 480;

      return results.detections.map((det) => {
        const category = det.categories[0] || {};
        const rawLabel = (category.categoryName || 'unknown').toLowerCase();
        const score = category.score || 0;
        const box = det.boundingBox || { originX: 0, originY: 0, width: 0, height: 0 };

        // Chuẩn hóa tọa độ theo tỷ lệ 0.0 - 1.0
        const normBox = {
          x: box.originX / width,
          y: box.originY / height,
          w: box.width / width,
          h: box.height / height,
          centerX: (box.originX + box.width / 2) / width,
          centerY: (box.originY + box.height / 2) / height
        };

        const meta = OBJECT_LABELS_VN[rawLabel] || {
          name: rawLabel,
          icon: '⚠️',
          category: 'obstacle',
          dangerWeight: 1.0
        };

        return {
          label: rawLabel,
          vietnameseName: meta.name,
          icon: meta.icon,
          categoryType: meta.category,
          dangerWeight: meta.dangerWeight,
          score: Math.round(score * 100),
          box: normBox
        };
      });
    } catch (err) {
      console.warn('[InfraredObjectDetector] Lỗi suy luận khung hình:', err.message);
      return [];
    }
  }
}
