package app.nooklie.device

import android.app.DownloadManager
import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.webkit.CookieManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

internal const val NOOKLIE_ORIGIN = "https://nooklie.app"

internal fun connect(path: String, accept: String): HttpURLConnection {
  val address = NOOKLIE_ORIGIN + path
  val connection = URL(address).openConnection() as HttpURLConnection
  connection.connectTimeout = 10000
  connection.readTimeout = 15000
  connection.instanceFollowRedirects = false
  connection.useCaches = false
  connection.setRequestProperty("Accept", accept)
  CookieManager.getInstance().getCookie(address)?.let { connection.setRequestProperty("Cookie", it) }
  return connection
}

class NooklieDeviceModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.AppContextLost()

  override fun definition() = ModuleDefinition {
    Name("NooklieDevice")
    AsyncFunction("hasSession") {
      CookieManager.getInstance().getCookie(NOOKLIE_ORIGIN)
        ?.split(';')?.any { it.trimStart().startsWith("toriland_session=") } == true
    }
    AsyncFunction("scheduleNotices") {
      CookieManager.getInstance().flush()
      NooklieNoticeJob.schedule(context)
    }
    AsyncFunction("clearNotices") { NooklieNoticeJob.clear(context) }
    AsyncFunction("takeNoticePath") {
      val intent = appContext.currentActivity?.intent
      val path = intent?.getStringExtra(NooklieNoticeJob.PATH)
      intent?.removeExtra(NooklieNoticeJob.PATH)
      path
    }
    AsyncFunction("saveImage") { address: String -> saveImage(address) }
  }

  private fun saveImage(address: String): Boolean {
    val url = Uri.parse(address)
    require(url.scheme == "https" && url.encodedAuthority == "nooklie.app" && url.path == "/api/content-media" &&
      url.getQueryParameter("bucket") == "nook-media")
    val query = url.encodedQuery ?: throw IOException("Imagem indisponível.")
    val connection = connect("/api/content-media?$query", "image/*")
    try {
      if (connection.responseCode != 200) throw IOException("Imagem indisponível.")
      val format = connection.contentType?.substringBefore(";")
      val extension = when (format) {
        "image/jpeg" -> "jpg"
        "image/png" -> "png"
        "image/gif" -> "gif"
        "image/webp" -> "webp"
        else -> throw IOException("Formato de imagem inválido.")
      }
      val name = "nooklie-${UUID.randomUUID().toString().take(12)}.$extension"
      if (Build.VERSION.SDK_INT < 29) {
        val request = DownloadManager.Request(url)
          .setTitle(name).setMimeType(format)
          .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
          .setDestinationInExternalPublicDir(Environment.DIRECTORY_PICTURES, "nooklie/$name")
        CookieManager.getInstance().getCookie(address)?.let { request.addRequestHeader("Cookie",it) }
        context.getSystemService(DownloadManager::class.java).enqueue(request)
        return false
      }
      val resolver = context.contentResolver
      val metadata = ContentValues().apply {
        put(MediaStore.Images.Media.DISPLAY_NAME,name)
        put(MediaStore.Images.Media.MIME_TYPE,format)
        put(MediaStore.Images.Media.RELATIVE_PATH,Environment.DIRECTORY_PICTURES+"/nooklie")
        put(MediaStore.Images.Media.IS_PENDING,1)
      }
      val item = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI,metadata)
        ?: throw IOException("Não foi possível abrir a pasta de imagens.")
      try {
        resolver.openOutputStream(item)?.use { output ->
          connection.inputStream.use { input ->
            val buffer = ByteArray(16 * 1024)
            var written = 0
            while (true) {
              val count = input.read(buffer)
              if (count < 0) break
              written += count
              if (written > 24 * 1024 * 1024) throw IOException("Imagem muito grande.")
              output.write(buffer,0,count)
            }
            if (written == 0) throw IOException("Imagem vazia.")
          }
        } ?: throw IOException("Não foi possível gravar a imagem.")
        resolver.update(item,ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING,0) },null,null)
        return true
      } catch (error: Exception) {
        resolver.delete(item,null,null)
        throw error
      }
    } finally {
      connection.disconnect()
    }
  }
}
