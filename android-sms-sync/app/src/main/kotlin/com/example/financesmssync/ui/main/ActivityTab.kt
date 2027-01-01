package com.example.financesmssync.ui.main

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.financesmssync.data.FinanceWorkspaceData
import com.example.financesmssync.data.MobileTx
import com.example.financesmssync.ui.components.ButtonShape
import com.example.financesmssync.ui.components.Chip
import com.example.financesmssync.ui.components.EmptyState
import com.example.financesmssync.ui.components.Figure
import com.example.financesmssync.ui.components.Group
import com.example.financesmssync.ui.components.Hairline
import com.example.financesmssync.ui.components.Kicker
import com.example.financesmssync.ui.components.ListRow
import com.example.financesmssync.ui.components.Segmented
import com.example.financesmssync.ui.finance.DailySpendBarChart
import com.example.financesmssync.ui.finance.MASKED_TEXT
import com.example.financesmssync.ui.finance.TransactionRow
import com.example.financesmssync.ui.finance.formatDay
import com.example.financesmssync.ui.finance.formatMaybeHidden
import com.example.financesmssync.ui.finance.formatMoney

internal fun LazyListScope.activityTab(
  data: FinanceWorkspaceData,
  hideBalances: Boolean,
  byDay: Boolean,
  onByDayChange: (Boolean) -> Unit,
  query: String,
  onQueryChange: (String) -> Unit,
  filter: String, // "all" | "in" | "out" | "review"
  onFilterChange: (String) -> Unit,
  onSelectAccount: (String) -> Unit,
  onEditTx: (MobileTx) -> Unit,
) {
  item("view") {
    Segmented(listOf(false to "Transactions", true to "By day"), byDay, onSelect = onByDayChange)
  }
  if (byDay) dailyView(data, hideBalances) { date ->
    onQueryChange(date)
    onByDayChange(false)
  } else ledgerView(data, hideBalances, query, onQueryChange, filter, onFilterChange, onSelectAccount, onEditTx)
}

private fun LazyListScope.ledgerView(
  data: FinanceWorkspaceData,
  hideBalances: Boolean,
  query: String,
  onQueryChange: (String) -> Unit,
  filter: String,
  onFilterChange: (String) -> Unit,
  onSelectAccount: (String) -> Unit,
  onEditTx: (MobileTx) -> Unit,
) {
  val accounts = data.accounts.associateBy { it.id }
  val categories = data.categories.associateBy { it.slug }

  item("search") {
    OutlinedTextField(
      value = query,
      onValueChange = onQueryChange,
      leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
      trailingIcon = if (query.isEmpty()) null else {
        { IconButton(onClick = { onQueryChange("") }) { Icon(Icons.Rounded.Close, contentDescription = "Clear search") } }
      },
      placeholder = { Text("Search name, category, date") },
      singleLine = true,
      shape = ButtonShape,
      modifier = Modifier.fillMaxWidth(),
    )
  }
  item("filters") {
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      listOf("all" to "All", "in" to "Income", "out" to "Expenses", "review" to "Review").forEach { (id, label) ->
        Chip(label, filter == id) { onFilterChange(id) }
      }
      data.accounts.forEach { a -> Chip(a.name, data.selectedAccountId == a.id) { onSelectAccount(a.id) } }
    }
  }

  val q = query.trim().lowercase()
  val filtered = data.transactions.filter { tx ->
    val matchesFilter = when (filter) {
      "all" -> true
      "review" -> tx.needsReview
      else -> tx.direction == filter
    }
    matchesFilter && (q.isBlank() || listOf(
      tx.counterparty,
      tx.description,
      tx.txDate,
      categories[tx.categorySlug]?.name.orEmpty(),
      accounts[tx.accountId]?.name.orEmpty(),
    ).joinToString(" ").lowercase().contains(q))
  }

  if (filtered.isEmpty()) {
    item("none") { EmptyState("Nothing here", "Try another search, filter or month.") }
  }

  filtered.groupBy { it.txDate }.forEach { (date, txs) ->
    item("day-$date") {
      Kicker(formatDay(date), Modifier.padding(top = 8.dp, start = 4.dp))
    }
    item("txs-$date") {
      Group {
        txs.forEachIndexed { i, tx ->
          if (i > 0) Hairline()
          TransactionRow(
            tx,
            accounts[tx.accountId]?.name ?: "Account",
            accounts[tx.accountId]?.logoUrl,
            categories[tx.categorySlug]?.name ?: tx.categorySlug,
            hideBalances,
          ) { onEditTx(tx) }
        }
      }
    }
  }
}

private fun LazyListScope.dailyView(
  data: FinanceWorkspaceData,
  hideBalances: Boolean,
  onOpenDay: (String) -> Unit,
) {
  val days = data.dailyOut.entries.sortedByDescending { it.key }
  if (days.isEmpty()) {
    item("no-days") { EmptyState("No spending", "Nothing went out in this period.") }
    return
  }
  val total = days.sumOf { it.value }

  item("totals") {
    Group {
      Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        androidx.compose.foundation.layout.Column {
          Kicker("Total out")
          Figure(formatMaybeHidden(total, hideBalances))
        }
        androidx.compose.foundation.layout.Column(horizontalAlignment = Alignment.End) {
          Kicker("Per active day")
          Figure(formatMaybeHidden(total / days.size, hideBalances))
        }
      }
      Hairline()
      DailySpendBarChart(data.dailyOut, data.month)
    }
  }

  item("days") {
    val counts = data.transactions.filter { it.direction == "out" && !it.isInternalTransfer }.groupingBy { it.txDate }.eachCount()
    Group {
      days.forEachIndexed { i, (date, amount) ->
        if (i > 0) Hairline()
        val n = counts[date] ?: 0
        ListRow(formatDay(date), detail = if (n == 1) "1 expense" else "$n expenses", onClick = { onOpenDay(date) }) {
          Figure(if (hideBalances) MASKED_TEXT else "−${formatMoney(amount)}")
        }
      }
    }
  }
}
