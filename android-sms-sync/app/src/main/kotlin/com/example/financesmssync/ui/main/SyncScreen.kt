package com.example.financesmssync.ui.main

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DateRangePicker
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.rememberDateRangePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.example.financesmssync.data.AuthSessionStore
import com.example.financesmssync.data.FinanceWorkspaceData
import com.example.financesmssync.data.SyncKeyManager
import com.example.financesmssync.sms.ApiResult
import com.example.financesmssync.sms.BankProvider
import com.example.financesmssync.sms.PendingSms
import com.example.financesmssync.sms.PreviewTx
import com.example.financesmssync.sms.SmsInboxScanner
import com.example.financesmssync.sms.SyncApiClient
import com.example.financesmssync.sms.SyncLogEntry
import com.example.financesmssync.sms.SyncStorage
import com.example.financesmssync.ui.components.BankLogo
import com.example.financesmssync.ui.components.ButtonShape
import com.example.financesmssync.ui.components.EmptyState
import com.example.financesmssync.ui.components.Figure
import com.example.financesmssync.ui.components.Group
import com.example.financesmssync.ui.components.Hairline
import com.example.financesmssync.ui.components.Kicker
import com.example.financesmssync.ui.components.ListRow
import com.example.financesmssync.ui.components.Section
import com.example.financesmssync.ui.finance.formatDay
import com.example.financesmssync.ui.finance.formatMoney
import com.example.financesmssync.ui.theme.LocalFinColors
import com.example.financesmssync.ui.theme.Mono
import com.example.financesmssync.ui.theme.Sans
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Half-open range of phone-local time. */
private data class Period(val from: Long, val until: Long, val label: String)

private fun monthStart(millis: Long): Long = Calendar.getInstance().apply {
  timeInMillis = millis
  set(Calendar.DAY_OF_MONTH, 1)
  set(Calendar.HOUR_OF_DAY, 0)
  set(Calendar.MINUTE, 0)
  set(Calendar.SECOND, 0)
  set(Calendar.MILLISECOND, 0)
}.timeInMillis

private fun nextMonth(start: Long): Long = Calendar.getInstance().apply {
  timeInMillis = start
  add(Calendar.MONTH, 1)
}.timeInMillis

/** The date picker reports UTC midnights; the SMS inbox needs the phone's own midnights. */
private fun localMidnight(utcMillis: Long, addDays: Int = 0): Long {
  val utc = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply { timeInMillis = utcMillis }
  return Calendar.getInstance().apply {
    clear()
    set(utc.get(Calendar.YEAR), utc.get(Calendar.MONTH), utc.get(Calendar.DAY_OF_MONTH))
    add(Calendar.DAY_OF_MONTH, addDays)
  }.timeInMillis
}

