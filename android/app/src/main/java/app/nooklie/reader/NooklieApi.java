package app.nooklie.reader;

import android.webkit.CookieManager;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;

final class NooklieApi {
    static final String ORIGIN = "https://nooklie.app";
    private static final String DEVICE_NOTIFICATIONS = "/api/notifications?device=1";
    private static final int MAX_RESPONSE_BYTES = 24 * 1024 * 1024;
    private static final Pattern ID = Pattern.compile(
            "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", Pattern.CASE_INSENSITIVE);

    static boolean validId(String id) {
        return id != null && ID.matcher(id).matches();
    }

    JSONObject explore(String query, int page) throws IOException, JSONException {
        return get("/api/explore?page=" + page + "&q=" + URLEncoder.encode(query, "UTF-8"));
    }

    static String deviceSessionCookie() {
        String cookies = CookieManager.getInstance().getCookie(ORIGIN + DEVICE_NOTIFICATIONS);
        if (cookies == null) return null;
        for (String cookie : cookies.split(";")) {
            String entry = cookie.trim();
            if (entry.startsWith("toriland_session=") && entry.length() > "toriland_session=".length()) {
                return entry;
            }
        }
        return null;
    }

    JSONObject deviceNotifications(String sessionCookie) throws IOException, JSONException {
        return get(DEVICE_NOTIFICATIONS, sessionCookie);
    }

    JSONObject library() throws IOException, JSONException {
        return get("/api/library");
    }

    JSONObject story(String id) throws IOException, JSONException {
        return get("/api/stories/" + checkedId(id));
    }

    JSONObject chapter(String id) throws IOException, JSONException {
        return get("/api/chapters/" + checkedId(id));
    }

    private String checkedId(String id) throws IOException {
        if (!validId(id)) throw new IOException("Identificador inválido.");
        return id;
    }

    private JSONObject get(String path) throws IOException, JSONException {
        return get(path, CookieManager.getInstance().getCookie(ORIGIN + path));
    }

    private JSONObject get(String path, String cookies) throws IOException, JSONException {
        HttpURLConnection connection = (HttpURLConnection) new URL(ORIGIN + path).openConnection();
        try {
            connection.setConnectTimeout(10000);
            connection.setReadTimeout(15000);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setRequestProperty("Accept", "application/json");
            if (cookies != null && !cookies.isEmpty()) connection.setRequestProperty("Cookie", cookies);
            int status = connection.getResponseCode();
            if (status != 200) throw new ApiError(status);
            try (InputStream input = connection.getInputStream();
                 ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (bytes.size() + count > MAX_RESPONSE_BYTES) throw new IOException("Resposta muito grande.");
                    bytes.write(buffer, 0, count);
                }
                return new JSONObject(new String(bytes.toByteArray(), StandardCharsets.UTF_8));
            }
        } finally {
            connection.disconnect();
        }
    }

    static final class ApiError extends IOException {
        final int status;

        ApiError(int status) {
            this.status = status;
        }
    }
}
