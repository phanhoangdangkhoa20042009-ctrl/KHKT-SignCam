import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  MediaPermissionManager,
  MediaPermissionState
} from '@/hardware/mediaPermissionManager.js';

function createMockStream({ video = true, audio = true } = {}) {
  const videoTracks = video ? [{ kind: 'video', readyState: 'live', stop: vi.fn() }] : [];
  const audioTracks = audio ? [{ kind: 'audio', readyState: 'live', stop: vi.fn() }] : [];
  return {
    active: true,
    getVideoTracks: () => videoTracks,
    getAudioTracks: () => audioTracks,
    getTracks: () => [...videoTracks, ...audioTracks]
  };
}

describe('MediaPermissionManager', () => {
  let originalNavigator;

  beforeEach(() => {
    originalNavigator = globalThis.navigator;
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true
    });
  });

  function setMockNavigator(navObj) {
    Object.defineProperty(globalThis, 'navigator', {
      value: navObj,
      configurable: true,
      writable: true
    });
  }

  it('reports unsupported when mediaDevices.getUserMedia is missing', async () => {
    setMockNavigator({});
    const mgr = new MediaPermissionManager();
    const status = await mgr.checkPermissions();

    expect(status.supported).toBe(false);
    expect(status.camera).toBe(MediaPermissionState.UNSUPPORTED);
    expect(status.microphone).toBe(MediaPermissionState.UNSUPPORTED);

    const req = await mgr.requestMediaAccess({ video: true, audio: true });
    expect(req.stream).toBeNull();
    expect(req.cameraState).toBe(MediaPermissionState.UNSUPPORTED);
    expect(req.errorCode).toBe('UNSUPPORTED');
  });

  it('distinguishes prompt, granted, denied, and no-device via Permissions API + enumerateDevices', async () => {
    setMockNavigator({
      mediaDevices: {
        getUserMedia: vi.fn(),
        enumerateDevices: vi.fn(async () => [
          { kind: 'videoinput', deviceId: 'cam-1', label: 'Webcam' }
          // No audioinput!
        ])
      },
      permissions: {
        query: vi.fn(async ({ name }) => ({
          state: name === 'camera' ? 'prompt' : 'granted',
          onchange: null
        }))
      }
    });

    const mgr = new MediaPermissionManager();
    const status = await mgr.checkPermissions();

    expect(status.camera).toBe(MediaPermissionState.PROMPT);
    expect(status.microphone).toBe(MediaPermissionState.NO_DEVICE);
    expect(status.cameraCount).toBe(1);
    expect(status.micCount).toBe(0);
  });

  it('falls back safely when Permissions API is missing or throws', async () => {
    setMockNavigator({
      mediaDevices: {
        getUserMedia: vi.fn(),
        enumerateDevices: vi.fn(async () => [
          { kind: 'videoinput', deviceId: 'cam-1' },
          { kind: 'audioinput', deviceId: 'mic-1' }
        ])
      },
      permissions: {
        query: vi.fn(async () => {
          throw new TypeError('Unsupported permission descriptor');
        })
      }
    });

    const mgr = new MediaPermissionManager();
    const status = await mgr.checkPermissions();

    expect(status.camera).toBe(MediaPermissionState.PROMPT);
    expect(status.microphone).toBe(MediaPermissionState.PROMPT);
    expect(status.cameraCount).toBe(1);
    expect(status.micCount).toBe(1);
  });

  it('grants both video and audio on successful requestMediaAccess', async () => {
    const mockStream = createMockStream({ video: true, audio: true });
    setMockNavigator({
      mediaDevices: {
        getUserMedia: vi.fn(async () => mockStream),
        enumerateDevices: vi.fn(async () => [
          { kind: 'videoinput', deviceId: 'cam-1' },
          { kind: 'audioinput', deviceId: 'mic-1' }
        ])
      },
      permissions: {
        query: vi.fn(async () => ({ state: 'granted', onchange: null }))
      }
    });

    const mgr = new MediaPermissionManager();
    const res = await mgr.requestMediaAccess({ video: true, audio: true });

    expect(res.stream).toBe(mockStream);
    expect(res.videoGranted).toBe(true);
    expect(res.audioGranted).toBe(true);
    expect(res.cameraState).toBe(MediaPermissionState.GRANTED);
    expect(res.micState).toBe(MediaPermissionState.GRANTED);
    expect(res.partialFallback).toBeNull();
  });

  it('falls back cleanly to video-only when mic is absent and reports no-device for mic', async () => {
    const videoOnlyStream = createMockStream({ video: true, audio: false });
    const getUserMedia = vi.fn(async (constraints) => {
      if (constraints.audio) {
        const err = new Error('No microphone found');
        err.name = 'NotFoundError';
        throw err;
      }
      return videoOnlyStream;
    });

    setMockNavigator({
      mediaDevices: {
        getUserMedia,
        enumerateDevices: vi.fn(async () => [
          { kind: 'videoinput', deviceId: 'cam-1' }
        ])
      },
      permissions: {
        query: vi.fn(async () => ({ state: 'granted', onchange: null }))
      }
    });

    const mgr = new MediaPermissionManager();
    const res = await mgr.requestMediaAccess({ video: true, audio: true });

    expect(res.stream).toBe(videoOnlyStream);
    expect(res.videoGranted).toBe(true);
    expect(res.audioGranted).toBe(false);
    expect(res.cameraState).toBe(MediaPermissionState.GRANTED);
    expect(res.micState).toBe(MediaPermissionState.NO_DEVICE);
    expect(res.partialFallback).toBe('video-only');
  });

  it('reports denied on NotAllowedError and NotReadableError when camera is busy', async () => {
    setMockNavigator({
      mediaDevices: {
        getUserMedia: vi.fn(async () => {
          const err = new Error('Permission denied');
          err.name = 'NotAllowedError';
          throw err;
        }),
        enumerateDevices: vi.fn(async () => [
          { kind: 'videoinput', deviceId: 'cam-1' },
          { kind: 'audioinput', deviceId: 'mic-1' }
        ])
      },
      permissions: {
        query: vi.fn(async () => ({ state: 'denied', onchange: null }))
      }
    });

    const mgr = new MediaPermissionManager();
    const deniedRes = await mgr.requestMediaAccess({ video: true, audio: true });
    expect(deniedRes.stream).toBeNull();
    expect(deniedRes.cameraState).toBe(MediaPermissionState.DENIED);
    expect(deniedRes.micState).toBe(MediaPermissionState.DENIED);

    // Now test NotReadableError (webcam busy in Zoom/Teams)
    setMockNavigator({
      mediaDevices: {
        getUserMedia: vi.fn(async () => {
          const err = new Error('Could not start video source');
          err.name = 'NotReadableError';
          throw err;
        }),
        enumerateDevices: vi.fn(async () => [
          { kind: 'videoinput', deviceId: 'cam-1' }
        ])
      },
      permissions: {
        query: vi.fn(async () => ({ state: 'prompt', onchange: null }))
      }
    });

    const busyMgr = new MediaPermissionManager();
    const busyRes = await busyMgr.requestMediaAccess({ video: true, audio: false });
    expect(busyRes.stream).toBeNull();
    expect(busyRes.errorCode).toBe('NotReadableError');
    expect(busyRes.cameraState).toBe(MediaPermissionState.PROMPT);
  });
});
