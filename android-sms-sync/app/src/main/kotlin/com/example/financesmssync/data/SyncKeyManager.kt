package com.example.financesmssync.data

import android.content.Context
import android.os.Build
import com.example.financesmssync.sms.SyncApiClient
import com.example.financesmssync.sms.SyncStorage
import org.json.JSONObject
import java.util.UUID

/**
 * Keeps this phone's upload-only sync key: issued after admin sign-in, renewed
 * weekly. All calls do network I/O, so never call them on the main thread.
 */
object SyncKeyManager {
  private const val ROTATE_AFTER_MS = 7L * 24L * 60L * 60L * 1000L

  /** Returns null when a usable key is stored, otherwise the reason there is none. */
  @Synchronized
  fun ensure(context: Context): String? {
    val server = FinanceApi.normalizeBase(SyncStorage.loadSettings(context).normalizedUrl)
    val key = SyncStorage.loadSyncKey(context)
    // Never send a key to a server other than the one that issued it.
    if (key.token.isBlank() || key.server != server) {
      SyncStorage.clearSyncKey(context)
      return issue(context, server)
    }
    if (System.currentTimeMillis() - key.renewedAtMs < ROTATE_AFTER_MS) return null

    val res = SyncApiClient.rotate(server, key.token)
    val next = res.rawJson?.let { JSONObject(it).optString("token") }.orEmpty()
    if (res.ok && next.isNotBlank()) {
      SyncStorage.saveSyncKey(context, next, server)
      // Using the new key once retires the old one on the server.
      SyncApiClient.ping(server, next)
    } else if (res.httpCode == 401) {
      SyncStorage.clearSyncKey(context)
      return issue(context, server)
    }
    // Any other failure: the current key still works, try again later.
    return null
  }

  /** The server refused the key: forget it and ask for a new one. */
  @Synchronized
  fun replace(context: Context): String? {
    SyncStorage.clearSyncKey(context)
    return ensure(context)
  }

  @Synchronized
  fun revoke(context: Context) {
    val key = SyncStorage.loadSyncKey(context)
    if (key.token.isNotBlank()) SyncApiClient.revoke(key.server, key.token)
    SyncStorage.clearSyncKey(context)
  }

  private fun issue(context: Context, server: String): String? {
    val res = FinanceApi.postAction(
      context,
      server,
      JSONObject()
        .put("action", "issue_sync_token")
        .put("device_id", SyncStorage.deviceId(context) { UUID.randomUUID().toString() })
        .put("device_name", "${Build.MANUFACTURER} ${Build.MODEL}"),
    )
    val token = res.rawJson?.let { runCatching { JSONObject(it).optString("token") }.getOrNull() }.orEmpty()
    if (!res.ok || token.isBlank()) return res.message
    SyncStorage.saveSyncKey(context, token, server)
    return null
  }
}
