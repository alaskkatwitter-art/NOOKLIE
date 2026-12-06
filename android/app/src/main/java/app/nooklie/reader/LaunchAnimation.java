package app.nooklie.reader;

import android.animation.ValueAnimator;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.view.animation.PathInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;

final class LaunchAnimation {
    private static final long MAXIMUM_WAIT_MS = 3_500;
    private static final long ENTER_MS = 280;
    private static final long EXIT_MS = 280;
    private static final PathInterpolator SETTLE = new PathInterpolator(.2f, .8f, .2f, 1f);

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final FrameLayout layers;
    private final View page;
    private final int pageAccessibility;
    private final ImageView cloud;
    private FrameLayout overlay;
    private boolean closing;

    LaunchAnimation(FrameLayout layers, View page) {
        this.layers = layers;
        this.page = page;
        pageAccessibility = page.getImportantForAccessibility();
        page.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);

        overlay = new FrameLayout(layers.getContext());
        overlay.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[] { Color.rgb(255, 95, 162), Color.rgb(138, 36, 87), Color.rgb(14, 10, 14) }));
        overlay.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        overlay.setClickable(true);
        cloud = new ImageView(layers.getContext());
        cloud.setImageResource(R.drawable.nooklie_launch_cloud);
        int size = Math.round(172 * layers.getResources().getDisplayMetrics().density);
        overlay.addView(cloud, new FrameLayout.LayoutParams(size, size, Gravity.CENTER));
        layers.addView(overlay, new FrameLayout.LayoutParams(-1, -1));

        if (ValueAnimator.areAnimatorsEnabled()) {
            cloud.setScaleX(.88f);
            cloud.setScaleY(.88f);
            cloud.animate().scaleX(1).scaleY(1).setDuration(ENTER_MS).setInterpolator(SETTLE).start();
        }
        handler.postDelayed(this::pageReady, MAXIMUM_WAIT_MS);
    }

    void pageReady() {
        if (overlay == null || closing) return;
        closing = true;
        overlay.setClickable(false);
        page.setImportantForAccessibility(pageAccessibility);
        if (ValueAnimator.areAnimatorsEnabled()) {
            var reveal = new AccelerateDecelerateInterpolator();
            cloud.animate().cancel();
            cloud.animate().scaleX(1.04f).scaleY(1.04f).setDuration(EXIT_MS).setInterpolator(reveal).start();
            overlay.animate().alpha(0f).setDuration(EXIT_MS).setInterpolator(reveal).withEndAction(this::destroy).start();
        } else {
            destroy();
        }
    }

    boolean isShowing() {
        return overlay != null && !closing;
    }

    void destroy() {
        if (overlay == null) return;
        handler.removeCallbacksAndMessages(null);
        cloud.animate().cancel();
        overlay.animate().cancel();
        layers.removeView(overlay);
        overlay = null;
        page.setImportantForAccessibility(pageAccessibility);
    }
}
