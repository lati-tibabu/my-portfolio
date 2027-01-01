package com.example.financesmssync.ui.finance

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.ChevronLeft
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.financesmssync.data.FinanceWorkspaceData
import com.example.financesmssync.data.MobileAccount
import com.example.financesmssync.data.MobileRankedRow
import com.example.financesmssync.data.MobileTrendPoint
import com.example.financesmssync.data.MobileTx
import com.example.financesmssync.ui.theme.LocalFinColors
import java.text.NumberFormat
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

fun parseColorHex(hex: String, fallback: Color): Color = runCatching {
  Color(android.graphics.Color.parseColor(hex))
}.getOrDefault(fallback)

fun formatMonthShort(monthKey: String): String {
  if (monthKey == "all") return "All time"
  val parts = monthKey.split("-")
  if (parts.size != 2) return monthKey
  val y = parts[0].toIntOrNull() ?: return monthKey
  val m = parts[1].toIntOrNull() ?: return monthKey
  val names = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
  return "${names.getOrElse(m - 1) { "" }} $y"
}

@Composable
fun FinCard(
  modifier: Modifier = Modifier,
  borderColor: Color? = null,
  onClick: (() -> Unit)? = null,
  content: @Composable () -> Unit,
) {
  val colors = LocalFinColors.current
  Column(
    modifier = modifier
      .fillMaxWidth()
      .clip(RoundedCornerShape(16.dp))
      .background(colors.card)
      .border(1.dp, borderColor ?: colors.border, RoundedCornerShape(16.dp))
      .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
      .padding(14.dp),
  ) {
    content()
  }
}

@Composable
fun MonthSwitcherBar(
  month: String,
  availableMonths: List<String>,
  onSelectMonth: (String) -> Unit,
) {
  val colors = LocalFinColors.current
  val idx = availableMonths.indexOf(month)
  Row(
    modifier = Modifier
      .clip(RoundedCornerShape(10.dp))
      .background(colors.card)
      .border(1.dp, colors.border, RoundedCornerShape(10.dp))
      .padding(horizontal = 4.dp, vertical = 2.dp),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Box(
      modifier = Modifier
        .size(30.dp)
        .clip(RoundedCornerShape(7.dp))
        .clickable(enabled = idx >= 0 && idx < availableMonths.lastIndex) {
          onSelectMonth(availableMonths[idx + 1])
        },
      contentAlignment = Alignment.Center,
    ) {
      Icon(
        Icons.Rounded.ChevronLeft,
        contentDescription = "Previous month",
        tint = if (idx >= 0 && idx < availableMonths.lastIndex) colors.onSurface else colors.onSurfaceVariant.copy(alpha = 0.35f),
        modifier = Modifier.size(18.dp),
      )
    }
    Text(
      text = formatMonthShort(month),
      fontSize = 13.sp,
      fontWeight = FontWeight.SemiBold,
      color = colors.onSurface,
      modifier = Modifier.padding(horizontal = 6.dp),
    )
    Box(
      modifier = Modifier
        .size(30.dp)
        .clip(RoundedCornerShape(7.dp))
        .clickable(enabled = idx > 0) {
          onSelectMonth(availableMonths[idx - 1])
        },
      contentAlignment = Alignment.Center,
    ) {
      Icon(
        Icons.Rounded.ChevronRight,
        contentDescription = "Next month",
        tint = if (idx > 0) colors.onSurface else colors.onSurfaceVariant.copy(alpha = 0.35f),
        modifier = Modifier.size(18.dp),
      )
    }
  }
}

