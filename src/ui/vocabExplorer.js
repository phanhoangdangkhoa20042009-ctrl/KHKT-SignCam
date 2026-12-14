/**
 * VocabExplorer: Trung tâm trình diễn và tra cứu Kho từ điển VSL trực quan (115+ câu & cử chỉ)
 * Lấp đầy khoảng trống bên dưới thanh trạng thái camera, giúp người dùng nắm rõ toàn bộ
 * nội dung mà hệ thống AI có thể nhận diện và phiên dịch.
 */

import { GRAMMAR_RULES } from '../conversation/sentenceBuilder.js';
import { escapeHtml } from '../utils/securitySanitizer.js';

export class VocabExplorer {
  constructor(containerId = 'vocabExplorerContainer', options = {}) {
    this.container = document.getElementById(containerId);
    this.onSelectSentence = options.onSelectSentence || null;
    this.onSpeakText = options.onSpeakText || null;
    this.currentCategory = 'all';
    this.searchQuery = '';
    this.sentences = this._prepareSentenceList();
  }

  _prepareSentenceList() {
    // Trích xuất từ GRAMMAR_RULES và bổ sung nhãn chủ đề
    const list = [];
    let id = 1;

    for (const rule of GRAMMAR_RULES) {
      let category = 'Giao tiếp';
      let catIcon = 'forum';
      const tokens = rule.tokens || rule.pattern || [];
      const sentenceText = rule.output || rule.sentence || '';
      const pat = tokens.join(' ');
      const text = sentenceText.toLowerCase();

      if (pat.includes('cap_cuu') || pat.includes('cuu') || pat.includes('sot') || pat.includes('dau') || pat.includes('bac_si') || pat.includes('thuoc') || text.includes('bệnh') || text.includes('đau') || text.includes('cứu')) {
        category = 'Y tế - Cấp cứu';
        catIcon = 'emergency';
      } else if (pat.includes('an') || pat.includes('uong') || pat.includes('doi') || text.includes('nước') || text.includes('cơm') || text.includes('ăn')) {
        category = 'Ăn uống - Sinh hoạt';
        catIcon = 'restaurant';
      } else if (pat.includes('di') || pat.includes('xe') || pat.includes('o_dau') || text.includes('đường') || text.includes('trạm')) {
        category = 'Đi lại - Chỉ đường';
        catIcon = 'directions_walk';
      } else if (pat.includes('chao') || pat.includes('cam_on') || pat.includes('xin_loi') || pat.includes('tam_biet')) {
        category = 'Chào hỏi - Xã giao';
        catIcon = 'waving_hand';
      } else if (pat.includes('yeu') || pat.includes('me') || pat.includes('bo') || pat.includes('vui') || pat.includes('buon')) {
        category = 'Gia đình - Cảm xúc';
        catIcon = 'family_restroom';
      } else if (pat.includes('dong_y') || pat.includes('khong_dong_y') || pat.includes('like') || pat.includes('ok')) {
        category = 'Xác nhận - Ý kiến';
        catIcon = 'thumb_up';
      } else {
        category = 'Đời sống thường nhật';
        catIcon = 'local_cafe';
      }

      list.push({
        id: `vsl_${id++}`,
        pattern: tokens,
        sentence: sentenceText,
        category,
        catIcon,
        urgency: rule.urgency || 'low',
        tags: rule.tags || []
      });
    }

    return list;
  }

  getSentences() {
    return this.sentences;
  }

  getAvailableCategories() {
    const cats = new Set(this.sentences.map(s => s.category));
    return [
      { id: 'all', name: 'Tất cả' },
      ...Array.from(cats).map(c => ({ id: c, name: c }))
    ];
  }

  searchRules(query = '', category = 'all') {
    let list = this.sentences;
    if (category && category !== 'all' && category !== 'ALL') {
      list = list.filter(s => s.category.toLowerCase().includes(category.toLowerCase()));
    }
    if (query) {
      const q = query.toLowerCase();
      list = list.filter(s => 
        s.sentence.toLowerCase().includes(q) || 
        s.pattern.some(p => p.toLowerCase().includes(q))
      );
    }
    return list.map(item => ({
      ...item,
      output: item.sentence,
      tokens: item.pattern
    }));
  }

