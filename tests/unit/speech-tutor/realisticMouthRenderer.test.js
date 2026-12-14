import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/ui/effects/confettiCelebration.js', () => ({
  fireCelebrationConfetti: vi.fn()
}));

import {
  MOUTH_VIEWBOX,
  resolveMouthProfile,
  buildRealisticMouthMarkup,
  renderRealisticMouthSvg,
  escapeSvgText
} from '@/ui/render/realisticMouthRenderer.js';
import { SpeechCurriculumManager } from '@/speechTutor/speechCurriculum.js';
import { SpeechTutorController } from '@/ui/controllers/SpeechTutorController.js';

const ALL_11_VISEME_TYPES = [
  'OPEN_WIDE',
  'OPEN_FLOW',
  'ROUND_O',
  'SPREAD_SMILE',
  'LIP_CLOSED',
  'LIP_TO_OPEN',
  'TEETH_TO_ROUND',
  'TONE_PITCH',
  'SENTENCE_COMPOUND',
  'CARTOON_CAT',
  'CARTOON_BOUNCE'
];

function createMockSvgElement() {
  const attrs = new Map();
  return {
    innerHTML: '',
    attrs,
    setAttribute(name, value) {
      attrs.set(name, String(value));
    },
    getAttribute(name) {
      return attrs.get(name) ?? null;
    }
  };
}

function readCssWithImports(entryPath) {
  const dir = dirname(entryPath);
  const raw = readFileSync(entryPath, 'utf8');
  return raw.replace(/@import\s+['"]([^'"]+)['"]\s*;/g, (_, rel) =>
    readCssWithImports(resolve(dir, rel))
  );
}

