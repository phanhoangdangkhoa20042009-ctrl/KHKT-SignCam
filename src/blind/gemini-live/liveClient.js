/**
 * GeminiLiveClient — WebSocket client cho Gemini Multimodal Live API (BidiGenerateContent).
 * Strict Opt-in: không mở bất kỳ kết nối mạng nào trong constructor; chỉ kết nối khi gọi connect().
 */

import { detectKeyType } from './tokenProvider.js';

export const GEMINI_LIVE_WS_BASE =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

export const EPHEMERAL_WS_URL_V1ALPHA =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained';

export const DEFAULT_GEMINI_LIVE_MODEL = 'models/gemini-2.5-flash-native-audio-preview-12-2025';
export const VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API = 'VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API';
export const DEFAULT_SETUP_TIMEOUT_MS = 8000;

const WS_OPEN_STATE = 1;

function createCodedError(message, code, extra = {}) {
  const err = new Error(message);
  if (code) err.code = code;
  Object.assign(err, extra);
  return err;
}

function buildLiveWebSocketUrl({ wsUrl, token, apiKey, defaultWsBase }) {
  const cleanWsUrl = typeof wsUrl === 'string' ? wsUrl.trim() : '';
  const cleanToken = typeof token === 'string' ? token.trim() : '';
  const cleanKey = typeof apiKey === 'string' ? apiKey.trim() : '';

  const tokenType = detectKeyType(cleanToken);
  const keyType = detectKeyType(cleanKey);

  if (tokenType === 'vertex_express' || keyType === 'vertex_express') {
    throw createCodedError(
      'VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API: Vertex AI Express key (AQ.) không hỗ trợ Gemini Live API. Vui lòng dùng Google AI Studio key (AIza...) hoặc Ephemeral Token proxy.',
      VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API
    );
  }

  // Luong 1: Ephemeral Token (`auth_tokens/...`) -> luon dung BidiGenerateContentConstrained?access_token=...
  const ephemeralToken = tokenType === 'ephemeral'
    ? cleanToken
    : (keyType === 'ephemeral' ? cleanKey : '');

  if (ephemeralToken) {
    const base = cleanWsUrl && cleanWsUrl.startsWith('wss://')
      ? cleanWsUrl
      : EPHEMERAL_WS_URL_V1ALPHA;

    try {
      const parsed = new URL(base);
      parsed.searchParams.delete('key');
      if (!parsed.searchParams.get('access_token')) {
        parsed.searchParams.set('access_token', ephemeralToken);
      }
      return { url: parsed.toString(), mode: 'ephemeral' };
    } catch {
      const sep = base.includes('?') ? '&' : '?';
      return {
        url: `${base}${sep}access_token=${encodeURIComponent(ephemeralToken)}`,
        mode: 'ephemeral'
      };
    }
  }

  // Cho phep truyen thang wsUrl constrained da gan san access_token tu proxy
  if (cleanWsUrl && cleanWsUrl.startsWith('wss://') && /[?&]access_token=/.test(cleanWsUrl)) {
    return { url: cleanWsUrl, mode: 'ephemeral' };
  }

  // Luong 2: BYOK tuy chon (AIza... hoac test key hop le)
  const effectiveKey = cleanKey || cleanToken;
  if (!effectiveKey) {
    throw createCodedError(
      'Thiếu Gemini API Key hoặc Ephemeral Token để kết nối Gemini Live.',
      'MISSING_CREDENTIALS'
    );
  }

  const base = cleanWsUrl && cleanWsUrl.startsWith('wss://') ? cleanWsUrl : defaultWsBase;
  const sep = base.includes('?') ? '&' : '?';
  return {
    url: `${base}${sep}key=${encodeURIComponent(effectiveKey)}`,
    mode: 'byok'
  };
}

function mapCloseErrorCode(code) {
  if (code === 429) return 'RATE_LIMITED';
  if (code === 1011) return 'SERVER_OR_QUOTA_ERROR';
  if (code === 1008) return 'POLICY_OR_MODEL_ERROR';
  return 'WS_CLOSED';
}

