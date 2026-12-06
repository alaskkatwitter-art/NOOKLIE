package app.nooklie.reader;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.net.Uri;

public final class WidgetOpenActivity extends Activity {
    private static final String WIDGET = "widget-id";
    private static final String PATH = "widget-path";

    static PendingIntent pending(Context context, int id, String path) {
        Intent intent = new Intent(context, WidgetOpenActivity.class)
                .setData(Uri.parse("nooklie-widget://open").buildUpon().appendPath(Integer.toString(id))
                        .appendQueryParameter("target", path).build())
                .putExtra(WIDGET, id).putExtra(PATH, path);
        return PendingIntent.getActivity(context, id, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        int id = getIntent().getIntExtra(WIDGET, -1);
        NookWidgets.Kind kind = NookWidgets.kindFor(this, id);
        if (kind != null) {
            String path = getIntent().getStringExtra(PATH);
            boolean personalized = path != null && !kind.path.equals(path);
            if (personalized && WidgetSnapshots.read(this, kind, NookWidgets.settings(this, id).visible).data == null) {
                path = kind.path;
            }
            startActivity(new Intent(this, PlatformActivity.class)
                    .putExtra(PlatformActivity.PATH, path == null ? kind.path : path)
                    .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP));
        }
        finish();
    }
}