describe('realisticMouthRenderer — Mô hình miệng giải phẫu chuẩn ngữ âm Tiếng Việt', () => {
  describe('1. Bao phủ toàn bộ 11 visemeType & viewBox 400×260', () => {
    it.each(ALL_11_VISEME_TYPES)(
      'render đầy đủ SVG hợp lệ với viewBox="0 0 400 260" cho visemeType "%s"',
      (visemeType) => {
        const profile = resolveMouthProfile(visemeType);
        const svg = buildRealisticMouthMarkup(visemeType);

        expect(profile.visemeType).toBe(visemeType);
        expect(svg).toContain(`viewBox="${MOUTH_VIEWBOX}"`);
        expect(svg).toContain('viewBox="0 0 400 260"');
        expect(svg).toContain('preserveAspectRatio="xMidYMid meet"');
        expect(svg).toContain('<defs>');
        expect(svg).toContain('rm-upper-lip');
        expect(svg).toContain('rm-tooth-grad');
        expect(svg).toContain('rm-tongue-grad');
        expect(svg.startsWith('<svg ')).toBe(true);
        expect(svg.endsWith('</svg>')).toBe(true);
      }
    );

    it('fallback an toàn về OPEN_WIDE khi truyền null, undefined hoặc chuỗi không hợp lệ', () => {
      expect(resolveMouthProfile(null).visemeType).toBe('OPEN_WIDE');
      expect(resolveMouthProfile(undefined).visemeType).toBe('OPEN_WIDE');
      expect(resolveMouthProfile('UNKNOWN_VISEME_XYZ').visemeType).toBe('OPEN_WIDE');
      expect(buildRealisticMouthMarkup(undefined)).toContain('viewBox="0 0 400 260"');
    });
  });

  describe('2. Giải phẫu 3D-shaded & phân biệt khẩu hình chuẩn ngữ âm Tiếng Việt', () => {
    it('chứa đầy đủ lớp giải phẫu nửa dưới khuôn mặt, môi trên/dưới, khoang miệng, răng, lưỡi cho âm A', () => {
      const lessonA = SpeechCurriculumManager.getLessonById('phoneme_a');
      const profile = resolveMouthProfile(lessonA);
      const svg = buildRealisticMouthMarkup(lessonA);

      expect(profile.variant).toBe('open_wide_a');
      expect(profile.hasVibration).toBe(true);
      expect(svg).toContain('rm-skin-bg');
      expect(svg).toContain('rm-philtrum-grad');
      expect(svg).toContain('rm-chin-shadow');
      expect(svg).toContain('rm-oral-cavity');
      expect(svg).toContain('rm-upper-lip');
      expect(svg).toContain('rm-lower-lip');
      expect(svg).toContain('rm-lip-gloss');
      expect(svg).toContain('rm-upper-teeth');
      expect(svg).toContain('rm-tongue-flat');
      expect(svg).toContain('rm-soft-palate');
      expect(svg).toContain('〰️ Rung cổ họng');
    });

    it('phân biệt rõ khẩu hình O vs Ô vs U và bài thổi hơi breath_feather_blow', () => {
      const lessonO = SpeechCurriculumManager.getLessonById('phoneme_o');
      const lessonOO = SpeechCurriculumManager.getLessonById('phoneme_oo');
      const lessonU = SpeechCurriculumManager.getLessonById('phoneme_u');
      const lessonBlow = SpeechCurriculumManager.getLessonById('breath_feather_blow');

      const pO = resolveMouthProfile(lessonO);
      const pOO = resolveMouthProfile(lessonOO);
      const pU = resolveMouthProfile(lessonU);
      const pBlow = resolveMouthProfile(lessonBlow);

      expect(pO.variant).toBe('round_o');
      expect(pOO.variant).toBe('round_oo');
      expect(pU.variant).toBe('round_u');
      expect(pBlow.variant).toBe('round_blow');

      // U và thổi hơi có nếp nhăn chu môi tự nhiên
      expect(buildRealisticMouthMarkup(lessonU)).toContain('rm-pucker-creases');

      // breath_feather_blow: chỉ đẩy hơi, không rung thanh quản
      const svgBlow = buildRealisticMouthMarkup(lessonBlow);
      expect(pBlow.hasVibration).toBe(false);
      expect(pBlow.hasAirflow).toBe(true);
      expect(svgBlow).toContain('rm-pucker-creases');
      expect(svgBlow).toContain('rm-airflow-waves');
      expect(svgBlow).toContain('💨 Đẩy hơi ra');
      expect(svgBlow).not.toContain('〰️ Rung cổ họng');
    });

    it('phân biệt khẩu hình I (kéo rộng hẹp dọc) vs E và S/X (đẩy gió qua kẽ răng)', () => {
      const lessonI = SpeechCurriculumManager.getLessonById('phoneme_i');
      const lessonE = SpeechCurriculumManager.getLessonById('phoneme_e');
      const lessonS = SpeechCurriculumManager.getLessonById('phoneme_s');

      const pI = resolveMouthProfile(lessonI);
      const pE = resolveMouthProfile(lessonE);
      const pS = resolveMouthProfile(lessonS);

      expect(pI.variant).toBe('spread_i');
      expect(pE.variant).toBe('spread_e');
      expect(pS.variant).toBe('spread_sibilant');
      expect(pS.hasAirflow).toBe(true);
      expect(pS.hasVibration).toBe(false);

      const svgI = buildRealisticMouthMarkup(lessonI);
      expect(svgI).toContain('rm-upper-teeth');
      expect(svgI).toContain('rm-lower-teeth');
    });

    it('phân biệt B (hữu thanh mím môi không lộ răng) vs P (bật hơi vô thanh) vs Brrr (rung môi)', () => {
      const lessonB = SpeechCurriculumManager.getLessonById('phoneme_b');
      const lessonP = SpeechCurriculumManager.getLessonById('phoneme_p');
      const lessonTrill = SpeechCurriculumManager.getLessonById('breath_lip_trill');

      const pB = resolveMouthProfile(lessonB);
      const pP = resolveMouthProfile(lessonP);
      const pTrill = resolveMouthProfile(lessonTrill);

      expect(pB.variant).toBe('lip_closed');
      expect(pB.hasVibration).toBe(true);
      expect(pP.variant).toBe('lip_closed_puff');
      expect(pP.hasVibration).toBe(false);
      expect(pP.hasAirflow).toBe(true);
      expect(pTrill.variant).toBe('lip_trill');

      const svgB = buildRealisticMouthMarkup(lessonB);
      const svgP = buildRealisticMouthMarkup(lessonP);
      const svgTrill = buildRealisticMouthMarkup(lessonTrill);

      expect(svgB).not.toContain('rm-upper-teeth');
      expect(svgP).not.toContain('rm-upper-teeth');
      expect(svgP).toContain('💨 Đẩy hơi ra');
      expect(svgTrill).toContain('<animateTransform');
      expect(svgTrill).toContain('〰️ Rung cổ họng');
      expect(svgTrill).toContain('💨 Đẩy hơi ra');
    });

    it('render chuẩn giải phẫu Labiodental (răng trên chạm viền môi dưới) cho âm Ph và V', () => {
      const lessonV = SpeechCurriculumManager.getLessonById('phoneme_v');
      const lessonPh = { id: 'phoneme_ph', phoneme: 'Ph', visemeType: 'TEETH_TO_ROUND' };

      const pV = resolveMouthProfile(lessonV);
      const pPh = resolveMouthProfile(lessonPh);

      expect(pV.variant).toBe('labiodental_v');
      expect(pV.hasVibration).toBe(true);
      expect(pV.hasAirflow).toBe(true);

      expect(pPh.variant).toBe('labiodental_ph');
      expect(pPh.hasVibration).toBe(false);
      expect(pPh.hasAirflow).toBe(true);

      expect(buildRealisticMouthMarkup(lessonV)).toContain('rm-labiodental-contact');
      expect(buildRealisticMouthMarkup(lessonPh)).toContain('rm-labiodental-contact');
      expect(buildRealisticMouthMarkup(lessonPh)).not.toContain('〰️ Rung cổ họng');
    });

    it('render đầu lưỡi cong chạm nướu trên (lộ mặt dưới đầu lưỡi) cho Đ và L', () => {
      const lessonDD = SpeechCurriculumManager.getLessonById('phoneme_dd');
      const lessonL = SpeechCurriculumManager.getLessonById('phoneme_l');

      expect(resolveMouthProfile(lessonDD).variant).toBe('tongue_alveolar');
      expect(resolveMouthProfile(lessonL).variant).toBe('tongue_alveolar');

      const svgDD = buildRealisticMouthMarkup(lessonDD);
      const svgL = buildRealisticMouthMarkup(lessonL);
      expect(svgDD).toContain('rm-tongue-raised');
      expect(svgDD).toContain('rm-tongue-underside');
      expect(svgL).toContain('rm-tongue-raised');
    });

    it('render đường cong dấu thanh điệu cho TONE_PITCH (sắc/huyền, hỏi/ngã, nặng)', () => {
      const sacHuyen = SpeechCurriculumManager.getLessonById('tone_sac_huyen');
      const hoiNga = SpeechCurriculumManager.getLessonById('tone_hoi_nga');
      const nang = SpeechCurriculumManager.getLessonById('tone_nang');

      const svgSac = buildRealisticMouthMarkup(sacHuyen);
      const svgHoi = buildRealisticMouthMarkup(hoiNga);
      const svgNang = buildRealisticMouthMarkup(nang);

      expect(svgSac).toContain('rm-tone-pitch-overlay');
      expect(svgSac).toContain('Sắc ↗ · Huyền ↘');
      expect(svgHoi).toContain('Hỏi ⤵↗ · Ngã ↗~↗');
      expect(svgNang).toContain('Nặng ↓.');
    });

    it('render hoạt ảnh chuyển nhịp và badge "Giao tiếp tự nhiên" cho SENTENCE_COMPOUND', () => {
      const sent = SpeechCurriculumManager.getLessonById('sent_chao_moi_nguoi');
      const svg = buildRealisticMouthMarkup(sent);

      expect(svg).toContain('Giao tiếp tự nhiên');
      expect(svg).toContain('<animateTransform');
    });

    it('render đúng toàn bộ 68 bài học thực tế trong SpeechCurriculumManager mà không lỗi', () => {
      const allLessons = SpeechCurriculumManager.getLessons();
      expect(allLessons.length).toBeGreaterThanOrEqual(68);

      for (const lesson of allLessons) {
        const svg = buildRealisticMouthMarkup(lesson);
        expect(svg).toContain('viewBox="0 0 400 260"');
        expect(svg).not.toContain('undefined');
        expect(svg).not.toContain('NaN');
      }
    });
  });

  describe('3. An toàn XSS / XML Escaping', () => {
    it('escape sạch ký tự HTML/SVG nguy hiểm trong phoneme và title', () => {
      const maliciousLesson = {
        id: 'xss_test',
        visemeType: 'OPEN_WIDE',
        phoneme: '<script>alert("xss")</script>'
      };

      const svg = buildRealisticMouthMarkup(maliciousLesson);
      expect(svg).not.toContain('<script>');
      expect(svg).toContain('&lt;script&gt;');
      expect(escapeSvgText(`"a & b < c > 'd'`)).toBe('&quot;a &amp; b &lt; c &gt; &#39;d&#39;');
    });
  });

  describe('4. Tương thích ngược SpeechTutorController & cấu trúc HTML/CSS', () => {
    it('renderRealisticMouthSvg cập nhật viewBox, aria-label và innerHTML lên SVG element', () => {
      const svgEl = createMockSvgElement();
      const profile = renderRealisticMouthSvg(svgEl, 'OPEN_WIDE');

      expect(profile.visemeType).toBe('OPEN_WIDE');
      expect(svgEl.getAttribute('viewBox')).toBe('0 0 400 260');
      expect(svgEl.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
      expect(svgEl.getAttribute('role')).toBe('img');
      expect(svgEl.innerHTML).toContain('rm-upper-lip');
      expect(svgEl.innerHTML).not.toContain('<svg ');
    });

    it('SpeechTutorController.drawVisemeSvg("OPEN_WIDE") tương thích ngược 100% với chuỗi và với object lesson', () => {
      const svgEl = createMockSvgElement();
      const ctrl = new SpeechTutorController({
        dom: { speechVisemeSvg: svgEl }
      });

      const stringResult = ctrl.drawVisemeSvg('OPEN_WIDE');
      expect(stringResult.visemeType).toBe('OPEN_WIDE');
      expect(svgEl.getAttribute('viewBox')).toBe('0 0 400 260');
      expect(svgEl.innerHTML).toContain('rm-upper-lip');

      const lessonV = SpeechCurriculumManager.getLessonById('phoneme_v');
      const lessonResult = ctrl.drawVisemeSvg(lessonV);
      expect(lessonResult.variant).toBe('labiodental_v');
      expect(svgEl.innerHTML).toContain('rm-labiodental-contact');
    });

    it('app.html và src/ui/styles/index.css đồng bộ viewBox 400×260 và chiều cao 245px cho hai khung đối chiếu', () => {
      const html = readFileSync('app.html', 'utf8');
      const css = readCssWithImports('src/ui/styles/index.css');

      expect(html).toContain('id="speechVisemeSvg" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid meet"');
      expect(css).toMatch(/\.viseme-mouth-container\s*\{[^}]*height:\s*245px;/s);
      expect(css).toMatch(/\.speech-mirror-video-box\s*\{[^}]*height:\s*245px;/s);
      expect(css).toMatch(/#speechVisemeSvg[\s\S]*width:\s*100%;[\s\S]*height:\s*100%;/s);
    });
  });
});
