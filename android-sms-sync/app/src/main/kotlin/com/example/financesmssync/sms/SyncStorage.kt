package com.example.financesmssync.sms

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

data class SyncSettings(
  val serverUrl: String = DEFAULT_SERVER_URL,
  val enabled: Boolean = true,
  val telebirrEnabled: Boolean = true,
  val cbeEnabled: Boolean = true,
  val siinqeeEnabled: Boolean = true,
) {
  fun isProviderEnabled(provider: BankProvider): Boolean = when (provider) {
    BankProvider.TELEBIRR -> telebirrEnabled
    BankProvider.CBE -> cbeEnabled
    BankProvider.SIINQEE -> siinqeeEnabled
  }

  val normalizedUrl: String
    get() = serverUrl.trim().trimEnd('/')

  companion object {
    const val DEFAULT_SERVER_URL = "https://www.latitibabu.com"
  }
}

data class PendingSms(
  val id: String = UUID.randomUUID().toString(),
  val sender: String,
  val provider: String,
  val body: String,
  val receivedAtMillis: Long,
) {
  fun toJson(): JSONObject = JSONObject().apply {
    put("id", id)
    put("sender", sender)
    put("provider", provider)
    put("body", body)
    put("receivedAtMillis", receivedAtMillis)
  }

  companion object {
    fun fromJson(obj: JSONObject): PendingSms = PendingSms(
      id = obj.optString("id", UUID.randomUUID().toString()),
      sender = obj.optString("sender", ""),
      provider = obj.optString("provider", "auto"),
      body = obj.optString("body", ""),
      receivedAtMillis = obj.optLong("receivedAtMillis", System.currentTimeMillis()),
    )
  }
}

data class SyncLogEntry(
  val id: String = UUID.randomUUID().toString(),
  val timestampMillis: Long = System.currentTimeMillis(),
  val sender: String,
  val provider: String,
  val status: String, // imported | duplicate | merged | skipped | queued | error
  val summary: String,
) {
  fun toJson(): JSONObject = JSONObject().apply {
    put("id", id)
    put("timestampMillis", timestampMillis)
    put("sender", sender)
    put("provider", provider)
    put("status", status)
    put("summary", summary)
  }

  companion object {
    fun fromJson(obj: JSONObject): SyncLogEntry = SyncLogEntry(
      id = obj.optString("id", UUID.randomUUID().toString()),
      timestampMillis = obj.optLong("timestampMillis", System.currentTimeMillis()),
      sender = obj.optString("sender", ""),
      provider = obj.optString("provider", "unknown"),
      status = obj.optString("status", "info"),
      summary = obj.optString("summary", ""),
    )
  }
}

data class SyncKey(val token: String, val server: String, val renewedAtMs: Long)

object SyncStorage {
  private const val PREFS = "finance_sms_sync_prefs"
  private const val KEY_URL = "server_url"
  private const val KEY_TOKEN = "sync_token"
  private const val KEY_TOKEN_SERVER = "sync_token_server"
  private const val KEY_TOKEN_RENEWED = "sync_token_renewed_at_ms"
  private const val KEY_DEVICE_ID = "device_id"
  private const val KEY_ENABLED = "enabled"
  private const val KEY_TB = "tb_enabled"
  private const val KEY_CBE = "cbe_enabled"
  private const val KEY_SQ = "sq_enabled"
  private const val KEY_PENDING = "pending_queue"
  private const val KEY_LOGS = "sync_logs"
  private const val KEY_SNAPSHOT = "finance_snapshot_json"
  private const val KEY_HIDE_BALANCES = "hide_balances"
  private const val KEY_SESSION_AT = "admin_session_started_at_ms"
  private const val KEY_ADMIN_SIGNED_IN = "admin_signed_in"
  private const val MAX_LOGS = 60
  const val SESSION_TTL_MS = 14L * 24L * 60L * 60L * 1000L // 14 days

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun loadSettings(context: Context): SyncSettings {
    val p = prefs(context)
    return SyncSettings(
      serverUrl = p.getString(KEY_URL, SyncSettings.DEFAULT_SERVER_URL) ?: SyncSettings.DEFAULT_SERVER_URL,
      enabled = p.getBoolean(KEY_ENABLED, true),
      telebirrEnabled = p.getBoolean(KEY_TB, true),
      cbeEnabled = p.getBoolean(KEY_CBE, true),
      siinqeeEnabled = p.getBoolean(KEY_SQ, true),
    )
  }

  fun loadSyncKey(context: Context): SyncKey {
    val p = prefs(context)
    return SyncKey(
      token = p.getString(KEY_TOKEN, "") ?: "",
      server = p.getString(KEY_TOKEN_SERVER, "") ?: "",
      renewedAtMs = p.getLong(KEY_TOKEN_RENEWED, 0L),
    )
  }

  fun saveSyncKey(context: Context, token: String, server: String) {
    prefs(context).edit()
      .putString(KEY_TOKEN, token)
      .putString(KEY_TOKEN_SERVER, server)
      .putLong(KEY_TOKEN_RENEWED, System.currentTimeMillis())
      .apply()
  }

  fun clearSyncKey(context: Context) {
    prefs(context).edit().remove(KEY_TOKEN).remove(KEY_TOKEN_SERVER).remove(KEY_TOKEN_RENEWED).apply()
  }

