package com.example.financesmssync.ui.main

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.financesmssync.data.FinanceWorkspaceData
import com.example.financesmssync.data.MobileTx
import com.example.financesmssync.ui.components.BankLogo
import com.example.financesmssync.ui.components.Figure
import com.example.financesmssync.ui.components.Group
import com.example.financesmssync.ui.components.Hairline
import com.example.financesmssync.ui.components.ListRow
import com.example.financesmssync.ui.components.ProgressLine
import com.example.financesmssync.ui.components.Section
import com.example.financesmssync.ui.finance.BalancePanel
import com.example.financesmssync.ui.finance.MonthlyTrendChart
import com.example.financesmssync.ui.finance.TransactionRow
import com.example.financesmssync.ui.finance.formatMaybeHidden
import com.example.financesmssync.ui.theme.LocalFinColors

internal fun LazyListScope.homeTab(
  data: FinanceWorkspaceData,
  hideBalances: Boolean,
  onTogglePrivacy: () -> Unit,
  onSelectAccount: (String) -> Unit,
  onEditTx: (MobileTx) -> Unit,
  onShowActivity: (query: String, filter: String) -> Unit,
) {
  item("balance") { BalancePanel(data, hideBalances, onTogglePrivacy) }

  val review = data.transactions.count { it.needsReview }
  if (review > 0) {
    item("review") {
      Group {
        ListRow(
          title = if (review == 1) "1 transaction needs review" else "$review transactions need review",
          onClick = { onShowActivity("", "review") },
        ) { Text("Review", style = MaterialTheme.typography.labelLarge) }
      }
    }
  }

  item("accounts") {
    Section("Accounts") {
      data.accounts.forEachIndexed { i, a ->
        if (i > 0) Hairline()
        val selected = data.selectedAccountId == a.id
        ListRow(
          title = a.name,
          detail = if (selected) "Filtering by this account. Tap to show all." else a.accountType.replaceFirstChar { it.uppercase() },
          onClick = { onSelectAccount(a.id) },
          leading = { BankLogo(a.logoUrl, a.name) },
        ) {
          if (selected) Icon(Icons.Rounded.Check, contentDescription = "Selected")
          Figure("${a.currency} ${formatMaybeHidden(a.currentBalance, hideBalances)}")
        }
      }
    }
  }

  item("recent") {
    Section("Recent", action = { TextButton(onClick = { onShowActivity("", "all") }) { Text("See all") } }) {
      if (data.transactions.isEmpty()) ListRow("No transactions yet")
      val accounts = data.accounts.associateBy { it.id }
      val categories = data.categories.associateBy { it.slug }
      data.transactions.take(5).forEachIndexed { i, tx ->
        if (i > 0) Hairline()
        TransactionRow(
          tx,
          accounts[tx.accountId]?.name ?: "Account",
          accounts[tx.accountId]?.logoUrl,
          categories[tx.categorySlug]?.name ?: tx.categorySlug,
          hideBalances,
          showDate = true,
        ) { onEditTx(tx) }
      }
    }
  }

  if (data.budgets.isNotEmpty()) {
    item("budgets") {
      Section("Budgets") {
        data.budgets.forEachIndexed { i, b ->
          if (i > 0) Hairline()
          val colors = LocalFinColors.current
          Column {
            ListRow(
              title = b.name,
              detail = when (b.status) {
                "over" -> "Over budget"
                "warn" -> "Close to the limit"
                else -> null
              },
              detailColor = if (b.status == "over") colors.feeColor else colors.heldColor,
            ) {
              Figure("${formatMaybeHidden(b.spent, hideBalances)} / ${formatMaybeHidden(b.monthlyLimit, hideBalances)}")
            }
            Column(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 12.dp)) {
              ProgressLine(
                (b.pct / 100.0).toFloat(),
                when (b.status) {
                  "over" -> colors.feeColor
                  "warn" -> colors.heldColor
                  else -> colors.onSurface
                },
              )
            }
          }
        }
      }
    }
  }

  if (data.byCategory.isNotEmpty()) {
    item("categories") {
      Section("Where it went") {
        data.byCategory.take(6).forEachIndexed { i, row ->
          if (i > 0) Hairline()
          Column(verticalArrangement = Arrangement.spacedBy(0.dp)) {
            ListRow(row.label, detail = "${row.pct.toInt()}% of spending", onClick = { onShowActivity(row.label, "all") }) {
              Figure(formatMaybeHidden(row.value, hideBalances))
            }
            Column(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 12.dp)) {
              ProgressLine((row.pct / 100.0).toFloat())
            }
          }
        }
      }
    }
  }

  if (data.trends.isNotEmpty()) {
    item("trend") { Section("Cash flow") { MonthlyTrendChart(data.trends) } }
  }
}
