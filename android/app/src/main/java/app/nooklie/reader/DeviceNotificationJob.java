package app.nooklie.reader;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Log;
import android.webkit.CookieManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Set;

public final class DeviceNotificationJob extends JobService {
    private static final int PERIODIC = 3150;
    private static final int FOREGROUND = 3151;
    private static final String GENERAL = "nooklie-general";
    private static final String MESSAGES = "nooklie-messages";
    private final HashMap<JobParameters, Thread> running = new HashMap<>();

    static void schedule(Context context) {
        NotificationManager notifications = context.getSystemService(NotificationManager.class);
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        if (notifications == null || scheduler == null || !notifications.areNotificationsEnabled()) return;

        ComponentName service = new ComponentName(context, DeviceNotificationJob.class);
        try {
            if (scheduler.getPendingJob(PERIODIC) == null) {
                scheduler.schedule(new JobInfo.Builder(PERIODIC, service)
                        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                        .setPersisted(true)
                        .setPeriodic(15 * 60 * 1000L)
                        .build());
            }
            if (scheduler.getPendingJob(FOREGROUND) == null) {
                scheduler.schedule(new JobInfo.Builder(FOREGROUND, service)
                        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                        .build());
            }
        } catch (SecurityException | IllegalStateException error) {
            // Device alerts are optional while the in-app notifications page stays available.
            Log.w("NooklieNotifications", "Unable to schedule device alerts", error);
        }
    }

    @Override public boolean onStartJob(JobParameters params) {
        Thread task = new Thread(() -> {
            boolean retry = false;
            try {
                refresh();
            } catch (NooklieApi.ApiError error) {
                if (error.status == 401) {
                    try {
                        clearNotifications();
                    } catch (SecurityException revoked) {
                        Log.w("NooklieNotifications", "Unable to clear device alerts", revoked);
                    }
                } else {
                    retry = error.status >= 500;
                }
            } catch (Exception error) {
                retry = true;
            }
            boolean reschedule = retry;
            getMainExecutorCompat(() -> {
                if (running.remove(params) != null) jobFinished(params, reschedule);
            });
        }, "nooklie-notifications");
        running.put(params, task);
        task.start();
        return true;
    }

    private void getMainExecutorCompat(Runnable task) {
        new android.os.Handler(getMainLooper()).post(task);
    }

    @Override public boolean onStopJob(JobParameters params) {
        Thread task = running.remove(params);
        if (task != null) task.interrupt();
        return true;
    }

    private void clearNotifications() {
        getSharedPreferences("device_notifications", MODE_PRIVATE).edit().clear().apply();
        getSystemService(NotificationManager.class).cancelAll();
    }

    private synchronized void refresh() throws Exception {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (!manager.areNotificationsEnabled()) return;
        String sessionBefore = CookieManager.getInstance().getCookie(NooklieApi.ORIGIN);
        if (sessionBefore == null || sessionBefore.isEmpty()) {
            clearNotifications();
            return;
        }
        JSONObject inbox = new NooklieApi().deviceNotifications();
        String sessionAfter = CookieManager.getInstance().getCookie(NooklieApi.ORIGIN);
        if (!sessionBefore.equals(sessionAfter) || Thread.currentThread().isInterrupted()) return;

        String account = inbox.getString("account");
        JSONArray entries = inbox.getJSONArray("items");
        SharedPreferences prefs = getSharedPreferences("device_notifications", MODE_PRIVATE);
        boolean sameAccount = account.equals(prefs.getString("account", ""));
        if (!sameAccount) manager.cancelAll();
        Set<String> previous = sameAccount ? prefs.getStringSet("seen", Collections.emptySet()) : Collections.emptySet();
        Set<String> seen = new HashSet<>();

        NotificationChannel general = new NotificationChannel(GENERAL, "Notificações gerais", NotificationManager.IMPORTANCE_DEFAULT);
        NotificationChannel messages = new NotificationChannel(MESSAGES, "Mensagens", NotificationManager.IMPORTANCE_HIGH);
        messages.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        manager.createNotificationChannel(general);
        manager.createNotificationChannel(messages);
        for (int index = Math.min(entries.length(), 20) - 1; index >= 0; index--) {
            JSONObject item = entries.getJSONObject(index);
            String id = item.getString("id");
            seen.add(id);
            if (!sameAccount || previous.contains(id)) continue;
            String path = item.optString("href");
            if (!path.startsWith("/") || path.startsWith("//") || path.indexOf('\\') >= 0) path = "/notificacoes";
            boolean message = "messages".equals(item.optString("section"));
            Intent open = new Intent(this, PlatformActivity.class)
                    .setData(Uri.parse("nooklie-notice://item/" + Uri.encode(id)))
                    .putExtra(PlatformActivity.PATH, path)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent tap = PendingIntent.getActivity(this, id.hashCode(), open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            String preview = item.getString("body");
            Notification notification = new Notification.Builder(this, message ? MESSAGES : GENERAL)
                    .setSmallIcon(R.drawable.nooklie_status_cloud)
                    .setContentTitle(item.getString("title"))
                    .setContentText(preview)
                    .setStyle(new Notification.BigTextStyle().bigText(preview))
                    .setContentIntent(tap)
                    .setAutoCancel(true)
                    .setVisibility(Notification.VISIBILITY_PRIVATE)
                    .setCategory(message ? Notification.CATEGORY_MESSAGE : Notification.CATEGORY_SOCIAL)
                    .build();
            manager.notify(id, 1, notification);
        }
        prefs.edit().putString("account", account).putStringSet("seen", seen).apply();
    }
}
