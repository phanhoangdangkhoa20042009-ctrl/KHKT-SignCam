import { describe, it, expect } from 'vitest';
import {
  VslBeamSearchDecoder,
  VSL_BIGRAM_PRIORS,
  VSL_TRIGRAM_PRIORS,
  TOKEN_SPATIAL_REGIONS,
  SignSpatialRegion
} from '@/recognition/vslBeamSearchDecoder.js';

describe('VSL Continuous Sentence Decoding, Bigram & Trigram Language Model', () => {
  it('Tích hợp đầy đủ các từ vựng mới vào bản đồ không gian giải phẫu TOKEN_SPATIAL_REGIONS', () => {
    expect(TOKEN_SPATIAL_REGIONS['dia_chi_bac']).toBe(SignSpatialRegion.NEUTRAL);
    expect(TOKEN_SPATIAL_REGIONS['nguoi_khuyet_tat_bac']).toBe(SignSpatialRegion.NEUTRAL);
    expect(TOKEN_SPATIAL_REGIONS['suyt']).toBe(SignSpatialRegion.HEAD_FACE);
    expect(TOKEN_SPATIAL_REGIONS['ngay_cua_me']).toBe(SignSpatialRegion.CHEST_HEART);
    expect(TOKEN_SPATIAL_REGIONS['cuoi_vo_bung']).toBe(SignSpatialRegion.HEAD_FACE);
  });

  it('Bigram Priors ưu tiên đúng ngữ cảnh đàm thoại người Điếc', () => {
    expect(VSL_BIGRAM_PRIORS['dia_chi_bac->o_dau']).toBeGreaterThan(0.70);
    expect(VSL_BIGRAM_PRIORS['nguoi_khuyet_tat_bac->ngon_ngu_ky_hieu_bac']).toBeGreaterThan(0.80);
    expect(VSL_BIGRAM_PRIORS['thay_thuoc_bac->kham_benh']).toBeGreaterThan(0.75);
    expect(VSL_BIGRAM_PRIORS['gia_dinh_bac->ngay_cua_me']).toBeGreaterThan(0.75);
  });

  it('Trigram Priors mô hình hóa chuẩn xác chuỗi 3 từ trong ngữ liệu VSL thực tế', () => {
    expect(VSL_TRIGRAM_PRIORS).toBeDefined();
    expect(Object.keys(VSL_TRIGRAM_PRIORS).length).toBeGreaterThan(50);

    // Chào hỏi & cảm ơn
    expect(VSL_TRIGRAM_PRIORS['chao_ban->khoe->cam_on']).toBeGreaterThan(0.50);
    expect(VSL_TRIGRAM_PRIORS['toi->khoe->cam_on']).toBeGreaterThan(0.50);

    // Cộng đồng Điếc
    expect(VSL_TRIGRAM_PRIORS['nguoi_khuyet_tat_bac->ngon_ngu_ky_hieu_bac->ky_nang']).toBeGreaterThan(0.40);

    // Hỏi địa chỉ
    expect(VSL_TRIGRAM_PRIORS['cho_hoi->dia_chi_bac->o_dau']).toBeGreaterThan(0.60);
  });

  it('Giải mã câu liên tục chủ đề cộng đồng Điếc: nguoi_khuyet_tat_bac -> ngon_ngu_ky_hieu_bac -> ky_nang', () => {
    const decoder = new VslBeamSearchDecoder({ beamWidth: 8, lmWeight: 1.5, obsWeight: 1.0 });

    // Bước 1: Phát hiện 'nguoi_khuyet_tat_bac'
    decoder.step([
      { token: 'nguoi_khuyet_tat_bac', confidence: 0.90 }
    ], 100);

    // Bước 2: Phát hiện 'ngon_ngu_ky_hieu_bac'
    decoder.step([
      { token: 'ngon_ngu_ky_hieu_bac', confidence: 0.88 },
      { token: 'tam_biet', confidence: 0.30 }
    ], 300);

    // Bước 3: Phát hiện 'ky_nang'
    decoder.step([
      { token: 'ky_nang', confidence: 0.89 },
      { token: 'tien', confidence: 0.25 }
    ], 600);

    const bestHyp = decoder.getBestHypothesis();
    expect(bestHyp).toBeDefined();
    expect(bestHyp.tokens).toEqual(['nguoi_khuyet_tat_bac', 'ngon_ngu_ky_hieu_bac', 'ky_nang']);
    expect(Number.isFinite(bestHyp.score)).toBe(true);
    expect(bestHyp.score).toBeGreaterThan(-50);
  });

  it('Giải mã câu hỏi đường địa chỉ theo phương ngữ: tiep_tan -> dia_chi_bac -> o_dau', () => {
    const decoder = new VslBeamSearchDecoder({ beamWidth: 8, lmWeight: 1.5, obsWeight: 1.0 });

    decoder.step([
      { token: 'tiep_tan', confidence: 0.92 }
    ], 100);

    decoder.step([
      { token: 'dia_chi_bac', confidence: 0.89 },
      { token: 'my_tom', confidence: 0.40 }
    ], 300);

    decoder.step([
      { token: 'o_dau', confidence: 0.91 },
      { token: 'tam_biet', confidence: 0.20 }
    ], 600);

    const bestHyp = decoder.getBestHypothesis();
    expect(bestHyp).toBeDefined();
    expect(bestHyp.tokens).toEqual(['tiep_tan', 'dia_chi_bac', 'o_dau']);
  });

  it('Trigram Boosting ưu tiên nhánh giả thuyết có ngữ cảnh 3 từ đúng ngữ pháp VSL', () => {
    const decoder = new VslBeamSearchDecoder({ beamWidth: 8, lmWeight: 2.0, obsWeight: 1.0 });

    // Bước 1: 'chao_ban'
    decoder.step([{ token: 'chao_ban', confidence: 0.85 }], 100);

    // Bước 2: 'khoe'
    decoder.step([{ token: 'khoe', confidence: 0.85 }], 350);

    // Bước 3: Hai ứng viên cạnh tranh: 'cam_on' (trigram chuẩn) vs 'my_tom' (tạp âm)
    decoder.step([
      { token: 'cam_on', confidence: 0.70 },
      { token: 'my_tom', confidence: 0.75 } // confidence cao hơn một chút nhưng sai ngữ pháp trigram
    ], 700);

    const bestHyp = decoder.getBestHypothesis();
    expect(bestHyp.tokens).toEqual(['chao_ban', 'khoe', 'cam_on']);
  });
});
