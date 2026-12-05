package app.nooklie.reader;

import android.content.Context;
import android.webkit.WebView;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.stream.Collectors;

final class SiteAppearance {
    private final String script;
    private boolean installedAtStart;

    SiteAppearance(Context context) {
        String css = readAsset(context, "android-appearance.css");
        script = "(() => {"
                + "if (window !== window.top || location.origin !== 'https://nooklie.app') return;"
                + "const mount = () => {"
                + "  if (!document.head) return false;"
                + "  if (!document.getElementById('nooklie-android-appearance')) {"
                + "    const style = document.createElement('style');"
                + "    style.id = 'nooklie-android-appearance';"
                + "    style.textContent = " + JSONObject.quote(css) + ";"
                + "    document.head.append(style);"
                + "  }"
                + "  document.documentElement.setAttribute('data-nooklie-android', '');"
                + "  return true;"
                + "};"
                + "if (!mount()) {"
                + "  const observer = new MutationObserver(() => { if (mount()) observer.disconnect(); });"
                + "  observer.observe(document, { childList: true, subtree: true });"
                + "}"
                + "})();\n" + readAsset(context, "android-interface.js") + "\n"
                + readAsset(context, "android-widgets.js");
    }

    private static String readAsset(Context context, String name) {
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                context.getAssets().open(name), StandardCharsets.UTF_8))) {
            return reader.lines().collect(Collectors.joining("\n"));
        } catch (IOException error) {
            return "";
        }
    }

    void attach(WebView web) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return;
        WebViewCompat.addDocumentStartJavaScript(web, script, Collections.singleton(NooklieApi.ORIGIN));
        installedAtStart = true;
    }

    void applyFallback(WebView web) {
        if (!installedAtStart) web.evaluateJavascript(script, null);
    }
}
