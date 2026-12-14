package vn.signcam.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;

public class MainActivity extends BridgeActivity {

    private static final int REQ_CODE_WEBVIEW_PERMISSIONS = 4101;
    private static final int MAX_TTS_TEXT_LENGTH = 500;
    private static final float MIN_TTS_RATE = 0.5f;
    private static final float MAX_TTS_RATE = 2.0f;
    private static final float MIN_TTS_PITCH = 0.5f;
    private static final float MAX_TTS_PITCH = 2.0f;
    private static final long DOUBLE_BACK_EXIT_WINDOW_MS = 2000L;

    private static final String BACK_HANDLER_JS =
        "(function(){"
            + "try{"
            + "if(typeof window.__signcamHandleBack==='function'&&window.__signcamHandleBack()===true){return true;}"
            + "var ev=new CustomEvent('signcam:android-back',{cancelable:true,detail:{source:'android'}});"
            + "window.dispatchEvent(ev);"
            + "return ev.defaultPrevented===true;"
            + "}catch(e){return false;}"
            + "})();";

    private final Object ttsLock = new Object();
    private TextToSpeech nativeTts;
    private volatile boolean ttsReady = false;
    private final AtomicLong utteranceCounter = new AtomicLong(0L);

    private final Deque<PendingWebPermission> pendingPermissionQueue = new ArrayDeque<>();
    private PendingWebPermission activePermissionRequest = null;
    private boolean isPermissionRequestInFlight = false;
    private long lastUnhandledBackMs = 0L;

    private static final class PendingWebPermission {
        final PermissionRequest request;
        final Set<String> requiredPermissions;

        PendingWebPermission(PermissionRequest request, Set<String> requiredPermissions) {
            this.request = request;
            this.requiredPermissions = requiredPermissions;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Keep screen awake during live sign-language capture
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        applyEdgeToEdgeInsets();
        initNativeTts();
        configureWebView();
        registerBackNavigationHandler();
    }

    private void applyEdgeToEdgeInsets() {
        View contentView = findViewById(android.R.id.content);
        if (contentView == null) {
            return;
        }
        final int insetMask =
            WindowInsetsCompat.Type.systemBars()
                | WindowInsetsCompat.Type.displayCutout()
                | WindowInsetsCompat.Type.ime();

        ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
            Insets insets = windowInsets.getInsets(insetMask);
            view.setPadding(insets.left, insets.top, insets.right, insets.bottom);
            return new WindowInsetsCompat.Builder(windowInsets)
                .setInsets(insetMask, Insets.of(0, 0, 0, 0))
                .build();
        });
        ViewCompat.requestApplyInsets(contentView);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView() {
        Bridge activeBridge = getBridge();
        if (activeBridge == null) {
            return;
        }
        WebView webView = activeBridge.getWebView();
        if (webView == null) {
            return;
        }

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        webView.addJavascriptInterface(new AndroidTtsBridge(), "SignCamAndroidTTS");
        webView.addJavascriptInterface(new AndroidPlatformBridge(), "SignCamAndroidBridge");
        webView.setWebChromeClient(new SignCamWebChromeClient(activeBridge));
    }

