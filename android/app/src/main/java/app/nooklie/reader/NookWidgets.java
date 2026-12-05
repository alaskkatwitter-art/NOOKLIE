package app.nooklie.reader;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Shader;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.LinkedHashMap;
import java.util.Map;

public final class NookWidgets {
    static final int PINK = 0xffff9dce;
    static final int WHITE = 0xfffff5fa;
    private static final int[] BOOK_VIEWS = {
        R.id.widget_book_0, R.id.widget_book_1, R.id.widget_book_2, R.id.widget_book_3
    };

    enum Kind {
        READING(Reading.class, "NookReading", "Continue lendo", "/inicio#continuar-lendo"),
        WRITING(Writing.class, "NookWriter", "Abra o NookDocs", "/nookdocs"),
        MOOD(Mood.class, "NookMood", "Edite seu mood", "/configuracoes#idade-e-mood"),
        SHELF(Shelf.class, "NookShelf", "Abra sua biblioteca", "/biblioteca"),
        ROOM(Room.class, "NookRoom", "Visite seu quarto", "/nookroom"),
        STATS(Stats.class, "NookStats", "Veja sua leitura", "/biblioteca#estatisticas-de-leitura");

        final Class<? extends Provider> provider;
        final String label;
        final String action;
        final String path;

        Kind(Class<? extends Provider> provider, String label, String action, String path) {
            this.provider = provider;
            this.label = label;
            this.action = action;
            this.path = path;
        }

        ComponentName component(Context context) {
            return new ComponentName(context, provider);
        }

        int[] ids(Context context) {
            return AppWidgetManager.getInstance(context).getAppWidgetIds(component(context));
        }
    }

    static final class Settings {
        final boolean visible;
        final boolean images;
        final int color;
        final int opacity;
        final boolean gradient;

        Settings(boolean visible, boolean images, int color, int opacity, boolean gradient) {
            this.visible = visible;
            this.images = images;
            this.color = color;
            this.opacity = opacity;
            this.gradient = gradient;
        }
    }

    private NookWidgets() {}

    private static SharedPreferences settings(Context context) {
        return context.getSharedPreferences("nookwidgets-settings", Context.MODE_PRIVATE);
    }

    static Settings settings(Context context, int id) {
        SharedPreferences prefs = settings(context);
        return new Settings(prefs.getBoolean(id + ":visible", false),
                prefs.getBoolean(id + ":images", true), prefs.getInt(id + ":color", PINK),
                prefs.getInt(id + ":opacity", 100), prefs.getBoolean(id + ":gradient", true));
    }

    static void save(Context context, int id, Settings value) {
        settings(context).edit().putBoolean(id + ":visible", value.visible)
                .putBoolean(id + ":images", value.images).putInt(id + ":color", value.color)
                .putInt(id + ":opacity", value.opacity).putBoolean(id + ":gradient", value.gradient).apply();
        WidgetSnapshots.preferencesChanged(context);
    }

    static Kind kindFor(Context context, int id) {
        var info = AppWidgetManager.getInstance(context).getAppWidgetInfo(id);
        if (info == null) return null;
        for (Kind kind : Kind.values()) if (kind.component(context).equals(info.provider)) return kind;
        return null;
    }

    static void renderAll(Context context) {
        var manager = AppWidgetManager.getInstance(context);
        for (Kind kind : Kind.values()) {
            for (int id : kind.ids(context)) update(context, manager, kind, id, manager.getAppWidgetOptions(id));
        }
    }