/** Pick a bank and a month that has messages, review the transactions, then sync. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun SyncScreen(
  initialBank: BankProvider?,
  snackbar: SnackbarHostState,
  showMessage: (String) -> Unit,
  onBack: () -> Unit,
) {
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val colors = LocalFinColors.current

  var bank by remember { mutableStateOf(initialBank ?: BankProvider.TELEBIRR) }
  var inbox by remember { mutableStateOf<List<PendingSms>?>(null) } // this bank, all dates
  var chosen by remember { mutableStateOf<Period?>(null) } // null shows the list of months
  var messages by remember { mutableStateOf<List<PendingSms>>(emptyList()) }
  var preview by remember { mutableStateOf<List<PreviewTx>?>(null) }
  var unticked by remember { mutableStateOf(emptySet<String>()) }
  var problem by remember { mutableStateOf<String?>(null) }
  var busy by remember { mutableStateOf(false) }
  var pickDates by remember { mutableStateOf(false) }
  var granted by remember { mutableStateOf(hasSmsAccess(context)) }
  val askAccess = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted = it }

  val accounts = remember {
    AuthSessionStore.loadCache(context)?.let { FinanceWorkspaceData.fromJson(it) }?.accounts.orEmpty()
  }
  fun logoOf(b: BankProvider) = accounts.find { it.slug.contains(b.key, true) || it.name.contains(b.key, true) }?.logoUrl

  val monthName = remember { SimpleDateFormat("MMMM yyyy", Locale.US) }
  val dayName = remember { SimpleDateFormat("MMM d", Locale.US) }

  LaunchedEffect(bank, granted) {
    inbox = null
    if (granted) {
      val only = bank
      inbox = withContext(Dispatchers.IO) { SmsInboxScanner.read(context, 0L, Long.MAX_VALUE, only) }
    }
  }

  /** Sends in server-sized parts, renewing the sync key once if it expired. */
  fun <T> inParts(send: (String, String, List<PendingSms>) -> Pair<ApiResult, T>): Pair<String?, List<T>> {
    SyncKeyManager.ensure(context)?.let { return it to emptyList() }
    val done = mutableListOf<T>()
    for (part in messages.chunked(500)) {
      var key = SyncStorage.loadSyncKey(context)
      var reply = send(key.server, key.token, part)
      if (reply.first.httpCode == 401 && SyncKeyManager.replace(context) == null) {
        key = SyncStorage.loadSyncKey(context)
        reply = send(key.server, key.token, part)
      }
      if (!reply.first.ok) return reply.first.summary to done
      done.add(reply.second)
    }
    return null to done
  }

  fun review(period: Period) {
    chosen = period
    messages = inbox.orEmpty().filter { it.receivedAtMillis >= period.from && it.receivedAtMillis < period.until }
    preview = null
    problem = null
    unticked = emptySet()
    if (messages.isEmpty()) {
      preview = emptyList()
      return
    }
    scope.launch {
      busy = true
      val (error, parts) = withContext(Dispatchers.IO) {
        inParts { server, token, part -> SyncApiClient.preview(server, token, part) }
      }
      busy = false
      problem = error
      if (error == null) preview = parts.flatten()
    }
  }

  val fresh = preview.orEmpty().filter { !it.synced }
  val picked = fresh.filter { it.ref !in unticked }

  fun runSync() {
    val excluded = unticked
    val count = picked.size
    scope.launch {
      busy = true
      val (error, results) = withContext(Dispatchers.IO) {
        inParts { server, token, part -> SyncApiClient.sendMessages(server, token, part, excluded).let { it to it } }
      }
      val imported = results.sumOf { it.imported }
      withContext(Dispatchers.IO) {
        SyncStorage.addLog(
          context,
          SyncLogEntry(
            sender = "Manual sync",
            provider = bank.key,
            status = if (error == null) "imported" else "error",
            summary = error ?: "$imported of $count reviewed transactions imported",
          ),
        )
      }
      busy = false
      showMessage(error ?: "Synced $imported transactions.")
      if (error == null) preview = preview?.map { if (it.ref in excluded) it else it.copy(synced = true) }
    }
  }

  fun back() {
    if (busy) return
    if (chosen != null) chosen = null else onBack()
  }
  BackHandler(onBack = ::back)

  if (pickDates) {
    val state = rememberDateRangePickerState()
    DatePickerDialog(
      onDismissRequest = { pickDates = false },
      confirmButton = {
        TextButton(
          enabled = state.selectedStartDateMillis != null,
          onClick = {
            val start = state.selectedStartDateMillis ?: return@TextButton
            val from = localMidnight(start)
            val until = localMidnight(state.selectedEndDateMillis ?: start, addDays = 1)
            pickDates = false
            review(Period(from, until, "${dayName.format(from)} to ${dayName.format(until - 1)}"))
          },
        ) { Text("Review") }
      },
      dismissButton = { TextButton(onClick = { pickDates = false }) { Text("Cancel") } },
    ) {
      DateRangePicker(state = state, modifier = Modifier.weight(1f))
    }
  }

  Scaffold(
    containerColor = colors.surface,
    snackbarHost = { SnackbarHost(snackbar) },
    topBar = {
      TopAppBar(
        title = { Text(chosen?.let { "${bank.label} · ${it.label}" } ?: "Import SMS") },
        navigationIcon = {
          IconButton(onClick = ::back) { Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back") }
        },
      )
    },
    bottomBar = {
      if (chosen != null && fresh.isNotEmpty()) {
        Box(Modifier.fillMaxWidth().padding(16.dp)) {
          Button(
            onClick = ::runSync,
            enabled = !busy && picked.isNotEmpty(),
            shape = ButtonShape,
            modifier = Modifier.fillMaxWidth(),
          ) {
            Text("Sync ${picked.size} to web")
          }
        }
      }
    },
  ) { padding ->
    LazyColumn(
      modifier = Modifier.fillMaxSize().padding(padding),
      contentPadding = PaddingValues(16.dp),
      verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
      if (chosen == null) {
        item("bank") {
          Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            BankProvider.entries.forEach { b ->
              BankTile(b.label, logoOf(b), b == bank, Modifier.weight(1f)) { bank = b }
            }
          }
        }
        val all = inbox
        when {
          !granted -> item("access") {
            Group {
              ListRow(
                "Allow SMS access",
                detail = "Required to read bank messages",
                onClick = { askAccess.launch(Manifest.permission.READ_SMS) },
              )
            }
          }
          all == null -> item("reading") { LinearProgressIndicator(Modifier.fillMaxWidth()) }
          all.isEmpty() -> item("none") { EmptyState("No messages", "No ${bank.label} messages on this phone.") }
          else -> {
            val months = all.groupingBy { monthStart(it.receivedAtMillis) }.eachCount().toList().sortedByDescending { it.first }
            item("months") {
              Section("Months") {
                months.forEach { (start, count) ->
                  ListRow(
                    monthName.format(start),
                    detail = if (count == 1) "1 message" else "$count messages",
                    onClick = { review(Period(start, nextMonth(start), monthName.format(start))) },
                    leading = { BankLogo(logoOf(bank), bank.label) },
                  ) { Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, contentDescription = null, tint = colors.onSurfaceVariant) }
                  Hairline()
                }
                ListRow("Choose dates…", detail = "Any range", onClick = { pickDates = true })
              }
            }
          }
        }
        return@LazyColumn
      }

      if (busy) item("busy") { LinearProgressIndicator(Modifier.fillMaxWidth()) }
      problem?.let { message ->
        item("problem") {
          Text(message, color = colors.feeColor)
          TextButton(onClick = { chosen?.let(::review) }, enabled = !busy) { Text("Try again") }
        }
      }

      val rows = preview ?: return@LazyColumn
      if (rows.isEmpty()) {
        item("empty") { EmptyState("Nothing found", "No bank transactions in these dates.") }
      } else {
        item("summary") {
          ReviewPanel(
            fresh = fresh.size,
            synced = rows.size - fresh.size,
            moneyIn = picked.filter { it.direction == "in" }.sumOf { it.amount },
            moneyOut = picked.filter { it.direction != "in" }.sumOf { it.amount },
          )
        }
        if (fresh.isNotEmpty()) {
          item("select") {
            Row(verticalAlignment = Alignment.CenterVertically) {
              Kicker("${picked.size} of ${fresh.size} selected", Modifier.weight(1f))
              TextButton(
                enabled = !busy,
                onClick = { unticked = if (unticked.isEmpty()) fresh.map { it.ref }.toSet() else emptySet() },
              ) { Text(if (unticked.isEmpty()) "Clear all" else "Select all") }
            }
          }
        }
        // One group per day, newest first, as on the Activity tab.
        rows.sortedByDescending { it.date + it.time }.groupBy { it.date }.forEach { (date, day) ->
          item("day-$date") { Kicker(formatDay(date), Modifier.padding(top = 8.dp, start = 4.dp)) }
          item("txs-$date") {
            Group {
              day.forEachIndexed { i, tx ->
                if (i > 0) Hairline()
                val ticked = tx.ref !in unticked
                fun toggle() {
                  unticked = if (ticked) unticked + tx.ref else unticked - tx.ref
                }
                val category = tx.category.replace('-', ' ').replaceFirstChar { it.uppercase() }
                ListRow(
                  tx.counterparty.ifBlank { category },
                  detail = listOf(tx.time, category, if (tx.synced) "Already synced" else "").filter { it.isNotBlank() }.joinToString(" · "),
                  onClick = if (tx.synced || busy) null else ::toggle,
                  leading = { BankLogo(logoOf(bank), bank.label) },
                ) {
                  Figure(
                    "${if (tx.direction == "in") "+" else "−"}${formatMoney(tx.amount)}",
                    when {
                      tx.synced -> colors.onSurfaceVariant
                      tx.direction == "in" -> colors.inColor
                      else -> colors.onSurface
                    },
                  )
                  if (tx.synced) {
                    Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                      Icon(Icons.Rounded.Check, contentDescription = null, tint = colors.onSurfaceVariant)
                    }
                  } else {
                    Checkbox(checked = ticked, onCheckedChange = { toggle() }, enabled = !busy)
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}

/** A bank to pick: logo above name, outlined when chosen. */
@Composable
private fun BankTile(label: String, logo: String?, selected: Boolean, modifier: Modifier, onClick: () -> Unit) {
  val colors = LocalFinColors.current
  val shape = RoundedCornerShape(20.dp)
  Column(
    modifier
      .clip(shape)
      .background(colors.card)
      .border(if (selected) 2.dp else 1.dp, if (selected) colors.onSurface else colors.border, shape)
      .selectable(selected = selected, role = Role.RadioButton, onClick = onClick)
      .padding(vertical = 14.dp),
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.spacedBy(8.dp),
  ) {
    BankLogo(logo, label, 40.dp)
    Text(label, style = MaterialTheme.typography.labelMedium, color = colors.onSurface, maxLines = 1)
  }
}

/** The same solid dark panel as the Home balance: what is about to be sent. */
@Composable
private fun ReviewPanel(fresh: Int, synced: Int, moneyIn: Double, moneyOut: Double) {
  val colors = LocalFinColors.current
  val muted = Color(0xFFB5B5B5)
  val shape = RoundedCornerShape(20.dp)
  Column(
    Modifier
      .fillMaxWidth()
      .clip(shape)
      .background(colors.panel)
      .border(1.dp, if (colors.isDark) colors.border else colors.panel, shape)
      .padding(20.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    Kicker(if (synced > 0) "$synced already synced" else "Review before syncing", color = muted)
    Text(
      if (fresh == 0) "All synced" else "$fresh new",
      fontFamily = Sans,
      fontWeight = FontWeight.Light,
      fontSize = 40.sp,
      color = Color.White,
    )
    if (fresh > 0) {
      HorizontalDivider(color = Color(0x24FFFFFF))
      Row(Modifier.fillMaxWidth()) {
        listOf("Selected in" to moneyIn, "Selected out" to moneyOut).forEach { (label, value) ->
          Column(Modifier.weight(1f)) {
            Text(label, style = MaterialTheme.typography.bodySmall, color = muted)
            Text(formatMoney(value), fontFamily = Mono, fontSize = 14.sp, color = Color.White, maxLines = 1)
          }
        }
      }
    }
  }
}

private fun hasSmsAccess(context: Context) =
  ContextCompat.checkSelfPermission(context, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED
