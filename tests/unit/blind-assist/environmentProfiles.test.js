import { describe, it, expect } from 'vitest';
import { filterAnnouncements, createAnnouncementState, getInferenceSchedule, formatDistanceMeters, summarizeForSpacePress, parseBlindEnvironmentCommand } from '@/domains/blind-assist/environmentProfiles.js';
function det(label, vietnameseName, distanceMeters, centerX, extra) {
  return { label: label, vietnameseName: vietnameseName, distanceMeters: distanceMeters, box: { centerX: centerX === undefined ? 0.5 : centerX, y: 0.5, w: 0.2, h: 0.3 }, ...(extra || {}) };
}
const scene20 = [det('person', 'Người', 1.8), det('car', 'Xe ô tô', 3.0), det('motorcycle', 'Xe máy', 2.5), det('bottle', 'Chai nước', 1.2), det('cup', 'Cốc nước', 1.0), det('cell phone', 'Điện thoại', 0.9), det('chair', 'Ghế', 1.5), det('stairs', 'Bậc thang', 1.4), det('pole', 'Cột', 2.2), det('dog', 'Chó', 2.8), det('traffic light', 'Đèn giao thông', 4.0), det('person', 'Người', 2.0, 0.52), det('person', 'Người', 2.1, 0.48), det('book', 'Sách', 1.1), det('keys', 'Chìa khóa', 0.8), det('bus', 'Xe buýt', 4.5), det('bench', 'Ghế dài', 2.0, 0.3), det('door', 'Cửa', 1.6), det('bicycle', 'Xe đạp', 3.2), det('cup', 'Cốc nước', 1.3, 0.55)];
describe('environmentProfiles - Ho so moi truong Blind', () => {
  it('STREET: cung canh 20 vat, toi da 2 cau, khong co do nho trong nha', () => {
    const r = filterAnnouncements(scene20, 'street', createAnnouncementState(), 1000);
    expect(r.spoken.length).toBeLessThanOrEqual(2);
    expect(r.spoken.map((s) => s.label)).not.toContain('bottle');
    expect(r.spoken.map((s) => s.label)).not.toContain('cup');
    expect(r.spoken.map((s) => s.label)).not.toContain('cell phone');
    expect(r.spoken.length).toBeGreaterThan(0);
  });
  it('HOME: khong co cau giao thong nao', () => {
    const r = filterAnnouncements(scene20, 'home', createAnnouncementState(), 1000);
    expect(r.spoken.length).toBeLessThanOrEqual(1);
    expect(r.spoken.map((s) => s.label)).not.toContain('car');
    expect(r.spoken.map((s) => s.label)).not.toContain('traffic light');
    expect(r.spoken.map((s) => s.label)).not.toContain('bus');
  });
  it('QUIET: chi con nguy hiem rat gan', () => {
    const dets = [det('person', 'Người', 1.2, 0.5, { riskLevel: 'DANGER' }), det('bottle', 'Chai nước', 1.0), det('chair', 'Ghế', 1.0, 0.5, { riskLevel: 'SAFE' })];
    const r = filterAnnouncements(dets, 'quiet', createAnnouncementState(), 1000);
    expect(r.spoken).toHaveLength(1);
    expect(r.spoken[0].label).toBe('person');
  });
  it('vat ngoai hanh lang xa khong duoc noi, chi rung; vat ben canh rat gan thi duoc noi', () => {
    const far = filterAnnouncements([det('car', 'Xe ô tô', 3.0, 0.2)], 'street', createAnnouncementState(), 1000);
    expect(far.spoken).toHaveLength(0);
    expect(far.hapticOnly).toHaveLength(1);
    const near = filterAnnouncements([det('car', 'Xe ô tô', 0.8, 0.2, { riskLevel: 'DANGER' })], 'street', createAnnouncementState(), 1000);
    expect(near.spoken).toHaveLength(1);
  });
  it('cung 1 vat khong doc lai trong cooldown, het cooldown moi doc lai', () => {
    const st = createAnnouncementState();
    const d = [det('person', 'Người', 1.8)];
    expect(filterAnnouncements(d, 'street', st, 1000).spoken).toHaveLength(1);
    expect(filterAnnouncements(d, 'street', st, 2000).spoken).toHaveLength(0);
    expect(filterAnnouncements(d, 'street', st, 6000).spoken).toHaveLength(1);
  });
  it('3 nguoi gan nhau gop thanh 1 cau', () => {
    const dets = [det('person', 'Người', 1.8), det('person', 'Người', 2.0, 0.52), det('person', 'Người', 2.1, 0.48)];
    const r = filterAnnouncements(dets, 'street', createAnnouncementState(), 1000);
    expect(r.spoken).toHaveLength(1);
    expect(r.spoken[0].count).toBe(3);
    expect(r.spoken[0].text).toContain('3');
  });
  it('khoang cach lam tron theo luoi 0.25m, khong tao do chinh xac gia', () => {
    expect(formatDistanceMeters(1.5)).toBe('khoảng 1,5 mét');
    expect(formatDistanceMeters(1.37)).toBe('khoảng 1,25 mét');
  });
  it('lich chay: QUIET tat het module phu, HOME chay thua hon STREET', () => {
    const q = getInferenceSchedule('quiet');
    expect(q.enableCrosswalk).toBe(false);
    expect(q.enableSignage).toBe(false);
    expect(q.enableCurrency).toBe(false);
    expect(getInferenceSchedule('home').visionIntervalMs).toBeGreaterThan(getInferenceSchedule('street').visionIntervalMs);
  });
  it('bam Space: toi da 2 muc uu tien + 1 cau tom tat', () => {
    const r = summarizeForSpacePress(scene20, 'street', createAnnouncementState(), 1000);
    expect(r.spoken.length).toBeLessThanOrEqual(2);
    expect(r.summary).toContain('Còn');
  });
  it('lenh giong noi: dung 4 moi truong, ca khong dau, lenh la tra null', () => {
    expect(parseBlindEnvironmentCommand('ngoài đường')).toBe('street');
    expect(parseBlindEnvironmentCommand('ngoai duong')).toBe('street');
    expect(parseBlindEnvironmentCommand('tôi đang ở trong nhà')).toBe('home');
    expect(parseBlindEnvironmentCommand('đi siêu thị')).toBe('public');
    expect(parseBlindEnvironmentCommand('nơi công cộng')).toBe('public');
    expect(parseBlindEnvironmentCommand('chỉ nguy hiểm')).toBe('quiet');
    expect(parseBlindEnvironmentCommand('im lặng')).toBe('quiet');
    expect(parseBlindEnvironmentCommand('chai nước')).toBeNull();
    expect(parseBlindEnvironmentCommand('')).toBeNull();
  });
});
