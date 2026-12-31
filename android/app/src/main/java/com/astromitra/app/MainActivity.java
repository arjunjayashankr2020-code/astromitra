package com.astromitra.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.util.HashMap;
import java.util.Map;

/**
 * AstroMitra Android shell: a PWA-equivalent WebView wrapper.
 *
 * The Android app is deliberately the same app as the PWA/browser version:
 * it loads the same live hosted URL, with the same JavaScript, DOM storage,
 * cookies and service-worker behaviour, and the update popup (when a new
 * web version is published) is the web app's own in-page popup — identical
 * in the APK and in a browser. There is NO native update dialog and no
 * native version check. Web updates therefore arrive automatically over
 * the live link; friends never need to reinstall the APK for a web update.
 * A new APK is only needed if the shell itself changes (URL, icon,
 * permissions).
 */
public class MainActivity extends Activity {
    private WebView webView;
    private View splash;
    private View offline;
    private ValueCallback<Uri[]> filePathCallback;
    private static final int FILE_CHOOSER_REQUEST = 1001;
    private boolean splashHidden = false;
    private boolean mainFrameLoadFailed = false;
    private String failedUrl = null;

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        webView = findViewById(R.id.webview);
        splash = findViewById(R.id.splash);
        offline = findViewById(R.id.offline);

        // PWA-like chrome: midnight status/navigation bars matching the theme.
        Window window = getWindow();
        window.setStatusBarColor(Color.parseColor("#0B1026"));
        window.setNavigationBarColor(Color.parseColor("#0B1026"));