@Composable
fun HeroBalanceCard(
  data: FinanceWorkspaceData,
  hideBalances: Boolean,
  onTogglePrivacy: () -> Unit,
  onQuickIn: () -> Unit,
  onQuickOut: () -> Unit,
  onQuickTransfer: () -> Unit,
) {
  val colors = LocalFinColors.current
  Column(
    modifier = Modifier
      .fillMaxWidth()
      .clip(RoundedCornerShape(22.dp))
      .background(colors.panel)
      .padding(20.dp),
  ) {
    val acctLabel = data.selectedAccountId?.let { id -> data.accounts.find { it.id == id }?.name } ?: "All accounts"
    Text(
      text = "${formatMonthShort(data.month).uppercase(Locale.US)} · ${acctLabel.uppercase(Locale.US)} · AVAILABLE",
      fontFamily = FontFamily.Monospace,
      fontSize = 10.sp,
      letterSpacing = 0.7.sp,
      color = Color(0xB3FFFFFF),
    )
    Spacer(modifier = Modifier.height(6.dp))
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
      Text(
        text = "${data.currency} ${formatMaybeHidden(data.mineNow, hideBalances)}",
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.Light,
        fontSize = 30.sp,
        letterSpacing = (-1.1).sp,
        color = Color.White,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        modifier = Modifier.weight(1f, fill = false),
      )
      Box(
        contentAlignment = Alignment.Center,
        modifier = Modifier
          .size(34.dp)
          .clip(CircleShape)
          .background(Color(0x18FFFFFF))
          .border(1.dp, Color(0x38FFFFFF), CircleShape)
          .clickable(onClick = onTogglePrivacy),
      ) {
        Icon(
          imageVector = if (hideBalances) Icons.Rounded.Visibility else Icons.Rounded.VisibilityOff,
          contentDescription = if (hideBalances) "Show balances" else "Hide balances",
          tint = Color.White,
          modifier = Modifier.size(16.dp),
        )
      }
    }

    Spacer(modifier = Modifier.height(10.dp))
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
      HeroMiniChip("Net worth ${formatMaybeHidden(data.netWorth, hideBalances)}")
      if (data.safeToSpend != data.mineNow) {
        HeroMiniChip("Safe ${formatMaybeHidden(data.safeToSpend, hideBalances)}")
      }
    }
    if (data.heldTotal > 0 || data.owedToMe > 0 || data.owedByMe > 0) {
      Spacer(modifier = Modifier.height(6.dp))
      Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        if (data.heldTotal > 0) HeroMiniChip("Held ${formatMaybeHidden(data.heldTotal, hideBalances)}")
        if (data.owedToMe > 0) HeroMiniChip("Owed ${formatMaybeHidden(data.owedToMe, hideBalances)}")
        if (data.owedByMe > 0) HeroMiniChip("I owe ${formatMaybeHidden(data.owedByMe, hideBalances)}")
      }
    }

    Spacer(modifier = Modifier.height(16.dp))
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      HeroBtn("In", Color(0xFF1BAF7A), onQuickIn)
      HeroBtn("Out", Color(0xFFEB6834), onQuickOut)
      HeroBtn("Transfer", Color(0x1FFFFFFF), onQuickTransfer, outlined = true)
    }

    Spacer(modifier = Modifier.height(16.dp))
    Box(modifier = Modifier.fillMaxWidth().height(1.dp).background(Color(0x26FFFFFF)))
    Spacer(modifier = Modifier.height(14.dp))

    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
      KpiBlock(
        modifier = Modifier.weight(1f),
        barColor = Color(0xFF1BAF7A),
        value = formatMaybeHidden(data.moneyIn, hideBalances),
        label = "In",
        deltaPct = data.momInPct,
      )
      KpiBlock(
        modifier = Modifier.weight(1f),
        barColor = Color(0xFFEB6834),
        value = formatMaybeHidden(data.moneyOut, hideBalances),
        label = "Out",
        deltaPct = data.momOutPct,
        invertDelta = true,
      )
    }
    Spacer(modifier = Modifier.height(12.dp))
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
      KpiBlock(
        modifier = Modifier.weight(1f),
        barColor = if (data.netChange >= 0) Color(0xFF3987E5) else Color(0xFFE34948),
        value = if (hideBalances) MASKED_TEXT else "${if (data.netChange >= 0) "+" else "−"}${formatMoney(abs(data.netChange))}",
        label = "Net${data.savingsRate?.let { " · ${it.toInt()}%" } ?: ""}",
      )
      KpiBlock(
        modifier = Modifier.weight(1f),
        barColor = Color(0xFFE34948),
        value = formatMaybeHidden(data.feesTotal, hideBalances),
        label = "Fees · ${data.chargedTxCount}×",
        deltaPct = data.momFeesPct,
        invertDelta = true,
      )
    }
  }
}