function stripDataUrlPrefix(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  const idx = trimmed.indexOf('base64,');
  return idx >= 0 ? trimmed.slice(idx + 7).trim() : trimmed;
}

function normalizeModelName(model) {
  const clean = typeof model === 'string' ? model.trim() : '';
  if (!clean) return DEFAULT_GEMINI_LIVE_MODEL;
  return clean.startsWith('models/') ? clean : `models/${clean}`;
}

function extractFrameBase64(frame) {
  if (!frame) return '';
  if (typeof frame === 'string') return frame;
  if (typeof frame.base64 === 'string') return frame.base64;
  if (typeof frame.toDataURL === 'function') {
    return frame.toDataURL('image/jpeg', 0.65);
  }
  return '';
}

export class GeminiLiveClient {
  constructor(options = {}) {
    this.wsBase = options.wsBase || GEMINI_LIVE_WS_BASE;
    this.model = normalizeModelName(options.model || DEFAULT_GEMINI_LIVE_MODEL);
    this.frameIntervalMs = Number.isFinite(options.frameIntervalMs) && options.frameIntervalMs > 0
      ? options.frameIntervalMs
      : 1000;
    this.setupTimeoutMs = Number.isFinite(options.setupTimeoutMs) && options.setupTimeoutMs > 0
      ? options.setupTimeoutMs
      : DEFAULT_SETUP_TIMEOUT_MS;

    this._WebSocketImpl = options.WebSocketImpl || null;
    this.onAudioChunk = options.onAudioChunk || null;
    this.onText = options.onText || null;
    this.onInterrupted = options.onInterrupted || null;
    this.onStateChange = options.onStateChange || null;
    this.onError = options.onError || null;
    this.onSetupComplete = options.onSetupComplete || null;
    this.onClose = options.onClose || null;

    this._ws = null;
    this._videoTimer = null;
    this._setupTimer = null;
    this._pendingConnect = null;
    this._videoInFlight = false;
    this._lastVideoFrameSentAt = 0;
    this.lastCloseEvent = null;
    this.authMode = 'none';
    this.state = 'idle';
    this.setupComplete = false;
    this.framesSent = 0;
  }

  get isConnected() {
    return Boolean(this._ws && this._ws.readyState === WS_OPEN_STATE);
  }

  _setState(nextState, meta) {
    if (this.state === nextState) return;
    this.state = nextState;
    if (typeof this.onStateChange === 'function') {
      this.onStateChange(nextState, meta);
    }
  }

  _clearSetupTimer() {
    if (this._setupTimer !== null) {
      clearTimeout(this._setupTimer);
      this._setupTimer = null;
    }
  }

  _detachAndCloseSocket(ws, code = 1000, reason = 'Client disconnect') {
    if (!ws) return;
    ws.onopen = null;
    ws.onmessage = null;
    ws.onerror = null;
    ws.onclose = null;
    try {
      ws.close(code, reason);
    } catch {
      // Ignore close errors on already-closed sockets
    }
  }

  _emitError(err) {
    const error = err instanceof Error ? err : new Error(String(err || 'Gemini Live error'));
    if (typeof this.onError === 'function') {
      this.onError(error);
    }
    return error;
  }

