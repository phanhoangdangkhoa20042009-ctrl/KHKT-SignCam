/**
 * Điểm vào công khai của mô-đun Tìm Đồ Bằng Giọng Nói + Gemini Live.
 * Điều phối toàn bộ vòng đời: API Key -> VoiceFlow -> GeminiLiveClient -> AudioBridge -> 1 FPS JPEG stream.
 */

import { buildBlindFinderSystemPrompt } from './promptBuilder.js';
import {
  GEMINI_LIVE_WS_BASE,
  EPHEMERAL_WS_URL_V1ALPHA,
  DEFAULT_GEMINI_LIVE_MODEL,
  VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API,
  DEFAULT_SETUP_TIMEOUT_MS,
  GeminiLiveClient
} from './liveClient.js';
import {
  GEMINI_PROXY_URL_STORAGE_KEY,
  DEFAULT_LOCAL_TOKEN_PROXY_URL,
  detectKeyType,
  resolveTokenProxyUrl,
  fetchGeminiLiveToken
} from './tokenProvider.js';
import {
  GeminiLiveAudioBridge,
  downsampleFloat32ToInt16,
  int16ToBase64,
  base64ToInt16
} from './audioBridge.js';
import {
  VoiceFlowState,
  PROMPT_ASK_TARGET,
  STOP_KEYWORDS,
  isStopCommand,
  GeminiLiveVoiceFlow
} from './voiceFlow.js';

export const GEMINI_API_KEY_STORAGE_KEY = 'signcam_gemini_api_key';

export {
  VoiceFlowState,
  PROMPT_ASK_TARGET,
  STOP_KEYWORDS,
  isStopCommand,
  buildBlindFinderSystemPrompt,
  GEMINI_LIVE_WS_BASE,
  EPHEMERAL_WS_URL_V1ALPHA,
  DEFAULT_GEMINI_LIVE_MODEL,
  VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API,
  DEFAULT_SETUP_TIMEOUT_MS,
  GeminiLiveClient,
  GEMINI_PROXY_URL_STORAGE_KEY,
  DEFAULT_LOCAL_TOKEN_PROXY_URL,
  detectKeyType,
  resolveTokenProxyUrl,
  fetchGeminiLiveToken,
  GeminiLiveAudioBridge,
  downsampleFloat32ToInt16,
  int16ToBase64,
  base64ToInt16,
  GeminiLiveVoiceFlow
};

// Luu BYOK tam thoi trong RAM / sessionStorage (KHONG luu raw key lau dai trong localStorage)
let _sessionMemoryApiKey = '';

export function clearLegacyGeminiApiKey() {
  try {
    if (globalThis.localStorage && typeof globalThis.localStorage.removeItem === 'function') {
      globalThis.localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
    }
  } catch {
    // Ignore privacy-mode storage errors
  }
}

function resolveSessionStorage(storage) {
  if (storage) return storage;
  try {
    return globalThis.sessionStorage || null;
  } catch {
    return null;
  }
}

export function getSavedGeminiApiKey(storage) {
  if (!storage) {
    clearLegacyGeminiApiKey();
  }
  const store = resolveSessionStorage(storage);
  if (store && typeof store.getItem === 'function') {
    try {
      const val = store.getItem(GEMINI_API_KEY_STORAGE_KEY);
      const clean = typeof val === 'string' ? val.trim() : '';
      if (clean) return clean;
    } catch {
      // Fallback to in-memory key below
    }
  }
  return storage ? '' : _sessionMemoryApiKey;
}

