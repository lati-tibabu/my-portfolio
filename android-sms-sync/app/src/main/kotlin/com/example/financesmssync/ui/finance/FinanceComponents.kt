package com.example.financesmssync.ui.finance

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.financesmssync.data.FinanceWorkspaceData
import com.example.financesmssync.data.MobileTrendPoint
import com.example.financesmssync.data.MobileTx
import com.example.financesmssync.ui.components.BankLogo
import com.example.financesmssync.ui.components.Figure
import com.example.financesmssync.ui.components.Kicker
import com.example.financesmssync.ui.components.ListRow
import com.example.financesmssync.ui.theme.FinPalette
import com.example.financesmssync.ui.theme.LocalFinColors
import com.example.financesmssync.ui.theme.Mono
import com.example.financesmssync.ui.theme.Sans
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Locale
import kotlin.math.abs

const val MASKED_TEXT = "••••••"

fun formatMoney(amount: Double): String {
  val nf = NumberFormat.getNumberInstance(Locale.US).apply {
    minimumFractionDigits = 2
    maximumFractionDigits = 2
  }
  return nf.format(amount)
}

fun formatMaybeHidden(amount: Double, hidden: Boolean): String =
  if (hidden) MASKED_TEXT else formatMoney(amount)

fun formatMonthShort(monthKey: String): String {
  if (monthKey == "all") return "All time"
  val parts = monthKey.split("-")
  if (parts.size != 2) return monthKey
  val y = parts[0].toIntOrNull() ?: return monthKey
  val m = parts[1].toIntOrNull() ?: return monthKey
  val names = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
  return "${names.getOrElse(m - 1) { "" }} $y"
}

/** "2027-01-01" to "Fri, 1 Jan"; anything else is returned unchanged. */
fun formatDay(iso: String): String = runCatching {
  val day = SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(iso)!!
  SimpleDateFormat("EEE, d MMM", Locale.US).format(day)
}.getOrDefault(iso)

/** The one solid panel: the month's key numbers. Always dark, in both themes. */
@Composable
fun BalancePanel(
  data: FinanceWorkspaceData,
  hideBalances: Boolean,
  onTogglePrivacy: () -> Unit,
) {
  val colors = LocalFinColors.current
  val muted = Color(0xFFB5B5B5)
  val line = Color(0x24FFFFFF)
  val shape = RoundedCornerShape(20.dp)
  val account = data.accounts.find { it.id == data.selectedAccountId }?.name ?: "All accounts"

  Column(
    Modifier
      .fillMaxWidth()
      .clip(shape)
      .background(colors.panel)
      .border(1.dp, if (colors.isDark) colors.border else colors.panel, shape)
      .padding(20.dp),
  ) {
    Row(verticalAlignment = Alignment.CenterVertically) {
      Kicker("Available · $account", Modifier.weight(1f), muted)
      IconButton(onClick = onTogglePrivacy) {
        Icon(
          if (hideBalances) Icons.Outlined.Visibility else Icons.Outlined.VisibilityOff,
          contentDescription = if (hideBalances) "Show balances" else "Hide balances",
          tint = muted,
          modifier = Modifier.size(20.dp),
        )
      }
    }
    Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      Text(
        formatMaybeHidden(data.mineNow, hideBalances),
        fontFamily = Sans,
        fontWeight = FontWeight.Light,
        fontSize = 40.sp,
        color = Color.White,
        maxLines = 1,
      )
      Text(data.currency, fontFamily = Mono, fontSize = 12.sp, color = muted, modifier = Modifier.padding(bottom = 10.dp))
    }

    Spacer(Modifier.height(16.dp))
    HorizontalDivider(color = line)
    Spacer(Modifier.height(14.dp))

    val net = if (hideBalances) MASKED_TEXT else "${if (data.netChange >= 0) "+" else "−"}${formatMoney(abs(data.netChange))}"
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
      PanelStat("Money in", formatMaybeHidden(data.moneyIn, hideBalances), delta(data.momInPct), Modifier.weight(1f))
      PanelStat("Money out", formatMaybeHidden(data.moneyOut, hideBalances), delta(data.momOutPct), Modifier.weight(1f))
      PanelStat("Net", net, data.savingsRate?.let { "${it.toInt()}% saved" }, Modifier.weight(1f))
    }

    Spacer(Modifier.height(14.dp))
    HorizontalDivider(color = line)
    Spacer(Modifier.height(10.dp))

    val extras = buildList {
      add("Net worth" to data.netWorth)
      if (data.safeToSpend != data.mineNow) add("Safe to spend" to data.safeToSpend)
      if (data.heldTotal > 0) add("Held for others" to data.heldTotal)
      if (data.owedToMe > 0) add("Owed to me" to data.owedToMe)
      if (data.owedByMe > 0) add("I owe" to data.owedByMe)
      add("Fees (${data.chargedTxCount} charged)" to data.feesTotal)
    }
    extras.forEach { (label, value) ->
      Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = muted)
        Text(formatMaybeHidden(value, hideBalances), fontFamily = Mono, fontSize = 12.sp, color = Color.White)
      }
    }
  }
}

private fun delta(pct: Double?): String? =
  if (pct == null || abs(pct) < 1.0) null else "${if (pct > 0) "▲" else "▼"} ${abs(pct).toInt()}%"