  /**
   * Mở kết nối WebSocket tới Gemini Multimodal Live API, gửi gói setup và đợi setupComplete.
   * Hỗ trợ:
   *   (a) Ephemeral Token từ proxy: `{ wsUrl, token, model }` (`auth_tokens/...` -> `?access_token=...`)
   *   (b) BYOK tùy chọn: `{ apiKey, model, systemInstruction }` (từ chối ngay `AQ.`)
   * @param {{
   *   wsUrl?: string,
   *   token?: string,
   *   apiKey?: string,
   *   systemInstruction?: string,
   *   model?: string,
   *   responseModalities?: string[],
   *   setupTimeoutMs?: number,
   *   WebSocketImpl?: typeof WebSocket
   * }} params
   */
  connect(params = {}) {
    let urlInfo;
    try {
      urlInfo = buildLiveWebSocketUrl({
        wsUrl: params.wsUrl,
        token: params.token,
        apiKey: params.apiKey,
        defaultWsBase: this.wsBase
      });
    } catch (credErr) {
      const error = this._emitError(credErr);
      return Promise.reject(error);
    }

    const WsCtor = params.WebSocketImpl || this._WebSocketImpl || globalThis.WebSocket;
    if (typeof WsCtor !== 'function') {
      const error = this._emitError(new Error('Môi trường hiện tại không hỗ trợ WebSocket.'));
      return Promise.reject(error);
    }

    // Dọn kết nối cũ nếu đang mở
    if (this._ws || this._pendingConnect) {
      this.disconnect();
    }

    const targetModel = normalizeModelName(params.model || this.model);
    this.model = targetModel;
    this.authMode = urlInfo.mode;
    const modalities = Array.isArray(params.responseModalities) && params.responseModalities.length > 0
      ? params.responseModalities
      : ['AUDIO'];
    const systemText = typeof params.systemInstruction === 'string' ? params.systemInstruction.trim() : '';
    const setupTimeoutMs = Number.isFinite(params.setupTimeoutMs) && params.setupTimeoutMs > 0
      ? params.setupTimeoutMs
      : this.setupTimeoutMs;

    this.setupComplete = false;
    this.lastCloseEvent = null;
    this._lastVideoFrameSentAt = 0;
    this._setState('connecting');

    const ws = new WsCtor(urlInfo.url);
    this._ws = ws;

    return new Promise((resolve, reject) => {
      let settled = false;

      const settleResolve = () => {
        if (settled) return;
        settled = true;
        this._clearSetupTimer();
        if (this._pendingConnect?.ws === ws) {
          this._pendingConnect = null;
        }
        resolve();
      };

      const settleReject = (err) => {
        if (settled) return;
        settled = true;
        this._clearSetupTimer();
        if (this._pendingConnect?.ws === ws) {
          this._pendingConnect = null;
        }
        reject(err);
      };

      this._pendingConnect = { resolve: settleResolve, reject: settleReject, ws };

      this._setupTimer = setTimeout(() => {
        if (settled || this._ws !== ws) return;
        this.stopVideoStream();
        this._ws = null;
        this.setupComplete = false;
        this._detachAndCloseSocket(ws, 1000, 'Setup timeout');
        const timeoutErr = this._emitError(
          createCodedError(
            `Quá thời gian chờ setupComplete từ Gemini Live (${setupTimeoutMs}ms).`,
            'SETUP_TIMEOUT'
          )
        );
        this._setState('error');
        settleReject(timeoutErr);
      }, setupTimeoutMs);

      ws.onopen = () => {
        if (this._ws !== ws) return;

        const setupPayload = {
          setup: {
            model: targetModel,
            generationConfig: {
              responseModalities: modalities
            },
            outputAudioTranscription: {}
          }
        };

        if (systemText) {
          setupPayload.setup.systemInstruction = {
            parts: [{ text: systemText }]
          };
        }

        try {
          ws.send(JSON.stringify(setupPayload));
          this._setState('connected');
        } catch (sendErr) {
          this.stopVideoStream();
          this._ws = null;
          this.setupComplete = false;
          this._detachAndCloseSocket(ws, 1000, 'Setup send error');
          const error = this._emitError(sendErr);
          this._setState('error');
          settleReject(error);
        }
      };

      ws.onmessage = (event) => {
        if (this._ws !== ws) return;
        this._handleIncomingMessage(event?.data, ws);
      };

      ws.onerror = (event) => {
        if (this._ws !== ws) return;
        const rawErr = event instanceof Error ? event : (event?.error || new Error('Lỗi kết nối WebSocket Gemini Live.'));
        const error = this._emitError(rawErr);
        this._setState('error');
        if (!settled) {
          this.stopVideoStream();
          this._ws = null;
          this.setupComplete = false;
          this._detachAndCloseSocket(ws, 1006, 'WebSocket error');
          settleReject(error);
        }
      };

      ws.onclose = (event) => {
        if (this._ws !== ws) return;
        this.stopVideoStream();
        this._clearSetupTimer();
        this._ws = null;
        this.setupComplete = false;
        this.lastCloseEvent = event || null;
        this._setState('disconnected', event);
        if (typeof this.onClose === 'function') {
          this.onClose(event);
        }
        if (!settled) {
          const closeCode = event?.code ?? 'unknown';
          const reasonSuffix = event?.reason ? `: ${event.reason}` : '';
          settleReject(
            createCodedError(
              `Kết nối Gemini Live đã đóng (code: ${closeCode}${reasonSuffix}).`,
              mapCloseErrorCode(event?.code),
              { closeCode: event?.code }
            )
          );
        }
      };
    });
  }

