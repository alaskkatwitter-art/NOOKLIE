package app.nooklie.reader;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;

public final class NookWidgets {
    private NookWidgets() {}

    private static void update(Context context, AppWidgetManager manager, int[] ids, String key,
                               int color, String title, String description, String primaryLabel,
                               String primaryPath, String secondaryLabel, String secondaryPath) {
        for (int id : ids) {
            RemoteViews view = new RemoteViews(context.getPackageName(), R.layout.nook_widget);
            view.setInt(R.id.widget_root, "setBackgroundResource", color);
            view.setTextViewText(R.id.widget_title, title);
            view.setTextViewText(R.id.widget_description, description);
            view.setTextViewText(R.id.widget_primary, primaryLabel);
            view.setTextViewText(R.id.widget_secondary, secondaryLabel);
            view.setOnClickPendingIntent(R.id.widget_root, launch(context, id, key, primaryPath));
            view.setOnClickPendingIntent(R.id.widget_primary, launch(context, id, key, primaryPath));
            view.setOnClickPendingIntent(R.id.widget_secondary, launch(context, id, key, secondaryPath));
            manager.updateAppWidget(id, view);
        }
    }

    private static PendingIntent launch(Context context, int id, String key, String path) {
        Intent intent = new Intent(context, PlatformActivity.class)
                .setData(Uri.parse("nooklie-widget://" + key + "/" + id + path))
                .putExtra(PlatformActivity.PATH, path)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(context, id, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    public static final class Reading extends AppWidgetProvider {
        @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
            update(context, manager, ids, "reading", R.drawable.widget_reading, "Cantinho da leitura",
                    "Volte à última página ou escolha outra história.",
                    "Continuar lendo", "/inicio#continuar-lendo", "Estante", "/biblioteca");
        }
    }

    public static final class Writing extends AppWidgetProvider {
        @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
            update(context, manager, ids, "writing", R.drawable.widget_writing, "Mesa de escrita",
                    "Abra seus rascunhos quando a ideia chegar.",
                    "NookDocs", "/nookdocs", "Minhas obras", "/minhas-historias");
        }
    }

    public static final class Room extends AppWidgetProvider {
        @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
            update(context, manager, ids, "room", R.drawable.widget_room, "Meu Nook",
                    "Arrume seu quarto e confira o que chegou.",
                    "NookRoom", "/nookroom", "Novidades", "/notificacoes");
        }
    }
}