    private static void update(Context context, AppWidgetManager manager, Kind kind, int id, Bundle options) {
        Settings settings = settings(context, id);
        WidgetSnapshots.Record record = WidgetSnapshots.read(context, kind, settings.visible);
        RemoteViews compact = view(context, kind, id, settings, record, false, false);
        if (Build.VERSION.SDK_INT >= 31) {
            Map<SizeF, RemoteViews> layouts = new LinkedHashMap<>();
            layouts.put(new SizeF(100, 90), compact);
            layouts.put(new SizeF(205, 90), view(context, kind, id, settings, record, true, false));
            if (kind == Kind.ROOM || kind == Kind.SHELF || kind == Kind.STATS) {
                layouts.put(new SizeF(205, 195), view(context, kind, id, settings, record, true, true));
            }
            manager.updateAppWidget(id, new RemoteViews(layouts));
        } else {
            boolean wide = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) >= 205;
            boolean tall = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT) >= 195;
            manager.updateAppWidget(id, wide ? view(context, kind, id, settings, record, true, tall) : compact);
        }
    }

    static RemoteViews view(Context context, Kind kind, int id, Settings settings,
                            WidgetSnapshots.Record record, boolean wide, boolean tall) {
        RemoteViews views = new RemoteViews(context.getPackageName(),
                tall && kind == Kind.STATS ? R.layout.nook_widget_tall : R.layout.nook_widget);
        int accent = Color.luminance(settings.color) < 0.47
                ? mix(settings.color, Color.WHITE, .58f) : settings.color;
        views.setImageViewBitmap(R.id.widget_background, background(accent, settings));
        views.setTextColor(R.id.widget_label, accent);
        views.setTextColor(R.id.widget_footer, accent);
        views.setTextViewText(R.id.widget_label, kind.label);
        String title = kind.action;
        String description = record.status;
        String path = kind.path;
        JSONObject data = record.data;
        boolean consumed = false;
        if (kind == Kind.MOOD) views.setViewVisibility(R.id.widget_mood_cloud, View.VISIBLE);
        if (data != null) {
            String primary = data.optString("title");
            String details = data.optString(wide ? "detail" : "compact", data.optString("detail"));
            if (!primary.isEmpty()) title = primary;
            if (!details.isEmpty()) description = details;
            path = path(kind, data);
            int progress = data.optInt("progress", -1);
            if (progress >= 0) {
                views.setViewVisibility(R.id.widget_progress, View.VISIBLE);
                views.setProgressBar(R.id.widget_progress, 100, Math.min(progress, 100), false);
            }
            if (settings.images) {
                if (kind == Kind.READING) {
                    Bitmap cover = record.bitmap("cover");
                    if (cover != null) {
                        views.setViewVisibility(R.id.widget_cover, View.VISIBLE);
                        views.setImageViewBitmap(R.id.widget_cover, cover);
                    }
                }
                if (kind == Kind.ROOM) {
                    Bitmap room = record.bitmap("room");
                    if (room != null) {
                        views.setViewVisibility(R.id.widget_room_art, View.VISIBLE);
                        views.setImageViewBitmap(R.id.widget_room_art, room);
                        consumed = true;
                    }
                }
                if (kind == Kind.SHELF) {
                    JSONArray books = data.optJSONArray("books");
                    if (books != null && books.length() > 0) {
                        views.setViewVisibility(R.id.widget_books, View.VISIBLE);
                        for (int index = 0; index < BOOK_VIEWS.length; index++) {
                            JSONObject book = books.optJSONObject(index);
                            int bookView = BOOK_VIEWS[index];
                            if (book == null || (!wide && index >= 2)) {
                                views.setViewVisibility(bookView, View.GONE);
                                continue;
                            }
                            String name = book.optString("title");
                            Bitmap image = record.bitmap("book" + index);
                            views.setImageViewBitmap(bookView, image == null ? bookSpine(name, accent, tall) : image);
                            views.setContentDescription(bookView, name);
                            String story = book.optString("id");
                            if (NooklieApi.validId(story)) views.setOnClickPendingIntent(bookView,
                                    WidgetOpenActivity.pending(context, id, "/historia/" + story));
                        }
                        consumed = true;
                    }
                }
            }
            if (kind == Kind.STATS && tall) description = data.optString("large", details);
        }
        views.setTextViewText(R.id.widget_title, title);
        views.setTextViewText(R.id.widget_description, description);
        if (consumed) {
            views.setViewVisibility(R.id.widget_copy, View.GONE);
            views.setViewVisibility(R.id.widget_footer, View.VISIBLE);
            views.setTextViewText(R.id.widget_footer, record.status.isEmpty() ? kind.action : record.status);
        } else if (data != null && !record.status.isEmpty()) {
            views.setViewVisibility(R.id.widget_footer, View.VISIBLE);
            views.setTextViewText(R.id.widget_footer, record.status);
        }
        if (id != AppWidgetManager.INVALID_APPWIDGET_ID) {
            views.setOnClickPendingIntent(R.id.widget_root, WidgetOpenActivity.pending(context, id, path));
            Intent config = new Intent(context, WidgetSettingsActivity.class)
                    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
            views.setOnClickPendingIntent(R.id.widget_settings, PendingIntent.getActivity(context, id, config,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        } else {
            views.setViewVisibility(R.id.widget_settings, View.GONE);
        }
        return views;
    }

    private static String path(Kind kind, JSONObject data) {
        String id = data.optString("id");
        if (NooklieApi.validId(id)) {
            if (kind == Kind.READING) return "/capitulo/" + id;
            if (kind == Kind.WRITING) return "/nookdocs?documento=" + id;
        }
        return kind.path;
    }

    static int mix(int color, int other, float amount) {
        return Color.rgb(Math.round(Color.red(color) * (1 - amount) + Color.red(other) * amount),
                Math.round(Color.green(color) * (1 - amount) + Color.green(other) * amount),
                Math.round(Color.blue(color) * (1 - amount) + Color.blue(other) * amount));
    }

    private static Bitmap background(int accent, Settings settings) {
        Bitmap image = Bitmap.createBitmap(128, 128, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(image);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        int alpha = Math.round(255 * settings.opacity / 100f) << 24;
        int dark = (mix(accent, 0xff100b16, .86f) & 0xffffff) | alpha;
        int light = (mix(accent, 0xff160d1d, .69f) & 0xffffff) | alpha;
        paint.setColor(dark);
        if (settings.gradient) paint.setShader(new LinearGradient(0, 128, 128, 0, dark, light, Shader.TileMode.CLAMP));
        canvas.drawRoundRect(0, 0, 128, 128, 12, 12, paint);
        return image;
    }

    private static Bitmap bookSpine(String title, int accent, boolean tall) {
        Bitmap image = Bitmap.createBitmap(78, 116, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(image);
        Paint ink = new Paint(Paint.ANTI_ALIAS_FLAG);
        ink.setColor(mix(accent, 0xff23172b, .50f + (Math.floorMod(title.hashCode(), 3) * .12f)));
        canvas.drawRoundRect(4, 1, 74, 115, 7, 7, ink);
        ink.setColor(accent);
        canvas.drawRect(12, 15, 66, 17, ink);
        canvas.drawRect(12, 100, 66, 102, ink);
        ink.setTextSize(tall ? 24 : 20);
        ink.setTextAlign(Paint.Align.CENTER);
        if (!title.trim().isEmpty()) canvas.drawText(title.substring(0, title.offsetByCodePoints(0, 1)), 39, 66, ink);
        return image;
    }

    public abstract static class Provider extends AppWidgetProvider {
        abstract Kind kind();

        @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
            for (int id : ids) update(context, manager, kind(), id, manager.getAppWidgetOptions(id));
        }

        @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
            update(context, manager, kind(), id, options);
        }

        @Override public void onRestored(Context context, int[] oldIds, int[] newIds) {
            for (int id : newIds) removeSettings(context, id);
        }

        @Override public void onDeleted(Context context, int[] ids) {
            for (int id : ids) removeSettings(context, id);
            WidgetSnapshots.preferencesChanged(context);
        }
    }

    private static void removeSettings(Context context, int id) {
        settings(context).edit().remove(id + ":visible").remove(id + ":images")
                .remove(id + ":color").remove(id + ":opacity").remove(id + ":gradient").apply();
    }

    public static final class Reading extends Provider { @Override Kind kind() { return Kind.READING; } }
    public static final class Writing extends Provider { @Override Kind kind() { return Kind.WRITING; } }
    public static final class Mood extends Provider { @Override Kind kind() { return Kind.MOOD; } }
    public static final class Shelf extends Provider { @Override Kind kind() { return Kind.SHELF; } }
    public static final class Room extends Provider { @Override Kind kind() { return Kind.ROOM; } }
    public static final class Stats extends Provider { @Override Kind kind() { return Kind.STATS; } }
}
