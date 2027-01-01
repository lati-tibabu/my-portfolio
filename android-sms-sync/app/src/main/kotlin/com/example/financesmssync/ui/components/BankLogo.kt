package com.example.financesmssync.ui.components

import android.content.Context
import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.example.financesmssync.data.FinanceApi
import com.example.financesmssync.sms.SyncSettings
import com.example.financesmssync.sms.SyncStorage
import com.example.financesmssync.ui.theme.LocalFinColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap

/** Logos are addressed by content hash, so a downloaded file never goes stale. */
private object LogoCache {
  private val memory = ConcurrentHashMap<String, ImageBitmap>()
  private val PATH = Regex("^/api/finance/logo/([0-9a-f]{32})$")
  private const val MAX_BYTES = 12_000

  fun peek(path: String?): ImageBitmap? = path?.let { memory[it] }

  fun load(context: Context, path: String): ImageBitmap? {
    memory[path]?.let { return it }
    val hash = PATH.find(path)?.groupValues?.get(1) ?: return null
    val file = File(File(context.filesDir, "logos").apply { mkdirs() }, hash)
    val bytes = if (file.exists()) file.readBytes() else download(context, path)?.also { file.writeBytes(it) }
    val bitmap = bytes?.let { BitmapFactory.decodeByteArray(it, 0, it.size) }?.asImageBitmap() ?: return null
    memory[path] = bitmap
    return bitmap
  }

  private fun download(context: Context, path: String): ByteArray? = runCatching {
    val server = SyncStorage.loadSettings(context).normalizedUrl.ifBlank { SyncSettings.DEFAULT_SERVER_URL }
    val conn = URL(FinanceApi.normalizeBase(server) + path).openConnection() as HttpURLConnection
    conn.connectTimeout = 10_000
    conn.readTimeout = 10_000
    try {
      if (conn.responseCode != 200) null
      else conn.inputStream.use { it.readBytes() }.takeIf { it.size <= MAX_BYTES }
    } finally {
      conn.disconnect()
    }
  }.getOrNull()
}

/** Small account logo; its first letter while loading or when there is none. */
@Composable
fun BankLogo(path: String?, name: String, size: Dp = 32.dp) {
  val context = LocalContext.current.applicationContext
  val bitmap by produceState(LogoCache.peek(path), path) {
    value = path?.let { withContext(Dispatchers.IO) { runCatching { LogoCache.load(context, it) }.getOrNull() } }
  }
  val colors = LocalFinColors.current
  val shape = RoundedCornerShape(8.dp)
  Box(
    Modifier.size(size).clip(shape).background(if (bitmap != null) Color.White else colors.surfaceHigh),
    contentAlignment = Alignment.Center,
  ) {
    val image = bitmap
    if (image != null) {
      Image(image, contentDescription = null, modifier = Modifier.size(size * 0.875f))
    } else {
      Text(name.take(1).uppercase(), style = MaterialTheme.typography.labelMedium, color = colors.onSurfaceVariant)
    }
  }
}
