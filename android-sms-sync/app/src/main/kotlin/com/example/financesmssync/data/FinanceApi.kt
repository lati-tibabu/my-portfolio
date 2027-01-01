package com.example.financesmssync.data

import android.content.Context
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

data class SimpleResponse(
  val ok: Boolean,
  val message: String,
  val httpCode: Int = 0,
  val rawJson: String? = null,
)

object FinanceApi {
  private const val CONNECT_MS = 15_000
  private const val READ_MS = 25_000

  private fun normalizeBase(url: String): String {
    val clean = url.trim().trimEnd('/')
    return if (clean.equals("https://latitibabu.com", true) || clean.equals("http://latitibabu.com", true)) {
      "https://www.latitibabu.com"
    } else clean
  }

  fun login(context: Context, baseUrl: String, email: String, password: String): SimpleResponse {
    val payload = JSONObject()
      .put("action", "login")
      .put("email", email.trim())
      .put("password", password)
    val res = postRaw("${normalizeBase(baseUrl)}/api/finance/mobile", null, payload)
    if (res.ok && res.rawJson != null) {
      val json = JSONObject(res.rawJson)
      AuthSessionStore.saveNewLogin(
        context = context,
        accessToken = json.optString("access_token"),
        refreshToken = json.optString("refresh_token"),
        expiresAtSec = json.optLong("expires_at", System.currentTimeMillis() / 1000L + 3600),
        email = json.optString("email", email.trim()),
        displayName = json.optString("display_name", email.substringBefore("@")),
      )
      return SimpleResponse(true, "Signed in — kept for 14 days.", res.httpCode, res.rawJson)
    }
    return res
  }

  private fun ensureAccessToken(context: Context, baseUrl: String): String? {
    val session = AuthSessionStore.load(context)
    if (!session.isValidWithin14Days) return null
    if (!session.needsTokenRefresh) return session.accessToken

    val payload = JSONObject()
      .put("action", "refresh")
      .put("refresh_token", session.refreshToken)
    val res = postRaw("${normalizeBase(baseUrl)}/api/finance/mobile", null, payload)
    if (res.ok && res.rawJson != null) {
      val json = JSONObject(res.rawJson)
      val access = json.optString("access_token")
      if (access.isNotBlank()) {
        AuthSessionStore.updateTokens(
          context = context,
          accessToken = access,
          refreshToken = json.optString("refresh_token", session.refreshToken),
          expiresAtSec = json.optLong("expires_at", System.currentTimeMillis() / 1000L + 3600),
        )
        return access
      }
    }
    return session.accessToken
  }

  fun fetchWorkspace(
    context: Context,
    baseUrl: String,
    month: String? = null,
    accountId: String? = null,
  ): Pair<SimpleResponse, FinanceWorkspaceData?> {
    val token = ensureAccessToken(context, baseUrl)
      ?: return SimpleResponse(false, "Session expired — sign in again.", 401) to null

    val params = mutableListOf<String>()
    if (!month.isNullOrBlank()) params += "month=${URLEncoder.encode(month, "UTF-8")}"
    if (!accountId.isNullOrBlank()) params += "account=${URLEncoder.encode(accountId, "UTF-8")}"
    val qs = if (params.isNotEmpty()) "?${params.joinToString("&")}" else ""
    val res = getRaw("${normalizeBase(baseUrl)}/api/finance/mobile$qs", token)
    if (res.ok && res.rawJson != null) {
      val data = FinanceWorkspaceData.fromJson(res.rawJson)
      if (data != null) {
        AuthSessionStore.saveCache(context, res.rawJson)
        return res to data
      }
    }
    return res to null
  }

  fun postAction(context: Context, baseUrl: String, body: JSONObject): SimpleResponse {
    val token = ensureAccessToken(context, baseUrl)
      ?: return SimpleResponse(false, "Session expired — sign in again.", 401)
    return postRaw("${normalizeBase(baseUrl)}/api/finance/mobile", token, body)
  }

  private fun getRaw(endpoint: String, bearer: String): SimpleResponse = runCatching {
    val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
      requestMethod = "GET"
      connectTimeout = CONNECT_MS
      readTimeout = READ_MS
      setRequestProperty("Authorization", "Bearer $bearer")
      setRequestProperty("Accept", "application/json")
    }
    val code = conn.responseCode
    val text = readBody(conn, code)
    conn.disconnect()
    val json = runCatching { JSONObject(text) }.getOrNull()
    if (code in 200..299 && json?.optBoolean("ok") == true) {
      SimpleResponse(true, json.optString("message").ifBlank { "Synced." }, code, text)
    } else {
      SimpleResponse(false, json?.optString("error")?.ifBlank { null } ?: "HTTP $code", code, text)
    }
  }.getOrElse { e -> SimpleResponse(false, e.message ?: "Network error") }

  private fun postRaw(endpoint: String, bearer: String?, payload: JSONObject): SimpleResponse = runCatching {
    val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
      requestMethod = "POST"
      doOutput = true
      connectTimeout = CONNECT_MS
      readTimeout = READ_MS
      setRequestProperty("Content-Type", "application/json; charset=utf-8")
      setRequestProperty("Accept", "application/json")
      if (!bearer.isNullOrBlank()) setRequestProperty("Authorization", "Bearer $bearer")
    }
    OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use {
      it.write(payload.toString())
      it.flush()
    }
    val code = conn.responseCode
    val text = readBody(conn, code)
    conn.disconnect()
    val json = runCatching { JSONObject(text) }.getOrNull()
    if (code in 200..299 && json?.optBoolean("ok") == true) {
      SimpleResponse(true, json.optString("message").ifBlank { "Saved." }, code, text)
    } else {
      SimpleResponse(false, json?.optString("error")?.ifBlank { null } ?: "HTTP $code", code, text)
    }
  }.getOrElse { e -> SimpleResponse(false, e.message ?: "Network error") }

  private fun readBody(conn: HttpURLConnection, code: Int): String {
    val stream = if (code in 200..299) conn.inputStream else conn.errorStream ?: return ""
    return BufferedReader(InputStreamReader(stream, Charsets.UTF_8)).use { it.readText() }
  }
}
