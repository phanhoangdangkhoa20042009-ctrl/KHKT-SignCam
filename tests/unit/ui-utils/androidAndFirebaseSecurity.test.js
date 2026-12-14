import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(process.cwd());
const MAIN_ACTIVITY_PATH = resolve(ROOT, 'android/app/src/main/java/vn/signcam/app/MainActivity.java');
const MANIFEST_PATH = resolve(ROOT, 'android/app/src/main/AndroidManifest.xml');
const FIREBASE_JSON_PATH = resolve(ROOT, 'firebase.json');

describe('Android MainActivity security contracts (H-03, M-11)', () => {
  const source = readFileSync(MAIN_ACTIVITY_PATH, 'utf8');

  it('imports android.net.Uri and validates WebView permission origin against strict allowlist', () => {
    expect(source).toContain('import android.net.Uri;');
    expect(source).toMatch(/static\s+boolean\s+isAllowedWebViewOrigin\s*\(\s*Uri\s+origin\s*\)/);

    const originMethodMatch = source.match(
      /static\s+boolean\s+isAllowedWebViewOrigin\s*\(\s*Uri\s+origin\s*\)\s*\{[\s\S]*?\n    \}/
    );
    expect(originMethodMatch).not.toBeNull();
    const originMethod = originMethodMatch[0];

    expect(originMethod).toContain('"https"');
    expect(originMethod).toContain('"capacitor"');
    expect(originMethod).toContain('"localhost"');
    expect(originMethod).toContain('"suachuadanhda-bnh.web.app"');
    expect(originMethod).toContain('origin == null');

    // enqueueWebViewPermissionRequest must reject disallowed origins immediately with safeDeny
    const enqueueMatch = source.match(
      /private\s+void\s+enqueueWebViewPermissionRequest\s*\(\s*PermissionRequest\s+request\s*\)\s*\{[\s\S]*?\n    \}/
    );
    expect(enqueueMatch).not.toBeNull();
    expect(enqueueMatch[0]).toMatch(/if\s*\(\s*!isAllowedWebViewOrigin\s*\(\s*request\.getOrigin\s*\(\s*\)\s*\)\s*\)\s*\{\s*safeDeny\s*\(\s*request\s*\);/);
  });

  it('routes ALL permission grant paths through filterGrantedResources() and drops catch-all else branch', () => {
    // Only safeGrant(...) call site outside its own declaration must be inside resolvePermissionRequestWithFilter()
    const safeGrantCalls = source.match(/\bsafeGrant\s*\(/g) || [];
    // 1 declaration + 1 call site in resolvePermissionRequestWithFilter
    expect(safeGrantCalls).toHaveLength(2);

    const resolverMatch = source.match(
      /private\s+void\s+resolvePermissionRequestWithFilter\s*\(\s*PermissionRequest\s+request\s*\)\s*\{[\s\S]*?\n    \}/
    );
    expect(resolverMatch).not.toBeNull();
    expect(resolverMatch[0]).toContain('filterGrantedResources(request.getResources())');
    expect(resolverMatch[0]).toContain('safeGrant(request, grantedResources)');
    expect(resolverMatch[0]).toContain('safeDeny(request)');

    // filterGrantedResources must ONLY allow RESOURCE_VIDEO_CAPTURE and RESOURCE_AUDIO_CAPTURE (no catch-all else)
    const filterMatch = source.match(
      /private\s+String\[\]\s+filterGrantedResources\s*\(\s*String\[\]\s+requestedResources\s*\)\s*\{[\s\S]*?\n    \}/
    );
    expect(filterMatch).not.toBeNull();
    const filterBody = filterMatch[0];
    expect(filterBody).toContain('PermissionRequest.RESOURCE_VIDEO_CAPTURE');
    expect(filterBody).toContain('PermissionRequest.RESOURCE_AUDIO_CAPTURE');
    expect(filterBody).not.toMatch(/\}\s*else\s*\{/);
  });

  it('tracks activePermissionRequest separately from pendingPermissionQueue to prevent cancel desync', () => {
    expect(source).toContain('private PendingWebPermission activePermissionRequest');

    // onRequestPermissionsResult must resolve activePermissionRequest, never pendingPermissionQueue.pollFirst()
    const resultMatch = source.match(
      /public\s+void\s+onRequestPermissionsResult\s*\([\s\S]*?\n    \}/
    );
    expect(resultMatch).not.toBeNull();
    expect(resultMatch[0]).toContain('PendingWebPermission resolved = activePermissionRequest;');
    expect(resultMatch[0]).toContain('activePermissionRequest = null;');
    expect(resultMatch[0]).not.toContain('pendingPermissionQueue.pollFirst()');

    // cancelQueuedPermissionRequest must clear activePermissionRequest if canceled while in-flight
    const cancelMatch = source.match(
      /private\s+void\s+cancelQueuedPermissionRequest\s*\(\s*PermissionRequest\s+request\s*\)\s*\{[\s\S]*?\n    \}/
    );
    expect(cancelMatch).not.toBeNull();
    expect(cancelMatch[0]).toContain('activePermissionRequest != null && activePermissionRequest.request == request');
    expect(cancelMatch[0]).toContain('activePermissionRequest = null;');

    // clearPendingPermissionRequests must also deny and clear activePermissionRequest
    const clearMatch = source.match(
      /private\s+void\s+clearPendingPermissionRequests\s*\(\s*\)\s*\{[\s\S]*?\n    \}/
    );
    expect(clearMatch).not.toBeNull();
    expect(clearMatch[0]).toContain('if (activePermissionRequest != null)');
    expect(clearMatch[0]).toContain('safeDeny(activePermissionRequest.request)');
  });

  it('guards back-press callback with !isDestroyed() && !isFinishing() and preserves ESP32 mixed content setting (H-02 deferred)', () => {
    const backMatch = source.match(
      /private\s+void\s+registerBackNavigationHandler\s*\(\s*\)\s*\{[\s\S]*?\n    \}/
    );
    expect(backMatch).not.toBeNull();
    expect(backMatch[0]).toContain('!isDestroyed() && !isFinishing()');

    // H-02 explicitly stays in Backlog so ESP32 SoftAP/LAN does not break
    expect(source).toContain('WebSettings.MIXED_CONTENT_ALWAYS_ALLOW');
  });
});

describe('AndroidManifest backup hardening (M-11)', () => {
  const manifest = readFileSync(MANIFEST_PATH, 'utf8');

  it('disables allowBackup while keeping networkSecurityConfig and cleartext for ESP32 SoftAP/LAN', () => {
    expect(manifest).toContain('android:allowBackup="false"');
    expect(manifest).not.toContain('android:allowBackup="true"');
    expect(manifest).toContain('android:usesCleartextTraffic="true"');
    expect(manifest).toContain('android:networkSecurityConfig="@xml/network_security_config"');
  });
});

describe('Firebase Hosting security headers (RT-FE-03)', () => {
  const config = JSON.parse(readFileSync(FIREBASE_JSON_PATH, 'utf8'));

  it('sets nosniff and SAMEORIGIN on ** while preserving COOP and Referrer-Policy', () => {
    const rules = config?.hosting?.headers;
    expect(Array.isArray(rules)).toBe(true);

    const catchAllRule = rules.find((rule) => rule.source === '**');
    expect(catchAllRule).toBeDefined();

    const headerMap = Object.fromEntries(
      catchAllRule.headers.map((entry) => [entry.key, entry.value])
    );

    expect(headerMap['Cross-Origin-Opener-Policy']).toBe('same-origin-allow-popups');
    expect(headerMap['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(headerMap['X-Content-Type-Options']).toBe('nosniff');
    expect(headerMap['X-Frame-Options']).toBe('SAMEORIGIN');
  });
});
