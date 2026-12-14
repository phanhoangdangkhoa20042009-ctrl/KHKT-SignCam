/**
 * Token provider cho Gemini Live API (Ephemeral Tokens).
 * Khong bao gio luu hay phat tan API key goc (AIza...) tren client;
 * chi goi proxy noi bo (ESP32 bridge 127.0.0.1:5000) hoac proxy cong khai (VITE_GEMINI_TOKEN_PROXY_URL)
 * de nhan ephemeral token ngan han (`auth_tokens/...`).
 */

export const GEMINI_PROXY_URL_STORAGE_KEY = 'signcam_gemini_proxy_url';
export const DEFAULT_LOCAL_TOKEN_PROXY_URL = 'http://127.0.0.1:5000/api/gemini-live/token';
export const DEFAULT_TOKEN_TIMEOUT_MS = 8000;
export const VERTEX_EXPRESS_UNSUPPORTED_CODE = 'VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API';

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/**
 * Phan loai dinh dang key/token Gemini.
 * @param {string} key
 * @returns {'ephemeral' | 'ai_studio' | 'vertex_express' | 'unknown'}
 */
export function detectKeyType(key) {
  if (typeof key !== 'string') return 'unknown';
  const clean = key.trim();
  if (!clean) return 'unknown';
  if (/^auth_tokens\//.test(clean)) return 'ephemeral';
  if (/^AIza/.test(clean)) return 'ai_studio';
  if (/^AQ\./.test(clean)) return 'vertex_express';
  return 'unknown';
}

function sanitizeProxyUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const clean = rawUrl.trim();
  if (!clean) return '';
  if (detectKeyType(clean) !== 'unknown') return '';
  if (/^https?:\/\/\S+$/i.test(clean) || /^\/\S+$/.test(clean)) {
    return clean;
  }
  return '';
}