@Composable
private fun HeroMiniChip(text: String) {
  Box(
    modifier = Modifier
      .clip(RoundedCornerShape(999.dp))
      .background(Color(0x16FFFFFF))
      .border(1.dp, Color(0x24FFFFFF), RoundedCornerShape(999.dp))
      .padding(horizontal = 9.dp, vertical = 3.dp),
  ) {
    Text(text, fontSize = 10.sp, fontFamily = FontFamily.Monospace, color = Color(0xE0FFFFFF))
  }
}

@Composable
private fun HeroBtn(label: String, bg: Color, onClick: () -> Unit, outlined: Boolean = false) {
  Box(
    modifier = Modifier
      .clip(RoundedCornerShape(10.dp))
      .background(bg)
      .then(if (outlined) Modifier.border(1.dp, Color(0x38FFFFFF), RoundedCornerShape(10.dp)) else Modifier)
      .clickable(onClick = onClick)
      .padding(horizontal = 14.dp, vertical = 9.dp),
  ) {
    Text(label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
  }
}

@Composable
private fun KpiBlock(
  modifier: Modifier,
  barColor: Color,
  value: String,
  label: String,
  deltaPct: Double? = null,
  invertDelta: Boolean = false,
) {
  Column(modifier = modifier) {
    Box(modifier = Modifier.width(24.dp).height(3.dp).clip(RoundedCornerShape(2.dp)).background(barColor))
    Spacer(modifier = Modifier.height(6.dp))
    Text(
      text = value,
      fontFamily = FontFamily.Monospace,
      fontSize = 17.sp,
      fontWeight = FontWeight.Medium,
      color = Color.White,
      maxLines = 1,
      overflow = TextOverflow.Ellipsis,
    )
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
      Text(text = label, fontSize = 11.sp, color = Color(0xB3FFFFFF))
      if (deltaPct != null && abs(deltaPct) >= 1.0) {
        val up = deltaPct > 0
        val good = if (invertDelta) !up else up
        Text(
          text = "${if (up) "▲" else "▼"}${abs(deltaPct).toInt()}%",
          fontSize = 10.sp,
          fontWeight = FontWeight.SemiBold,
          color = if (good) Color(0xFF2BC48A) else Color(0xFFF06E6D),
        )
      }
    }
  }
}

@Composable
fun AccountBalanceCard(
  acct: MobileAccount,
  selected: Boolean,
  hideBalances: Boolean,
  onClick: () -> Unit,
  modifier: Modifier = Modifier,
) {
  val colors = LocalFinColors.current
  val dot = parseColorHex(acct.colorHex, colors.moveColor)
  FinCard(
    modifier = modifier,
    borderColor = if (selected) dot else colors.border,
    onClick = onClick,
  ) {
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Box(modifier = Modifier.size(8.dp).clip(CircleShape).background(dot))
        Text(
          acct.name,
          fontWeight = FontWeight.SemiBold,
          fontSize = 13.sp,
          color = colors.onSurface,
          maxLines = 1,
          overflow = TextOverflow.Ellipsis,
        )
      }
      Text(acct.accountType, fontSize = 10.sp, color = colors.onSurfaceVariant)
    }
    Spacer(modifier = Modifier.height(6.dp))
    Text(
      text = "${acct.currency} ${formatMaybeHidden(acct.currentBalance, hideBalances)}",
      fontFamily = FontFamily.Monospace,
      fontSize = 15.sp,
      fontWeight = FontWeight.Medium,
      color = colors.onSurface,
      maxLines = 1,
      overflow = TextOverflow.Ellipsis,
    )
    Spacer(modifier = Modifier.height(4.dp))
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
      Text(
        text = if (hideBalances) MASKED_TEXT else "+${formatMoney(acct.moneyIn)}",
        fontFamily = FontFamily.Monospace,
        fontSize = 10.sp,
        color = colors.inColor,
      )
      Text(
        text = if (hideBalances) MASKED_TEXT else "−${formatMoney(acct.moneyOut)}",
        fontFamily = FontFamily.Monospace,
        fontSize = 10.sp,
        color = colors.onSurfaceVariant,
      )
    }
  }
}

