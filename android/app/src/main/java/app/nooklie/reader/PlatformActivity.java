package app.nooklie.reader;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.Toast;

import java.util.Arrays;
import java.util.Locale;

public final class PlatformActivity extends Activity {
    static final String PATH = "app.nooklie.reader.platform.path";
    private static final int PICK_FILE = 1;
    private static final int BACKGROUND = Color.rgb(17, 13, 20);
    private static final int PINK = Color.rgb(255, 156, 204);
    private static final Area[] AREAS = {
            new Area("Início", "/inicio"),
            new Area("Feed", "/feed"),
            new Area("Biblioteca e listas", "/biblioteca"),
            new Area("NookDocs", "/nookdocs"),
            new Area("Minhas histórias", "/minhas-historias"),
            new Area("Escrever", "/escrever"),
            new Area("Conversas", "/chat"),
            new Area("Notificações", "/notificacoes"),
            new Area("Meu perfil", "/perfil"),
            new Area("Jornal", "/noticias"),
            new Area("Calendário", "/calendario"),
            new Area("Eventos", "/eventos"),
            new Area("Clubes", "/clubes"),
            new Area("Ajuda", "/ajuda"),
            new Area("Configurações", "/configuracoes"),
            new Area("Equipe e vagas", "/equipe"),
            new Area("Entrar", "/login")
    };

    private WebView web;
    private ProgressBar progress;
    private Button retry;
    private ValueCallback<Uri[]> upload;
    private String failedUrl;
    private String currentUrl;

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

        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.addView(action("Voltar", this::onBackPressed));
        toolbar.addView(action("Leitor", this::finish));
        toolbar.addView(action("Áreas", this::showAreas));
        root.addView(toolbar);

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setProgressTintList(ColorStateList.valueOf(PINK));
        root.addView(progress, new LinearLayout.LayoutParams(-1, dp(3)));
        retry = action("Falha ao carregar. Tentar de novo", this::retryPage);
        retry.setVisibility(View.GONE);
        root.addView(retry, new LinearLayout.LayoutParams(-1, -2));

        web = new WebView(this);
        web.setBackgroundColor(BACKGROUND);
        configureWeb();
        root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);

        Bundle savedWeb = state == null ? null : state.getBundle("web");
        if (savedWeb == null || web.restoreState(savedWeb) == null) {
            String path = getIntent().getStringExtra(PATH);
            if (path == null) {
                loadPath("/inicio");
                showAreas();
            } else {
                loadPath(path);
            }
        }
    }

    private void configureWeb() {
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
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
                failedUrl = null;
                retry.setVisibility(View.GONE);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                CookieManager.getInstance().flush();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showRetry(request.getUrl());
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame() && response.getStatusCode() >= 500) showRetry(request.getUrl());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int percent) {
                progress.setProgress(percent);
                progress.setVisibility(percent >= 100 ? View.INVISIBLE : View.VISIBLE);
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (currentUrl == null || !isPlatform(Uri.parse(currentUrl))) return false;
                if (upload != null) {
                    upload.onReceiveValue(null);
                    upload = null;
                }
                try {
                    startActivityForResult(params.createIntent(), PICK_FILE);
                    upload = callback;
                    return true;
                } catch (ActivityNotFoundException error) {
                    return false;
                }
            }
        });
    }

    private void showAreas() {
        String[] labels = new String[AREAS.length + 1];
        for (int i = 0; i < AREAS.length; i++) labels[i] = AREAS[i].label;
        labels[AREAS.length] = "Abrir página atual no navegador";
        new AlertDialog.Builder(this).setTitle("Áreas do Nooklie")
                .setItems(labels, (dialog, index) -> {
                    if (index < AREAS.length) loadPath(AREAS[index].path);
                    else if (web.getUrl() != null) openExternal(Uri.parse(web.getUrl()));
                }).setNegativeButton("Fechar", null).show();
    }

    private void loadPath(String path) {
        Uri uri = Uri.parse(NooklieApi.ORIGIN + path);
        if (path.startsWith("/") && isPlatform(uri)) web.loadUrl(uri.toString());
        else web.loadUrl(NooklieApi.ORIGIN + "/inicio");
    }

    private static boolean isPlatform(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme())
                && "nooklie.app".equalsIgnoreCase(uri.getHost())
                && (uri.getPort() == -1 || uri.getPort() == 443)
                && uri.getUserInfo() == null;
    }

    private void showRetry(Uri url) {
        if (!isPlatform(url)) return;
        failedUrl = url.toString();
        retry.setVisibility(View.VISIBLE);
    }

    private void retryPage() {
        if (failedUrl != null) web.loadUrl(failedUrl);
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
        if (requestCode == PICK_FILE && upload != null) {
            ValueCallback<Uri[]> callback = upload;
            upload = null;
            Uri[] result = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            if (result != null) {
                result = Arrays.stream(result)
                        .filter(uri -> "content".equalsIgnoreCase(uri.getScheme()))
                        .toArray(Uri[]::new);
            }
            callback.onReceiveValue(result == null || result.length == 0 ? null : result);
        }
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else finish();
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
    }

    @Override
    protected void onDestroy() {
        if (upload != null) upload.onReceiveValue(null);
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

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private static final class Area {
        final String label;
        final String path;

        Area(String label, String path) {
            this.label = label;
            this.path = path;
        }
    }
}
