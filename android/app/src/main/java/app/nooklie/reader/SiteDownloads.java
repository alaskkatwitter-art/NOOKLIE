package app.nooklie.reader;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

final class SiteDownloads {
    static final int SAVE_FILE = 2;
    private static final int MAX_BYTES = 24 * 1024 * 1024;
    private final Activity activity;
    private Export pending;

    SiteDownloads(Activity activity) {
        this.activity = activity;
        this.pending = (Export) activity.getLastNonConfigurationInstance();
    }

    void attach(WebView web) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
                || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
                || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER)) return;
        String script;
        try (BufferedReader input = new BufferedReader(new InputStreamReader(
                activity.getAssets().open("save-site-file.js"), StandardCharsets.UTF_8))) {
            script = input.lines().collect(Collectors.joining("\n"));
        } catch (IOException error) {
            return;
        }
        Set<String> origin = Collections.singleton(NooklieApi.ORIGIN);
        WebViewCompat.addWebMessageListener(web, "nooklieSaveFile", origin,
                (view, message, source, isMainFrame, reply) -> {
                    if (isMainFrame && NooklieApi.ORIGIN.equals(source.toString())
                            && message.getType() == WebMessageCompat.TYPE_ARRAY_BUFFER) {
                        prepare(message.getArrayBuffer());
                    }
                });
        WebViewCompat.addDocumentStartJavaScript(web, script, origin);
    }

    private void prepare(byte[] bytes) {
        if (pending != null || bytes == null || bytes.length < 3 || bytes.length > MAX_BYTES + 1026) return;
        int nameLength = ((bytes[0] & 255) << 8) | (bytes[1] & 255);
        int offset = 2 + nameLength;
        if (nameLength == 0 || nameLength > 1024 || offset > bytes.length || bytes.length - offset > MAX_BYTES) return;

        String name = new String(bytes, 2, nameLength, StandardCharsets.UTF_8)
                .replaceAll("[/\\\\\\p{Cntrl}]", "-").trim();
        String mime;
        String normalized = name.toLowerCase(Locale.ROOT);
        if (normalized.endsWith(".epub")) mime = "application/epub+zip";
        else if (normalized.endsWith(".pdf")) mime = "application/pdf";
        else if (normalized.endsWith(".md")) mime = "text/markdown";
        else if (normalized.endsWith(".txt")) mime = "text/plain";
        else return;
        int extension = name.lastIndexOf('.');
        if (name.length() > 120) name = name.substring(0, 110) + name.substring(extension);

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(mime)
                .putExtra(Intent.EXTRA_TITLE, name);
        pending = new Export(bytes, offset);
        try {
            activity.startActivityForResult(intent, SAVE_FILE);
        } catch (ActivityNotFoundException | SecurityException error) {
            pending = null;
            notice("Nenhum aplicativo consegue salvar este arquivo.");
        }
    }

    Object retain() {
        return pending;
    }

    void finish(int result, Intent data) {
        Export export = pending;
        pending = null;
        Uri destination = data == null ? null : data.getData();
        if (export == null || result != Activity.RESULT_OK || destination == null
                || !"content".equals(destination.getScheme())) return;

        new Thread(() -> {
            try (OutputStream output = activity.getContentResolver().openOutputStream(destination, "w")) {
                if (output == null) throw new IOException("Arquivo indisponível");
                output.write(export.bytes, export.offset, export.bytes.length - export.offset);
                notice("Arquivo salvo.");
            } catch (IOException | SecurityException error) {
                notice("Não foi possível salvar o arquivo.");
            }
        }, "nooklie-save-file").start();
    }

    private void notice(String message) {
        activity.runOnUiThread(() -> Toast.makeText(activity.getApplicationContext(), message, Toast.LENGTH_SHORT).show());
    }

    private static final class Export {
        final byte[] bytes;
        final int offset;

        Export(byte[] bytes, int offset) {
            this.bytes = bytes;
            this.offset = offset;
        }
    }
}
