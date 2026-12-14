/**
 * 2D Avatar Pose Key Resolver & Playback Speed Sanitizer
 * Extracted from src/ui/render/signAvatar.js (façade-preserving split).
 * Pure helpers safe to call even when SignAvatarRenderer constructor was skipped.
 */

import { SIGN_AVATAR_POSES } from '../../../data/signLibrary.js';

export const ALLOWED_PLAYBACK_SPEEDS = Object.freeze([0.5, 0.75, 1.0]);

const MIN_PLAYBACK_SPEED = 0.25;
const MAX_PLAYBACK_SPEED = 2.0;

export const AVATAR_2D_POSE_ALIASES = Object.freeze({
  'ok': 'tuyet_voi',
  'tuyet_voi': 'tuyet_voi',
  'thumb_up': 'dong_y',
  'dong_y': 'dong_y',
  'like': 'dong_y',
  'thumb_down': 'khong_dong_y',
  'khong_dong_y': 'khong_dong_y',
  'iloveyou': 'yeu_thuong',
  'ily': 'yeu_thuong',
  'yeu_thuong': 'yeu_thuong',
  'yeu_ban': 'yeu_thuong',
  'toi_yeu_ban': 'yeu_thuong',
  'call_me': 'khoe_khong',
  'can_nuoc': 'uong_nuoc',
  'uong_nuoc': 'uong_nuoc',
  'doi_bung': 'doi_bung',
  'an_com': 'doi_bung',
  'muon_an': 'doi_bung',
  'xin_chao': 'chao_ban',
  'hello': 'chao_ban',
  'chao_ban': 'chao_ban',
  'cam_on': 'cam_on',
  'thank_you': 'cam_on',
  'thanks': 'cam_on',
  'xin_loi': 'xin_loi',
  'sorry': 'xin_loi',
  'tam_biet': 'tam_biet',
  'goodbye': 'tam_biet',
  'bye': 'tam_biet',
  'khoe_khong': 'khoe_khong',
  'ten_gi': 'ten_gi',
  'rat_vui': 'rat_vui',
  've_sinh': 've_sinh',
  'toilet': 've_sinh',
  'wc': 've_sinh',
  'nghi_ngoi': 'nghi_ngoi',
  'di_ngu': 'nghi_ngoi',
  'sleep': 'nghi_ngoi',
  'troi_nong': 'troi_nong',
  'hot': 'troi_nong',
  'troi_lanh': 'troi_lanh',
  'cold': 'troi_lanh',
  'giup_do': 'giup_do',
  'help': 'giup_do',
  'cuu_toi': 'cuu_toi',
  'sos': 'cuu_toi',
  'dau_met': 'dau_met',
  'dau_dau': 'dau_met',
  'sick': 'dau_met',
  'uong_thuoc': 'uong_thuoc',
  'medicine': 'uong_thuoc',
  'di_benh_vien': 'di_benh_vien',
  'hospital': 'di_benh_vien',
  'o_dau': 'o_dau',
  'where': 'o_dau',
  'bao_nhieu_tien': 'bao_nhieu_tien',
  'price': 'bao_nhieu_tien',
  'dung_lai': 'dung_lai',
  'stop': 'dung_lai',
  'co_len': 'co_len',
  'fighting': 'co_len',
  'binh_tinh': 'binh_tinh',
  'calm': 'binh_tinh',
  'bo_oi': 'bo_oi'
});

export function sanitizePlaybackSpeed(speed) {
  if (speed === null || speed === undefined || typeof speed === 'boolean') {
    return 1.0;
  }
  if (typeof speed === 'string' && speed.trim() === '') {
    return 1.0;
  }
  const parsed = Number(speed);
  if (!Number.isFinite(parsed)) {
    return 1.0;
  }
  const clamped = Math.max(MIN_PLAYBACK_SPEED, Math.min(MAX_PLAYBACK_SPEED, parsed));
  return Math.round(clamped * 100) / 100;
}

export function resolveAvatar2dPoseKey(key) {
  if (!key) return null;
  if (SIGN_AVATAR_POSES[key]) return key;

  // Phase 2 fix: giu token fingerspelling letter_* nhu ban engine Three, khong tra null lam mat chu cai.
  const rawLower = String(key).toLowerCase().trim();
  if (rawLower.startsWith('letter_') || rawLower.startsWith('chu_')) {
    const char = rawLower.replace(/^(?:letter_|chu_)/, '').trim().toLowerCase();
    if (char) return `letter_${char}`;
  }

  // Bo dau tieng Viet truoc khi so sanh: 'cam on' -> 'cam_on', 'doi bung' -> 'doi_bung'.
  // Day la diem khac voi ban Three (da co normalize NFD) khien test cu xanh gia.
  const lower = String(key)
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const underscored = lower.replace(/ /g, '_');
  if (SIGN_AVATAR_POSES[underscored]) return underscored;

  if (AVATAR_2D_POSE_ALIASES[underscored]) return AVATAR_2D_POSE_ALIASES[underscored];
  if (AVATAR_2D_POSE_ALIASES[lower]) return AVATAR_2D_POSE_ALIASES[lower];

  // Fuzzy keyword search in Vietnamese text — Phase 2: chỉ khớp theo ranh giới từ, không khớp chuỗi con.
  const padded = ' ' + lower + ' ';
  for (const [alias, targetKey] of Object.entries(AVATAR_2D_POSE_ALIASES)) {
    const aliasSpaced = alias.replace(/_/g, ' ');
    if (padded.includes(' ' + aliasSpaced + ' ') || padded.includes(' ' + alias + ' ')) {
      return targetKey;
    }
  }

  return null;
}