  _handleIncomingMessage(rawData, expectedWs) {
    if (typeof rawData === 'string') {
      this._processMessageText(rawData);
      return;
    }
    if (rawData instanceof ArrayBuffer) {
      this._processMessageText(new TextDecoder().decode(new Uint8Array(rawData)));
      return;
    }
    if (ArrayBuffer.isView(rawData)) {
      this._processMessageText(new TextDecoder().decode(rawData));
      return;
    }
    if (rawData && typeof rawData.text === 'function') {
      rawData.text()
        .then((text) => {
          if (expectedWs && this._ws !== expectedWs) return;
          this._processMessageText(text);
        })
        .catch((err) => {
          if (expectedWs && this._ws !== expectedWs) return;
          this._emitError(err);
        });
    }
  }

  _processMessageText(text) {
    if (!text) return;

    let msg;
    try {
      msg = JSON.parse(text);
    } catch (err) {
      this._emitError(new Error(`Không thể đọc JSON từ Gemini Live: ${err.message}`));
      return;
    }

    if (msg.setupComplete) {
      this.setupComplete = true;
      this._setState('ready');
      if (this._pendingConnect && this._pendingConnect.ws === this._ws) {
        this._pendingConnect.resolve();
      }
      if (typeof this.onSetupComplete === 'function') {
        this.onSetupComplete();
      }
    }

    const serverContent = msg.serverContent;
    if (!serverContent) return;

    if (serverContent.interrupted === true) {
      if (typeof this.onInterrupted === 'function') {
        this.onInterrupted();
      }
    }

    const parts = serverContent.modelTurn?.parts;
    if (Array.isArray(parts)) {
      for (const part of parts) {
        if (part?.inlineData?.data) {
          const mimeType = part.inlineData.mimeType || 'audio/pcm;rate=24000';
          if (mimeType.startsWith('audio/') && typeof this.onAudioChunk === 'function') {
            this.onAudioChunk(part.inlineData.data, mimeType);
          }
        }
        if (typeof part?.text === 'string' && part.text.trim()) {
          if (typeof this.onText === 'function') {
            this.onText(part.text);
          }
        }
      }
    }

    const outputTranscript = serverContent.outputTranscription?.text;
    if (typeof outputTranscript === 'string' && outputTranscript.trim()) {
      if (typeof this.onText === 'function') {
        this.onText(outputTranscript);
      }
    }
  }

  _sendJson(payload) {
    if (!this.isConnected) return false;
    try {
      this._ws.send(JSON.stringify(payload));
      return true;
    } catch (err) {
      this._emitError(err);
      return false;
    }
  }

