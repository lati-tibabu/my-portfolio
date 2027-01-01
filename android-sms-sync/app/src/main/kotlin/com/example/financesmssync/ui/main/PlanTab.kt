package com.example.financesmssync.ui.main

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.financesmssync.data.FinanceWorkspaceData
import com.example.financesmssync.data.MobileReceivable
import com.example.financesmssync.ui.components.ButtonShape
import com.example.financesmssync.ui.components.EmptyState
import com.example.financesmssync.ui.components.Figure
import com.example.financesmssync.ui.components.Group
import com.example.financesmssync.ui.components.Kicker
import com.example.financesmssync.ui.components.ListRow
import com.example.financesmssync.ui.components.ProgressLine
import com.example.financesmssync.ui.components.Segmented
import com.example.financesmssync.ui.finance.formatDay
import com.example.financesmssync.ui.finance.formatMaybeHidden
import com.example.financesmssync.ui.theme.LocalFinColors
import org.json.JSONObject

internal fun LazyListScope.planTab(
  data: FinanceWorkspaceData,
  hideBalances: Boolean,
  section: String, // "owed" | "iowe" | "recurring" | "savings"
  onSectionChange: (String) -> Unit,
  onRemind: (MobileReceivable) -> Unit,
  onMutate: (JSONObject) -> Unit,
) {
  item("sections") {
    Segmented(
      listOf("owed" to "Owed me", "iowe" to "I owe", "recurring" to "Bills", "savings" to "Savings"),
      section,
      onSelect = onSectionChange,
    )
  }

  when (section) {
    "owed" -> {
      item("owed-total") { Total("Still owed to me", data.currency, data.owedToMe, hideBalances) }
      if (data.receivables.isEmpty()) item("empty") { EmptyState("No one owes you", "Use Add to record money you lent.") }
      data.receivables.forEach { r ->
        item("r-${r.id}") {
          Debt(
            r.person,
            r.reason.ifBlank { formatDay(r.lentDate) },
            r.status,
            r.isOverdue,
            "${r.currency} ${formatMaybeHidden(if (r.status == "open") r.remaining else r.amount, hideBalances)}",
          ) {
            OutlinedButton(
              onClick = {
                onMutate(JSONObject().put("action", "set_receivable_status").put("id", r.id).put("status", "settled"))
              },
              shape = ButtonShape,
            ) { Text("Mark settled") }
            TextButton(onClick = { onRemind(r) }) { Text("Remind") }
          }
        }
      }
    }
    "iowe" -> {
      item("iowe-total") { Total("Still to pay", data.currency, data.owedByMe, hideBalances) }
      if (data.payables.isEmpty()) item("empty") { EmptyState("You owe nothing", "Use Add to record money you borrowed.") }
      data.payables.forEach { p ->
        item("p-${p.id}") {
          Debt(
            p.person,
            p.reason.ifBlank { formatDay(p.borrowedDate) },
            p.status,
            p.isOverdue,
            "${p.currency} ${formatMaybeHidden(if (p.status == "open") p.remaining else p.amount, hideBalances)}",
          ) {
            OutlinedButton(
              onClick = {
                onMutate(JSONObject().put("action", "set_payable_status").put("id", p.id).put("status", "settled"))
              },
              shape = ButtonShape,
            ) { Text("Mark paid") }
          }
        }
      }
    }
    "recurring" -> {
      if (data.recurring.isEmpty()) item("empty") { EmptyState("No recurring items", "Set them up in the web workspace.") }
      data.recurring.forEach { r ->
        item("c-${r.id}") {
          Group {
            ListRow(r.title, detail = "${r.frequency.replaceFirstChar { it.uppercase() }}, next ${formatDay(r.nextDueDate)}") {
              Figure(
                formatMaybeHidden(r.amount + r.fee, hideBalances),
                if (r.direction == "in") LocalFinColors.current.inColor else LocalFinColors.current.onSurface,
              )
            }
            Actions {
              OutlinedButton(
                onClick = {
                  onMutate(JSONObject().put("action", "log_recurring").put("id", r.id).put("account_id", r.accountId ?: JSONObject.NULL))
                },
                shape = ButtonShape,
              ) { Text(if (r.direction == "in") "Log received" else "Log paid") }
              TextButton(
                onClick = { onMutate(JSONObject().put("action", "log_recurring").put("id", r.id).put("skip", true)) },
              ) { Text("Skip") }
            }
          }
        }
      }
    }
    else -> {
      if (data.savings.isEmpty()) item("empty") { EmptyState("No savings goals", "Set them up in the web workspace.") }
      data.savings.forEach { g ->
        item("s-${g.id}") {
          Group {
            ListRow(
              g.name,
              detail = "${g.currency} ${formatMaybeHidden(g.effectiveAmount, hideBalances)} of ${formatMaybeHidden(g.targetAmount, hideBalances)}",
            ) { Figure("${g.pct.toInt()}%") }
            Column(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 16.dp)) { ProgressLine((g.pct / 100.0).toFloat()) }
          }
        }
      }
    }
  }
}

@Composable
private fun Total(label: String, currency: String, amount: Double, hidden: Boolean) {
  Column(Modifier.padding(vertical = 8.dp, horizontal = 4.dp)) {
    Kicker(label)
    Text("$currency ${formatMaybeHidden(amount, hidden)}", style = MaterialTheme.typography.displaySmall, color = LocalFinColors.current.onSurface)
  }
}

@Composable
private fun Actions(content: @Composable () -> Unit) {
  Row(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
    content()
  }
}

@Composable
private fun Debt(
  person: String,
  reason: String,
  status: String,
  overdue: Boolean,
  amount: String,
  actions: @Composable () -> Unit,
) {
  Group {
    ListRow(
      person,
      detail = listOfNotNull(
        "Overdue".takeIf { overdue },
        status.replaceFirstChar { it.uppercase() }.takeIf { status != "open" },
        reason,
      ).joinToString(" · "),
      detailColor = if (overdue) LocalFinColors.current.feeColor else null,
    ) { Figure(amount) }
    if (status == "open") Actions(actions)
  }
}
