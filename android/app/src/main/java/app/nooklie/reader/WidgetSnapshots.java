package app.nooklie.reader;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.webkit.CookieManager;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.ZoneId;
import java.text.NumberFormat;
import java.util.EnumMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

final class WidgetSnapshots {
    private static final String SESSION_COOKIE = "toriland_session=";
    private static final String SESSION_KEY = "session";
    private static final String HIDDEN = "Conteúdo discreto";
    private static final String SIGN_IN = "Entre no Nooklie";
    private static final String WAITING = "Abra o app para sincronizar";
    private static final String CACHED = "Última sincronização";
    private static final long EXPIRY_MS = 24 * 60 * 60 * 1000L;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();
    private static final ZoneId ZONE = ZoneId.of("America/Sao_Paulo");
    private static long lastStarted;
    private static long generation;
    private static Runnable scheduled;

    private WidgetSnapshots() {}

    static final class Record {
        final JSONObject data;
        final String status;
        final Map<String, Bitmap> decoded = new java.util.HashMap<>();

        Record(JSONObject data, String status) {
            this.data = data;
            this.status = status;
        }

        Bitmap bitmap(String key) {
            if (data == null || !data.has(key)) return null;
            if (!decoded.containsKey(key)) {
                try {
                    byte[] bytes = Base64.decode(data.optString(key), Base64.NO_WRAP);
                    decoded.put(key, BitmapFactory.decodeByteArray(bytes, 0, bytes.length));
                } catch (IllegalArgumentException error) {
                    return null;
                }
            }
            return decoded.get(key);
        }
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("nookwidgets-snapshots", Context.MODE_PRIVATE);
    }

    private static String sessionCookie() {
        String all = CookieManager.getInstance().getCookie(NooklieApi.ORIGIN);
        if (all == null) return "";
        for (String cookie : all.split(";")) {
            String value = cookie.trim();
            if (value.startsWith(SESSION_COOKIE) && value.length() > SESSION_COOKIE.length()) return value;
        }
        return "";
    }