  fun deviceId(context: Context, create: () -> String): String =
    prefs(context).getString(KEY_DEVICE_ID, null)
      ?: create().also { prefs(context).edit().putString(KEY_DEVICE_ID, it).apply() }

  fun saveSettings(context: Context, settings: SyncSettings) {
    prefs(context).edit()
      .putString(KEY_URL, settings.normalizedUrl)
      .putBoolean(KEY_ENABLED, settings.enabled)
      .putBoolean(KEY_TB, settings.telebirrEnabled)
      .putBoolean(KEY_CBE, settings.cbeEnabled)
      .putBoolean(KEY_SQ, settings.siinqeeEnabled)
      .apply()
  }

  @Synchronized
  fun loadPending(context: Context): List<PendingSms> {
    val raw = prefs(context).getString(KEY_PENDING, "[]") ?: "[]"
    return runCatching {
      val arr = JSONArray(raw)
      List(arr.length()) { i -> PendingSms.fromJson(arr.getJSONObject(i)) }
    }.getOrDefault(emptyList())
  }

  @Synchronized
  fun enqueue(context: Context, item: PendingSms): Boolean {
    val current = loadPending(context).toMutableList()
    // Avoid queuing identical SMS twice
    val duplicate = current.any {
      it.sender == item.sender &&
        it.body == item.body &&
        kotlin.math.abs(it.receivedAtMillis - item.receivedAtMillis) < 5_000L
    }
    if (duplicate) return false
    current.add(item)
    savePending(context, current)
    return true
  }

  @Synchronized
  fun enqueueAll(context: Context, items: List<PendingSms>): Int {
    val current = loadPending(context).toMutableList()
    var added = 0
    for (item in items) {
      val duplicate = current.any {
        it.sender == item.sender &&
          it.body == item.body &&
          kotlin.math.abs(it.receivedAtMillis - item.receivedAtMillis) < 5_000L
      }
      if (!duplicate) {
        current.add(item)
        added++
      }
    }
    savePending(context, current)
    return added
  }

  @Synchronized
  fun removePendingIds(context: Context, ids: Set<String>) {
    val remaining = loadPending(context).filterNot { it.id in ids }
    savePending(context, remaining)
  }

  private fun savePending(context: Context, items: List<PendingSms>) {
    val arr = JSONArray()
    items.forEach { arr.put(it.toJson()) }
    prefs(context).edit().putString(KEY_PENDING, arr.toString()).apply()
  }

  @Synchronized
  fun loadLogs(context: Context): List<SyncLogEntry> {
    val raw = prefs(context).getString(KEY_LOGS, "[]") ?: "[]"
    return runCatching {
      val arr = JSONArray(raw)
      List(arr.length()) { i -> SyncLogEntry.fromJson(arr.getJSONObject(i)) }
    }.getOrDefault(emptyList())
  }

  @Synchronized
  fun addLog(context: Context, entry: SyncLogEntry) {
    val current = loadLogs(context).toMutableList()
    current.add(0, entry)
    val trimmed = current.take(MAX_LOGS)
    val arr = JSONArray()
    trimmed.forEach { arr.put(it.toJson()) }
    prefs(context).edit().putString(KEY_LOGS, arr.toString()).apply()
  }

  @Synchronized
  fun clearLogs(context: Context) {
    prefs(context).edit().putString(KEY_LOGS, "[]").apply()
  }

  fun saveSnapshotJson(context: Context, json: String) {
    prefs(context).edit().putString(KEY_SNAPSHOT, json).apply()
  }

  fun loadSnapshotJson(context: Context): String? =
    prefs(context).getString(KEY_SNAPSHOT, null)

  fun loadHideBalances(context: Context): Boolean =
    prefs(context).getBoolean(KEY_HIDE_BALANCES, true)

  fun saveHideBalances(context: Context, hidden: Boolean) {
    prefs(context).edit().putBoolean(KEY_HIDE_BALANCES, hidden).apply()
  }

  fun markAdminSignedIn(context: Context, signedIn: Boolean) {
    prefs(context).edit()
      .putBoolean(KEY_ADMIN_SIGNED_IN, signedIn)
      .putLong(KEY_SESSION_AT, if (signedIn) System.currentTimeMillis() else 0L)
      .apply()
  }

  fun isAdminSignedIn(context: Context): Boolean =
    prefs(context).getBoolean(KEY_ADMIN_SIGNED_IN, false)

  fun sessionStartedAtMs(context: Context): Long =
    prefs(context).getLong(KEY_SESSION_AT, 0L)

  fun isSessionExpired(context: Context): Boolean {
    if (!isAdminSignedIn(context)) return true
    val started = sessionStartedAtMs(context)
    if (started <= 0L) return true
    return (System.currentTimeMillis() - started) > SESSION_TTL_MS
  }

  fun sessionDaysRemaining(context: Context): Int {
    if (isSessionExpired(context)) return 0
    val elapsed = System.currentTimeMillis() - sessionStartedAtMs(context)
    val leftMs = (SESSION_TTL_MS - elapsed).coerceAtLeast(0L)
    return ((leftMs + 86_399_999L) / 86_400_000L).toInt().coerceIn(0, 14)
  }
}