function sanitizeTargetObject(targetObject) {
  if (typeof targetObject !== 'string') return '';
  return targetObject
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

function isValidConstrainedGeminiWsUrl(wsUrl) {
  if (typeof wsUrl !== 'string' || !wsUrl) return false;
  try {
    const parsed = new URL(wsUrl);
    return (
      parsed.protocol === 'wss:' &&
      parsed.hostname === 'generativelanguage.googleapis.com' &&
      parsed.pathname.includes('BidiGenerateContentConstrained') &&
      !parsed.searchParams.has('key')
    );
  } catch {
    return false;
  }
}

function readLocalStorageItem(key, storage) {
  let store = storage;
  if (!store) {
    try {
      store = globalThis.localStorage || null;
    } catch {
      store = null;
    }
  }
  if (!store || typeof store.getItem !== 'function') return '';
  try {
    const val = store.getItem(key);
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

/**
 * Xac dinh URL proxy cap ephemeral token Gemini Live.
 * Thu tu uu tien:
 *   1. Tham so `proxyUrl` truyen truc tiep
 *   2. `import.meta.env?.VITE_GEMINI_TOKEN_PROXY_URL` (chi chua public URL, KHONG chua API key)
 *   3. `localStorage['signcam_gemini_proxy_url']`
 *   4. Khi chay tren `localhost`/`127.0.0.1`: mac dinh `http://127.0.0.1:5000/api/gemini-live/token`
 * @param {{ proxyUrl?: string, storage?: Storage, hostname?: string, env?: Record<string, any> }} [options]
 * @returns {string}
 */
export function resolveTokenProxyUrl(options = {}) {
  const explicit = sanitizeProxyUrl(options.proxyUrl);
  if (explicit) return explicit;

  const envObj = options.env !== undefined
    ? options.env
    : (typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : null);
  const envUrl = sanitizeProxyUrl(envObj?.VITE_GEMINI_TOKEN_PROXY_URL);
  if (envUrl) return envUrl;

  const storedUrl = sanitizeProxyUrl(readLocalStorageItem(GEMINI_PROXY_URL_STORAGE_KEY, options.storage));
  if (storedUrl) return storedUrl;

  let hostname = '';
  if (typeof options.hostname === 'string') {
    hostname = options.hostname.trim().toLowerCase();
  } else {
    try {
      hostname = String(globalThis.location?.hostname || '').trim().toLowerCase();
    } catch {
      hostname = '';
    }
  }

  if (LOCAL_HOSTNAMES.has(hostname)) {
    return DEFAULT_LOCAL_TOKEN_PROXY_URL;
  }

  return '';
}

/**
 * Goi POST toi token proxy de xin ephemeral token ngan han cho phien Gemini Live.
 * @param {{
 *   targetObject?: string,
 *   proxyUrl?: string,
 *   timeoutMs?: number,
 *   fetchImpl?: typeof fetch,
 *   navigatorImpl?: { onLine?: boolean } | null,
 *   storage?: Storage,
 *   hostname?: string,
 *   env?: Record<string, any>
 * }} [params]
 * @returns {Promise<
 *   | { ok: true, token: string, wsUrl: string, model: string, apiVersion: string, expiresAt: string | null }
 *   | { ok: false, code: 'offline' | 'proxy_not_configured' | 'proxy_unavailable' | 'rate_limited' | 'vertex_express_unsupported' | 'timeout', message: string }
 * >}
 */
export async function fetchGeminiLiveToken(params = {}) {
  const nav = params.navigatorImpl !== undefined ? params.navigatorImpl : globalThis.navigator;
  if (nav && nav.onLine === false) {
    return {
      ok: false,
      code: 'offline',
      message: 'Thiết bị đang ngoại tuyến (không có kết nối mạng).'
    };
  }

  const resolvedUrl = resolveTokenProxyUrl({
    proxyUrl: params.proxyUrl,
    storage: params.storage,
    hostname: params.hostname,
    env: params.env
  });

  if (!resolvedUrl) {
    return {
      ok: false,
      code: 'proxy_not_configured',
      message: 'Chưa cấu hình máy chủ cấp Ephemeral Token cho Gemini Live.'
    };
  }

  const fetcher = params.fetchImpl || globalThis.fetch;
  if (typeof fetcher !== 'function') {
    return {
      ok: false,
      code: 'proxy_unavailable',
      message: 'Môi trường hiện tại không hỗ trợ gửi yêu cầu tới proxy token.'
    };
  }

  const timeoutMs = Number.isFinite(params.timeoutMs) && params.timeoutMs > 0
    ? params.timeoutMs
    : DEFAULT_TOKEN_TIMEOUT_MS;
  const targetObject = sanitizeTargetObject(params.targetObject);

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timedOut = false;
  let timer = null;

  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      if (controller) {
        try {
          controller.abort();
        } catch {
          // Ignore abort errors
        }
      }
      const err = new Error('Token proxy request timed out');
      err.name = 'AbortError';
      reject(err);
    }, timeoutMs);
  });

  let response;
  try {
    const fetchPromise = Promise.resolve(
      fetcher(resolvedUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({ targetObject }),
        cache: 'no-store',
        signal: controller ? controller.signal : undefined
      })
    );
    // Prevent unhandled rejection when timeoutPromise wins the race and controller.abort() rejects fetchPromise later
    fetchPromise.catch(() => {});
    response = await Promise.race([fetchPromise, timeoutPromise]);
  } catch (err) {
    if (timedOut || err?.name === 'AbortError') {
      return {
        ok: false,
        code: 'timeout',
        message: 'Quá thời gian chờ máy chủ cấp token Gemini Live.'
      };
    }
    if (nav && nav.onLine === false) {
      return {
        ok: false,
        code: 'offline',
        message: 'Mất kết nối mạng khi yêu cầu token Gemini Live.'
      };
    }
    return {
      ok: false,
      code: 'proxy_unavailable',
      message: 'Không thể kết nối máy chủ cấp token Gemini Live.'
    };
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
    }
  }

  let payload = null;
  try {
    if (response && typeof response.json === 'function') {
      payload = await response.json();
    }
  } catch {
    payload = null;
  }

  if (!response || !response.ok) {
    const status = response?.status ?? 0;
    const errorCode = payload?.error || payload?.code || '';
    if (status === 429) {
      return {
        ok: false,
        code: 'rate_limited',
        message: payload?.message || 'Đã vượt quá giới hạn tần suất yêu cầu Gemini Live. Vui lòng thử lại sau.'
      };
    }
    if (errorCode === VERTEX_EXPRESS_UNSUPPORTED_CODE) {
      return {
        ok: false,
        code: 'vertex_express_unsupported',
        message: payload?.message || 'Vertex AI Express key (AQ.) không hỗ trợ Gemini Live API. Cần dùng Google AI Studio key (AIza...).'
      };
    }
    if (status === 503 && errorCode === 'PROXY_KEY_NOT_CONFIGURED') {
      return {
        ok: false,
        code: 'proxy_not_configured',
        message: payload?.message || 'Máy chủ token chưa được cấu hình GEMINI_API_KEY.'
      };
    }
    return {
      ok: false,
      code: 'proxy_unavailable',
      message: payload?.message || `Máy chủ token trả về lỗi HTTP ${status || 'unknown'}.`
    };
  }

  const token = typeof payload?.token === 'string' ? payload.token.trim() : '';
  const wsUrl = typeof payload?.wsUrl === 'string' ? payload.wsUrl.trim() : '';
  const model = typeof payload?.model === 'string' ? payload.model.trim() : '';
  const apiVersion = typeof payload?.apiVersion === 'string' && payload.apiVersion.trim()
    ? payload.apiVersion.trim()
    : 'v1alpha';
  const expiresAt = typeof payload?.expiresAt === 'string' && payload.expiresAt.trim()
    ? payload.expiresAt.trim()
    : null;

  // Chi chap nhan ephemeral token `auth_tokens/...`, tu choi raw key (AIza / AQ.)
  if (detectKeyType(token) !== 'ephemeral') {
    return {
      ok: false,
      code: 'proxy_unavailable',
      message: 'Máy chủ proxy không trả về ephemeral token hợp lệ (auth_tokens/...).'
    };
  }

  if (!isValidConstrainedGeminiWsUrl(wsUrl)) {
    return {
      ok: false,
      code: 'proxy_unavailable',
      message: 'Máy chủ proxy không trả về địa chỉ WebSocket BidiGenerateContentConstrained hợp lệ trên generativelanguage.googleapis.com.'
    };
  }

  return {
    ok: true,
    token,
    wsUrl,
    model,
    apiVersion,
    expiresAt
  };
}
