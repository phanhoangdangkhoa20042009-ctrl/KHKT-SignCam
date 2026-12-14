import { describe, it, expect, vi, afterEach } from 'vitest';
import worker from '../../../proxy/cloudflare-worker/worker.js';

const ALLOWED_ORIGIN = 'https://suachuadanhda-bnh.web.app';
const TOKEN_URL = 'https://signcam-proxy.example.workers.dev/api/gemini-live/token';

function createEnv(overrides = {}) {
  return {
    GEMINI_API_KEY: 'AIzaTestMockKeyForUnitTestsOnly12345',
    TOKEN_RATE_LIMITER: {
      limit: vi.fn().mockResolvedValue({ success: true }),
    },
    ...overrides,
  };
}

function createTokenRequest(options = {}) {
  const {
    method = 'POST',
    origin = ALLOWED_ORIGIN,
    ip = '203.0.113.10',
    body = JSON.stringify({ targetObject: 'chìa khóa' }),
    url = TOKEN_URL,
  } = options;

  const headers = new Headers();
  if (origin !== null) {
    headers.set('Origin', origin);
  }
  if (ip !== null) {
    headers.set('cf-connecting-ip', ip);
  }
  if (method === 'POST') {
    headers.set('Content-Type', 'application/json');
  }

  return new Request(url, {
    method,
    headers,
    body: method === 'POST' ? body : undefined,
  });
}

describe('Cloudflare Worker security headers & upstream timeout (M-10, L-04)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('includes X-Content-Type-Options: nosniff and X-Frame-Options: DENY on 404, 403, and OPTIONS 204', async () => {
    const env = createEnv();

    const notFoundResp = await worker.fetch(
      new Request('https://signcam-proxy.example.workers.dev/unknown', { method: 'GET' }),
      env
    );
    expect(notFoundResp.status).toBe(404);
    expect(notFoundResp.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(notFoundResp.headers.get('X-Frame-Options')).toBe('DENY');
    expect(notFoundResp.headers.get('Cache-Control')).toBe('no-store');

    const forbiddenResp = await worker.fetch(
      createTokenRequest({ origin: 'https://evil.example' }),
      env
    );
    expect(forbiddenResp.status).toBe(403);
    expect(forbiddenResp.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(forbiddenResp.headers.get('X-Frame-Options')).toBe('DENY');
    expect(forbiddenResp.headers.get('Access-Control-Allow-Origin')).toBeNull();

    const optionsResp = await worker.fetch(
      createTokenRequest({ method: 'OPTIONS' }),
      env
    );
    expect(optionsResp.status).toBe(204);
    expect(optionsResp.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(optionsResp.headers.get('X-Frame-Options')).toBe('DENY');
    expect(optionsResp.headers.get('Cache-Control')).toBe('no-store');
    expect(optionsResp.headers.get('Access-Control-Allow-Origin')).toBe(ALLOWED_ORIGIN);
  });

  it('passes AbortSignal timeout to upstream fetch and sets defensive headers on 200', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          name: 'auth_tokens/mock-ephemeral-token-001',
          expireTime: '2026-12-14T10:30:00Z',
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const resp = await worker.fetch(createTokenRequest(), createEnv());
    expect(resp.status).toBe(200);
    expect(resp.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(resp.headers.get('X-Frame-Options')).toBe('DENY');
    expect(resp.headers.get('Cache-Control')).toBe('no-store');
    expect(resp.headers.get('Pragma')).toBe('no-cache');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.signal.aborted).toBe(false);

    const json = await resp.json();
    expect(json.token).toBe('auth_tokens/mock-ephemeral-token-001');
  });

  it('returns HTTP 504 UPSTREAM_TIMEOUT with security headers when upstream fetch throws TimeoutError or AbortError', async () => {
    const timeoutErr = new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    const timeoutFetch = vi.fn().mockRejectedValue(timeoutErr);
    vi.stubGlobal('fetch', timeoutFetch);

    const timeoutResp = await worker.fetch(createTokenRequest(), createEnv());
    expect(timeoutResp.status).toBe(504);
    expect(timeoutResp.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(timeoutResp.headers.get('X-Frame-Options')).toBe('DENY');
    expect(timeoutResp.headers.get('Access-Control-Allow-Origin')).toBe(ALLOWED_ORIGIN);
    const timeoutBody = await timeoutResp.json();
    expect(timeoutBody.error).toBe('UPSTREAM_TIMEOUT');

    const abortErr = new DOMException('The operation was aborted', 'AbortError');
    const abortFetch = vi.fn().mockRejectedValue(abortErr);
    vi.stubGlobal('fetch', abortFetch);

    const abortResp = await worker.fetch(createTokenRequest(), createEnv());
    expect(abortResp.status).toBe(504);
    expect(abortResp.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(abortResp.headers.get('X-Frame-Options')).toBe('DENY');
    const abortBody = await abortResp.json();
    expect(abortBody.error).toBe('UPSTREAM_TIMEOUT');
  });

  it('returns HTTP 502 TOKEN_MINT_FAILED for non-timeout upstream network errors', async () => {
    const networkFetch = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    vi.stubGlobal('fetch', networkFetch);

    const resp = await worker.fetch(createTokenRequest(), createEnv());
    expect(resp.status).toBe(502);
    expect(resp.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(resp.headers.get('X-Frame-Options')).toBe('DENY');
    const body = await resp.json();
    expect(body.error).toBe('TOKEN_MINT_FAILED');
  });
});
