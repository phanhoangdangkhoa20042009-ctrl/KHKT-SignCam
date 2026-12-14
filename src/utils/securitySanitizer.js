/**
 * Security sanitization helpers for frontend DOM rendering, URL schemes,
 * YouTube embed origins, and local-only hardware bridge host validation.
 */

const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const YOUTUBE_EMBED_PATH_RE = /^\/embed\/[a-zA-Z0-9_-]{11}\/?$/;
const LOCAL_MDNS_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.local$/;

/**
 * Escape HTML special characters for safe text/attribute interpolation.
 * @param {unknown} str
 * @returns {string}
 */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Validate and sanitize an external HTTP/HTTPS URL.
 * Rejects javascript:, data:, vbscript:, file:, relative/protocol-relative URLs,
 * and control characters.
 * @param {unknown} raw
 * @param {string} [fallback='#']
 * @returns {string}
 */
export function sanitizeHttpUrl(raw, fallback = '#') {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) return fallback;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fallback;
    }
    if (!parsed.hostname) {
      return fallback;
    }
    return parsed.href;
  } catch {
    return fallback;
  }
}

/**
 * Strictly validate a YouTube embed URL.
 * Allows ONLY:
 *   - https://www.youtube.com/embed/<11-char-id>[?...]
 *   - https://www.youtube-nocookie.com/embed/<11-char-id>[?...]
 * Rejects HTTP, non-YouTube hosts, credentials, non-default ports, and path traversal.
 * @param {unknown} raw
 * @returns {string} Sanitized URL or empty string '' if invalid.
 */
export function sanitizeYouTubeEmbedUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) return '';

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    if (parsed.username || parsed.password || parsed.port) return '';
    const host = parsed.hostname.toLowerCase();
    if (host !== 'www.youtube.com' && host !== 'www.youtube-nocookie.com') {
      return '';
    }
    if (!YOUTUBE_EMBED_PATH_RE.test(parsed.pathname)) {
      return '';
    }
    return parsed.href;
  } catch {
    return '';
  }
}

function isValidPort(portStr) {
  if (!/^[1-9]\d{0,4}$/.test(portStr)) return false;
  const port = Number(portStr);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

function parseStrictIpv4(host) {
  const parts = host.split('.');
  if (parts.length !== 4) return null;
  const nums = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith('0')) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return nums;
}

/**
 * Strictly validate that a hardware host target is local or private LAN only:
 *   - localhost, 127.0.0.1, ::1 (or [::1])
 *   - RFC1918 private IPv4: 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
 *   - *.local mDNS hostnames
 * Optionally followed by :port (1..65535).
 * Rejects public IPs, public domains, link-local metadata (169.254.x.x),
 * and URL-authority injection characters (@, /, ?, #, whitespace, backslash).
 * @param {unknown} host
 * @returns {boolean}
 */
export function isAllowedLocalHardwareHost(host) {
  if (typeof host !== 'string') return false;
  const trimmed = host.trim();
  if (!trimmed) return false;
  if (CONTROL_CHAR_RE.test(trimmed) || /[\s@/?#\\]/.test(trimmed)) {
    return false;
  }

  const lower = trimmed.toLowerCase();

  // Bare IPv6 loopback ::1
  if (lower === '::1') return true;

  // Bracketed IPv6 loopback [::1] or [::1]:port
  if (lower.startsWith('[')) {
    const m = lower.match(/^\[([^\]]+)\](?::(\d{1,5}))?$/);
    if (!m) return false;
    const ipv6Host = m[1];
    const portStr = m[2];
    if (ipv6Host !== '::1') return false;
    if (portStr !== undefined && !isValidPort(portStr)) return false;
    return true;
  }

  // Host with optional :port
  const colonIdx = lower.indexOf(':');
  let hostname = lower;
  if (colonIdx !== -1) {
    // Reject multiple colons (other IPv6 addresses)
    if (lower.indexOf(':', colonIdx + 1) !== -1) return false;
    hostname = lower.slice(0, colonIdx);
    const portStr = lower.slice(colonIdx + 1);
    if (!hostname || !isValidPort(portStr)) return false;
  }

  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return true;
  }

  if (LOCAL_MDNS_RE.test(hostname)) {
    return true;
  }

  const octets = parseStrictIpv4(hostname);
  if (!octets) return false;

  const [a, b] = octets;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;

  return false;
}