@Composable
private fun PanelStat(label: String, value: String, note: String?, modifier: Modifier) {
  Column(modifier) {
    Text(label, style = MaterialTheme.typography.bodySmall, color = Color(0xFFB5B5B5))
    // Shrink long amounts instead of cutting digits off.
    Text(value, fontFamily = Mono, fontSize = if (value.length > 11) 12.sp else 14.sp, color = Color.White, maxLines = 1)
    if (note != null) Text(note, fontFamily = Mono, fontSize = 11.sp, color = Color(0xFFB5B5B5))
  }
}

@Composable
fun TransactionRow(
  tx: MobileTx,
  accountName: String,
  accountLogo: String?,
  categoryName: String,
  hideBalances: Boolean,
  showDate: Boolean = false,
  onClick: () -> Unit,
) {
  val colors = LocalFinColors.current
  val isIn = tx.direction == "in"
  val detail = listOfNotNull(
    if (showDate) formatDay(tx.txDate) else tx.txTime?.take(5),
    if (tx.isInternalTransfer) "Transfer" else categoryName,
    accountName,
    "Held".takeIf { tx.isHeld },
    "Needs review".takeIf { tx.needsReview },
  ).joinToString(" · ")

  ListRow(
    title = tx.counterparty.ifBlank { categoryName },
    detail = detail,
    detailColor = if (tx.needsReview) colors.heldColor else null,
    onClick = onClick,
    leading = { BankLogo(accountLogo, accountName) },
  ) {
    Column(horizontalAlignment = Alignment.End) {
      Figure(
        if (hideBalances) MASKED_TEXT else "${if (isIn) "+" else "−"}${formatMoney(tx.amount)}",
        color = if (isIn) colors.inColor else colors.onSurface,
      )
      if (tx.fee > 0) {
        Text(
          "fee ${formatMaybeHidden(tx.fee, hideBalances)}",
          fontFamily = Mono,
          fontSize = 11.sp,
          color = colors.onSurfaceVariant,
        )
      }
    }
  }
}

@Composable
private fun Legend(color: Color, label: String) {
  Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
    Box(Modifier.size(8.dp).background(color, RoundedCornerShape(2.dp)))
    Text(label, style = MaterialTheme.typography.bodySmall, color = LocalFinColors.current.onSurfaceVariant)
  }
}

@Composable
fun MonthlyTrendChart(points: List<MobileTrendPoint>) {
  val colors = LocalFinColors.current
  val slice = points.takeLast(6)
  if (slice.isEmpty()) return
  val maxVal = slice.maxOf { maxOf(it.moneyIn, it.moneyOut) }.coerceAtLeast(1.0)
  val inBar = colors.onSurface
  val outBar = colors.onSurfaceVariant.copy(alpha = 0.45f)

  Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
    Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
      Legend(inBar, "Money in")
      Legend(outBar, "Money out")
    }
    Canvas(
      Modifier.fillMaxWidth().height(120.dp).semantics {
        contentDescription = slice.joinToString { "${it.label}: in ${it.moneyIn.toLong()}, out ${it.moneyOut.toLong()}" }
      },
    ) {
      val group = size.width / slice.size
      val barW = minOf(group * 0.26f, 18.dp.toPx())
      val gap = 2.dp.toPx()
      slice.forEachIndexed { i, p ->
        val cx = group * i + group / 2f
        fun bar(value: Double, left: Float, color: Color) {
          val h = ((value / maxVal).toFloat() * size.height).coerceAtLeast(2.dp.toPx())
          drawRoundRect(color, Offset(left, size.height - h), Size(barW, h), CornerRadius(2.dp.toPx()))
        }
        bar(p.moneyIn, cx - barW - gap, inBar)
        bar(p.moneyOut, cx + gap, outBar)
      }
    }
    Row(Modifier.fillMaxWidth()) {
      slice.forEach {
        Text(it.label, style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceVariant, modifier = Modifier.weight(1f), textAlign = TextAlign.Center)
      }
    }
  }
}

@Composable
fun DailySpendBarChart(dailyMap: Map<String, Double>, month: String) {
  val colors = LocalFinColors.current
  val values = if (month == "all") {
    dailyMap.entries.sortedBy { it.key }.takeLast(14).map { it.value }
  } else {
    val days = runCatching {
      val (y, m) = month.split("-").map(String::toInt)
      java.util.GregorianCalendar(y, m - 1, 1).getActualMaximum(java.util.Calendar.DAY_OF_MONTH)
    }.getOrDefault(31)
    (1..days).map { dailyMap["$month-${it.toString().padStart(2, '0')}"] ?: 0.0 }
  }
  if (values.isEmpty()) return
  val maxVal = values.max().coerceAtLeast(1.0)

  Canvas(
    Modifier.fillMaxWidth().padding(16.dp).height(96.dp)
      .semantics { contentDescription = "Spending per day. Each day is listed below." },
  ) {
    val slot = size.width / values.size
    values.forEachIndexed { i, v ->
      val h = if (v > 0) ((v / maxVal).toFloat() * size.height).coerceAtLeast(3.dp.toPx()) else 2.dp.toPx()
      drawRoundRect(
        color = if (v > 0) colors.onSurface else colors.border,
        topLeft = Offset(i * slot + slot * 0.2f, size.height - h),
        size = Size(slot * 0.6f, h),
        cornerRadius = CornerRadius(2.dp.toPx()),
      )
    }
  }
}
