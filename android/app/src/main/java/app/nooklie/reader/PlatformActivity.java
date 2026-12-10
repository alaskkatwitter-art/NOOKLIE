package app.nooklie.reader;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.Toast;

import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.util.LinkedHashSet;
import java.util.Set;
import java.util.Collections;
import java.util.Locale;

public final class PlatformActivity extends Activity {
    static final String PATH = "app.nooklie.reader.platform.path";
    static final String SHOW_LAUNCH_ANIMATION = "app.nooklie.reader.platform.showLaunchAnimation";
    private static final int PICK_FILE = 1;
    private static final int NOTIFICATION_PERMISSION = 3;
    private static final int BACKGROUND = Color.rgb(17, 13, 20);
    private static final int PINK = Color.rgb(255, 156, 204);
    private final PageLoadState pageLoad = new PageLoadState();
    private WebView web;
    private SiteAppearance appearance;
    private SiteDownloads downloads;
    private LaunchAnimation launchAnimation;
    private Button retry;
    private ValueCallback<Uri[]> upload;
    private String failedUrl;
    private String currentUrl;
    private boolean notificationPromptShown;
    private boolean resolvingBack;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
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

        web = new WebView(this);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setBackgroundColor(BACKGROUND);
        appearance = new SiteAppearance(this);
        configureWeb();
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "nooklieDeviceAlerts", Collections.singleton(NooklieApi.ORIGIN),
                    (view, message, origin, mainFrame, reply) -> {
                        if (!mainFrame || !NooklieApi.ORIGIN.equals(origin.toString())
                                || message.getType() != WebMessageCompat.TYPE_STRING
                                || !"settings".equals(message.getData())) return;
                        openNotificationSettings();
                    });
        }
        appearance.attach(web);
        downloads = new SiteDownloads(this);
        downloads.attach(web);
        root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        if (state == null && getIntent().getBooleanExtra(SHOW_LAUNCH_ANIMATION, false)) {
            FrameLayout layers = new FrameLayout(this);
            layers.addView(root, new FrameLayout.LayoutParams(-1, -1));
            launchAnimation = new LaunchAnimation(layers, root);
            setContentView(layers);
        } else {
            setContentView(root);
        }

        Bundle savedWeb = state == null ? null : state.getBundle("web");
        if (savedWeb == null || web.restoreState(savedWeb) == null) {
            String path = getIntent().getStringExtra(PATH);
            loadPath(path == null ? "/" : path);
        }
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
                if (!request.isForMainFrame()) return false;
                Uri uri = request.getUrl();
                if (isPlatform(uri)) return false;
                if (request.hasGesture()) openExternal(uri);
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                currentUrl = url;
                pageLoad.started(url);
                clearRetry();
            }

            @Override
            public void onPageCommitVisible(WebView view, String url) {
                if (pageLoad.committed(url)) {
                    clearRetry();
                    if (launchAnimation != null) launchAnimation.pageReady();
                }
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
                Uri location = Uri.parse(url);
                if (isPlatform(location) && "/notificacoes".equals(location.getPath())) prepareNotifications(location);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (isPlatform(Uri.parse(url))) appearance.applyFallback(view);
                CookieManager.getInstance().flush();
                if (isPlatform(Uri.parse(url))) prepareNotifications(Uri.parse(url));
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
                if (currentUrl == null || !isPlatform(Uri.parse(currentUrl))) return false;
                if (upload != null) {
                    upload.onReceiveValue(null);
                    upload = null;
                }
                try {
                    Intent picker = params.createIntent();
                    picker.addCategory(Intent.CATEGORY_OPENABLE);
                    picker.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                            params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                    startActivityForResult(picker, PICK_FILE);
                    upload = callback;
                    return true;
                } catch (ActivityNotFoundException error) {
                    return false;
                }
            }
        });
    }

    private void loadPath(String path) {
        Uri uri = Uri.parse(NooklieApi.ORIGIN + path);
        if (path.startsWith("/") && isPlatform(uri)) web.loadUrl(uri.toString());
        else web.loadUrl(NooklieApi.ORIGIN + "/");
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
        } else if (requestCode == PICK_FILE && upload != null) {
            ValueCallback<Uri[]> callback = upload;
            upload = null;
            Set<Uri> selected = new LinkedHashSet<>();
            if (resultCode == RESULT_OK && data != null) {
                ClipData files = data.getClipData();
                if (files != null) {
                    for (int index = 0; index < files.getItemCount(); index++) {
                        addSelectedFile(selected, files.getItemAt(index).getUri());
                    }
                }
                addSelectedFile(selected, data.getData());
            }
            callback.onReceiveValue(selected.isEmpty() ? null : selected.toArray(new Uri[0]));
        }
    }

    private static void addSelectedFile(Set<Uri> files, Uri uri) {
        if (uri != null && "content".equalsIgnoreCase(uri.getScheme())) files.add(uri);
    }

    @Override
    public void onBackPressed() {
        if (launchAnimation != null && launchAnimation.isShowing()) {
            finish();
            return;
        }
        if (resolvingBack) return;
        resolvingBack = true;
        web.evaluateJavascript("(() => {"
                + "if (location.origin !== 'https://nooklie.app') return false;"
                + "const drawer = document.querySelector('.site-drawer[open]');"
                + "const close = drawer?.querySelector('button[aria-label=\"Fechar menu\"]');"
                + "if (close) { close.click(); return true; }"
                + "const modal = Array.from(document.querySelectorAll('dialog:modal')).at(-1);"
                + "if (modal) {"
                + "  if (typeof modal.requestClose === 'function') modal.requestClose();"
                + "  else if (modal.dispatchEvent(new Event('cancel', { cancelable: true }))) modal.close();"
                + "  return true;"
                + "}"
                + "const options = document.querySelector('.android-notification-options[open]');"
                + "if (options) { options.open = false; return true; }"
                + "return false;"
                + "})()", handled -> {
            resolvingBack = false;
            if (isFinishing() || isDestroyed() || "true".equals(handled)) return;
            if (web.canGoBack()) web.goBack();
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
        web.saveState(savedWeb);
        state.putBundle("web", savedWeb);
        super.onSaveInstanceState(state);
    }

    @Override
    protected void onPause() {
        web.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        web.evaluateJavascript("if(location.origin==='https://nooklie.app') window.dispatchEvent(new Event('nooklie:android-resume'));", null);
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
        startActivity(settings);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == NOTIFICATION_PERMISSION) DeviceNotificationJob.schedule(this);
    }

    @Override
    protected void onDestroy() {
        if (upload != null) upload.onReceiveValue(null);
        if (launchAnimation != null) launchAnimation.destroy();
        ((LinearLayout) web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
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