@Composable
fun TransactionCard(
  tx: MobileTx,
  accountName: String,
  categoryName: String,
  hideBalances: Boolean,
  onClick: () -> Unit,
) {
  val colors = LocalFinColors.current
  val isIn = tx.direction == "in"
  val tint = when {
    tx.isInternalTransfer -> colors.moveColor
    isIn -> colors.inColor
    else -> colors.outColor
  }
  val icon = when {
    tx.isInternalTransfer -> Icons.Rounded.SwapHoriz
    isIn -> Icons.Rounded.ArrowDownward
    else -> Icons.Rounded.ArrowUpward
  }
  FinCard(onClick = onClick) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
      Box(
        contentAlignment = Alignment.Center,
        modifier = Modifier
          .size(36.dp)
          .clip(CircleShape)
          .background(tint.copy(alpha = 0.14f)),
      ) {
        Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(18.dp))
      }
      Column(modifier = Modifier.weight(1f)) {
        Text(
          text = tx.counterparty.ifBlank { categoryName },
          fontWeight = FontWeight.SemiBold,
          fontSize = 14.sp,
          color = colors.onSurface,
          maxLines = 1,
          overflow = TextOverflow.Ellipsis,
        )
        Text(
          text = buildString {
            append(tx.txDate)
            tx.txTime?.let { append(" $it") }
            append(" · $accountName")
            if (tx.needsReview) append(" · Review")
            if (tx.isHeld) append(" · Held")
          },
          fontSize = 11.sp,
          color = colors.onSurfaceVariant,
          maxLines = 1,
          overflow = TextOverflow.Ellipsis,
        )
      }
      Column(horizontalAlignment = Alignment.End) {
        Text(
          text = if (hideBalances) MASKED_TEXT else "${if (isIn) "+" else "−"}${formatMoney(tx.amount)}",
          fontFamily = FontFamily.Monospace,
          fontWeight = FontWeight.SemiBold,
          fontSize = 13.sp,
          color = if (isIn) colors.inColor else colors.onSurface,
        )
        if (tx.fee > 0) {
          Text(
            text = formatMaybeHidden(tx.fee, hideBalances),
            fontFamily = FontFamily.Monospace,
            fontSize = 10.sp,
            color = colors.feeColor,
          )
        }
      }
    }
  }
}

