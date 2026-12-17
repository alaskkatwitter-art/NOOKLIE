package app.nooklie.device

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.webkit.CookieManager
import org.json.JSONObject

class NooklieNoticeJob : JobService() {
  companion object {
    internal const val PATH = "app.nooklie.noticePath"
    private const val PERIODIC = 3150
    private const val FOREGROUND = 3151
    private const val GROUP = "nooklie-unread"
    private const val SUMMARY = 3152
    private const val GENERAL = "nooklie-general"
    private const val MESSAGES = "nooklie-messages"
    private val lock = Any()

    fun schedule(context: Context) {
      if (!context.getSystemService(NotificationManager::class.java).areNotificationsEnabled()) return
      val scheduler = context.getSystemService(JobScheduler::class.java)
      val service = ComponentName(context,NooklieNoticeJob::class.java)
      if (scheduler.getPendingJob(PERIODIC) == null) {
        scheduler.schedule(JobInfo.Builder(PERIODIC,service)
          .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setPeriodic(15 * 60 * 1000L).build())
      }
      if (scheduler.getPendingJob(FOREGROUND) == null) {
        scheduler.schedule(JobInfo.Builder(FOREGROUND,service)
          .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build())
      }
    }

    fun clear(context: Context) = synchronized(lock) {
      val scheduler = context.getSystemService(JobScheduler::class.java)
      scheduler.cancel(PERIODIC)
      scheduler.cancel(FOREGROUND)
      clearInbox(context)
    }

    private fun clearInbox(context: Context) {
      context.getSharedPreferences("native-notices",Context.MODE_PRIVATE).edit().clear().apply()
      context.getSystemService(NotificationManager::class.java).cancelAll()
    }
  }

  private val jobs = mutableMapOf<JobParameters,Thread>()
  private val handler = Handler(Looper.getMainLooper())

  override fun onStartJob(params: JobParameters): Boolean {
    val worker = Thread {
      val retry = try { refresh(); false } catch (_: Exception) { true }
      handler.post {
        if (jobs.remove(params) != null) jobFinished(params,retry)
      }
    }
    jobs[params] = worker
    worker.start()
    return true
  }

  override fun onStopJob(params: JobParameters): Boolean {
    jobs.remove(params)?.interrupt()
    return true
  }

  private fun pending(path: String, id: String): PendingIntent? {
    val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return null
    val allowed = path.startsWith("/") && !path.startsWith("//") && !path.contains('\\')
    launch.setData(Uri.parse("nooklie-notice://item/"+Uri.encode(id)))
      .putExtra(PATH,if (allowed) path else "/notificacoes")
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(this,id.hashCode(),launch,PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  private fun refresh() {
    val manager = getSystemService(NotificationManager::class.java)
    if (!manager.areNotificationsEnabled()) return
    val session = CookieManager.getInstance().getCookie(NOOKLIE_ORIGIN) ?: return
    val connection = connect("/api/notifications?device=1","application/json")
    try {
      val status = connection.responseCode
      if (status == 401) {
        synchronized(lock) {
          if (session == CookieManager.getInstance().getCookie(NOOKLIE_ORIGIN)) clearInbox(this)
        }
        return
      }
      if (status != 200) throw java.io.IOException("Não foi possível ler as notificações.")
      val inbox = connection.inputStream.bufferedReader(Charsets.UTF_8).use { JSONObject(it.readText()) }
      synchronized(lock) {
        if (session != CookieManager.getInstance().getCookie(NOOKLIE_ORIGIN) || Thread.currentThread().isInterrupted) return
        show(manager,inbox)
      }
    } finally { connection.disconnect() }
  }

  @Suppress("DEPRECATION")
  private fun builder(channel: String): Notification.Builder =
    if (Build.VERSION.SDK_INT >= 26) {
      Notification.Builder(this,channel).setGroupAlertBehavior(Notification.GROUP_ALERT_CHILDREN)
    } else Notification.Builder(this)

  private fun show(manager: NotificationManager, inbox: JSONObject) {
    if (Build.VERSION.SDK_INT >= 26) {
      val general = NotificationChannel(GENERAL,"Notificações do Nooklie",NotificationManager.IMPORTANCE_DEFAULT)
      val messages = NotificationChannel(MESSAGES,"Mensagens do Nooklie",NotificationManager.IMPORTANCE_HIGH)
      for (channel in listOf(general,messages)) {
        channel.setShowBadge(true)
        channel.lockscreenVisibility = Notification.VISIBILITY_PRIVATE
        manager.createNotificationChannel(channel)
      }
    }
    val preferences = getSharedPreferences("native-notices",MODE_PRIVATE)
    val account = inbox.getString("account")
    val same = account == preferences.getString("account",null)
    if (!same) manager.cancelAll()
    val seen = if (same) preferences.getStringSet("seen",emptySet()).orEmpty() else emptySet()
    val entries = inbox.getJSONArray("items")
    val current = mutableSetOf<String>()
    for (index in minOf(entries.length(),20)-1 downTo 0) {
      val item = entries.getJSONObject(index)
      val id = item.getString("id")
      current.add(id)
      if (id in seen) continue
      val message = item.optString("section") == "messages"
      val preview = item.getString("body")
      val notice = builder(if (message) MESSAGES else GENERAL)
        .setSmallIcon(R.drawable.nooklie_status_cloud)
        .setContentTitle(item.getString("title")).setContentText(preview)
        .setStyle(Notification.BigTextStyle().bigText(preview))
        .setContentIntent(pending(item.optString("href"),id)).setAutoCancel(true)
        .setVisibility(Notification.VISIBILITY_PRIVATE)
        .setCategory(if (message) Notification.CATEGORY_MESSAGE else Notification.CATEGORY_SOCIAL)
        .setGroup(GROUP).build()
      manager.notify(id,1,notice)
    }
    for (id in seen-current) manager.cancel(id,1)
    val active = manager.activeNotifications.count { item -> item.tag?.let(current::contains) == true }
    if (active > 0) {
      val unread = inbox.optInt("unread_count",current.size).coerceAtLeast(current.size)
      val label = if (unread > 9) "9+" else unread.toString()
      val group = builder(GENERAL)
        .setSmallIcon(R.drawable.nooklie_status_cloud)
        .setContentTitle("Nooklie").setContentText(if (unread == 1) "1 notificação" else "$label notificações")
        .setContentIntent(pending("/notificacoes","summary")).setAutoCancel(true)
        .setVisibility(Notification.VISIBILITY_PRIVATE)
        .setNumber(unread.coerceAtMost(10)).setGroup(GROUP).setGroupSummary(true)
        .setOnlyAlertOnce(true).build()
      manager.notify(SUMMARY,group)
    } else manager.cancel(SUMMARY)
    preferences.edit().putString("account",account).putStringSet("seen",current).apply()
  }
}
