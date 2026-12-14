import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CameraManager, CameraSourceType } from '@/camera/cameraManager.js';

function createMockStream(id = 'stream-1') {
  const track = { id: `${id}-v0`, kind: 'video', readyState: 'live', enabled: true, stop: vi.fn() };
  return {
    id,
    active: true,
    _track: track,
    getVideoTracks: () => [track],
    getAudioTracks: () => [],
    getTracks: () => [track]
  };
}

function createMockVideo() {
  return {
    srcObject: null,
    readyState: 4,
    style: { transform: '', opacity: '1', display: 'block' },
    play: vi.fn(async () => {})
  };
}

function createMockCanvas() {
  return {
    width: 640,
    height: 480,
    style: { display: 'none' },
    getContext: () => ({ drawImage: vi.fn() })
  };
}

describe('CameraManager Shared Stream & HTTPS Mixed-Content Guards', () => {
  let originalNavigator;
  let originalWindow;
  let originalFetch;
  let originalLocalStorage;

  beforeEach(() => {
    originalNavigator = globalThis.navigator;
    originalWindow = globalThis.window;
    originalFetch = globalThis.fetch;
    originalLocalStorage = globalThis.localStorage;

    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(String(k), String(v)),
      removeItem: (k) => store.delete(String(k))
    };
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true
    });
    globalThis.window = originalWindow;
    globalThis.fetch = originalFetch;
    globalThis.localStorage = originalLocalStorage;
  });

  it('keeps 1 shared MediaStream alive across POV_SPEAK <-> OBSERVER <-> LEARN on a 1-webcam Desktop', async () => {
    const stream1 = createMockStream('desktop-cam');
    const getUserMedia = vi.fn(async () => stream1);
    const enumerateDevices = vi.fn(async () => [
      { kind: 'videoinput', deviceId: 'laptop-cam-1', label: 'Integrated Webcam' }
    ]);

    Object.defineProperty(globalThis, 'navigator', {
      value: { mediaDevices: { getUserMedia, enumerateDevices } },
      configurable: true,
      writable: true
    });

    const mainVideo = createMockVideo();
    const tutorVideo = createMockVideo();
    const mgr = new CameraManager(mainVideo, createMockCanvas());

    // 1. Enter POV_SPEAK (environment)
    await mgr.start(CameraSourceType.WEBCAM_ENVIRONMENT);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(mgr.stream).toBe(stream1);

    // 2. Switch to OBSERVER (user) -> MUST reuse stream1 without stopping track or calling getUserMedia again!
    await mgr.start(CameraSourceType.WEBCAM_USER);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(stream1._track.stop).not.toHaveBeenCalled();
    expect(mgr.stream).toBe(stream1);

    // 3. Switch to LEARN -> re-attach SAME stream to tutorVideo and update mirror
    mgr.setFlipped(true);
    mgr.attachToVideoElement(tutorVideo, { mirrored: true });
    expect(tutorVideo.srcObject).toBe(stream1);
    expect(tutorVideo.style.transform).toBe('scaleX(-1)');
    expect(mainVideo.style.transform).toBe('scaleX(-1)');

    // 4. Switch back to POV_SPEAK (environment) -> still SAME stream!
    await mgr.start(CameraSourceType.WEBCAM_ENVIRONMENT);
    mgr.setFlipped(false);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(stream1._track.stop).not.toHaveBeenCalled();
    expect(mgr.stream).toBe(stream1);
    expect(mainVideo.style.transform).toBe('scaleX(1)');
  });

  it('switches camera tracks when >= 2 cameras exist and facingMode changes', async () => {
    const envStream = createMockStream('back-cam');
    const userStream = createMockStream('front-cam');
    const getUserMedia = vi.fn()
      .mockResolvedValueOnce(envStream)
      .mockResolvedValueOnce(userStream);
    const enumerateDevices = vi.fn(async () => [
      { kind: 'videoinput', deviceId: 'cam-back', label: 'Back Camera' },
      { kind: 'videoinput', deviceId: 'cam-front', label: 'Front Camera' }
    ]);

    Object.defineProperty(globalThis, 'navigator', {
      value: { mediaDevices: { getUserMedia, enumerateDevices } },
      configurable: true,
      writable: true
    });

    const mgr = new CameraManager(createMockVideo(), createMockCanvas());
    await mgr.start(CameraSourceType.WEBCAM_ENVIRONMENT);
    expect(mgr.stream).toBe(envStream);

    await mgr.start(CameraSourceType.WEBCAM_USER);
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(envStream._track.stop).toHaveBeenCalledTimes(1);
    expect(mgr.stream).toBe(userStream);
  });

  it('enforces zero HTTPS Mixed Content and skips HTTP ESP32 polling unless explicitly opted in', async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy;

    // HTTPS -> always blocked with 0 fetch calls
    globalThis.window = {
      location: { protocol: 'https:', hostname: 'suachuadanhda-bnh.web.app' },
      isSecureContext: true
    };
    const httpsRes = await CameraManager.checkEsp32Available();
    expect(httpsRes).toEqual({ available: false, reason: 'MIXED_CONTENT_BLOCKED' });
    expect(fetchSpy).not.toHaveBeenCalled();

    // HTTP localhost with requireOptIn: true -> blocked when not opted in, 0 fetch calls
    globalThis.window = {
      location: { protocol: 'http:', hostname: 'localhost' },
      isSecureContext: true
    };
    const notOptedRes = await CameraManager.checkEsp32Available({ requireOptIn: true });
    expect(notOptedRes).toEqual({ available: false, reason: 'NOT_OPTED_IN' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