        // ---- WebView settings: full PWA behaviour, same as the browser ----
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // localStorage / sessionStorage
        s.setDatabaseEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);            // honour the page's viewport meta
        s.setTextZoom(100);
        s.setSupportZoom(false);               // no pinch zoom, like a standalone PWA
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(true); // media autoplay off
        s.setLoadsImagesAutomatically(true);
        s.setBlockNetworkLoads(false);
        s.setBlockNetworkImage(false);
        // Normal HTTP caching (respect server cache headers / revalidate),
        // never cache-only: a reopened app checks the network for the
        // latest version instead of being trapped on a stale build.
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);         // file-upload picker content URIs
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setSupportMultipleWindows(true);     // target=_blank handled below
        if (Build.VERSION.SDK_INT >= 26) s.setSafeBrowsingEnabled(true);
        // Marker so the web app can detect the Android wrapper if it wants to.
        s.setUserAgentString(s.getUserAgentString() + " AstroMitraAndroid/0.3.0-demo");

        // Cookies on, including third-party (the hosted app may need them);
        // cookies + DOM storage are never cleared by this shell, so guest /
        // demo state persists across opens exactly like the PWA.
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        // Service workers allowed (WebView supports them, API 24+): a client
        // that returns null for every request leaves the default behaviour
        // in place, so the web app's service worker registers, updates and
        // serves its cache exactly as it would in Chrome. We never block or
        // rewrite service-worker requests.
        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                return null; // default handling: let the service worker do its job
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
                if (scheme.equals("https") || scheme.equals("http")
                        || scheme.equals("about") || scheme.equals("blob") || scheme.equals("data")) {
                    return false; // load inside the app, like the PWA
                }
                // upi:, tel:, mailto:, whatsapp:, intent: etc. -> hand to the right app
                openExternal(uri);
                return true;
            }
            @Override public void onPageStarted(WebView view, String url, Bitmap favicon) {
                mainFrameLoadFailed = false;
            }
            @Override public void onPageFinished(WebView view, String url) {
                hideSplash();
                if (!mainFrameLoadFailed) hideOffline();
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request,
                                                  WebResourceError error) {
                if (request.isForMainFrame()) {
                    mainFrameLoadFailed = true;
                    failedUrl = request.getUrl() == null ? null : request.getUrl().toString();
                    hideSplash();
                    showOffline(); // branded offline screen + Retry, not a blank page
                }
            }
            @Override public void onReceivedSslError(WebView view, SslErrorHandler handler,
                                                     SslError error) {
                handler.cancel();
                mainFrameLoadFailed = true;
                failedUrl = error == null ? null : error.getUrl();
                hideSplash();
                showOffline();
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = callback;
                Intent intent = params.createIntent();
                try { startActivityForResult(intent, FILE_CHOOSER_REQUEST); return true; }
                catch (Exception e) { filePathCallback = null; return false; }
            }
            // window.open / target=_blank: load in this same WebView, so the
            // user stays in the app (standalone-PWA feel) instead of the
            // link silently doing nothing.
            @Override public boolean onCreateWindow(WebView view, boolean isDialog,
                    boolean isUserGesture, android.os.Message resultMsg) {
                WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                transport.setWebView(webView);
                resultMsg.sendToTarget();
                return true;
            }
            // No location/camera/mic permissions in this shell (INTERNET
            // only), so deny those web requests cleanly instead of hanging.
            @Override public void onGeolocationPermissionsShowPrompt(String origin,
                    GeolocationPermissions.Callback callback) {
                callback.invoke(origin, false, false);
            }
            @Override public void onPermissionRequest(PermissionRequest request) {
                request.deny();
            }
        });

        // Downloads of http(s) files go to the browser / a suitable app.
        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            if (url != null && (url.startsWith("https://") || url.startsWith("http://"))) {
                openExternal(Uri.parse(url));
            }
        });

        findViewById(R.id.retry_button).setOnClickListener(v -> {
            hideOffline();
            showSplash();
            loadFresh(failedUrl != null ? failedUrl : getString(R.string.app_url));
        });

        // THE URL: single constant in res/values/strings.xml -> app_url.
        // Do not change it here; it is the owner's published share link.
        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
            hideSplash();
        } else {
            // Fresh content on every cold open: drop the HTTP/resource
            // cache (cookies and DOM storage/localStorage are NOT touched,
            // so guest demo state persists) and revalidate the main
            // document, so the latest published web version — and its own
            // in-page update popup — is what the user gets. No reinstall.
            webView.clearCache(true);
            loadFresh(getString(R.string.app_url));
        }
        // Safety: never trap the user on the splash screen.
        splash.postDelayed(this::hideSplash, 6000);
    }

    /** Load with revalidation headers so the main document is never stale. */
    private void loadFresh(String url) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-cache");
        headers.put("Pragma", "no-cache");
        webView.loadUrl(url, headers);
    }

    private void openExternal(Uri uri) {
        try {
            Intent intent;
            if ("intent".equalsIgnoreCase(uri.getScheme())) {
                intent = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME);
            } else {
                intent = new Intent(Intent.ACTION_VIEW, uri);
            }
            startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(this, "No app found to open this link.", Toast.LENGTH_SHORT).show();
        }
    }

    private void hideSplash() {
        if (!splashHidden && splash != null) { splashHidden = true; splash.setVisibility(View.GONE); }
    }
    private void showSplash() {
        if (splash != null) { splashHidden = false; splash.setVisibility(View.VISIBLE); }
    }
    private void showOffline() { if (offline != null) offline.setVisibility(View.VISIBLE); }
    private void hideOffline() { if (offline != null) offline.setVisibility(View.GONE); }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQUEST && filePathCallback != null) {
            filePathCallback.onReceiveValue(
                WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            filePathCallback = null;
        }
    }

    @Override public void onBackPressed() {
        if (offline != null && offline.getVisibility() == View.VISIBLE
                && webView != null && webView.canGoBack()) {
            hideOffline();
            webView.goBack();
        } else if (webView != null && webView.canGoBack()) {
            webView.goBack(); // walk WebView history first, then exit
        } else {
            super.onBackPressed();
        }
    }

    @Override protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }
    @Override protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush(); // persist cookies like the browser does
        if (webView != null) webView.onPause();
    }
    @Override protected void onResume() { super.onResume(); if (webView != null) webView.onResume(); }
    @Override protected void onDestroy() {
        if (webView != null) webView.destroy();
        super.onDestroy();
    }
}
