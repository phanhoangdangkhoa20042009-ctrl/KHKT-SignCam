/**
 * KHKT SignCam — Zero-Dependency Cloudflare Worker Ephemeral Token Proxy
 *
 * Route: POST /api/gemini-live/token | OPTIONS /api/gemini-live/token
 * Security guarantees:
 * - GEMINI_API_KEY lives ONLY in Wrangler Secret (`env.GEMINI_API_KEY`), never returned to browser.
 * - Strict Origin allowlist (default: https://suachuadanhda-bnh.web.app), NEVER `Access-Control-Allow-Origin: *`.
 * - Per-IP rate limiting keyed strictly on `cf-connecting-ip` (Cloudflare native `ratelimits` binding + fallback).
 * - Rejects Vertex AI Express keys (`^AQ\.`) up front with HTTP 400 `VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API`.
 * - Locks `model`, `apiVersion`, and `systemInstruction` server-side inside `bidiGenerateContentSetup`.
 * - Always sends `Cache-Control: no-store` and NEVER echoes raw Google upstream error bodies.
 */

const TOKEN_ROUTE_PATH = '/api/gemini-live/token';
const DEFAULT_ALLOWED_ORIGIN = 'https://suachuadanhda-bnh.web.app';
const DEFAULT_GEMINI_LIVE_MODEL = 'models/gemini-2.5-flash-native-audio-preview-12-2025';
const DEFAULT_GEMINI_LIVE_API_VERSION = 'v1alpha';
const ALLOWED_API_VERSIONS = new Set(['v1alpha', 'v1beta']);

const DEFAULT_BLIND_TARGET_OBJECT = 'đồ vật cần tìm';
const MAX_TARGET_OBJECT_LENGTH = 80;
const MAX_REQUEST_BODY_BYTES = 4096;

const NEW_SESSION_EXPIRE_MS = 60 * 1000;
const SESSION_EXPIRE_MS = 15 * 60 * 1000;
const UPSTREAM_FETCH_TIMEOUT_MS = 10000;

// Fallback isolate-local limiter when native Cloudflare `ratelimits` binding is not attached (e.g. local dev)
const FALLBACK_RATE_LIMIT_MAX = 10;
const FALLBACK_RATE_LIMIT_WINDOW_MS = 60 * 1000;
const fallbackBuckets = new Map();

function normalizeOrigin(origin) {
  if (typeof origin !== 'string') return '';
  return origin.trim().replace(/\/+$/, '');
}

function getAllowedOrigins(env) {
  const allowed = new Set([DEFAULT_ALLOWED_ORIGIN]);
  const rawList = typeof env?.ALLOWED_ORIGINS === 'string' ? env.ALLOWED_ORIGINS : '';
  if (rawList) {
    for (const entry of rawList.split(',')) {
      const candidate = normalizeOrigin(entry);
      if (candidate && candidate !== '*') {
        allowed.add(candidate);
      }
    }
  }
  return allowed;
}

function buildStrictCorsHeaders(origin, allowedOrigins) {
  const normalized = normalizeOrigin(origin);
  if (!normalized || !allowedOrigins.has(normalized)) {
    return null;
  }
  return {
    'Access-Control-Allow-Origin': normalized,
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function baseSecurityHeaders(extraHeaders = {}) {
  return {
    'Cache-Control': 'no-store',
    'Pragma': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    ...extraHeaders,
  };
}

function jsonResponse(payload, status, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...baseSecurityHeaders(extraHeaders),
    },
  });
}

