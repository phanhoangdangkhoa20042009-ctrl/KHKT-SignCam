import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Landing Page Mobile UX/UI Enhancements (KHKT SignCam)', () => {
  const indexPath = path.resolve(process.cwd(), 'index.html');
  const indexHtml = fs.readFileSync(indexPath, 'utf-8');

  it('1. Thẻ meta viewport cấu hình tối ưu cho màn hình cảm ứng & tai thỏ di động (viewport-fit=cover)', () => {
    expect(indexHtml).toContain('viewport-fit=cover');
    expect(indexHtml).toContain('width=device-width');
    expect(indexHtml).toContain('maximum-scale=5.0');
  });

  it('2. Khai báo đầy đủ biến CSS Safe Area Insets và chiều cao Bottom Dock', () => {
    expect(indexHtml).toContain('--safe-top: env(safe-area-inset-top, 0px);');
    expect(indexHtml).toContain('--safe-bottom: env(safe-area-inset-bottom, 0px);');
    expect(indexHtml).toContain('--dock-height: 68px;');
    expect(indexHtml).toContain('html.font-sm');
    expect(indexHtml).toContain('html.font-lg');
  });

  it('3. Tích hợp Mobile Hamburger Menu và Drawer Điều Hướng Xúc Giác', () => {
    expect(indexHtml).toContain('id="mobileMenuBtn"');
    expect(indexHtml).toContain('id="mobileDrawerOverlay"');
    expect(indexHtml).toContain('id="mobileNavDrawer"');
    expect(indexHtml).toContain('id="drawerCloseBtn"');
    expect(indexHtml).toContain('aria-controls="mobileNavDrawer"');
    expect(indexHtml).toContain('role="dialog"');
    expect(indexHtml).toContain('aria-modal="true"');
  });

  it('4. Tích hợp Bảng Điều Khiển Trợ Năng (A11y) trực tiếp trên điện thoại (Cỡ chữ, Contrast, Haptic)', () => {
    expect(indexHtml).toContain('id="btnFontSm"');
    expect(indexHtml).toContain('id="btnFontMd"');
    expect(indexHtml).toContain('id="btnFontLg"');
    expect(indexHtml).toContain('id="btnToggleContrast"');
    expect(indexHtml).toContain('id="btnToggleHaptic"');
  });

  it('5. Tích hợp Thanh Trượt Chọn Nhanh Module (Mobile Horizontal Chips Scroller)', () => {
    expect(indexHtml).toContain('class="mobile-chips-container"');
    expect(indexHtml).toContain('class="mobile-chips-scroll"');
    expect(indexHtml).toContain('data-mod="all"');
    expect(indexHtml).toContain('data-mod="mod-1"');
    expect(indexHtml).toContain('data-mod="mod-2"');
    expect(indexHtml).toContain('data-mod="mod-3"');
    expect(indexHtml).toContain('data-mod="mod-4"');
    expect(indexHtml).toContain('data-mod="mod-5"');
    expect(indexHtml).toContain('id="mod-1"');
    expect(indexHtml).toContain('id="mod-5"');
  });

  it('6. Tích hợp Thanh Tác Vụ Nổi Dưới Đáy Màn Hình (Mobile Floating Bottom Dock)', () => {
    expect(indexHtml).toContain('id="mobileBottomDock"');
    expect(indexHtml).toContain('id="dockJumpBtn"');
    expect(indexHtml).toContain('id="dockA11yBtn"');
    expect(indexHtml).toContain('dock-btn-main');
    expect(indexHtml).toContain('VÀO STUDIO NGAY');
  });

  it('7. Tích hợp Chỉ Dẫn Vuốt Ngang Bảng So Sánh & Lightbox Phóng To Sơ Đồ Phần Cứng', () => {
    expect(indexHtml).toContain('class="table-scroll-wrapper"');
    expect(indexHtml).toContain('class="mobile-scroll-hint"');
    expect(indexHtml).toContain('id="hwImgWrap"');
    expect(indexHtml).toContain('id="schematicLightbox"');
    expect(indexHtml).toContain('id="lightboxCloseBtn"');
    expect(indexHtml).toContain('id="author-section"');
  });
});