export function saveGeminiApiKey(key, storage) {
  const clean = typeof key === 'string' ? key.trim() : '';
  if (!storage) {
    _sessionMemoryApiKey = clean;
    clearLegacyGeminiApiKey();
  }
  const store = resolveSessionStorage(storage);
  if (!store) return clean;
  try {
    if (!clean) {
      if (typeof store.removeItem === 'function') {
        store.removeItem(GEMINI_API_KEY_STORAGE_KEY);
      }
    } else if (typeof store.setItem === 'function') {
      store.setItem(GEMINI_API_KEY_STORAGE_KEY, clean);
    }
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
  return clean;
}

function buildOfflineFallbackMessage(reason) {
  switch (reason) {
    case 'offline':
      return 'Thiết bị đang ngoại tuyến. Đang chuyển sang dẫn đường ngoại tuyến bằng Sonar và phát hiện vật cản.';
    case 'vertex_express_unsupported':
      return 'Vertex AI Express key (AQ.) không hỗ trợ Gemini Live API. Đang chuyển sang dẫn đường ngoại tuyến.';
    case 'rate_limited':
    case 'quota_or_server_error':
      return 'Gemini Live tạm hết hạn mức hoặc quá tải. Đang chuyển sang dẫn đường ngoại tuyến bằng Sonar.';
    case 'proxy_not_configured':
    case 'proxy_unavailable':
    case 'timeout':
      return 'Không kết nối được máy chủ dẫn đường đám mây. Đang chuyển sang dẫn đường ngoại tuyến bằng Sonar và phát hiện vật cản.';
    case 'policy_or_model_error':
      return 'Phiên Gemini Live bị máy chủ từ chối (mã 1008). Đang chuyển sang dẫn đường ngoại tuyến.';
    default:
      return 'Mất kết nối dẫn đường đám mây. Đang chuyển sang dẫn đường ngoại tuyến bằng Sonar và phát hiện vật cản.';
  }
}

function classifyCloseReason(closeCode) {
  if (closeCode === 429) return 'rate_limited';
  if (closeCode === 1011) return 'quota_or_server_error';
  if (closeCode === 1008) return 'policy_or_model_error';
  return 'network_disconnect';
}

function normalizeFrameToBase64(frame) {
  if (!frame) return '';
  if (typeof frame === 'string') return frame;
  if (typeof frame.base64 === 'string') return frame.base64;
  if (typeof frame.toDataURL === 'function') {
    return frame.toDataURL('image/jpeg', 0.65);
  }
  return '';
}

export class GeminiLiveObjectFinder {
  constructor(options = {}) {
    this.speak = options.speak || null;
    this.frameProvider = options.frameProvider || null;
    this.onStateChange = options.onStateChange || null;
    this.onStatusText = options.onStatusText || null;
    this.onTranscript = options.onTranscript || null;
    this.onError = options.onError || null;
    this.onFallbackOffline = options.onFallbackOffline || null;

    this._clientFactory = options.clientFactory || ((hooks) => new GeminiLiveClient(hooks));
    this._audioBridgeFactory = options.audioBridgeFactory || ((hooks) => new GeminiLiveAudioBridge(hooks));
    this._hasCustomTokenFetcher = typeof options.tokenFetcher === 'function';
    this._tokenFetcher = options.tokenFetcher || fetchGeminiLiveToken;
    this._proxyUrl = typeof options.proxyUrl === 'string' ? options.proxyUrl.trim() : '';
    this._tokenTimeoutMs = Number.isFinite(options.tokenTimeoutMs) && options.tokenTimeoutMs > 0
      ? options.tokenTimeoutMs
      : 8000;
    this._setupTimeoutMs = Number.isFinite(options.setupTimeoutMs) && options.setupTimeoutMs > 0
      ? options.setupTimeoutMs
      : undefined;
    this._navigatorImpl = options.navigatorImpl;
    this._hostname = options.hostname;
    this._storage = options.storage || null;
    this._model = options.model || DEFAULT_GEMINI_LIVE_MODEL;
    this._frameIntervalMs = Number.isFinite(options.frameIntervalMs) && options.frameIntervalMs > 0
      ? options.frameIntervalMs
      : 1000;

    this._apiKey = '';
    this._state = VoiceFlowState.IDLE;
    this._targetObject = '';
    this._isConnected = false;
    this._framesSent = 0;
    this._lastFailureReason = null;

    this._client = null;
    this._audioBridge = null;
    this._frameTimer = null;
    this._frameInFlight = false;
    this._sessionGen = 0;
    this._isStopping = false;
    this._connectPromise = null;

    const voiceFlowOpts = {
      speak: this.speak,
      onStateChange: (nextState) => this._handleVoiceFlowState(nextState),
      onTargetReady: (target) => {
        this._connectPromise = this._beginLiveSearch(target);
      },
      onStop: () => {
        if (!this._isStopping) {
          this.stop();
        }
      },
      onTranscript: (text) => {
        if (typeof this.onTranscript === 'function') {
          this.onTranscript(text);
        }
      },
      onError: (err) => this._emitError(err)
    };

    if (Object.prototype.hasOwnProperty.call(options, 'speechRecognitionImpl')) {
      voiceFlowOpts.speechRecognitionImpl = options.speechRecognitionImpl;
    }

    this._voiceFlow = new GeminiLiveVoiceFlow(voiceFlowOpts);
  }

  _setState(nextState) {
    if (this._state === nextState) return;
    this._state = nextState;
    if (typeof this.onStateChange === 'function') {
      this.onStateChange(nextState);
    }
  }

  _setStatus(text) {
    if (typeof this.onStatusText === 'function' && text) {
      this.onStatusText(text);
    }
  }

  _emitError(err) {
    const error = err instanceof Error ? err : new Error(String(err || 'Lỗi Gemini Live'));
    if (typeof this.onError === 'function') {
      this.onError(error);
    }
  }

  _handleVoiceFlowState(nextState) {
    this._setState(nextState);
    if (nextState === VoiceFlowState.ASKING_TARGET) {
      this._setStatus('Đang hỏi: "Bạn muốn tìm gì?"');
    } else if (nextState === VoiceFlowState.LISTENING_TARGET) {
      this._setStatus('Đang nghe tên đồ vật bạn muốn tìm...');
    } else if (nextState === VoiceFlowState.IDLE) {
      this._setStatus('Đã sẵn sàng tìm đồ bằng giọng nói.');
    }
  }

  setFallbackOfflineHandler(handler) {
    this.onFallbackOffline = typeof handler === 'function' ? handler : null;
  }

  _resolveProxyUrl() {
    return resolveTokenProxyUrl({
      proxyUrl: this._proxyUrl,
      hostname: this._hostname
    });
  }

  _abortToIdleWithFallback(reason, targetObject, err = null, customMessageVi = '') {
    this._sessionGen += 1;
    this._lastFailureReason = reason || 'connect_failed';
    this._isStopping = true;
    const messageVi = customMessageVi || buildOfflineFallbackMessage(this._lastFailureReason);
    try {
      this._teardownLiveSession();
      this._voiceFlow.stopFlow();
      this._targetObject = '';
      this._setState(VoiceFlowState.IDLE);
      if (err) {
        this._emitError(err);
      }
      this._setStatus(messageVi);
      if (typeof this.onFallbackOffline === 'function') {
        this.onFallbackOffline({
          reason: this._lastFailureReason,
          targetObject: targetObject || '',
          messageVi
        });
      }
    } finally {
      this._isStopping = false;
    }
  }

  /**
   * Bắt đầu phiên tìm đồ (strict opt-in).
   * Ưu tiên Ephemeral Token proxy (1 chạm không cần nhập key);
   * chỉ fallback sang BYOK session-only khi người dùng chủ động cung cấp.
   * @param {{ apiKey?: string, directTarget?: string, proxyUrl?: string }} [params]
   */
  async start(params = {}) {
    this._lastFailureReason = null;
    if (typeof params.proxyUrl === 'string') {
      this._proxyUrl = params.proxyUrl.trim();
    }

    const directTarget = typeof params.directTarget === 'string' ? params.directTarget.trim() : '';
    const candidateKey = typeof params.apiKey === 'string' && params.apiKey.trim()
      ? params.apiKey.trim()
      : getSavedGeminiApiKey(this._storage);

    if (candidateKey && detectKeyType(candidateKey) === 'vertex_express') {
      const err = new Error(
        'VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API: Vertex AI Express key (AQ.) không hỗ trợ Gemini Live API. Hãy dùng Google AI Studio key (AIza...) hoặc Ephemeral Token proxy.'
      );
      err.code = VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API;
      this._abortToIdleWithFallback('vertex_express_unsupported', directTarget, err);
      return {
        started: false,
        error: 'vertex_express_unsupported',
        code: VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API,
        fallbackOffline: true
      };
    }

    const nav = this._navigatorImpl !== undefined ? this._navigatorImpl : globalThis.navigator;
    if (nav && nav.onLine === false) {
      this._abortToIdleWithFallback('offline', directTarget, null);
      return {
        started: false,
        error: 'offline',
        fallbackOffline: true
      };
    }

    const hasProxy = Boolean(this._resolveProxyUrl()) || this._hasCustomTokenFetcher;
    if (!hasProxy && !candidateKey) {
      this._abortToIdleWithFallback('proxy_not_configured', directTarget, null);
      return {
        started: false,
        error: 'proxy_not_configured',
        fallbackOffline: true
      };
    }

    // Dọn phiên cũ nếu đang chạy
    if (this._state !== VoiceFlowState.IDLE || this._client || this._audioBridge) {
      this.stop();
    }

    this._apiKey = candidateKey;
    if (candidateKey) {
      saveGeminiApiKey(candidateKey, this._storage);
    }

    if (directTarget) {
      const result = await this.submitTarget(directTarget);
      const started = Boolean(result.accepted && !result.stopped && this._isConnected && this._state === VoiceFlowState.SEARCHING);
      return {
        started,
        stopped: Boolean(result.stopped),
        state: this._state,
        targetObject: this._targetObject,
        ...(this._lastFailureReason ? { error: this._lastFailureReason, fallbackOffline: true } : {})
      };
    }

    await this._voiceFlow.startFlow();
    return {
      started: true,
      state: this._state,
      targetObject: this._targetObject
    };
  }

  /**
   * Nhập/xác nhận vật cần tìm (khi UI nhập tay hoặc khi phát hiện lệnh dừng).
   * @param {string} text
   */
  async submitTarget(text) {
    this._connectPromise = null;
    const result = this._voiceFlow.submitTarget(text);
    if (this._connectPromise) {
      await this._connectPromise;
    }
    return result;
  }

  async _beginLiveSearch(targetObject) {
    const sessionGen = ++this._sessionGen;
    this._teardownLiveSession();
    this._lastFailureReason = null;

    this._targetObject = targetObject;
    this._setState(VoiceFlowState.SEARCHING);
    this._setStatus(`Đang kết nối Gemini Live để tìm "${targetObject}"...`);

    const systemInstruction = buildBlindFinderSystemPrompt(targetObject);

    // 1. Uu tien xin Ephemeral Token tu proxy truoc; chi fallback BYOK session-only khi proxy khong san sang
    let connectParams = null;
    const resolvedProxyUrl = this._resolveProxyUrl();
    if (resolvedProxyUrl || this._hasCustomTokenFetcher) {
      let tokenResult;
      try {
        tokenResult = await this._tokenFetcher({
          targetObject,
          proxyUrl: resolvedProxyUrl || undefined,
          timeoutMs: this._tokenTimeoutMs,
          navigatorImpl: this._navigatorImpl,
          hostname: this._hostname
        });
      } catch (fetchErr) {
        tokenResult = {
          ok: false,
          code: 'proxy_unavailable',
          message: fetchErr?.message || 'Không thể lấy Ephemeral Token từ proxy.'
        };
      }

      if (sessionGen !== this._sessionGen) {
        return false;
      }

      if (tokenResult && tokenResult.ok) {
        connectParams = {
          wsUrl: tokenResult.wsUrl,
          token: tokenResult.token,
          model: tokenResult.model || this._model
        };
      } else {
        const failCode = tokenResult?.code || 'proxy_unavailable';
        const canFallbackByok = failCode !== 'offline' &&
          Boolean(this._apiKey) &&
          detectKeyType(this._apiKey) !== 'vertex_express';

        if (canFallbackByok) {
          connectParams = {
            apiKey: this._apiKey,
            systemInstruction,
            model: this._model
          };
        } else {
          const err = new Error(tokenResult?.message || buildOfflineFallbackMessage(failCode));
          err.code = failCode;
          this._abortToIdleWithFallback(failCode, targetObject, err, buildOfflineFallbackMessage(failCode));
          return false;
        }
      }
    } else if (this._apiKey) {
      connectParams = {
        apiKey: this._apiKey,
        systemInstruction,
        model: this._model
      };
    } else {
      this._abortToIdleWithFallback('proxy_not_configured', targetObject, null);
      return false;
    }

    const handleUnexpectedDisconnect = (closeEvent) => {
      if (sessionGen !== this._sessionGen || this._isStopping) return;
      if (!this._isConnected) return;
      const activeTarget = this._targetObject;
      const closeCode = closeEvent?.code ?? this._client?.lastCloseEvent?.code;
      const reason = classifyCloseReason(closeCode);
      const err = new Error(
        closeCode !== undefined
          ? `Kết nối Gemini Live bị ngắt từ máy chủ (code: ${closeCode}).`
          : 'Kết nối Gemini Live bị ngắt bất ngờ.'
      );
      if (closeCode !== undefined) err.closeCode = closeCode;
      this._abortToIdleWithFallback(reason, activeTarget, err);
    };

    const clientOptions = {
      model: connectParams.model || this._model,
      frameIntervalMs: this._frameIntervalMs,
      ...(this._setupTimeoutMs ? { setupTimeoutMs: this._setupTimeoutMs } : {}),
      onAudioChunk: (base64Pcm, mimeType) => {
        if (sessionGen !== this._sessionGen) return;
        if (this._audioBridge && typeof this._audioBridge.playPcmChunk === 'function') {
          this._audioBridge.playPcmChunk(base64Pcm, mimeType);
        }
      },
      onText: (text) => {
        if (sessionGen !== this._sessionGen) return;
        if (typeof this.onTranscript === 'function') {
          this.onTranscript(text);
        }
        this._setStatus(text);
      },
      onInterrupted: () => {
        if (sessionGen !== this._sessionGen) return;
        if (this._audioBridge && typeof this._audioBridge.clearPlaybackQueue === 'function') {
          this._audioBridge.clearPlaybackQueue();
        }
      },
      onClose: (closeEvent) => {
        handleUnexpectedDisconnect(closeEvent);
      },
      onStateChange: (clientState, meta) => {
        if (sessionGen !== this._sessionGen) return;
        if (clientState === 'disconnected') {
          if (this._isConnected) {
            handleUnexpectedDisconnect(meta);
          } else {
            this._isConnected = false;
          }
        }
      },
      onError: (err) => {
        if (sessionGen !== this._sessionGen) return;
        this._emitError(err);
      }
    };

    const client = this._clientFactory(clientOptions);

    const audioBridge = this._audioBridgeFactory({
      onPcmChunk: (base64Pcm16k) => {
        if (sessionGen !== this._sessionGen) return;
        if (this._client && typeof this._client.sendAudioChunk === 'function') {
          this._client.sendAudioChunk(base64Pcm16k);
        }
      },
      onError: (err) => {
        if (sessionGen !== this._sessionGen) return;
        this._emitError(err);
      }
    });

    this._client = client;
    this._audioBridge = audioBridge;

    try {
      await client.connect(connectParams);
    } catch (err) {
      if (sessionGen === this._sessionGen) {
        let reason = 'connect_failed';
        if (err?.code === VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API) {
          reason = 'vertex_express_unsupported';
        } else if (err?.code === 'SETUP_TIMEOUT') {
          reason = 'timeout';
        } else if (err?.closeCode !== undefined) {
          reason = classifyCloseReason(err.closeCode);
        }
        this._abortToIdleWithFallback(reason, targetObject, err);
      }
      return false;
    }

    // Nếu stop() được gọi trong lúc đang chờ connect()
    if (sessionGen !== this._sessionGen) {
      try { client.disconnect(); } catch { /* noop */ }
      try { void audioBridge.stop(); } catch { /* noop */ }
      return false;
    }

    this._isConnected = true;
    this._setStatus(`Đang tìm "${targetObject}". Hãy hướng camera từ từ xung quanh.`);

    // Mở cầu nối âm thanh 2 chiều (nếu không có mic vẫn tiếp tục gửi khung hình 1 FPS)
    try {
      if (typeof audioBridge.start === 'function') {
        await audioBridge.start();
      }
    } catch (err) {
      this._emitError(err);
    }

    if (sessionGen !== this._sessionGen) {
      try { client.disconnect(); } catch { /* noop */ }
      try { void audioBridge.stop(); } catch { /* noop */ }
      return false;
    }

    this._startFrameCaptureLoop(sessionGen);
    return true;
  }

  _startFrameCaptureLoop(sessionGen) {
    this._stopFrameCaptureLoop();
    if (typeof this.frameProvider !== 'function') return;

    const captureAndSend = async () => {
      if (sessionGen !== this._sessionGen || !this._isConnected || !this._client || this._frameInFlight) {
        return;
      }
      this._frameInFlight = true;
      try {
        const rawFrame = await this.frameProvider();
        if (sessionGen !== this._sessionGen || !this._isConnected || !this._client) return;
        const base64Jpeg = normalizeFrameToBase64(rawFrame);
        if (base64Jpeg) {
          const sent = this._client.sendVideoFrame(base64Jpeg);
          if (sent) {
            this._framesSent += 1;
          }
        }
      } catch (err) {
        this._emitError(err);
      } finally {
        this._frameInFlight = false;
      }
    };

    this._frameTimer = setInterval(() => {
      void captureAndSend();
    }, this._frameIntervalMs);
  }

  _stopFrameCaptureLoop() {
    if (this._frameTimer !== null) {
      clearInterval(this._frameTimer);
      this._frameTimer = null;
    }
    this._frameInFlight = false;
  }

  _teardownLiveSession() {
    this._stopFrameCaptureLoop();

    const client = this._client;
    this._client = null;
    this._isConnected = false;
    if (client && typeof client.disconnect === 'function') {
      try {
        client.disconnect();
      } catch {
        // Ignore teardown errors
      }
    }

    const audioBridge = this._audioBridge;
    this._audioBridge = null;
    if (audioBridge && typeof audioBridge.stop === 'function') {
      try {
        void audioBridge.stop();
      } catch {
        // Ignore teardown errors
      }
    }
  }

  /**
   * Gửi gợi ý/nhắc lại bằng văn bản vào phiên Gemini Live đang chạy.
   * @param {string} text
   * @returns {boolean}
   */
  sendText(text) {
    if (!this._isConnected || !this._client || typeof this._client.sendClientText !== 'function') {
      return false;
    }
    return this._client.sendClientText(text);
  }

  /**
   * Dừng toàn bộ phiên: voiceFlow, timer 1 FPS, GeminiLiveClient, AudioBridge và về IDLE.
   */
  stop() {
    this._sessionGen += 1;
    this._isStopping = true;
    try {
      this._teardownLiveSession();
      this._voiceFlow.stopFlow();
      this._targetObject = '';
      this._setState(VoiceFlowState.IDLE);
      this._setStatus('Đã dừng tìm đồ.');
    } finally {
      this._isStopping = false;
    }
  }

  getState() {
    return {
      state: this._state,
      targetObject: this._targetObject,
      isConnected: this._isConnected,
      framesSent: this._framesSent
    };
  }
}
