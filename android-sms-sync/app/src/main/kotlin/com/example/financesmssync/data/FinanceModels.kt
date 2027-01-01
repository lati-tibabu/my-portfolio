package com.example.financesmssync.data

import org.json.JSONArray
import org.json.JSONObject

data class MobileAccount(
  val id: String,
  val slug: String,
  val name: String,
  val accountType: String,
  val currency: String,
  val colorHex: String,
  val currentBalance: Double,
  val moneyIn: Double,
  val moneyOut: Double,
  val fees: Double,
  val gapCount: Int,
  val logoUrl: String? = null,
)

data class MobileCategory(
  val slug: String,
  val name: String,
  val direction: String,
  val kind: String,
  val colorHex: String,
)

data class MobileTx(
  val id: String,
  val accountId: String,
  val txDate: String,
  val txTime: String?,
  val direction: String,
  val amount: Double,
  val fee: Double,
  val categorySlug: String,
  val counterparty: String,
  val description: String,
  val isInternalTransfer: Boolean,
  val isHeld: Boolean,
  val heldFor: String,
  val isAtmCashout: Boolean,
  val needsReview: Boolean,
)

data class MobileRankedRow(
  val key: String,
  val label: String,
  val value: Double,
  val count: Int,
  val colorHex: String,
  val pct: Double,
)

data class MobileTrendPoint(
  val month: String,
  val label: String,
  val moneyIn: Double,
  val moneyOut: Double,
  val net: Double,
  val fees: Double,
  val savingsRate: Double?,
)

data class MobileRecurring(
  val id: String,
  val title: String,
  val direction: String,
  val amount: Double,
  val fee: Double,
  val accountId: String?,
  val frequency: String,
  val nextDueDate: String,
  val isActive: Boolean,
)

data class MobileSavingsGoal(
  val id: String,
  val name: String,
  val targetAmount: Double,
  val effectiveAmount: Double,
  val remaining: Double,
  val pct: Double,
  val currency: String,
  val targetDate: String?,
  val colorHex: String,
  val status: String,
)

data class MobileReceivable(
  val id: String,
  val person: String,
  val reason: String,
  val amount: Double,
  val amountRepaid: Double,
  val remaining: Double,
  val currency: String,
  val lentDate: String,
  val dueDate: String?,
  val accountId: String?,
  val telegramHandle: String?,
  val status: String,
  val isOverdue: Boolean,
)

data class MobilePayable(
  val id: String,
  val person: String,
  val reason: String,
  val amount: Double,
  val amountPaid: Double,
  val remaining: Double,
  val currency: String,
  val borrowedDate: String,
  val dueDate: String?,
  val accountId: String?,
  val status: String,
  val isOverdue: Boolean,
)

data class MobileBudget(
  val categorySlug: String,
  val name: String,
  val colorHex: String,
  val monthlyLimit: Double,
  val spent: Double,
  val pct: Double,
  val status: String,
)

