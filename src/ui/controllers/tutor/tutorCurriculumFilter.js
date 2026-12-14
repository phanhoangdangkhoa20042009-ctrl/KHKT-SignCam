/**
 * tutorCurriculumFilter - Unified curriculum merging, custom link storage,
 * topic/search filtering, filter toolbar, and curriculum chip rendering.
 */

import { DEFAULT_CURRICULUM, SignCurriculumManager } from '../../../data/signCurriculum.js';
import { VslCurriculumMaster, VSL_CORPUS_TOPICS } from '../../../data/curriculum/vslCurriculumMaster.js';
import { escapeHtml, sanitizeHttpUrl } from '../../../utils/securitySanitizer.js';
import { DEAD_YOUTUBE_IDS, extractYoutubeVideoId } from './tutorYoutubeUtils.js';

const CUSTOM_LINKS_STORAGE_KEY = 'signcam_custom_curriculum_links';

export function formatVslStars(count) {
  const n = Math.max(0, Math.min(3, Math.floor(Number(count) || 0)));
  return n > 0 ? '★'.repeat(n) : '';
}

export function normalizeSearch(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

export function readCustomLinks() {
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(CUSTOM_LINKS_STORAGE_KEY) : null;
    return saved ? JSON.parse(saved) : {};
  } catch {
    return {};
  }
}

export function getAllLessons(ctrl) {
  const core = typeof localStorage !== 'undefined'
    ? SignCurriculumManager.getCurriculum()
    : DEFAULT_CURRICULUM;
  const customLinks = ctrl._readCustomLinks();
  return VslCurriculumMaster.getUnifiedCurriculum(core).map(lesson => {
    const savedCustomYt = String(customLinks[lesson.id]?.youtubeUrl || '').trim();
    const savedYtId = extractYoutubeVideoId(savedCustomYt);
    const validCustomYt = savedYtId && !DEAD_YOUTUBE_IDS.has(savedYtId) ? sanitizeHttpUrl(savedCustomYt, '') : '';
    const mergedYoutube = validCustomYt || lesson.youtubeUrl || lesson.videoUrl || '';
    const safeCustomCourse = sanitizeHttpUrl(customLinks[lesson.id]?.courseUrl, '');
    return {
      ...lesson,
      youtubeUrl: mergedYoutube,
      videoUrl: validCustomYt ? validCustomYt : (lesson.videoUrl || mergedYoutube),
      videoTitle: lesson.videoTitle || '',
      videoSource: lesson.videoSource || '',
      courseUrl: safeCustomCourse || sanitizeHttpUrl(lesson.courseUrl, ''),
      ...(validCustomYt ? { isCustomVideo: true } : {})
    };
  });
}

export function getTopicTabs(ctrl) {
  const all = ctrl.getAllLessons();
  const coreCount = all.filter(l => l.topicId === 'core').length;
  const corpusTabs = VSL_CORPUS_TOPICS.map(topic => ({
    id: topic.id,
    titleVi: topic.titleVi,
    count: all.filter(l => l.topicId === topic.id).length
  }));
  return [
    { id: 'all', titleVi: 'Tất cả', count: all.length },
    { id: 'core', titleVi: 'Cơ bản chuẩn', count: coreCount },
    ...corpusTabs
  ];
}

export function getFilteredLessons(ctrl) {
  let list = ctrl.getAllLessons();
  if (ctrl.activeTopicId && ctrl.activeTopicId !== 'all') {
    list = list.filter(l => l.topicId === ctrl.activeTopicId);
  }
  const q = normalizeSearch(ctrl.searchQuery);
  if (q) {
    list = list.filter(l =>
      normalizeSearch(l.title).includes(q) ||
      normalizeSearch(l.category).includes(q) ||
      normalizeSearch(l.glossEn).includes(q) ||
      normalizeSearch(l.difficulty || l.level).includes(q) ||
      normalizeSearch(l.sourceVideo?.captionVi).includes(q)
    );
  }
  return list;
}

export function getLessonById(ctrl, id) {
  const all = ctrl.getAllLessons();
  return all.find(l => l.id === id) || all[0] || null;
}

