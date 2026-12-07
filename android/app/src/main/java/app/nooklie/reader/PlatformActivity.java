package app.nooklie.reader;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.HapticFeedbackConstants;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.Toast;

import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.io.ByteArrayInputStream;
import java.util.Collections;
import java.util.Locale;
import java.util.concurrent.Executors;
import java.util.concurrent.Executor;

public final class PlatformActivity extends Activity {
    static final String PATH = "app.nooklie.reader.platform.path";
    static final String SHOW_LAUNCH_ANIMATION = "app.nooklie.reader.platform.showLaunchAnimation";
    private static final int NOTIFICATION_PERMISSION = 3;
    private static final int BACKGROUND = Color.rgb(17, 13, 20);
    private static final int PINK = Color.rgb(255, 156, 204);
    private static final Executor COOKIE_WRITER = Executors.newSingleThreadExecutor();
    private long lastHaptic;
    private final PageLoadState pageLoad = new PageLoadState();
    private LinearLayout root;
    private String openedNotice;
    private WebView web;
    private SiteAppearance appearance;
    private SiteDownloads downloads;
    private LaunchAnimation launchAnimation;
    private Button retry;
    private SiteUploads uploads;
    private String failedUrl;
    private boolean notificationPromptShown;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BACKGROUND);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                var padding = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(padding.left, padding.top, padding.right, padding.bottom);
                return insets;
            });
        } else {
            root.setFitsSystemWindows(true);
        }

        retry = action("Página indisponível. Tentar novamente", this::retryPage);
        retry.setVisibility(View.GONE);
        root.addView(retry, new LinearLayout.LayoutParams(-1, -2));

        appearance = new SiteAppearance(this);
        downloads = new SiteDownloads(this);
        uploads = new SiteUploads(this);
        attachWebView();
        if (state == null && getIntent().getBooleanExtra(SHOW_LAUNCH_ANIMATION, false)) {
            FrameLayout layers = new FrameLayout(this);
            layers.addView(root, new FrameLayout.LayoutParams(-1, -1));
            launchAnimation = new LaunchAnimation(layers, root);
            setContentView(layers);
        } else {
            setContentView(root);
        }

        if (Build.VERSION.SDK_INT >= 34) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, new android.window.OnBackAnimationCallback() {
                        @Override
                        public void onBackProgressed(android.window.BackEvent event) {
                            if (web == null || !web.canGoBack() || !android.animation.ValueAnimator.areAnimatorsEnabled()) return;
                            int direction = event.getSwipeEdge() == android.window.BackEvent.EDGE_RIGHT ? -1 : 1;
                            float distance = 22 * getResources().getDisplayMetrics().density;
                            web.setTranslationX(event.getProgress() * distance * direction);
                        }

                        @Override
                        public void onBackCancelled() {
                            if (web != null) web.animate().translationX(0).setDuration(150).start();
                        }

                        @Override
                        public void onBackInvoked() {
                            if (web != null) web.setTranslationX(0);
                            onBackPressed();
                        }
                    });
        } else if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::onBackPressed);
        }
        Bundle savedWeb = state == null ? null : state.getBundle("web");
        if (savedWeb == null || web.restoreState(savedWeb) == null) {
            openedNotice = notificationId(getIntent());
            String path = getIntent().getStringExtra(PATH);
            loadPath(path == null ? "/" : path);
        }
    }

    private void attachWebView() {
        web = new WebView(this);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setBackgroundColor(BACKGROUND);
        configureWeb();
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "nooklieDeviceAlerts", Collections.singleton(NooklieApi.ORIGIN),
                    (view, message, origin, mainFrame, reply) -> {
                        if (view != web || !mainFrame || !NooklieApi.ORIGIN.equals(origin.toString())
                                || message.getType() != WebMessageCompat.TYPE_STRING
                                || !"settings".equals(message.getData())) return;
                        openNotificationSettings();
                    });
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "nooklieWidgets", Collections.singleton(NooklieApi.ORIGIN),
                    (view, message, origin, mainFrame, reply) -> {
                        if (view != web || !mainFrame || !NooklieApi.ORIGIN.equals(origin.toString())
                                || message.getType() != WebMessageCompat.TYPE_STRING) return;
                        switch (message.getData()) {
                            case "settings":
                                startActivity(new Intent(this, WidgetSettingsActivity.class));
                                break;
                            case "signed-out":
                                WidgetSnapshots.clear(this);
                                break;
                            case "session":
                                WidgetSnapshots.sessionChanged(this);
                                break;
                            case "changed":
                                WidgetSnapshots.refresh(this, true);
                                break;
                            default:
                                break;
                        }
                    });
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "nooklieMotion", Collections.singleton(NooklieApi.ORIGIN),
                    (view, message, origin, mainFrame, reply) -> {
                        if (view != web || !mainFrame || !hasWindowFocus()
                                || !NooklieApi.ORIGIN.equals(origin.toString())
                                || message.getType() != WebMessageCompat.TYPE_STRING) return;
                        String action = message.getData();
                        if (!"confirm".equals(action) && !"tap".equals(action)) return;
                        long now = android.os.SystemClock.uptimeMillis();
                        if (now - lastHaptic < 150) return;
                        lastHaptic = now;
                        view.performHapticFeedback(Build.VERSION.SDK_INT >= 30 && "confirm".equals(action)
                                ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.CLOCK_TICK);
                    });
        }
        appearance.attach(web);
        downloads.attach(web);
        root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
    }

    private void configureWeb() {
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setUseWideViewPort(true);
        web.getSettings().setBuiltInZoomControls(true);
        web.getSettings().setDisplayZoomControls(false);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.getSettings().setSupportMultipleWindows(false);
        web.setDownloadListener((url, agent, disposition, mimetype, length) ->
                Toast.makeText(this, "Para baixar este arquivo, abra a página no navegador.", Toast.LENGTH_LONG).show());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("content".equalsIgnoreCase(uri.getScheme())) {
                    return request.isForMainFrame() || uploads.blocks(uri);
                }
                if (!request.isForMainFrame()) return false;
                if (isPlatform(uri)) return false;
                if (request.hasGesture()) openExternal(uri);
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                if (view != web) return;
                uploads.reset(view);
                pageLoad.started(url);
                clearRetry();
            }

            @Override
            public void onPageCommitVisible(WebView view, String url) {
                if (pageLoad.committed(url)) {
                    clearRetry();
                    if (launchAnimation != null && launchAnimation.isShowing()) {
                        view.postVisualStateCallback(0, new WebView.VisualStateCallback() {
                            @Override
                            public void onComplete(long requestId) {
                                if (view == web) launchAnimation.pageReady();
                            }
                        });
                    }
                }
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
                Uri location = Uri.parse(url);
                if (isPlatform(location)) {
                    if ("/notificacoes".equals(location.getPath())) prepareNotifications(location);
                    WidgetSnapshots.sessionChanged(PlatformActivity.this);
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (view != web) return;
                if (isPlatform(Uri.parse(url))) {
                    appearance.applyFallback(view);
                    markOpenedNotice(view);
                }
                if (isPlatform(Uri.parse(url))) {
                    prepareNotifications(Uri.parse(url));
                    WidgetSnapshots.refresh(PlatformActivity.this, false);
                }
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (uploads.blocks(url) || (request.isForMainFrame() && "content".equalsIgnoreCase(url.getScheme()))) {
                    return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden",
                            Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (view != web) return true;
                String url = pageLoad.activeUrl();
                if (launchAnimation != null) launchAnimation.destroy();
                detachWebView();
                failedUrl = url != null && isPlatform(Uri.parse(url)) ? url : NooklieApi.ORIGIN + "/";
                retry.setVisibility(View.VISIBLE);
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame() || !isPlatform(request.getUrl())) return;
                switch (error.getErrorCode()) {
                    case ERROR_HOST_LOOKUP:
                    case ERROR_CONNECT:
                    case ERROR_TIMEOUT:
                    case ERROR_IO:
                        showRetry(request.getUrl().toString());
                        break;
                    default:
                        break;
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                String url = view.getUrl();
                if (url == null || !isPlatform(Uri.parse(url))) return false;
                return uploads.open(callback, params);
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        openedNotice = notificationId(intent);
        String path = intent.getStringExtra(PATH);
        if (path == null) return;
        if (web == null) attachWebView();
        loadPath(path);
    }

    private String notificationId(Intent intent) {
        Uri uri = intent.getData();
        if (uri == null || !"nooklie-notice".equals(uri.getScheme()) || !"item".equals(uri.getHost())) return null;
        String id = uri.getLastPathSegment();
        return id != null && id.matches("[a-fA-F0-9-]{20,64}") ? id : null;
    }

    private void markOpenedNotice(WebView view) {
        if (openedNotice == null) return;
        String id = org.json.JSONObject.quote(openedNotice);
        openedNotice = null;
        view.evaluateJavascript("if(location.origin === 'https://nooklie.app') {"
                + "fetch('/api/notifications',{method:'PATCH',keepalive:true,"
                + "headers:{'Content-Type':'application/json'},body:JSON.stringify({id:" + id + "})})"
                + ".then(r=>{if(r.ok)window.dispatchEvent(new Event('nooklie:notifications-changed'));})"
                + ".catch(()=>{});}", null);
    }

    private void loadPath(String path) {
        Uri uri = Uri.parse(NooklieApi.ORIGIN + path);
        String target = path.startsWith("/") && !path.startsWith("//") && isPlatform(uri)
                ? uri.toString() : NooklieApi.ORIGIN + "/";
        if (!target.equals(web.getUrl())) web.loadUrl(target);
        else markOpenedNotice(web);
    }

    private static boolean isPlatform(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme())
                && "nooklie.app".equalsIgnoreCase(uri.getHost())
                && (uri.getPort() == -1 || uri.getPort() == 443)
                && uri.getUserInfo() == null;
    }

    private void showRetry(String url) {
        if (!pageLoad.canShowConnectionError(url)) return;
        failedUrl = url;
        retry.setVisibility(View.VISIBLE);
        if (launchAnimation != null) launchAnimation.pageReady();
    }

    private void clearRetry() {
        failedUrl = null;
        retry.setVisibility(View.GONE);
    }

    private void retryPage() {
        if (failedUrl == null) return;
        String url = failedUrl;
        clearRetry();
        if (web == null) attachWebView();
        web.loadUrl(url);
    }

    private void openExternal(Uri uri) {
        String scheme = uri.getScheme();
        if (scheme == null) return;
        switch (scheme.toLowerCase(Locale.ROOT)) {
            case "http":
            case "https":
            case "mailto":
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException error) {
                    Toast.makeText(this, "Nenhum aplicativo consegue abrir este link.", Toast.LENGTH_SHORT).show();
                }
                break;
            default:
                break;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == SiteDownloads.SAVE_FILE) {
            downloads.finish(resultCode, data);
        } else if (requestCode == SiteUploads.PICK_FILE) {
            uploads.finish(web, resultCode, data);
        }
    }

    @Override
    public void onBackPressed() {
        if (launchAnimation != null && launchAnimation.isShowing()) {
            finish();
            return;
        }
        if (web == null) {
            finish();
            return;
        }
        WebView active = web;
        active.evaluateJavascript("(() => {"
                + "if (location.origin !== 'https://nooklie.app') return false;"
                + "const drawer = document.querySelector('.site-drawer[open]');"
                + "const close = drawer?.querySelector('button[aria-label=\"Fechar menu\"]');"
                + "if (close) { close.click(); return true; }"
                + "const dialogs = document.querySelectorAll('dialog[open]');"
                + "const dialog = dialogs[dialogs.length - 1];"
                + "if (dialog) {"
                + "if (dialog.classList.contains('feed-detail')) { dialog.close(); return true; }"
                + "if (dialog.requestClose) dialog.requestClose();"
                + "else if (dialog.dispatchEvent(new Event('cancel', {cancelable:true}))) dialog.close();"
                + "return true; }"
                + "const story = document.querySelector('[aria-label=\"Fechar story\"]');"
                + "if (story) { story.click(); return true; }"
                + "const options = document.querySelector('.android-notification-options[open]');"
                + "if (options) { options.open = false; return true; }"
                + "return false;"
                + "})()", handled -> {
            if (isFinishing() || isDestroyed() || active != web || "true".equals(handled)) return;
            if (active.canGoBack()) active.goBack();
            else finish();
        });
    }

    @Override
    public Object onRetainNonConfigurationInstance() {
        return downloads.retain();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        Bundle savedWeb = new Bundle();
        if (web != null) web.saveState(savedWeb);
        state.putBundle("web", savedWeb);
        super.onSaveInstanceState(state);
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        COOKIE_WRITER.execute(() -> CookieManager.getInstance().flush());
        if (launchAnimation != null) launchAnimation.destroy();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        WidgetSnapshots.refresh(this, false);
        DeviceNotificationJob.schedule(this);
    }

    private void prepareNotifications(Uri location) {
        DeviceNotificationJob.schedule(this);
        if (Build.VERSION.SDK_INT >= 33 && !notificationPromptShown
                && "/notificacoes".equals(location.getPath())
                && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            notificationPromptShown = true;
            requestPermissions(new String[] { android.Manifest.permission.POST_NOTIFICATIONS }, NOTIFICATION_PERMISSION);
        }
    }

    private void openNotificationSettings() {
        if (Build.VERSION.SDK_INT >= 33 && !notificationPromptShown
                && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            prepareNotifications(Uri.parse(NooklieApi.ORIGIN + "/notificacoes"));
            return;
        }
        Intent settings = new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName());
        try {
            startActivity(settings);
        } catch (ActivityNotFoundException | SecurityException error) {
            Toast.makeText(this, "As configurações de alertas estão indisponíveis.", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == NOTIFICATION_PERMISSION) DeviceNotificationJob.schedule(this);
    }

    @Override
    protected void onDestroy() {
        if (launchAnimation != null) launchAnimation.destroy();
        detachWebView();
        super.onDestroy();
    }

    private void detachWebView() {
        if (web == null) return;
        WebView previous = web;
        web = null;
        root.removeView(previous);
        uploads.reset(null);
        previous.destroy();
    }

    private Button action(String label, Runnable click) {
        Button button = new Button(this);
        button.setAllCaps(false);
        button.setTextColor(PINK);
        button.setText(label);
        button.setOnClickListener(view -> click.run());
        return button;
    }


}
