import { describe, it, expect } from 'vitest';
import { HumanoidAvatarController, FINGER_NAMES, PHALANX_NAMES } from '../../../src/avatar/humanoidAvatarController.js';

describe('Humanoid Avatar Controller Tests', () => {
  it('khởi tạo thành công cấu trúc 15 khớp ngón tay cho mỗi bàn tay', () => {
    // Giả lập mock canvas tối giản
    const mockCanvas = {
      clientWidth: 640,
      clientHeight: 480,
      addEventListener: () => {},
      removeEventListener: () => {},
      getContext: () => ({
        getExtension: () => null,
        getParameter: () => 0,
        createTexture: () => ({}),
        bindTexture: () => {},
        texParameteri: () => {},
        enable: () => {},
        disable: () => {},
        clearColor: () => {},
        clearDepth: () => {},
        clear: () => {},
        viewport: () => {},
      })
    };

    const avatar = new HumanoidAvatarController(mockCanvas);
    expect(avatar.skeleton.rightArm).toBeDefined();
    expect(avatar.skeleton.leftArm).toBeDefined();

    // Kiểm tra đủ 5 ngón tay trên bàn tay phải
    FINGER_NAMES.forEach(fname => {
      const finger = avatar.skeleton.rightArm.fingers[fname];
      expect(finger).toBeDefined();
      expect(finger.phalanxes).toBeDefined();
      // Mỗi ngón phải có đủ 3 đốt xương (Proximal, Intermediate, Distal)
      expect(finger.phalanxes.length).toBe(3);
    });

    avatar.dispose();
  });

  it('hỗ trợ diễn cử chỉ và chuỗi liên tục (Sequence Controller)', () => {
    const mockCanvas = {
      clientWidth: 640,
      clientHeight: 480,
      addEventListener: () => {},
      removeEventListener: () => {},
      getContext: () => null
    };

    const avatar = new HumanoidAvatarController(mockCanvas);
    avatar.playSign('cam_on');
    expect(avatar.currentSignKey).toBe('cam_on');
    expect(avatar.isPlaying).toBe(true);

    avatar.playSequence(['chao_ban', 'cuu_toi']);
    expect(avatar.sequenceQueue).toEqual(['chao_ban', 'cuu_toi']);
    expect(avatar.currentSignKey).toBe('chao_ban');

    avatar.dispose();
  });

  it('thu hồi tài nguyên VRAM và hủy vòng lặp an toàn khi dispose()', () => {
    const mockCanvas = {
      clientWidth: 640,
      clientHeight: 480,
      addEventListener: () => {},
      removeEventListener: () => {},
      getContext: () => null
    };

    const avatar = new HumanoidAvatarController(mockCanvas);
    avatar.playSign('chao_ban');
    expect(avatar.isPlaying).toBe(true);
    
    avatar.dispose();
    expect(avatar.scene).toBeNull();
    expect(avatar.camera).toBeNull();
    expect(avatar.renderer).toBeNull();
    expect(avatar.isRendering).toBe(false);
  });
});