  render() {
    if (!this.container) return;

    this.container.innerHTML = `
      <div class="vocab-explorer-deck">
        <div class="vocab-explorer-header">
          <div class="vocab-explorer-title-box">
            <span class="material-symbols-outlined" style="color:var(--primary-cyan); font-size:20px;">menu_book</span>
            <div>
              <div class="vocab-explorer-heading">KHO TỪ ĐIỂN VSL TRỰC QUAN (${this.sentences.length}+ CÂU HỘI THOẠI)</div>
              <div class="vocab-explorer-sub">Nhận diện thời gian thực bằng camera & tổng hợp tiếng Việt tự nhiên</div>
            </div>
          </div>
          <div class="vocab-search-wrap">
            <span class="material-symbols-outlined" style="font-size:16px; color:var(--text-sub);">search</span>
            <input type="text" id="vocabSearchInput" class="vocab-search-input" aria-label="Tìm câu nói, cử chỉ thủ ngữ" placeholder="Tìm câu nói, cử chỉ (ví dụ: chào, đau đầu, nước...)" />
          </div>
        </div>

        <!-- Filter category chips -->
        <div class="vocab-category-chips" id="vocabCategoryChips">
          <button class="vocab-cat-btn active" data-cat="all">Tất cả (${this.sentences.length})</button>
          <button class="vocab-cat-btn" data-cat="Chào hỏi - Xã giao">Chào hỏi</button>
          <button class="vocab-cat-btn" data-cat="Y tế - Cấp cứu">Y tế · Cấp cứu</button>
          <button class="vocab-cat-btn" data-cat="Ăn uống - Sinh hoạt">Ăn uống</button>
          <button class="vocab-cat-btn" data-cat="Đi lại - Chỉ đường">Đi lại</button>
          <button class="vocab-cat-btn" data-cat="Xác nhận - Ý kiến">Xác nhận</button>
          <button class="vocab-cat-btn" data-cat="Gia đình - Cảm xúc">Gia đình</button>
        </div>

        <!-- Cards grid -->
        <div class="vocab-cards-grid" id="vocabCardsGrid"></div>
      </div>
    `;

    this._bindEvents();
    this._renderCards();
  }

  _bindEvents() {
    const input = this.container.querySelector('#vocabSearchInput');
    if (input) {
      input.addEventListener('input', (e) => {
        this.searchQuery = e.target.value.trim().toLowerCase();
        this._renderCards();
      });
    }

    const catBtns = this.container.querySelectorAll('.vocab-cat-btn');
    catBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        catBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.currentCategory = btn.dataset.cat;
        this._renderCards();
      });
    });
  }

  _renderCards() {
    const grid = this.container.querySelector('#vocabCardsGrid');
    if (!grid) return;

    let filtered = this.sentences;

    if (this.currentCategory !== 'all') {
      filtered = filtered.filter(item => item.category === this.currentCategory);
    }

    if (this.searchQuery) {
      filtered = filtered.filter(item => 
        item.sentence.toLowerCase().includes(this.searchQuery) ||
        item.pattern.some(p => p.toLowerCase().includes(this.searchQuery)) ||
        item.category.toLowerCase().includes(this.searchQuery)
      );
    }

    if (filtered.length === 0) {
      grid.textContent = '';
      const notice = document.createElement('div');
      notice.className = 'vocab-empty-notice';

      const icon = document.createElement('span');
      icon.className = 'material-symbols-outlined';
      icon.style.fontSize = '32px';
      icon.style.color = 'var(--text-sub)';
      icon.textContent = 'search_off';

      const msg = document.createElement('div');
      msg.textContent = `Không tìm thấy câu phù hợp với từ khóa "${this.searchQuery}". Hãy thử tìm từ khác.`;

      notice.appendChild(icon);
      notice.appendChild(msg);
      grid.appendChild(notice);
      return;
    }

    grid.innerHTML = filtered.map(item => `
      <div class="vocab-sentence-card ${item.urgency === 'high' ? 'urgent' : ''}" data-id="${escapeHtml(item.id)}">
        <div class="vocab-card-top">
          <span class="vocab-cat-tag">
            <span class="material-symbols-outlined" style="font-size:12px;">${escapeHtml(item.catIcon)}</span>
            ${escapeHtml(item.category)}
          </span>
          <span class="vocab-gesture-tag">Cử chỉ: ${escapeHtml(item.pattern.join(' + '))}</span>
        </div>
        <div class="vocab-card-body">
          <div class="vocab-card-text">"${escapeHtml(item.sentence)}"</div>
        </div>
        <div class="vocab-card-actions">
          <button class="vocab-btn-action btn-speak" data-text="${encodeURIComponent(item.sentence)}" title="Nghe phát âm chuẩn tiếng Việt">
            <span class="material-symbols-outlined" style="font-size:14px;">volume_up</span>
            Nghe Đọc
          </button>
          <button class="vocab-btn-action btn-select" data-text="${encodeURIComponent(item.sentence)}" data-tokens="${encodeURIComponent(item.pattern.join(','))}" title="Nạp vào khung dịch hội thoại">
            <span class="material-symbols-outlined" style="font-size:14px;">send</span>
            Hội Thoại
          </button>
        </div>
      </div>
    `).join('');

    // Gắn sự kiện cho các nút hành động trong card
    grid.querySelectorAll('.btn-speak').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const text = decodeURIComponent(btn.dataset.text);
        if (typeof this.onSpeakText === 'function') {
          this.onSpeakText(text);
        }
      });
    });

    grid.querySelectorAll('.btn-select').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const text = decodeURIComponent(btn.dataset.text);
        const tokens = decodeURIComponent(btn.dataset.tokens).split(',');
        if (typeof this.onSelectSentence === 'function') {
          this.onSelectSentence(text, tokens);
        }
      });
    });
  }
}
