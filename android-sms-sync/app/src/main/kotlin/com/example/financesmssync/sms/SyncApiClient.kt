package com.example.financesmssync.sms

import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

data class AccountSummary(
  val id: String,
  val name: String,
  val accountType: String,
  val currency: String,
  val colorHex: String,
  val currentBalance: Double,
  val moneyIn: Double,
  val moneyOut: Double,
  val fees: Double,
  val gapCount: Int,
)

data class RecentTx(
  val id: String,
  val date: String,
  val time: String?,
  val direction: String,
  val amount: Double,
  val fee: Double,
  val counterparty: String,
  val categoryName: String,
  val accountName: String,
  val isInternalTransfer: Boolean,
  val isHeld: Boolean,
  val needsReview: Boolean,
)

data class FinanceSnapshot(
  val month: String,
  val availableMonths: List<String>,
  val currency: String,
  val mineNow: Double,
  val totalBalance: Double,
  val heldTotal: Double,
  val moneyIn: Double,
  val moneyOut: Double,
  val netChange: Double,
  val feesTotal: Double,
  val chargedTxCount: Int,
  val feePer100: Double,
  val owedToMe: Double,
  val owedByMe: Double,
  val netWorth: Double,
  val reviewCount: Int,
  val accounts: List<AccountSummary>,
  val recentTransactions: List<RecentTx>,
) {
  companion object {
    fun fromServerJson(raw: String): FinanceSnapshot? = runCatching {
      val root = JSONObject(raw)
      if (!root.optBoolean("ok")) return null
      val snap = root.optJSONObject("snapshot") ?: return null
      val acctsArr = root.optJSONArray("accounts") ?: JSONArray()
      val accounts = List(acctsArr.length()) { i ->
        val a = acctsArr.getJSONObject(i)
        AccountSummary(
          id = a.optString("id"),
          name = a.optString("name"),
          accountType = a.optString("account_type", "bank"),
          currency = a.optString("currency", "ETB"),
          colorHex = a.optString("color", "#3987e5"),
          currentBalance = a.optDouble("current_balance", 0.0),
          moneyIn = a.optDouble("money_in", 0.0),
          moneyOut = a.optDouble("money_out", 0.0),
          fees = a.optDouble("fees", 0.0),
          gapCount = a.optInt("gap_count", 0),
        )
      }
      val monthsArr = snap.optJSONArray("available_months") ?: JSONArray()
      val months = List(monthsArr.length()) { i -> monthsArr.optString(i) }.filter { it.isNotBlank() }

      val txArr = snap.optJSONArray("recent_transactions") ?: JSONArray()
      val txs = List(txArr.length()) { i ->
        val t = txArr.getJSONObject(i)
        RecentTx(
          id = t.optString("id"),
          date = t.optString("tx_date"),
          time = t.optString("tx_time").ifBlank { null },
          direction = t.optString("direction", "out"),
          amount = t.optDouble("amount", 0.0),
          fee = t.optDouble("fee", 0.0),
          counterparty = t.optString("counterparty"),
          categoryName = t.optString("category_name"),
          accountName = t.optString("account_name"),
          isInternalTransfer = t.optBoolean("is_internal_transfer", false),
          isHeld = t.optBoolean("is_held", false),
          needsReview = t.optBoolean("needs_review", false),
        )
      }

      FinanceSnapshot(
        month = snap.optString("month", "all"),
        availableMonths = months,
        currency = snap.optString("currency", "ETB"),
        mineNow = snap.optDouble("mine_now", 0.0),
        totalBalance = snap.optDouble("total_balance", 0.0),
        heldTotal = snap.optDouble("held_total", 0.0),
        moneyIn = snap.optDouble("money_in", 0.0),
        moneyOut = snap.optDouble("money_out", 0.0),
        netChange = snap.optDouble("net_change", 0.0),
        feesTotal = snap.optDouble("fees_total", 0.0),
        chargedTxCount = snap.optInt("charged_tx_count", 0),
        feePer100 = snap.optDouble("fee_per_100", 0.0),
        owedToMe = snap.optDouble("owed_to_me", 0.0),
        owedByMe = snap.optDouble("owed_by_me", 0.0),
        netWorth = snap.optDouble("net_worth", 0.0),
        reviewCount = snap.optInt("review_count", 0),
        accounts = accounts,
        recentTransactions = txs,
      )
    }.getOrNull()
  }
}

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

object SyncApiClient {
  private const val CONNECT_TIMEOUT_MS = 15_000
  private const val READ_TIMEOUT_MS = 25_000

  fun fetchSnapshot(serverUrl: String, token: String, month: String? = null): ApiResult {
    val query = if (!month.isNullOrBlank()) "?month=$month" else ""
    val endpoint = "${serverUrl.trim().trimEnd('/')}/api/finance/sms-sync$query"
    return runCatching {
      val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
        requestMethod = "GET"
        connectTimeout = CONNECT_TIMEOUT_MS
        readTimeout = READ_TIMEOUT_MS
        setRequestProperty("Authorization", "Bearer ${token.trim()}")
        setRequestProperty("Accept", "application/json")
      }
      val code = conn.responseCode
      val text = readStream(conn, code)
      conn.disconnect()
      val json = runCatching { JSONObject(text) }.getOrNull()
      if (code in 200..299 && json?.optBoolean("ok") == true) {
        val accts = json.optJSONArray("accounts")?.length() ?: 0
        ApiResult(
          ok = true,
          httpCode = code,
          retryable = false,
          status = "ok",
          summary = "Synced · $accts account(s)",
          rawJson = text,
        )
      } else {
        val err = json?.optString("error")?.ifBlank { null } ?: "HTTP $code"
        ApiResult(
          ok = false,
          httpCode = code,
          retryable = code >= 500,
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
        summary = err.message ?: "Could not reach server",
      )
    }
  }

  fun sendMessages(serverUrl: String, token: String, batch: List<PendingSms>): ApiResult {
    val endpoint = "${serverUrl.trim().trimEnd('/')}/api/finance/sms-sync"
    val messagesArray = JSONArray()
    for (msg in batch) {
      messagesArray.put(
        JSONObject().apply {
          put("sender", msg.sender)
          put("provider", msg.provider)
          put("body", msg.body)
          put("received_at", msg.receivedAtMillis)
        },
      )
    }
    val payload = JSONObject().put("messages", messagesArray).toString()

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