function sanitizeTargetObject(rawTarget) {
  if (typeof rawTarget !== 'string') return DEFAULT_BLIND_TARGET_OBJECT;
  const cleaned = rawTarget
    .replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ')
    .replace(/["'`\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TARGET_OBJECT_LENGTH)
    .trim();
  return cleaned || DEFAULT_BLIND_TARGET_OBJECT;
}

function buildBlindFinderSystemInstruction(targetObject) {
  const cleanTarget = sanitizeTargetObject(targetObject);
  return [
    'Bạn là trợ lý dẫn đường tìm đồ thời gian thực cho người khiếm thị Việt Nam đang đeo camera gắn mũ ESP32 nhìn về phía trước.',
    `Mục tiêu hiện tại cần tìm: "${cleanTarget}".`,
    'Quy tắc trả lời bắt buộc:',
    '1. Nói cực ngắn gọn (tối đa 1 đến 2 câu), giọng bình tĩnh, rõ ràng, tự nhiên bằng tiếng Việt, không dùng ký tự markdown hay danh sách gạch đầu dòng.',
    '2. Khi nhìn thấy vật hoặc đang dẫn đường, LUÔN nêu đủ 3 thông tin: (1) đi hướng nào (trái, phải, đi thẳng, xoay nhẹ hoặc hướng đồng hồ), (2) né vật cản gì (ghế, bàn, tường, bậc thềm, người hoặc báo đường thoáng), (3) cách bao xa (tính bằng mét hoặc bước chân, hoặc centimet khi đã rất gần).',
    '3. Khi chưa thấy mục tiêu trong khung hình, hướng dẫn người dùng quay đầu chậm sang trái hoặc sang phải để camera quét xung quanh, đồng thời cảnh báo ngắn nếu có vật cản ngay phía trước.',
    '4. Khi mục tiêu đã ở trong tầm với tay (dưới 50 centimet), báo hướng tay chính xác để người dùng chạm và cầm lấy an toàn.',
    '5. Ưu tiên an toàn tuyệt đối: nếu phát hiện vật cản nguy hiểm ngay trước mặt, cảnh báo dừng hoặc né vật cản trước tiên.',
  ].join('\n');
}

function normalizeModelName(model) {
  const clean = typeof model === 'string' ? model.trim() : '';
  if (!clean) return DEFAULT_GEMINI_LIVE_MODEL;
  return clean.startsWith('models/') ? clean : `models/${clean}`;
}

function resolveApiVersion(apiVersion) {
  const clean = typeof apiVersion === 'string' ? apiVersion.trim() : '';
  return ALLOWED_API_VERSIONS.has(clean) ? clean : DEFAULT_GEMINI_LIVE_API_VERSION;
}

function buildConstrainedWsUrl(token, apiVersion) {
  const version = resolveApiVersion(apiVersion);
  return (
    `wss://generativelanguage.googleapis.com/ws/` +
    `google.ai.generativelanguage.${version}.GenerativeService.` +
    `BidiGenerateContentConstrained?access_token=${encodeURIComponent(token)}`
  );
}

function checkFallbackRateLimit(clientIp) {
  const now = Date.now();
  const cutoff = now - FALLBACK_RATE_LIMIT_WINDOW_MS;
  const existing = fallbackBuckets.get(clientIp) || [];
  const recent = existing.filter((ts) => ts > cutoff);

  if (recent.length >= FALLBACK_RATE_LIMIT_MAX) {
    fallbackBuckets.set(clientIp, recent);
    const retryAfter = Math.max(1, Math.ceil((recent[0] + FALLBACK_RATE_LIMIT_WINDOW_MS - now) / 1000));
    return { allowed: false, retryAfter };
  }

  recent.push(now);
  fallbackBuckets.set(clientIp, recent);

  // Prevent unbounded isolate map growth
  if (fallbackBuckets.size > 1000) {
    const oldestKey = fallbackBuckets.keys().next().value;
    if (oldestKey !== undefined) {
      fallbackBuckets.delete(oldestKey);
    }
  }
  return { allowed: true, retryAfter: 0 };
}

async function checkRateLimit(request, env) {
  // Strictly use Cloudflare's trusted client IP header, NEVER X-Forwarded-For
  const clientIp = (request.headers.get('cf-connecting-ip') || 'unknown').trim();

  if (env?.TOKEN_RATE_LIMITER && typeof env.TOKEN_RATE_LIMITER.limit === 'function') {
    const outcome = await env.TOKEN_RATE_LIMITER.limit({ key: clientIp });
    if (!outcome?.success) {
      return { allowed: false, retryAfter: 60 };
    }
    return { allowed: true, retryAfter: 0 };
  }

  return checkFallbackRateLimit(clientIp);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cleanPath = url.pathname.replace(/\/+$/, '') || '/';

    if (cleanPath !== TOKEN_ROUTE_PATH) {
      return jsonResponse(
        { error: 'NOT_FOUND', message: 'Endpoint không tồn tại.' },
        404
      );
    }

    const allowedOrigins = getAllowedOrigins(env);
    const corsHeaders = buildStrictCorsHeaders(request.headers.get('Origin'), allowedOrigins);

    if (!corsHeaders) {
      return jsonResponse(
        {
          error: 'ORIGIN_NOT_ALLOWED',
          message: 'Origin không nằm trong danh sách được phép truy cập token proxy.',
        },
        403
      );
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: baseSecurityHeaders(corsHeaders),
      });
    }

    if (request.method !== 'POST') {
      return jsonResponse(
        { error: 'METHOD_NOT_ALLOWED', message: 'Vui lòng dùng POST /api/gemini-live/token.' },
        405,
        { ...corsHeaders, Allow: 'POST, OPTIONS' }
      );
    }

    const rateResult = await checkRateLimit(request, env);
    if (!rateResult.allowed) {
      return jsonResponse(
        {
          error: 'RATE_LIMITED',
          message: 'Quá nhiều yêu cầu cấp token. Vui lòng thử lại sau giây lát.',
          retryAfterSeconds: rateResult.retryAfter,
        },
        429,
        { ...corsHeaders, 'Retry-After': String(rateResult.retryAfter) }
      );
    }

    let rawText = '';
    try {
      const contentLength = Number(request.headers.get('Content-Length') || '0');
      if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BODY_BYTES) {
        return jsonResponse(
          { error: 'PAYLOAD_TOO_LARGE', message: 'Nội dung yêu cầu vượt quá giới hạn cho phép.' },
          413,
          corsHeaders
        );
      }
      rawText = await request.text();
      if (new TextEncoder().encode(rawText).byteLength > MAX_REQUEST_BODY_BYTES) {
        return jsonResponse(
          { error: 'PAYLOAD_TOO_LARGE', message: 'Nội dung yêu cầu vượt quá giới hạn cho phép.' },
          413,
          corsHeaders
        );
      }
    } catch {
      return jsonResponse(
        { error: 'INVALID_BODY', message: 'Không thể đọc nội dung yêu cầu.' },
        400,
        corsHeaders
      );
    }

    let bodyData = {};
    if (rawText.trim()) {
      try {
        const parsed = JSON.parse(rawText);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return jsonResponse(
            { error: 'INVALID_JSON', message: 'Thân yêu cầu phải là đối tượng JSON.' },
            400,
            corsHeaders
          );
        }
        bodyData = parsed;
      } catch {
        return jsonResponse(
          { error: 'INVALID_JSON', message: 'Dữ liệu JSON gửi lên không hợp lệ.' },
          400,
          corsHeaders
        );
      }
    }

    const apiKey = typeof env?.GEMINI_API_KEY === 'string' ? env.GEMINI_API_KEY.trim() : '';
    if (!apiKey) {
      return jsonResponse(
        {
          error: 'PROXY_KEY_NOT_CONFIGURED',
          message: 'Máy chủ proxy chưa cấu hình GEMINI_API_KEY.',
        },
        503,
        corsHeaders
      );
    }

    if (/^AQ\./.test(apiKey)) {
      return jsonResponse(
        {
          error: 'VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API',
          message:
            'Khóa Vertex AI Express (AQ....) không hỗ trợ Gemini Live API. Vui lòng dùng khóa Google AI Studio (AIza...).',
        },
        400,
        corsHeaders
      );
    }

    // Server-side lock: ignore any client-supplied systemInstruction, model, or apiVersion
    const model = normalizeModelName(env?.GEMINI_LIVE_MODEL);
    const apiVersion = resolveApiVersion(env?.GEMINI_LIVE_API_VERSION);
    const systemInstruction = buildBlindFinderSystemInstruction(bodyData.targetObject);

    const nowMs = Date.now();
    const newSessionExpireTime = new Date(nowMs + NEW_SESSION_EXPIRE_MS).toISOString();
    const expireTime = new Date(nowMs + SESSION_EXPIRE_MS).toISOString();

    const mintUrl = `https://generativelanguage.googleapis.com/${apiVersion}/auth_tokens`;
    const upstreamPayload = {
      uses: 1,
      expireTime,
      newSessionExpireTime,
      bidiGenerateContentSetup: {
        model,
        generationConfig: {
          responseModalities: ['AUDIO'],
        },
        outputAudioTranscription: {},
        systemInstruction: {
          parts: [{ text: systemInstruction }],
        },
      },
    };

    let upstreamResp;
    try {
      upstreamResp = await fetch(mintUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(upstreamPayload),
        signal: AbortSignal.timeout(UPSTREAM_FETCH_TIMEOUT_MS),
      });
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        return jsonResponse(
          {
            error: 'UPSTREAM_TIMEOUT',
            message: 'Dịch vụ cấp Ephemeral Token của Google phản hồi quá thời gian cho phép.',
          },
          504,
          corsHeaders
        );
      }
      return jsonResponse(
        {
          error: 'TOKEN_MINT_FAILED',
          message: 'Không thể kết nối tới dịch vụ cấp Ephemeral Token của Google.',
        },
        502,
        corsHeaders
      );
    }

    // Never echo raw Google upstream error bodies
    if (upstreamResp.status === 429) {
      return jsonResponse(
        {
          error: 'UPSTREAM_RATE_LIMITED',
          message: 'Dịch vụ Gemini tạm thời giới hạn tần suất. Vui lòng thử lại sau.',
        },
        429,
        corsHeaders
      );
    }

    if (upstreamResp.status === 400 || upstreamResp.status === 401 || upstreamResp.status === 403) {
      return jsonResponse(
        {
          error: 'UPSTREAM_AUTH_ERROR',
          message: 'Khóa Google AI Studio không hợp lệ hoặc chưa được cấp quyền tạo Ephemeral Token.',
        },
        502,
        corsHeaders
      );
    }

    if (!upstreamResp.ok) {
      return jsonResponse(
        {
          error: 'TOKEN_MINT_FAILED',
          message: 'Dịch vụ Google không thể cấp Ephemeral Token lúc này.',
        },
        502,
        corsHeaders
      );
    }

    let upstreamJson;
    try {
      upstreamJson = await upstreamResp.json();
    } catch {
      return jsonResponse(
        {
          error: 'INVALID_UPSTREAM_RESPONSE',
          message: 'Phản hồi từ dịch vụ cấp token không hợp lệ.',
        },
        502,
        corsHeaders
      );
    }

    const token = typeof upstreamJson?.name === 'string' ? upstreamJson.name.trim() : '';
    if (!token.startsWith('auth_tokens/') || token === apiKey) {
      return jsonResponse(
        {
          error: 'INVALID_UPSTREAM_TOKEN',
          message: 'Token nhận về từ dịch vụ cấp token không đúng định dạng.',
        },
        502,
        corsHeaders
      );
    }

    const resolvedExpiresAt =
      typeof upstreamJson?.expireTime === 'string' && upstreamJson.expireTime.trim()
        ? upstreamJson.expireTime.trim()
        : expireTime;

    return jsonResponse(
      {
        token,
        wsUrl: buildConstrainedWsUrl(token, apiVersion),
        model,
        apiVersion,
        expiresAt: resolvedExpiresAt,
      },
      200,
      corsHeaders
    );
  },
};
