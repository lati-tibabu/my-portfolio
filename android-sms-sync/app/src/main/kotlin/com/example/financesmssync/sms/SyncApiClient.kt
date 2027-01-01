package com.example.financesmssync.sms

import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

data class ApiResult(
  val ok: Boolean,
  val httpCode: Int,
  val retryable: Boolean,
  val status: String,
  val summary: String,
  val imported: Int = 0,
  val skipped: Int = 0,
  val rawJson: String? = null,
)

/** A transaction the server would save, and whether it already has it. */
data class PreviewTx(
  val ref: String,
  val date: String,
  val time: String,
  val direction: String,
  val amount: Double,
  val counterparty: String,
  val category: String,
  val bank: String,
  val synced: Boolean,
)

object SyncApiClient {
  private const val CONNECT_TIMEOUT_MS = 15_000
  private const val READ_TIMEOUT_MS = 60_000

  fun ping(serverUrl: String, token: String): ApiResult = call(serverUrl, token, null)

  fun rotate(serverUrl: String, token: String): ApiResult = call(serverUrl, token, JSONObject().put("action", "rotate"))

  fun revoke(serverUrl: String, token: String): ApiResult = call(serverUrl, token, JSONObject().put("action", "revoke"))

  /** Parses on the server without saving anything. */
  fun preview(serverUrl: String, token: String, batch: List<PendingSms>): Pair<ApiResult, List<PreviewTx>> {
    val result = call(serverUrl, token, JSONObject().put("action", "preview").put("preview_messages", toJson(batch)))
    val arr = result.rawJson?.let { JSONObject(it).optJSONArray("transactions") }
    val rows = List(arr?.length() ?: 0) { i ->
      val tx = arr!!.getJSONObject(i)
      PreviewTx(
        ref = tx.optString("ref"),
        date = tx.optString("date"),
        time = if (tx.isNull("time")) "" else tx.optString("time").take(5),
        direction = tx.optString("direction"),
        amount = tx.optDouble("amount", 0.0),
        counterparty = tx.optString("counterparty"),
        category = tx.optString("category_slug"),
        bank = tx.optString("bank"),
        synced = tx.optBoolean("synced"),
      )
    }
    // An older server answers 400 to a preview.
    val explained = if (result.httpCode == 400) result.copy(summary = "The server does not support preview yet. Deploy the website first.") else result
    return explained to rows
  }

  private fun toJson(batch: List<PendingSms>) = JSONArray().apply {
    for (msg in batch) {
      put(
        JSONObject()
          .put("sender", msg.sender)
          .put("provider", msg.provider)
          .put("body", msg.body)
          .put("received_at", msg.receivedAtMillis),
      )
    }
  }

  private fun call(serverUrl: String, token: String, body: JSONObject?): ApiResult = runCatching {
    val conn = (URL("${serverUrl.trim().trimEnd('/')}/api/finance/sms-sync").openConnection() as HttpURLConnection).apply {
      connectTimeout = CONNECT_TIMEOUT_MS
      readTimeout = READ_TIMEOUT_MS
      setRequestProperty("Authorization", "Bearer $token")
      setRequestProperty("Accept", "application/json")
      if (body != null) {
        requestMethod = "POST"
        doOutput = true
        setRequestProperty("Content-Type", "application/json; charset=utf-8")
      }
    }
    if (body != null) conn.outputStream.use { it.write(body.toString().toByteArray()) }
    val code = conn.responseCode
    val text = readStream(conn, code)
    conn.disconnect()
    val ok = code in 200..299 && runCatching { JSONObject(text).optBoolean("ok") }.getOrDefault(false)
    ApiResult(ok, code, code >= 500, if (ok) "ok" else "error", "HTTP $code", rawJson = if (ok) text else null)
  }.getOrElse { ApiResult(false, 0, true, "error", it.message ?: "Network error") }

  fun sendMessages(
    serverUrl: String,
    token: String,
    batch: List<PendingSms>,
    excludeRefs: Collection<String> = emptyList(),
  ): ApiResult {
    val endpoint = "${serverUrl.trim().trimEnd('/')}/api/finance/sms-sync"
    val payload = JSONObject().put("messages", toJson(batch)).put("exclude_refs", JSONArray(excludeRefs)).toString()

    return runCatching {
      val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        doOutput = true
        connectTimeout = CONNECT_TIMEOUT_MS
        readTimeout = READ_TIMEOUT_MS
        setRequestProperty("Authorization", "Bearer ${token.trim()}")
        setRequestProperty("Content-Type", "application/json; charset=utf-8")
        setRequestProperty("Accept", "application/json")
      }
      OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
        writer.write(payload)
        writer.flush()
      }
      val code = conn.responseCode
      val text = readStream(conn, code)
      conn.disconnect()
      val json = runCatching { JSONObject(text) }.getOrNull()

      if (code in 200..299 && json?.optBoolean("ok") == true) {
        val status = json.optString("status", "imported")
        val imported = json.optInt("imported", 0)
        val skipped = json.optInt("skipped", 0)
        val merged = json.optInt("merged_companions", json.optInt("merged_live", 0))
        val txArr = json.optJSONArray("transactions")
        val detail = if (txArr != null && txArr.length() == 1) {
          val tx = txArr.getJSONObject(0)
          val sign = if (tx.optString("direction") == "in") "+" else "−"
          val amt = tx.optDouble("amount", 0.0)
          val cp = tx.optString("counterparty").ifBlank { tx.optString("category_slug") }
          "$sign%.2f · %s".format(amt, cp)
        } else {
          buildString {
            append("$imported imported")
            if (skipped > 0) append(", $skipped skipped/dup")
            if (merged > 0) append(", $merged merged")
          }
        }
        ApiResult(
          ok = true,
          httpCode = code,
          retryable = false,
          status = status,
          summary = json.optString("reason").ifBlank { detail },
          imported = imported,
          skipped = skipped,
        )
      } else {
        val err = json?.optString("error")?.ifBlank { null } ?: "HTTP $code"
        ApiResult(
          ok = false,
          httpCode = code,
          retryable = code >= 500 || code == 429,
          status = "error",
          summary = err,
        )
      }
    }.getOrElse { err ->
      ApiResult(
        ok = false,
        httpCode = 0,
        retryable = true,
        status = "error",
        summary = err.message ?: "Network error",
      )
    }
  }

  private fun readStream(conn: HttpURLConnection, code: Int): String {
    val stream = if (code in 200..299) conn.inputStream else conn.errorStream ?: return ""
    return BufferedReader(InputStreamReader(stream, Charsets.UTF_8)).use { it.readText() }
  }
}