  /**
   * Gửi 1 khung hình JPEG dạng base64 với bộ điều tiết 1 FPS (mặc định 1000ms).
   * @param {string} base64Jpeg
   * @param {{ force?: boolean }} options
   * @returns {boolean}
   */
  sendVideoFrame(base64Jpeg, options = {}) {
    if (!this.isConnected) return false;
    const cleanData = stripDataUrlPrefix(base64Jpeg);
    if (!cleanData) return false;

    const now = Date.now();
    if (!options.force && this._lastVideoFrameSentAt > 0 && (now - this._lastVideoFrameSentAt) < this.frameIntervalMs) {
      return false;
    }

    const sent = this._sendJson({
      realtimeInput: {
        video: {
          mimeType: 'image/jpeg',
          data: cleanData
        }
      }
    });

    if (sent) {
      this._lastVideoFrameSentAt = now;
      this.framesSent += 1;
    }
    return sent;
  }

  /**
   * Bật timer chụp & gửi khung hình định kỳ (mặc định 1 FPS = 1000ms).
   * @param {() => (string | Promise<string> | { base64?: string, toDataURL?: Function })} frameProvider
   * @param {number | { intervalMs?: number, immediate?: boolean }} intervalOrOptions
   */
  startVideoStream(frameProvider, intervalOrOptions = 1000) {
    this.stopVideoStream();
    if (typeof frameProvider !== 'function') return;

    const opts = typeof intervalOrOptions === 'object' && intervalOrOptions !== null
      ? intervalOrOptions
      : { intervalMs: intervalOrOptions };

    const intervalMs = Number.isFinite(opts.intervalMs) && opts.intervalMs > 0
      ? opts.intervalMs
      : this.frameIntervalMs;
    this.frameIntervalMs = intervalMs;

    const tick = async () => {
      if (!this.isConnected || this._videoInFlight) return;
      this._videoInFlight = true;
      try {
        const rawFrame = await frameProvider();
        const b64 = extractFrameBase64(rawFrame);
        if (b64) {
          this.sendVideoFrame(b64);
        }
      } catch (err) {
        this._emitError(err);
      } finally {
        this._videoInFlight = false;
      }
    };

    if (opts.immediate) {
      void tick();
    }

    this._videoTimer = setInterval(() => {
      void tick();
    }, intervalMs);
  }

  stopVideoStream() {
    if (this._videoTimer !== null) {
      clearInterval(this._videoTimer);
      this._videoTimer = null;
    }
    this._videoInFlight = false;
  }

  /**
   * Gửi gói âm thanh PCM 16kHz Int16 dạng base64.
   * @param {string} base64Pcm16k
   * @returns {boolean}
   */
  sendAudioChunk(base64Pcm16k) {
    if (!this.isConnected) return false;
    const cleanData = stripDataUrlPrefix(base64Pcm16k);
    if (!cleanData) return false;

    return this._sendJson({
      realtimeInput: {
        audio: {
          mimeType: 'audio/pcm;rate=16000',
          data: cleanData
        }
      }
    });
  }

  /**
   * Gửi tin nhắn văn bản bổ sung tới phiên Gemini Live (clientContent).
   * @param {string} text
   * @param {boolean} turnComplete
   * @returns {boolean}
   */
  sendClientText(text, turnComplete = true) {
    if (!this.isConnected) return false;
    const clean = typeof text === 'string' ? text.trim() : '';
    if (!clean) return false;

    return this._sendJson({
      clientContent: {
        turns: [
          {
            role: 'user',
            parts: [{ text: clean }]
          }
        ],
        turnComplete: Boolean(turnComplete)
      }
    });
  }

  /**
   * Ngắt kết nối và dọn sạch timer + socket, không rò rỉ tài nguyên.
   */
  disconnect() {
    this.stopVideoStream();
    this._clearSetupTimer();
    const pending = this._pendingConnect;
    this._pendingConnect = null;

    const ws = this._ws;
    this._ws = null;
    this.setupComplete = false;
    this._lastVideoFrameSentAt = 0;

    if (ws) {
      this._detachAndCloseSocket(ws, 1000, 'Client disconnect');
    }

    if (pending) {
      pending.reject(createCodedError('Kết nối Gemini Live đã bị hủy bởi người dùng.', 'CLIENT_DISCONNECTED'));
    }

    if (this.state !== 'idle') {
      this._setState('disconnected');
    }
  }
}