    private static String fingerprint(String cookie) {
        if (cookie.isEmpty()) return "";
        try {
            return Base64.encodeToString(MessageDigest.getInstance("SHA-256")
                    .digest(cookie.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
        } catch (java.security.NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    static Record read(Context context, NookWidgets.Kind kind, boolean visible) {
        if (!visible) return new Record(null, HIDDEN);
        SharedPreferences cache = prefs(context);
        String session = fingerprint(sessionCookie());
        if (session.isEmpty()) return new Record(null, SIGN_IN);
        if (session.equals(cache.getString("expired", ""))) return new Record(null, "Sessão expirada");
        if (!session.equals(cache.getString(SESSION_KEY, ""))) return new Record(null, WAITING);
        try {
            JSONObject data = new JSONObject(cache.getString(kind.name(), "{}"));
            if (data.length() == 0) return new Record(null, cache.getBoolean("offline", false) ? "Sincronização indisponível" : WAITING);
            long age = System.currentTimeMillis() - data.optLong("saved");
            if (age < 0 || age >= EXPIRY_MS) return new Record(null, WAITING);
            if (kind == NookWidgets.Kind.WRITING && !today().equals(data.optString("day"))) {
                data.remove("detail");
                data.remove("compact");
                data.remove("progress");
            }
            boolean cached = cache.getBoolean("offline", false) || age > 60 * 60 * 1000;
            return new Record(data, cached ? CACHED : data.optString("status"));
        } catch (JSONException error) {
            return new Record(null, WAITING);
        }
    }

    static void sessionChanged(Context context) {
        String session = fingerprint(sessionCookie());
        if (!session.equals(prefs(context).getString(SESSION_KEY, ""))) {
            clear(context);
            refresh(context, true);
        }
    }

    static void clear(Context context) {
        generation++;
        lastStarted = 0;
        if (scheduled != null) MAIN.removeCallbacks(scheduled);
        scheduled = null;
        prefs(context).edit().clear().apply();
        NookWidgets.renderAll(context);
    }

    static void preferencesChanged(Context context) {
        generation++;
        Map<NookWidgets.Kind, Boolean> requested = wanted(context);
        SharedPreferences cache = prefs(context);
        var edit = cache.edit();
        for (NookWidgets.Kind kind : NookWidgets.Kind.values()) {
            if (!requested.containsKey(kind)) edit.remove(kind.name());
        }
        if (requested.isEmpty()) edit.clear();
        edit.apply();
        NookWidgets.renderAll(context);
        refresh(context, true);
    }

    static void refresh(Context context, boolean changed) {
        Context app = context.getApplicationContext();
        if (wanted(app).isEmpty()) return;
        String session = fingerprint(sessionCookie());
        if (!session.equals(prefs(app).getString(SESSION_KEY, ""))) {
            clear(app);
            prefs(app).edit().putString(SESSION_KEY, session).apply();
        }
        if (session.isEmpty()) return;
        long elapsed = android.os.SystemClock.elapsedRealtime() - lastStarted;
        if (lastStarted != 0 && !changed && elapsed < 60_000) return;
        if (scheduled != null) return;
        scheduled = () -> {
            scheduled = null;
            start(app);
        };
        MAIN.postDelayed(scheduled, lastStarted == 0 ? 0 : Math.max(1000, 45_000 - elapsed));
    }

    private static Map<NookWidgets.Kind, Boolean> wanted(Context context) {
        var kinds = new EnumMap<NookWidgets.Kind, Boolean>(NookWidgets.Kind.class);
        for (NookWidgets.Kind kind : NookWidgets.Kind.values()) {
            for (int id : kind.ids(context)) {
                var choice = NookWidgets.settings(context, id);
                if (choice.visible) kinds.merge(kind, choice.images, (a, b) -> a || b);
            }
        }
        return kinds;
    }

    private static void start(Context context) {
        String cookie = sessionCookie();
        String key = fingerprint(cookie);
        var requested = wanted(context);
        if (cookie.isEmpty() || requested.isEmpty()) return;
        lastStarted = android.os.SystemClock.elapsedRealtime();
        long version = ++generation;
        var previous = new EnumMap<NookWidgets.Kind, JSONObject>(NookWidgets.Kind.class);
        for (NookWidgets.Kind kind : requested.keySet()) {
            previous.put(kind, read(context, kind, true).data);
        }
        IO.execute(() -> {
            var snapshots = new EnumMap<NookWidgets.Kind, JSONObject>(NookWidgets.Kind.class);
            boolean expired = false;
            boolean unavailable = false;
            try {
                JSONObject snapshot = fetchSnapshot(cookie, requested);
                for (var entry : requested.entrySet()) {
                    var kind = entry.getKey();
                    if (snapshot.isNull(kind.name())) {
                        unavailable = true;
                        continue;
                    }
                    JSONObject item = shape(kind, snapshot.getJSONObject(kind.name()), cookie,
                            entry.getValue(), previous.get(kind));
                    item.put("saved", System.currentTimeMillis());
                    snapshots.put(kind, item);
                }
            } catch (HttpStatus error) {
                expired = error.status == 401 || error.status == 403;
                unavailable = !expired;
            } catch (IOException | JSONException error) {
                unavailable = true;
            }
            boolean signedOut = expired;
            boolean networkIssue = unavailable;
            MAIN.post(() -> {
                if (generation != version) return;
                if (!key.equals(fingerprint(sessionCookie()))) {
                    clear(context);
                    return;
                }
                if (signedOut) {
                    prefs(context).edit().clear().putString(SESSION_KEY, key).putString("expired", key).apply();
                    NookWidgets.renderAll(context);
                    return;
                }
                var edit = prefs(context).edit().putBoolean("offline", networkIssue).putString(SESSION_KEY, key);
                if (!snapshots.isEmpty()) edit.remove("expired");
                for (var entry : snapshots.entrySet()) edit.putString(entry.getKey().name(), entry.getValue().toString());
                edit.apply();
                NookWidgets.renderAll(context);
            });
        });
    }

    private static JSONObject fetchSnapshot(String cookie, Map<NookWidgets.Kind, Boolean> requested)
            throws IOException, JSONException {
        String kinds = String.join(",", requested.keySet().stream().map(Enum::name).toArray(String[]::new));
        try {
            return json("/api/android/widgets?kinds=" + kinds, cookie, 64_000);
        } catch (HttpStatus error) {
            if (error.status != 404) throw error;
        }
        // The core widgets also work against the previous server deployment.
        JSONObject result = new JSONObject();
        json("/api/auth/me?summary=1", cookie, 16_000);
        for (NookWidgets.Kind kind : requested.keySet()) {
            try {
                JSONObject value = fallback(kind, cookie);
                if (value != null) result.put(kind.name(), value);
            } catch (HttpStatus error) {
                if (error.status == 401 || error.status == 403) throw error;
            } catch (IOException | JSONException error) {
                // Keep this widget's previous snapshot while other kinds can still update.
            }
        }
        return result;
    }

    private static JSONObject fallback(NookWidgets.Kind kind, String cookie) throws IOException, JSONException {
        switch (kind) {
            case READING:
                JSONArray recent = json("/api/discovery", cookie, 512_000).optJSONArray("continue_reading");
                return first(recent);
            case WRITING:
                JSONArray docs = json("/api/nookdocs", cookie, 512_000).optJSONArray("documents");
                if (docs == null) return new JSONObject();
                for (int i = 0; i < docs.length(); i++) {
                    JSONObject document = docs.optJSONObject(i);
                    if (document == null || document.optInt("archived") != 0) continue;
                    String id = document.optString("id");
                    if (!NooklieApi.validId(id)) continue;
                    JSONObject opened = json("/api/nookdocs?id=" + id, cookie, 4_000_000).getJSONObject("document");
                    return new JSONObject().put("id", id).put("title", opened.optString("title"))
                            .put("goal", opened.optInt("word_goal")).put("total", words(opened.optString("body")));
                }
                return new JSONObject();
            case MOOD:
                return json("/api/auth/account/preferences", cookie, 16_000);
            case SHELF:
                return new JSONObject().put("items", json("/api/library", cookie, 1_000_000).optJSONArray("items"));
            case ROOM:
                return json("/api/nookroom", cookie, 128_000).getJSONObject("room");
            default:
                return null;
        }
    }

    private static JSONObject first(JSONArray list) {
        JSONObject first = list == null ? null : list.optJSONObject(0);
        return first == null ? new JSONObject() : first;
    }

    private static int words(String body) {
        String trimmed = body.trim();
        return trimmed.isEmpty() ? 0 : trimmed.split("\\s+").length;
    }

    private static JSONObject shape(NookWidgets.Kind kind, JSONObject raw, String cookie, boolean images, JSONObject previous)
            throws JSONException {
        JSONObject data = new JSONObject();
        String title = clean(raw.optString("title", ""), 120);
        String id = raw.optString("id");
        switch (kind) {
            case READING:
                String chapter = raw.optString("chapter_id");
                if (!NooklieApi.validId(chapter)) return data.put("status", "Sua leitura vai aparecer aqui");
                int progress = Math.max(0, Math.min(100, raw.optInt("progress_percent")));
                data.put("id", chapter).put("title", title).put("progress", progress);
                int chapterNumber = raw.optInt("chapter_number");
                data.put("compact", chapterNumber > 0 ? "Cap. " + chapterNumber + " · " + progress + "%" : progress + "% do capítulo");
                data.put("detail", clean(raw.optString("chapter_title"), 78) + " · " + progress + "%");
                if (images) writeCover(data, previous, "cover", raw.optString("cover_url"), cookie, 90);
                break;
            case WRITING:
                if (!NooklieApi.validId(id)) return data.put("status", "Seus documentos vão aparecer aqui");
                int goal = raw.optInt("goal");
                int total = raw.optInt("total");
                int daily = raw.optInt("today", -1);
                data.put("id", id).put("title", title).put("day", today());
                String count = daily >= 0 ? number(daily) + " palavras hoje" : number(total) + " palavras no documento";
                data.put("compact", count);
                data.put("detail", count + (goal > 0 ? " · Meta do documento: " + number(goal) : ""));
                if (goal > 0) data.put("progress", Math.min(100, Math.round(total * 100f / goal)));
                break;
            case MOOD:
                String mood = raw.isNull("mood") ? "" : clean(raw.optString("mood"), 100);
                if (mood.isEmpty()) return data.put("status", "Escolha seu mood no app");
                data.put("title", mood);
                break;
            case SHELF:
                JSONArray items = raw.optJSONArray("items");
                JSONArray books = new JSONArray();
                for (int i = 0; items != null && i < items.length() && books.length() < 4; i++) {
                    JSONObject item = items.optJSONObject(i);
                    if (item == null || !NooklieApi.validId(item.optString("story_id"))) continue;
                    int book = books.length();
                    books.put(new JSONObject().put("id", item.optString("story_id"))
                            .put("title", clean(item.optString("story_title"), 100)));
                    if (images) writeCover(data, previous, "book" + book, item.optString("story_cover_url"), cookie, 118);
                }
                if (books.length() == 0) return data.put("status", "Salve histórias na sua biblioteca");
                data.put("books", books).put("title", "Sua estante")
                        .put("detail", "Obras salvas recentemente");
                break;
            case ROOM:
                JSONObject decor = raw.optJSONObject("decor");
                if (decor == null) return data.put("status", "Abra para montar seu quarto");
                data.put("title", "Seu cantinho").put("detail", "Abra o NookRoom para decorar");
                if (images) {
                    String bookUrl = "";
                    JSONArray covers = raw.optJSONArray("covers");
                    for (int i = 0; covers != null && i < covers.length(); i++) {
                        JSONObject candidate = covers.optJSONObject(i);
                        if (candidate != null && decor.optString("bookArt").equals(candidate.optString("id"))) {
                            bookUrl = candidate.optString("cover_url");
                            break;
                        }
                    }
                    String artwork = decor + "|" + bookUrl;
                    if (!reuseBitmap(data, previous, "room", artwork)) {
                        writeBitmap(data, "room", WidgetRoomArt.render(decor, cover(bookUrl, cookie, 72)));
                        data.put("room-key", artwork);
                    }
                }
                break;
            case STATS:
                String stories = number(raw.getInt("stories")) + " histórias";
                String chapters = number(raw.getInt("chapters")) + " capítulos registrados";
                int seconds = raw.getInt("seconds");
                String time = seconds < 60 ? seconds + " s" : seconds < 3600 ? seconds / 60 + " min"
                        : seconds / 3600 + " h " + seconds % 3600 / 60 + " min";
                String days = number(raw.getInt("days")) + " dias ativos";
                data.put("title", "Sua leitura")
                        .put("compact", number(raw.getInt("stories")) + " hist. · " + number(raw.getInt("chapters"))
                                + " cap.\n" + time + " · " + days)
                        .put("detail", stories + " · " + number(raw.getInt("chapters")) + " capítulos\n" + time + " · " + days)
                        .put("large", String.join("\n", stories, chapters, time + " de leitura registrada", days));
                break;
        }
        return data;
    }

    private static String today() {
        return LocalDate.now(ZONE).toString();
    }

    private static String number(int value) {
        return NumberFormat.getIntegerInstance(Locale.forLanguageTag("pt-BR")).format(value);
    }

    private static String clean(String value, int limit) {
        String text = value.replaceAll("[\\p{Cntrl}\\p{Cf}]", " ").trim();
        return text.substring(0, Math.min(limit, text.length()));
    }

    private static boolean reuseBitmap(JSONObject data, JSONObject previous, String name, String key) throws JSONException {
        String identity = name + "-key";
        if (previous == null || !key.equals(previous.optString(identity)) || !previous.has(name)) return false;
        data.put(identity, key).put(name, previous.getString(name));
        return true;
    }

    private static void writeCover(JSONObject data, JSONObject previous, String name, String url, String cookie, int size)
            throws JSONException {
        if (url.isEmpty() || !reuseBitmap(data, previous, name, url)) {
            writeBitmap(data, name, cover(url, cookie, size));
            if (data.has(name)) data.put(name + "-key", url);
        }
    }

    private static void writeBitmap(JSONObject data, String key, Bitmap bitmap) throws JSONException {
        if (bitmap == null) return;
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, bytes);
        if (bytes.size() < 160_000) data.put(key, Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP));
    }

    private static Bitmap cover(String original, String cookie, int limit) {
        if (original.isEmpty()) return null;
        Uri uri = Uri.parse(original);
        String path = uri.getPath();
        if (path == null) return null;
        if (path.startsWith("/storage/v1/object/public/story-covers/")) {
            path = "/api/content-media?bucket=story-covers&variant=cover&path="
                    + Uri.encode(path.substring("/storage/v1/object/public/story-covers/".length()));
        } else if ("/api/content-media".equals(path)
                && (uri.getHost() == null || "nooklie.app".equals(uri.getHost()))) {
            String bucket = uri.getQueryParameter("bucket");
            String key = uri.getQueryParameter("path");
            if (!"story-covers".equals(bucket) || key == null) return null;
            path = "/api/content-media?bucket=story-covers&variant=cover&path=" + Uri.encode(key);
        } else {
            return null;
        }
        try {
            byte[] bytes = download(path, cookie, 800_000, "image/*");
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
            if (bounds.outWidth < 1 || bounds.outHeight < 1) return null;
            BitmapFactory.Options options = new BitmapFactory.Options();
            int longest = Math.max(bounds.outWidth, bounds.outHeight);
            int sample = 1;
            while (longest / sample > limit * 2) sample *= 2;
            options.inSampleSize = sample;
            Bitmap image = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
            if (image == null) return null;
            float scale = (float) limit / Math.max(image.getWidth(), image.getHeight());
            if (scale >= 1) return image;
            return Bitmap.createScaledBitmap(image, Math.max(1, Math.round(image.getWidth() * scale)),
                    Math.max(1, Math.round(image.getHeight() * scale)), true);
        } catch (IOException error) {
            return null;
        }
    }

    private static JSONObject json(String path, String cookie, int limit) throws IOException, JSONException {
        return new JSONObject(new String(download(path, cookie, limit, "application/json"), StandardCharsets.UTF_8));
    }

    private static byte[] download(String path, String cookie, int limit, String accept) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(NooklieApi.ORIGIN + path).openConnection();
        try {
            connection.setConnectTimeout(4500);
            connection.setReadTimeout(4500);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setRequestProperty("Accept", accept);
            connection.setRequestProperty("Cookie", cookie);
            int status = connection.getResponseCode();
            if (status != 200) throw new HttpStatus(status);
            try (InputStream input = connection.getInputStream(); ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (bytes.size() + count > limit) throw new IOException("Widget response too large");
                    bytes.write(buffer, 0, count);
                }
                return bytes.toByteArray();
            }
        } finally {
            connection.disconnect();
        }
    }

    private static final class HttpStatus extends IOException {
        final int status;
        HttpStatus(int status) { this.status = status; }
    }
}
