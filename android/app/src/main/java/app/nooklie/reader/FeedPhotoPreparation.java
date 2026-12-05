package app.nooklie.reader;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.Locale;

final class FeedPhotoPreparation {
    private static final String CACHE_DIRECTORY = "feed-photos";
    private static final int MAX_DIMENSION = 1600;
    private static final long JPEG_THRESHOLD = 1024L * 1024;
    private static final long CACHE_TTL = 24L * 60 * 60 * 1000;

    private FeedPhotoPreparation() {}

    static Uri prepare(Context context, Uri source) throws IOException {
        if (Build.VERSION.SDK_INT < 28) return source;
        ContentResolver resolver = context.getContentResolver();
        String mime = resolver.getType(source);
        mime = mime == null ? "" : mime.toLowerCase(Locale.ROOT);
        boolean heic = mime.startsWith("image/heic") || mime.startsWith("image/heif");
        boolean jpeg = "image/jpeg".equals(mime) || "image/jpg".equals(mime);
        if (!heic && (!jpeg || knownSmallFile(resolver, source))) return source;

        Bitmap photo = ImageDecoder.decodeBitmap(ImageDecoder.createSource(resolver, source),
                (decoder, info, ignored) -> {
                    int width = info.getSize().getWidth();
                    int height = info.getSize().getHeight();
                    double scale = Math.min(1.0, (double) MAX_DIMENSION / Math.max(width, height));
                    decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                    decoder.setTargetSize(Math.max(1, (int) Math.round(width * scale)),
                            Math.max(1, (int) Math.round(height * scale)));
                });
        File saved = null;
        boolean complete = false;
        try {
            File dir = new File(context.getCacheDir(), CACHE_DIRECTORY);
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("No preview cache");
            saved = File.createTempFile("foto-", ".jpg", dir);
            try (FileOutputStream output = new FileOutputStream(saved)) {
                if (!photo.compress(Bitmap.CompressFormat.JPEG, 84, output)) {
                    throw new IOException("Unable to encode JPEG");
                }
            }
            Uri prepared = FileProvider.getUriForFile(context, context.getPackageName() + ".nooklie-photos", saved);
            complete = true;
            return prepared;
        } finally {
            photo.recycle();
            if (!complete && saved != null) saved.delete();
        }
    }

    static void prune(Context context) {
        File[] files = new File(context.getCacheDir(), CACHE_DIRECTORY).listFiles();
        if (files == null) return;
        long cutoff = System.currentTimeMillis() - CACHE_TTL;
        for (File file : files) {
            if (file.lastModified() < cutoff) file.delete();
        }
    }

    private static boolean knownSmallFile(ContentResolver resolver, Uri uri) {
        try (Cursor cursor = resolver.query(uri, new String[] { OpenableColumns.SIZE }, null, null, null)) {
            return cursor != null && cursor.moveToFirst() && !cursor.isNull(0)
                    && cursor.getLong(0) < JPEG_THRESHOLD;
        } catch (RuntimeException error) {
            return false;
        }
    }
}
