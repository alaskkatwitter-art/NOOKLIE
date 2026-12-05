package app.nooklie.reader;

import android.animation.ValueAnimator;
import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

final class LaunchAnimation {
    private static final long ANIMATION_DURATION_MS = 1_350;
    private static final long MAXIMUM_WAIT_MS = 4_200;
    private static final long FADE_DURATION_MS = 180;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final FrameLayout layers;
    private final View page;
    private final int pageAccessibility;
    private final boolean motionEnabled = ValueAnimator.areAnimatorsEnabled();
    private WebView splash;
    private boolean animationComplete;
    private boolean pageReady;
    private boolean closing;

    LaunchAnimation(FrameLayout layers, View page) {
        this.layers = layers;
        this.page = page;
        pageAccessibility = page.getImportantForAccessibility();
        page.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);

        splash = new WebView(layers.getContext());
        splash.setBackgroundColor(Color.rgb(14, 10, 14));
        splash.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        splash.setOnTouchListener((view, event) -> true);
        splash.getSettings().setBlockNetworkLoads(true);
        splash.getSettings().setAllowFileAccess(false);
        splash.getSettings().setAllowContentAccess(false);
        splash.setWebViewClient(new WebViewClient() {
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                destroy();
                return true;
            }

            @Override
            public void onPageCommitVisible(WebView view, String url) {
                handler.postDelayed(() -> {
                    animationComplete = true;
                    dismissWhenReady();
                }, motionEnabled ? ANIMATION_DURATION_MS : 0);
            }
        });
        layers.addView(splash, new FrameLayout.LayoutParams(-1, -1));
        String animation = "file:///android_asset/launch-animation.html";
        splash.loadUrl(motionEnabled ? animation : animation + "#reduced-motion");
        handler.postDelayed(this::dismiss, MAXIMUM_WAIT_MS);
    }

    void pageReady() {
        pageReady = true;
        dismissWhenReady();
    }

    boolean isShowing() {
        return splash != null;
    }

    private void dismissWhenReady() {
        if (animationComplete && pageReady) dismiss();
    }

    private void dismiss() {
        if (splash == null || closing) return;
        closing = true;
        if (motionEnabled) {
            splash.animate().alpha(0f).setDuration(FADE_DURATION_MS).withEndAction(this::destroy).start();
        } else {
            destroy();
        }
    }

    void destroy() {
        if (splash == null) return;
        handler.removeCallbacksAndMessages(null);
        WebView overlay = splash;
        splash = null;
        overlay.animate().cancel();
        layers.removeView(overlay);
        overlay.destroy();
        page.setImportantForAccessibility(pageAccessibility);
    }
}
