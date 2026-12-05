package app.nooklie.reader;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Process;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.Toast;

import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;

final class SiteUploads {
    static final int PICK_FILE = 1;
    private final Activity activity;
    private ValueCallback<Uri[]> pending;
    private boolean pickerOpen;
    private boolean multiple;
    private volatile Set<Uri> allowedContent = Collections.emptySet();

    SiteUploads(Activity activity) {
        this.activity = activity;
    }

    boolean open(ValueCallback<Uri[]> callback, WebChromeClient.FileChooserParams params) {
        int mode = params.getMode();
        if (pickerOpen || (mode != WebChromeClient.FileChooserParams.MODE_OPEN
                && mode != WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE)) {
            callback.onReceiveValue(null);
            return true;
        }

        multiple = mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE;
        Intent picker = createPicker(params.getAcceptTypes(), multiple);
        pending = callback;
        pickerOpen = true;
        try {
            activity.startActivityForResult(picker, PICK_FILE);
        } catch (ActivityNotFoundException | SecurityException unavailable) {
            picker.setAction(Intent.ACTION_GET_CONTENT);
            try {
                activity.startActivityForResult(picker, PICK_FILE);
            } catch (ActivityNotFoundException | SecurityException failure) {
                pickerOpen = false;
                cancelPending();
                notice("Nenhum seletor de arquivos está disponível.");
            }
        }
        return true;
    }

    void finish(WebView web, int result, Intent data) {
        ValueCallback<Uri[]> callback = pending;
        pickerOpen = false;
        pending = null;
        if (callback == null) {
            if (result == Activity.RESULT_OK && data != null) notice("Selecione o arquivo novamente.");
            return;
        }
        if (result != Activity.RESULT_OK || data == null || web == null) {
            callback.onReceiveValue(null);
            return;
        }

        Set<Uri> files = new LinkedHashSet<>();
        ClipData clip = data.getClipData();
        if (clip != null) {
            for (int index = 0; index < clip.getItemCount(); index++) {
                addReadable(files, clip.getItemAt(index).getUri());
                if (!multiple && !files.isEmpty()) break;
            }
        }
        if (multiple || files.isEmpty()) addReadable(files, data.getData());
        if (files.isEmpty()) {
            callback.onReceiveValue(null);
            notice("Não foi possível abrir o arquivo selecionado.");
            return;
        }

        Set<Uri> allowed = new LinkedHashSet<>(allowedContent);
        allowed.addAll(files);
        allowedContent = Collections.unmodifiableSet(allowed);
        // Content URLs stay blocked until the user grants a read URI in the picker.
        web.getSettings().setAllowContentAccess(true);
        callback.onReceiveValue(files.toArray(new Uri[0]));
    }

    void reset(WebView web) {
        cancelPending();
        allowedContent = Collections.emptySet();
        if (web != null) web.getSettings().setAllowContentAccess(false);
    }

    boolean blocks(Uri url) {
        if (!ContentResolver.SCHEME_CONTENT.equalsIgnoreCase(url.getScheme())) return false;
        return !allowedContent.contains(url);
    }

    private void addReadable(Set<Uri> files, Uri uri) {
        if (uri == null || !ContentResolver.SCHEME_CONTENT.equalsIgnoreCase(uri.getScheme())) return;
        Uri normalized = uri.normalizeScheme();
        if (activity.checkUriPermission(normalized, Process.myPid(), Process.myUid(),
                Intent.FLAG_GRANT_READ_URI_PERMISSION) == PackageManager.PERMISSION_GRANTED) {
            files.add(normalized);
        }
    }

    private void cancelPending() {
        ValueCallback<Uri[]> callback = pending;
        pending = null;
        if (callback != null) callback.onReceiveValue(null);
    }

    private void notice(String message) {
        Toast.makeText(activity, message, Toast.LENGTH_SHORT).show();
    }

    static Intent createPicker(String[] acceptTypes, boolean multiple) {
        Set<String> types = new LinkedHashSet<>();
        for (String group : acceptTypes) {
            for (String raw : group.split(",")) {
                String type = raw.trim().toLowerCase(Locale.ROOT);
                if (type.startsWith(".")) {
                    type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(type.substring(1));
                }
                if (type != null && type.contains("/")) types.add(type);
            }
        }
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple);
        if (types.isEmpty() || types.contains("*/*")) return intent.setType("*/*");
        if (types.size() == 1) return intent.setType(types.iterator().next());
        String family = types.iterator().next().split("/", 2)[0] + "/";
        boolean sameFamily = types.stream().allMatch(type -> type.startsWith(family));
        return intent.setType(sameFamily ? family + "*" : "*/*")
                .putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
    }
}