@Composable
fun MonthlyTrendChart(points: List<MobileTrendPoint>) {
  val colors = LocalFinColors.current
  val slice = points.takeLast(6)
  if (slice.isEmpty()) return
  val maxVal = slice.maxOfOrNull { maxOf(it.moneyIn, it.moneyOut) }?.coerceAtLeast(1.0) ?: 1.0

  Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    Canvas(
      modifier = Modifier
        .fillMaxWidth()
        .height(120.dp),
    ) {
      val groupWidth = size.width / slice.size.toFloat()
      val barW = (groupWidth * 0.28f).coerceIn(6f, 22f)
      val gap = 4f
      slice.forEachIndexed { idx, p ->
        val cx = groupWidth * idx + groupWidth / 2f
        val inH = (p.moneyIn / maxVal).toFloat() * (size.height - 6f)
        val outH = (p.moneyOut / maxVal).toFloat() * (size.height - 6f)
        drawRoundRect(
          color = Color(0xFF1BAF7A),
          topLeft = Offset(cx - barW - gap / 2f, size.height - inH),
          size = Size(barW, inH.coerceAtLeast(3f)),
          cornerRadius = CornerRadius(4f, 4f),
        )
        drawRoundRect(
          color = Color(0xFFEB6834),
          topLeft = Offset(cx + gap / 2f, size.height - outH),
          size = Size(barW, outH.coerceAtLeast(3f)),
          cornerRadius = CornerRadius(4f, 4f),
        )
      }
    }
    Row(modifier = Modifier.fillMaxWidth()) {
      slice.forEach { p ->
        Text(
          text = p.label,
          fontSize = 10.sp,
          color = colors.onSurfaceVariant,
          modifier = Modifier.weight(1f),
          textAlign = androidx.compose.ui.text.style.TextAlign.Center,
        )
      }
    }
  }
}

@Composable
fun DailySpendBarChart(dailyMap: Map<String, Double>, month: String) {
  val colors = LocalFinColors.current
  val entries = if (month == "all") {
    dailyMap.entries.sortedBy { it.key }.takeLast(14)
  } else {
    val maxDay = 31
    (1..maxDay).mapNotNull { d ->
      val key = "$month-${d.toString().padStart(2, '0')}"
      val v = dailyMap[key] ?: 0.0
      java.util.AbstractMap.SimpleEntry(key, v)
    }
  }
  if (entries.isEmpty()) return
  val maxVal = entries.maxOfOrNull { it.value }?.coerceAtLeast(1.0) ?: 1.0

  Canvas(
    modifier = Modifier
      .fillMaxWidth()
      .height(110.dp),
  ) {
    val slot = size.width / entries.size.toFloat()
    val bw = (slot * 0.65f).coerceAtLeast(3f)
    entries.forEachIndexed { idx, e ->
      val h = if (e.value > 0) (e.value / maxVal).toFloat() * (size.height - 6f) else 2f
      drawRoundRect(
        color = if (e.value > 0) colors.outColor else colors.border.copy(alpha = 0.45f),
        topLeft = Offset(idx * slot + (slot - bw) / 2f, size.height - h),
        size = Size(bw, h.coerceAtLeast(2f)),
        cornerRadius = CornerRadius(3f, 3f),
      )
    }
  }
}

@Composable
fun RankedBarRow(
  row: MobileRankedRow,
  hideBalances: Boolean,
  onClick: () -> Unit,
) {
  val colors = LocalFinColors.current
  val barColor = parseColorHex(row.colorHex, colors.moveColor)
  Column(
    modifier = Modifier
      .fillMaxWidth()
      .clickable(onClick = onClick)
      .padding(vertical = 5.dp),
    verticalArrangement = Arrangement.spacedBy(4.dp),
  ) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
      Text(row.label, fontSize = 13.sp, color = colors.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
      Spacer(modifier = Modifier.width(8.dp))
      Text(
        text = "${formatMaybeHidden(row.value, hideBalances)} · ${row.pct.toInt()}%",
        fontFamily = FontFamily.Monospace,
        fontSize = 12.sp,
        color = colors.onSurfaceVariant,
      )
    }
    Box(
      modifier = Modifier
        .fillMaxWidth()
        .height(6.dp)
        .clip(RoundedCornerShape(3.dp))
        .background(colors.surfaceHigh),
    ) {
      Box(
        modifier = Modifier
          .fillMaxWidth((row.pct / 100.0).toFloat().coerceIn(0.02f, 1f))
          .height(6.dp)
          .clip(RoundedCornerShape(3.dp))
          .background(barColor),
      )
    }
  }
}