    private void registerBackNavigationHandler() {
        getOnBackPressedDispatcher().addCallback(
            this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    if (isDestroyed() || isFinishing()) {
                        return;
                    }
                    WebView webView = getActiveWebView();
                    if (webView == null) {
                        handleUnhandledBack(null);
                        return;
                    }
                    webView.evaluateJavascript(BACK_HANDLER_JS, result -> {
                        if (!isDestroyed() && !isFinishing()) {
                            if ("true".equals(result)) {
                                lastUnhandledBackMs = 0L;
                                return;
                            }
                            handleUnhandledBack(webView);
                        }
                    });
                }
            }
        );
    }

    private void handleUnhandledBack(WebView webView) {
        if (webView != null && webView.canGoBack()) {
            lastUnhandledBackMs = 0L;
            webView.goBack();
            return;
        }
        long now = SystemClock.elapsedRealtime();
        if (now - lastUnhandledBackMs <= DOUBLE_BACK_EXIT_WINDOW_MS) {
            lastUnhandledBackMs = 0L;
            moveTaskToBack(true);
        } else {
            lastUnhandledBackMs = now;
            Toast.makeText(
                this,
                "Nhấn Quay lại lần nữa để thu nhỏ SignCam",
                Toast.LENGTH_SHORT
            ).show();
        }
    }

    private void initNativeTts() {
        synchronized (ttsLock) {
            if (nativeTts != null) {
                return;
            }
            nativeTts = new TextToSpeech(getApplicationContext(), status -> {
                synchronized (ttsLock) {
                    if (status != TextToSpeech.SUCCESS || nativeTts == null) {
                        ttsReady = false;
                        return;
                    }
                    int langResult = nativeTts.setLanguage(Locale.forLanguageTag("vi-VN"));
                    if (
                        langResult == TextToSpeech.LANG_MISSING_DATA
                            || langResult == TextToSpeech.LANG_NOT_SUPPORTED
                    ) {
                        langResult = nativeTts.setLanguage(Locale.forLanguageTag("vi"));
                    }
                    ttsReady =
                        langResult != TextToSpeech.LANG_MISSING_DATA
                            && langResult != TextToSpeech.LANG_NOT_SUPPORTED;
                }
            });
        }
    }

    private void stopNativeTts() {
        synchronized (ttsLock) {
            if (nativeTts != null) {
                try {
                    nativeTts.stop();
                } catch (RuntimeException ignored) {
                    // Ignore IPC failures when TTS service is unbinding
                }
            }
        }
    }

    private void shutdownNativeTts() {
        synchronized (ttsLock) {
            ttsReady = false;
            if (nativeTts != null) {
                try {
                    nativeTts.stop();
                } catch (RuntimeException ignored) {
                    // Best-effort stop before shutdown
                }
                try {
                    nativeTts.shutdown();
                } catch (RuntimeException ignored) {
                    // Best-effort shutdown
                }
                nativeTts = null;
            }
        }
    }

    private WebView getActiveWebView() {
        Bridge activeBridge = getBridge();
        return activeBridge != null ? activeBridge.getWebView() : null;
    }

    private void dispatchLifecycleEvent(String state) {
        final WebView webView = getActiveWebView();
        if (webView == null) {
            return;
        }
        final String js =
            "(function(){try{"
                + "window.dispatchEvent(new CustomEvent('signcam:app-lifecycle',"
                + "{detail:{state:'" + state + "',timestamp:Date.now()}}));"
                + "}catch(e){}})();";
        runOnUiThread(() -> {
            if (!isDestroyed()) {
                webView.evaluateJavascript(js, null);
            }
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        dispatchLifecycleEvent("resume");
    }

    @Override
    public void onPause() {
        stopNativeTts();
        dispatchLifecycleEvent("pause");
        super.onPause();
    }

    @Override
    public void onStop() {
        stopNativeTts();
        dispatchLifecycleEvent("stop");
        super.onStop();
    }

    @Override
    public void onDestroy() {
        clearPendingPermissionRequests();
        shutdownNativeTts();
        super.onDestroy();
    }

    static boolean isAllowedWebViewOrigin(Uri origin) {
        if (origin == null || origin.getUserInfo() != null) {
            return false;
        }
        String scheme = origin.getScheme();
        String host = origin.getHost();
        if (scheme == null || host == null) {
            return false;
        }
        String normalizedScheme = scheme.toLowerCase(Locale.ROOT);
        String normalizedHost = host.toLowerCase(Locale.ROOT);
        int port = origin.getPort();
        if ("https".equals(normalizedScheme)) {
            if (port != -1 && port != 443) {
                return false;
            }
            return (
                "localhost".equals(normalizedHost)
                    || "suachuadanhda-bnh.web.app".equals(normalizedHost)
            );
        }
        if ("capacitor".equals(normalizedScheme)) {
            return port == -1 && "localhost".equals(normalizedHost);
        }
        return false;
    }

    private void resolvePermissionRequestWithFilter(PermissionRequest request) {
        String[] grantedResources = filterGrantedResources(request.getResources());
        if (grantedResources.length > 0) {
            safeGrant(request, grantedResources);
        } else {
            safeDeny(request);
        }
    }

    private void enqueueWebViewPermissionRequest(PermissionRequest request) {
        if (request == null) {
            return;
        }
        if (!isAllowedWebViewOrigin(request.getOrigin())) {
            safeDeny(request);
            return;
        }
        String[] resources = request.getResources();
        if (resources == null || resources.length == 0) {
            safeDeny(request);
            return;
        }

        Set<String> requiredPermissions = collectRequiredAndroidPermissions(resources);
        if (requiredPermissions.isEmpty()) {
            safeDeny(request);
            return;
        }
        List<String> missingPermissions = collectMissingAndroidPermissions(requiredPermissions);

        if (missingPermissions.isEmpty()) {
            resolvePermissionRequestWithFilter(request);
            return;
        }

        pendingPermissionQueue.addLast(new PendingWebPermission(request, requiredPermissions));
        pumpNextPermissionRequest();
    }

    private void pumpNextPermissionRequest() {
        if (isDestroyed() || isFinishing()) {
            return;
        }
        if (isPermissionRequestInFlight || activePermissionRequest != null) {
            return;
        }
        while (!pendingPermissionQueue.isEmpty()) {
            PendingWebPermission next = pendingPermissionQueue.pollFirst();
            if (next == null) {
                break;
            }
            List<String> missing = collectMissingAndroidPermissions(next.requiredPermissions);
            if (missing.isEmpty()) {
                resolvePermissionRequestWithFilter(next.request);
                continue;
            }
            activePermissionRequest = next;
            isPermissionRequestInFlight = true;
            ActivityCompat.requestPermissions(
                this,
                missing.toArray(new String[0]),
                REQ_CODE_WEBVIEW_PERMISSIONS
            );
            return;
        }
    }

    private void cancelQueuedPermissionRequest(PermissionRequest request) {
        if (request == null) {
            return;
        }
        if (activePermissionRequest != null && activePermissionRequest.request == request) {
            activePermissionRequest = null;
        }
        Iterator<PendingWebPermission> it = pendingPermissionQueue.iterator();
        while (it.hasNext()) {
            if (it.next().request == request) {
                it.remove();
            }
        }
    }

    private void clearPendingPermissionRequests() {
        if (activePermissionRequest != null) {
            safeDeny(activePermissionRequest.request);
            activePermissionRequest = null;
        }
        while (!pendingPermissionQueue.isEmpty()) {
            PendingWebPermission pending = pendingPermissionQueue.pollFirst();
            if (pending != null) {
                safeDeny(pending.request);
            }
        }
        isPermissionRequestInFlight = false;
    }

    @Override
    public void onRequestPermissionsResult(
        int requestCode,
        @NonNull String[] permissions,
        @NonNull int[] grantResults
    ) {
        if (requestCode == REQ_CODE_WEBVIEW_PERMISSIONS) {
            runOnUiThread(() -> {
                isPermissionRequestInFlight = false;
                PendingWebPermission resolved = activePermissionRequest;
                activePermissionRequest = null;
                if (resolved != null) {
                    resolvePermissionRequestWithFilter(resolved.request);
                }
                pumpNextPermissionRequest();
            });
            return;
        }
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    }

    private Set<String> collectRequiredAndroidPermissions(String[] resources) {
        Set<String> required = new LinkedHashSet<>();
        for (String res : resources) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                required.add(Manifest.permission.CAMERA);
            } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                required.add(Manifest.permission.RECORD_AUDIO);
            }
        }
        return required;
    }

    private List<String> collectMissingAndroidPermissions(Set<String> requiredPermissions) {
        List<String> missing = new ArrayList<>();
        for (String permission : requiredPermissions) {
            if (
                ContextCompat.checkSelfPermission(this, permission)
                    != PackageManager.PERMISSION_GRANTED
            ) {
                missing.add(permission);
            }
        }
        return missing;
    }

    private String[] filterGrantedResources(String[] requestedResources) {
        if (requestedResources == null) {
            return new String[0];
        }
        List<String> granted = new ArrayList<>();
        for (String res : requestedResources) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                if (hasPermission(Manifest.permission.CAMERA)) {
                    granted.add(res);
                }
            } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                if (hasPermission(Manifest.permission.RECORD_AUDIO)) {
                    granted.add(res);
                }
            }
        }
        return granted.toArray(new String[0]);
    }

    private boolean hasPermission(String permission) {
        return (
            ContextCompat.checkSelfPermission(this, permission)
                == PackageManager.PERMISSION_GRANTED
        );
    }

    private void safeGrant(PermissionRequest request, String[] resources) {
        try {
            request.grant(resources);
        } catch (IllegalStateException ignored) {
            // Request was already granted/denied/canceled by WebView
        }
    }

    private void safeDeny(PermissionRequest request) {
        try {
            request.deny();
        } catch (IllegalStateException ignored) {
            // Request was already granted/denied/canceled by WebView
        }
    }

    private final class SignCamWebChromeClient extends BridgeWebChromeClient {

        SignCamWebChromeClient(Bridge bridge) {
            super(bridge);
        }

        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            runOnUiThread(() -> enqueueWebViewPermissionRequest(request));
        }

        @Override
        public void onPermissionRequestCanceled(final PermissionRequest request) {
            runOnUiThread(() -> cancelQueuedPermissionRequest(request));
            super.onPermissionRequestCanceled(request);
        }
    }

    private final class AndroidTtsBridge {

        @JavascriptInterface
        public boolean speak(String text, float rate, float pitch) {
            String safeText = sanitizeTtsText(text);
            if (safeText == null) {
                return false;
            }
            float safeRate = clampFloat(rate, MIN_TTS_RATE, MAX_TTS_RATE, 1.0f);
            float safePitch = clampFloat(pitch, MIN_TTS_PITCH, MAX_TTS_PITCH, 1.0f);

            synchronized (ttsLock) {
                if (!ttsReady || nativeTts == null) {
                    return false;
                }
                try {
                    nativeTts.setSpeechRate(safeRate);
                    nativeTts.setPitch(safePitch);
                    String utteranceId = "signcam_tts_" + utteranceCounter.incrementAndGet();
                    int res = nativeTts.speak(
                        safeText,
                        TextToSpeech.QUEUE_FLUSH,
                        null,
                        utteranceId
                    );
                    return res == TextToSpeech.SUCCESS;
                } catch (RuntimeException ex) {
                    return false;
                }
            }
        }

        @JavascriptInterface
        public void stop() {
            stopNativeTts();
        }

        @JavascriptInterface
        public boolean isAvailable() {
            synchronized (ttsLock) {
                return ttsReady && nativeTts != null;
            }
        }

        @JavascriptInterface
        public boolean isSpeaking() {
            synchronized (ttsLock) {
                if (!ttsReady || nativeTts == null) {
                    return false;
                }
                try {
                    return nativeTts.isSpeaking();
                } catch (RuntimeException ex) {
                    return false;
                }
            }
        }
    }

    private final class AndroidPlatformBridge {

        @JavascriptInterface
        public boolean isAndroidMixedContentAllowed() {
            return true;
        }

        @JavascriptInterface
        public boolean isNativeApp() {
            return true;
        }

        @JavascriptInterface
        public String getNetworkHint() {
            try {
                ConnectivityManager cm =
                    (ConnectivityManager) getApplicationContext()
                        .getSystemService(Context.CONNECTIVITY_SERVICE);
                if (cm == null) {
                    return "unknown";
                }
                Network activeNetwork = cm.getActiveNetwork();
                if (activeNetwork == null) {
                    return "none";
                }
                NetworkCapabilities caps = cm.getNetworkCapabilities(activeNetwork);
                if (caps == null) {
                    return "none";
                }
                if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                    return "wifi";
                }
                if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) {
                    return "cellular";
                }
                if (caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) {
                    return "ethernet";
                }
                return "other";
            } catch (SecurityException ex) {
                return "unknown";
            }
        }

        @JavascriptInterface
        public String getAppVersion() {
            try {
                PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
                return info.versionName != null ? info.versionName : "2.9.1";
            } catch (PackageManager.NameNotFoundException ex) {
                return "2.9.1";
            }
        }
    }

    static String sanitizeTtsText(String raw) {
        if (raw == null) {
            return null;
        }
        StringBuilder cleaned = new StringBuilder(Math.min(raw.length(), MAX_TTS_TEXT_LENGTH));
        for (int i = 0; i < raw.length() && cleaned.length() < MAX_TTS_TEXT_LENGTH; i++) {
            char ch = raw.charAt(i);
            if (ch == '\n' || ch == '\r' || ch == '\t') {
                cleaned.append(' ');
            } else if (ch >= 0x20 && ch != 0x7F) {
                cleaned.append(ch);
            }
        }
        String trimmed = cleaned.toString().trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    static float clampFloat(float value, float min, float max, float fallback) {
        if (Float.isNaN(value) || Float.isInfinite(value)) {
            return fallback;
        }
        return Math.max(min, Math.min(max, value));
    }
}
