package com.example.financesmssync.data

import android.content.Context

data class AdminSession(
  val accessToken: String = "",
  val refreshToken: String = "",
  val expiresAtSec: Long = 0L,
  val email: String = "",
  val displayName: String = "",
  val signedInAtMs: Long = 0L,
) {
  val isValidWithin14Days: Boolean
    get() = accessToken.isNotBlank() &&
      signedInAtMs > 0L &&
      (System.currentTimeMillis() - signedInAtMs) <= SESSION_TTL_MS

  val daysRemaining: Int
    get() {
      if (!isValidWithin14Days) return 0
      val left = (SESSION_TTL_MS - (System.currentTimeMillis() - signedInAtMs)).coerceAtLeast(0L)
      return ((left + 86_399_999L) / 86_400_000L).toInt().coerceIn(0, 14)
    }

  val needsTokenRefresh: Boolean
    get() = refreshToken.isNotBlank() && (System.currentTimeMillis() / 1000L) >= (expiresAtSec - 120L)

  companion object {
    const val SESSION_TTL_MS = 14L * 24L * 60L * 60L * 1000L
  }
}

object AuthSessionStore {
  private const val PREFS = "finance_native_auth"
  private const val K_ACCESS = "access_token"
  private const val K_REFRESH = "refresh_token"
  private const val K_EXP = "expires_at"
  private const val K_EMAIL = "email"
  private const val K_NAME = "display_name"
  private const val K_SIGNED_AT = "signed_in_at_ms"
  private const val K_CACHE = "workspace_cache_json"
  private const val K_DARK = "dark_mode_pref" // "system" | "dark" | "light"

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun load(context: Context): AdminSession {
    val p = prefs(context)
    return AdminSession(
      accessToken = p.getString(K_ACCESS, "") ?: "",
      refreshToken = p.getString(K_REFRESH, "") ?: "",
      expiresAtSec = p.getLong(K_EXP, 0L),
      email = p.getString(K_EMAIL, "") ?: "",
      displayName = p.getString(K_NAME, "") ?: "",
      signedInAtMs = p.getLong(K_SIGNED_AT, 0L),
    )
  }

  fun saveNewLogin(
    context: Context,
    accessToken: String,
    refreshToken: String,
    expiresAtSec: Long,
    email: String,
    displayName: String,
  ) {
    prefs(context).edit()
      .putString(K_ACCESS, accessToken)
      .putString(K_REFRESH, refreshToken)
      .putLong(K_EXP, expiresAtSec)
      .putString(K_EMAIL, email)
      .putString(K_NAME, displayName)
      .putLong(K_SIGNED_AT, System.currentTimeMillis())
      .apply()
  }

  fun updateTokens(context: Context, accessToken: String, refreshToken: String, expiresAtSec: Long) {
    prefs(context).edit()
      .putString(K_ACCESS, accessToken)
      .putString(K_REFRESH, refreshToken)
      .putLong(K_EXP, expiresAtSec)
      .apply()
  }

  fun signOut(context: Context) {
    prefs(context).edit()
      .remove(K_ACCESS)
      .remove(K_REFRESH)
      .remove(K_EXP)
      .remove(K_SIGNED_AT)
      .remove(K_CACHE)
      .apply()
  }

  fun saveCache(context: Context, rawJson: String) {
    prefs(context).edit().putString(K_CACHE, rawJson).apply()
  }

  fun loadCache(context: Context): String? =
    prefs(context).getString(K_CACHE, null)

  fun getThemeMode(context: Context): String =
    prefs(context).getString(K_DARK, "system") ?: "system"

  fun setThemeMode(context: Context, mode: String) {
    prefs(context).edit().putString(K_DARK, mode).apply()
  }
}
