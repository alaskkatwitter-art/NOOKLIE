package app.nooklie.reader;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.util.Log;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.Toast;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;

final class SiteUploads {
    static final int PICK_FILE = 1;
    private final Activity activity;
    private ValueCallback<Uri[]> pending;
    private boolean pickerOpen;
    private boolean multiple;
    private boolean prepareFeedPhotos;
    private volatile Set<Uri> allowedContent = Collections.emptySet();

    SiteUploads(Activity activity) {
        this.activity = activity;
    }

    boolean open(ValueCallback<Uri[]> callback, WebChromeClient.FileChooserParams params) {
        int mode = params.getMode();
        if (pickerOpen || pending != null || (mode != WebChromeClient.FileChooserParams.MODE_OPEN
                && mode != WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE)) {
            callback.onReceiveValue(null);
            return true;
        }

        multiple = mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE;
        String[] accept = params.getAcceptTypes();
        prepareFeedPhotos = Build.VERSION.SDK_INT >= 28 && multiple && acceptsFeedMedia(accept);
        if (prepareFeedPhotos) {
            List<String> extraTypes = new ArrayList<>(Arrays.asList(accept));
            extraTypes.add("image/heic");
            extraTypes.add("image/heif");
            accept = extraTypes.toArray(new String[0]);
        }
        Intent picker = createPicker(accept, multiple);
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
        if (callback == null) {
            if (result == Activity.RESULT_OK && data != null) notice("Selecione o arquivo novamente.");
            return;
        }
        if (result != Activity.RESULT_OK || data == null || web == null) {
            cancelPending();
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
            cancelPending();
            notice("Não foi possível abrir o arquivo selecionado.");
            return;
        }

        if (!prepareFeedPhotos) {
            deliver(web, callback, files);
            return;
        }

        new Thread(() -> {
            Set<Uri> ready = new LinkedHashSet<>();
            try {
                FeedPhotoPreparation.prune(activity);
                for (Uri file : files) ready.add(FeedPhotoPreparation.prepare(activity, file));
            } catch (IOException | RuntimeException error) {
                Log.w("NooklieUploads", "Unable to prepare feed photo", error);
                activity.runOnUiThread(() -> {
                    if (pending != callback) return;
                    cancelPending();
                    notice("Não foi possível preparar uma das fotos. Tente selecionar outra imagem.");
                });
                return;
            }
            activity.runOnUiThread(() -> deliver(web, callback, ready));
        }, "nooklie-prepare-photos").start();
    }

    private void deliver(WebView web, ValueCallback<Uri[]> callback, Set<Uri> files) {
        if (pending != callback) return;
        pending = null;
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

    private static boolean acceptsFeedMedia(String[] acceptTypes) {
        Set<String> types = mimeTypes(acceptTypes);
        return types.containsAll(Arrays.asList("image/jpeg", "image/png", "image/webp",
                "image/gif", "video/mp4", "video/webm"));
    }

    private static Set<String> mimeTypes(String[] acceptTypes) {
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
        return types;
    }

    static Intent createPicker(String[] acceptTypes, boolean multiple) {
        Set<String> types = mimeTypes(acceptTypes);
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