export function ensureFilterToolbar(ctrl) {
  const chipsEl = ctrl.dom.curriculumChipsList;
  if (!chipsEl || !chipsEl.parentElement || typeof document === 'undefined') return null;

  let toolbar = document.getElementById('curriculumTopicFilterBar');
  if (!toolbar) {
    toolbar = document.createElement('div');
    toolbar.id = 'curriculumTopicFilterBar';
    toolbar.className = 'tutor-filter-bar';

    const searchRow = document.createElement('div');
    searchRow.className = 'tutor-search-row';

    const searchInput = document.createElement('input');
    searchInput.id = 'curriculumSearchInput';
    searchInput.className = 'tutor-search-input';
    searchInput.type = 'search';
    searchInput.placeholder = 'Tìm bài học VSL (vd: Mặt trời, Con gà, Bún đậu, Bệnh viện...)';
    searchInput.setAttribute('aria-label', 'Tìm bài học ký hiệu VSL');
    searchInput.addEventListener('input', (e) => {
      ctrl.searchQuery = e.target.value || '';
      ctrl.renderCurriculumChips();
    });

    const countBadge = document.createElement('span');
    countBadge.id = 'curriculumCountBadge';
    countBadge.className = 'tutor-count-badge';

    searchRow.appendChild(searchInput);
    searchRow.appendChild(countBadge);

    const topicsRow = document.createElement('div');
    topicsRow.id = 'curriculumTopicTabs';
    topicsRow.className = 'tutor-topic-tabs';
    topicsRow.setAttribute('role', 'tablist');
    topicsRow.setAttribute('aria-label', 'Chủ đề ký hiệu VSL');

    toolbar.appendChild(searchRow);
    toolbar.appendChild(topicsRow);
    chipsEl.parentElement.insertBefore(toolbar, chipsEl);
  }

  const topicsRow = document.getElementById('curriculumTopicTabs');
  if (topicsRow) {
    const tabs = ctrl.getTopicTabs();
    topicsRow.innerHTML = tabs.map(tab => `
      <button type="button" role="tab" aria-selected="${ctrl.activeTopicId === tab.id ? 'true' : 'false'}" class="phrase-chip-btn tutor-topic-pill ${ctrl.activeTopicId === tab.id ? 'active' : ''}" data-topic-id="${escapeHtml(tab.id)}">
        ${escapeHtml(tab.titleVi)} (${tab.count})
      </button>
    `).join('');

    topicsRow.querySelectorAll('[data-topic-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        ctrl.activeTopicId = btn.dataset.topicId || 'all';
        ctrl.renderCurriculumChips();
      });
    });
  }

  const searchInput = document.getElementById('curriculumSearchInput');
  if (searchInput && searchInput.value !== ctrl.searchQuery) {
    searchInput.value = ctrl.searchQuery;
  }

  return toolbar;
}

export function renderCurriculumChips(ctrl) {
  if (!ctrl.dom.curriculumChipsList) return;
  ctrl._ensureFilterToolbar();
  const curriculum = ctrl.getFilteredLessons();
  const countBadge = typeof document !== 'undefined' ? document.getElementById('curriculumCountBadge') : null;
  if (countBadge) {
    countBadge.textContent = `${curriculum.length} bài học`;
  }

  if (curriculum.length === 0) {
    ctrl.dom.curriculumChipsList.innerHTML = `
      <span style="font-size:0.75rem; color:var(--text-muted, #94a3b8); padding:0.35rem 0.5rem;">
        Không tìm thấy bài học phù hợp. Hãy thử từ khóa khác hoặc chọn chủ đề "Tất cả".
      </span>
    `;
    return;
  }

  const progressMap = ctrl.vslProgress.getSummary().lessonProgress || {};

  ctrl.dom.curriculumChipsList.innerHTML = curriculum.map(lesson => {
    const stars = progressMap[lesson.id]?.bestStars || 0;
    const starsStr = formatVslStars(stars);
    return `
    <button type="button" class="curriculum-chip-btn ${ctrl.activeLesson?.id === lesson.id ? 'active' : ''}" data-id="${escapeHtml(lesson.id)}" data-stars="${stars}" title="${escapeHtml(lesson.category || '')} · ${escapeHtml(lesson.difficulty || lesson.level || 'Cơ bản')}">
      ${escapeHtml(lesson.badge)}: ${escapeHtml(lesson.title)}${starsStr ? ` ${starsStr}` : ''}
    </button>
  `;
  }).join('');

  ctrl.dom.curriculumChipsList.querySelectorAll('.curriculum-chip-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const lesson = ctrl.getLessonById(id);
      if (lesson) {
        ctrl.loadTutorLesson(lesson);
        ctrl.renderCurriculumChips();
      }
    });
  });
}