data class FinanceWorkspaceData(
  val currency: String,
  val month: String,
  val availableMonths: List<String>,
  val selectedAccountId: String?,
  val mineNow: Double,
  val totalBalance: Double,
  val heldTotal: Double,
  val moneyIn: Double,
  val moneyOut: Double,
  val netChange: Double,
  val feesTotal: Double,
  val chargedTxCount: Int,
  val feePer100: Double,
  val safeToSpend: Double,
  val owedToMe: Double,
  val owedByMe: Double,
  val netWorth: Double,
  val savingsRate: Double?,
  val momInPct: Double?,
  val momOutPct: Double?,
  val momFeesPct: Double?,
  val reviewCount: Int,
  val accounts: List<MobileAccount>,
  val categories: List<MobileCategory>,
  val transactions: List<MobileTx>,
  val byCategory: List<MobileRankedRow>,
  val topPeople: List<MobileRankedRow>,
  val dailyOut: Map<String, Double>,
  val trends: List<MobileTrendPoint>,
  val recurring: List<MobileRecurring>,
  val savings: List<MobileSavingsGoal>,
  val budgets: List<MobileBudget>,
  val receivables: List<MobileReceivable>,
  val payables: List<MobilePayable>,
) {
  companion object {
    fun fromJson(raw: String): FinanceWorkspaceData? = runCatching {
      val root = JSONObject(raw)
      if (!root.optBoolean("ok")) return null
      val an = root.getJSONObject("analytics")
      val pl = root.optJSONObject("planning") ?: JSONObject()
      val tr = root.optJSONObject("trends") ?: JSONObject()
      val mom = tr.optJSONObject("mom")
      val recObj = root.optJSONObject("receivables") ?: JSONObject()
      val payObj = root.optJSONObject("payables") ?: JSONObject()

      val monthsArr = root.optJSONArray("available_months") ?: JSONArray()
      val availableMonths = List(monthsArr.length()) { i -> monthsArr.optString(i) }.filter { it.isNotBlank() }

      val acctsArr = an.optJSONArray("accounts") ?: JSONArray()
      val accounts = List(acctsArr.length()) { i ->
        val a = acctsArr.getJSONObject(i)
        MobileAccount(
          id = a.optString("id"),
          slug = a.optString("slug"),
          name = a.optString("name"),
          accountType = a.optString("account_type", "bank"),
          currency = a.optString("currency", "ETB"),
          colorHex = a.optString("color", "#3987e5"),
          currentBalance = a.optDouble("current_balance", 0.0),
          moneyIn = a.optDouble("money_in", 0.0),
          moneyOut = a.optDouble("money_out", 0.0),
          fees = a.optDouble("fees", 0.0),
          gapCount = a.optInt("gap_count", 0),
          logoUrl = a.optString("logo_url").takeIf { it.isNotBlank() && it != "null" },
        )
      }

      val catsArr = root.optJSONArray("categories") ?: JSONArray()
      val categories = List(catsArr.length()) { i ->
        val c = catsArr.getJSONObject(i)
        MobileCategory(
          slug = c.optString("slug"),
          name = c.optString("name"),
          direction = c.optString("direction", "out"),
          kind = c.optString("kind", "expense"),
          colorHex = c.optString("color", "#767676"),
        )
      }

      val txArr = root.optJSONArray("transactions") ?: JSONArray()
      val transactions = List(txArr.length()) { i ->
        val t = txArr.getJSONObject(i)
        MobileTx(
          id = t.optString("id"),
          accountId = t.optString("account_id"),
          txDate = t.optString("tx_date"),
          txTime = t.optString("tx_time").takeIf { it.isNotBlank() && it != "null" },
          direction = t.optString("direction", "out"),
          amount = t.optDouble("amount", 0.0),
          fee = t.optDouble("fee", 0.0),
          categorySlug = t.optString("category_slug", "uncategorized"),
          counterparty = t.optString("counterparty"),
          description = t.optString("description"),
          isInternalTransfer = t.optBoolean("is_internal_transfer", false),
          isHeld = t.optBoolean("is_held", false),
          heldFor = t.optString("held_for"),
          isAtmCashout = t.optBoolean("is_atm_cashout", false),
          needsReview = t.optBoolean("needs_review", false),
        )
      }

      fun parseRanked(arr: JSONArray?): List<MobileRankedRow> = if (arr == null) emptyList() else List(arr.length()) { i ->
        val r = arr.getJSONObject(i)
        MobileRankedRow(
          key = r.optString("key"),
          label = r.optString("label"),
          value = r.optDouble("value", 0.0),
          count = r.optInt("count", 0),
          colorHex = r.optString("color", "#2a78d6"),
          pct = r.optDouble("pct", 0.0),
        )
      }

      val dailyObj = an.optJSONObject("daily_out") ?: JSONObject()
      val dailyOut = linkedMapOf<String, Double>()
      dailyObj.keys().forEach { k -> dailyOut[k] = dailyObj.optDouble(k, 0.0) }

      val trPts = tr.optJSONArray("points") ?: JSONArray()
      val trends = List(trPts.length()) { i ->
        val p = trPts.getJSONObject(i)
        MobileTrendPoint(
          month = p.optString("month"),
          label = p.optString("label"),
          moneyIn = p.optDouble("money_in", 0.0),
          moneyOut = p.optDouble("money_out", 0.0),
          net = p.optDouble("net", 0.0),
          fees = p.optDouble("fees", 0.0),
          savingsRate = if (p.isNull("savings_rate")) null else p.optDouble("savings_rate"),
        )
      }

      val recArr = root.optJSONArray("recurring") ?: JSONArray()
      val recurring = List(recArr.length()) { i ->
        val r = recArr.getJSONObject(i)
        MobileRecurring(
          id = r.optString("id"),
          title = r.optString("title"),
          direction = r.optString("direction", "out"),
          amount = r.optDouble("amount", 0.0),
          fee = r.optDouble("fee", 0.0),
          accountId = r.optString("account_id").takeIf { it.isNotBlank() && it != "null" },
          frequency = r.optString("frequency", "monthly"),
          nextDueDate = r.optString("next_due_date"),
          isActive = r.optBoolean("is_active", true),
        )
      }

      val savArr = root.optJSONArray("savings") ?: JSONArray()
      val savings = List(savArr.length()) { i ->
        val s = savArr.getJSONObject(i)
        MobileSavingsGoal(
          id = s.optString("id"),
          name = s.optString("name"),
          targetAmount = s.optDouble("target_amount", 0.0),
          effectiveAmount = s.optDouble("effective_amount", 0.0),
          remaining = s.optDouble("remaining", 0.0),
          pct = s.optDouble("pct", 0.0),
          currency = s.optString("currency", "ETB"),
          targetDate = s.optString("target_date").takeIf { it.isNotBlank() && it != "null" },
          colorHex = s.optString("color", "#1baf7a"),
          status = s.optString("status", "active"),
        )
      }

      val budArr = root.optJSONArray("budgets") ?: JSONArray()
      val budgets = List(budArr.length()) { i ->
        val b = budArr.getJSONObject(i)
        MobileBudget(
          categorySlug = b.optString("category_slug"),
          name = b.optString("name"),
          colorHex = b.optString("color", "#2a78d6"),
          monthlyLimit = b.optDouble("monthly_limit", 0.0),
          spent = b.optDouble("spent", 0.0),
          pct = b.optDouble("pct", 0.0),
          status = b.optString("status", "ok"),
        )
      }

      val rItems = recObj.optJSONArray("items") ?: JSONArray()
      val receivables = List(rItems.length()) { i ->
        val r = rItems.getJSONObject(i)
        MobileReceivable(
          id = r.optString("id"),
          person = r.optString("person"),
          reason = r.optString("reason"),
          amount = r.optDouble("amount", 0.0),
          amountRepaid = r.optDouble("amount_repaid", 0.0),
          remaining = r.optDouble("remaining", 0.0),
          currency = r.optString("currency", "ETB"),
          lentDate = r.optString("lent_date"),
          dueDate = r.optString("due_date").takeIf { it.isNotBlank() && it != "null" },
          accountId = r.optString("account_id").takeIf { it.isNotBlank() && it != "null" },
          telegramHandle = r.optString("telegram_handle").takeIf { it.isNotBlank() && it != "null" },
          status = r.optString("status", "open"),
          isOverdue = r.optBoolean("is_overdue", false),
        )
      }

      val pItems = payObj.optJSONArray("items") ?: JSONArray()
      val payables = List(pItems.length()) { i ->
        val p = pItems.getJSONObject(i)
        MobilePayable(
          id = p.optString("id"),
          person = p.optString("person"),
          reason = p.optString("reason"),
          amount = p.optDouble("amount", 0.0),
          amountPaid = p.optDouble("amount_paid", 0.0),
          remaining = p.optDouble("remaining", 0.0),
          currency = p.optString("currency", "ETB"),
          borrowedDate = p.optString("borrowed_date"),
          dueDate = p.optString("due_date").takeIf { it.isNotBlank() && it != "null" },
          accountId = p.optString("account_id").takeIf { it.isNotBlank() && it != "null" },
          status = p.optString("status", "open"),
          isOverdue = p.optBoolean("is_overdue", false),
        )
      }

      FinanceWorkspaceData(
        currency = root.optString("currency", "ETB"),
        month = root.optString("month", "all"),
        availableMonths = availableMonths,
        selectedAccountId = root.optString("selected_account_id").takeIf { it.isNotBlank() && it != "null" },
        mineNow = an.optDouble("mine_now", 0.0),
        totalBalance = an.optDouble("total_balance", 0.0),
        heldTotal = an.optDouble("held_total", 0.0),
        moneyIn = an.optDouble("money_in", 0.0),
        moneyOut = an.optDouble("money_out", 0.0),
        netChange = an.optDouble("net_change", 0.0),
        feesTotal = an.optDouble("fees_total", 0.0),
        chargedTxCount = an.optInt("charged_tx_count", 0),
        feePer100 = an.optDouble("fee_per_100", 0.0),
        safeToSpend = pl.optDouble("safe_to_spend", an.optDouble("mine_now", 0.0)),
        owedToMe = recObj.optDouble("owed_total", 0.0),
        owedByMe = payObj.optDouble("owed_by_me_total", 0.0),
        netWorth = an.optDouble("net_worth", an.optDouble("mine_now", 0.0)),
        savingsRate = if (pl.isNull("savings_rate")) null else pl.optDouble("savings_rate"),
        momInPct = if (mom == null || mom.isNull("money_in_pct")) null else mom.optDouble("money_in_pct"),
        momOutPct = if (mom == null || mom.isNull("money_out_pct")) null else mom.optDouble("money_out_pct"),
        momFeesPct = if (mom == null || mom.isNull("fees_pct")) null else mom.optDouble("fees_pct"),
        reviewCount = an.optInt("needs_review_count", 0) + (an.optJSONArray("gaps")?.length() ?: 0),
        accounts = accounts,
        categories = categories,
        transactions = transactions,
        byCategory = parseRanked(an.optJSONArray("by_category")),
        topPeople = parseRanked(an.optJSONArray("top_people")),
        dailyOut = dailyOut,
        trends = trends,
        recurring = recurring,
        savings = savings,
        budgets = budgets,
        receivables = receivables,
        payables = payables,
      )
    }.getOrNull()
  }
}
