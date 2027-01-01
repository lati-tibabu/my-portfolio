package com.example.financesmssync.ui.main

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Send
import androidx.compose.material.icons.rounded.Sms
import androidx.compose.material.icons.rounded.SpaceDashboard
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.navigation3.runtime.NavKey
import com.example.financesmssync.data.AuthSessionStore
import com.example.financesmssync.data.FinanceApi
import com.example.financesmssync.data.FinanceWorkspaceData
import com.example.financesmssync.data.MobileReceivable
import com.example.financesmssync.data.MobileTx
import com.example.financesmssync.security.AppLockManager
import com.example.financesmssync.sms.SmsInboxScanner
import com.example.financesmssync.sms.SmsSyncWorker
import com.example.financesmssync.sms.SyncLogEntry
import com.example.financesmssync.sms.SyncSettings
import com.example.financesmssync.sms.SyncStorage
import com.example.financesmssync.ui.finance.AccountBalanceCard
import com.example.financesmssync.ui.finance.AddDebtDialog
import com.example.financesmssync.ui.finance.DailySpendBarChart
import com.example.financesmssync.ui.finance.EditTxDialog
import com.example.financesmssync.ui.finance.FinCard
import com.example.financesmssync.ui.finance.HeroBalanceCard
import com.example.financesmssync.ui.finance.MASKED_TEXT
import com.example.financesmssync.ui.finance.MonthSwitcherBar
import com.example.financesmssync.ui.finance.MonthlyTrendChart
import com.example.financesmssync.ui.finance.QuickEntryDialog
import com.example.financesmssync.ui.finance.RankedBarRow
import com.example.financesmssync.ui.finance.TelegramReminderDialog
import com.example.financesmssync.ui.finance.TransactionCard
import com.example.financesmssync.ui.finance.formatMoney
import com.example.financesmssync.ui.finance.formatMaybeHidden
import com.example.financesmssync.ui.finance.parseColorHex
import com.example.financesmssync.ui.theme.LocalFinColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private enum class NativeTab(val label: String, val icon: ImageVector) {
  OVERVIEW("Home", Icons.Rounded.SpaceDashboard),
  DAILY("Daily", Icons.Rounded.CalendarMonth),
  LEDGER("Ledger", Icons.Rounded.ReceiptLong),
  PLAN("Plan", Icons.Rounded.AccountBalanceWallet),
  SYNC("Sync", Icons.Rounded.Sms),
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun MainScreen(
  onItemClick: (NavKey) -> Unit,
  onLockNow: () -> Unit = {},
  onSignedOut: () -> Unit = {},
  onThemeChanged: (String) -> Unit = {},
  modifier: Modifier = Modifier,
) {
  @Suppress("UNUSED_VARIABLE")
  val unused = onItemClick
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val colors = LocalFinColors.current

  var activeTab by remember { mutableStateOf(NativeTab.OVERVIEW) }
  var planSubtab by remember { mutableStateOf("owed") } // owed | iowe | recurring | savings

  var settings by remember { mutableStateOf(SyncStorage.loadSettings(context)) }
  var serverUrl by remember { mutableStateOf(settings.serverUrl) }
  var syncToken by remember { mutableStateOf(settings.syncToken) }
  var showToken by remember { mutableStateOf(false) }

  var workspace by remember {
    mutableStateOf(AuthSessionStore.loadCache(context)?.let { FinanceWorkspaceData.fromJson(it) })
  }
  var selectedMonth by remember { mutableStateOf<String?>(workspace?.month) }
  var selectedAccountId by remember { mutableStateOf<String?>(null) }
  var hideBalances by remember { mutableStateOf(SyncStorage.loadHideBalances(context)) }
  var refreshing by remember { mutableStateOf(false) }
  var toast by remember { mutableStateOf<String?>(null) }

  // Ledger filters
  var searchQuery by remember { mutableStateOf("") }
  var dirFilter by remember { mutableStateOf("all") }

  // Modals
  var quickEntryMode by remember { mutableStateOf<String?>(null) }
  var editingTx by remember { mutableStateOf<MobileTx?>(null) }
  var addDebtMode by remember { mutableStateOf<Boolean?>(null) } // true=receivable, false=payable
  var telegramItem by remember { mutableStateOf<MobileReceivable?>(null) }

  // SMS state
  var pendingCount by remember { mutableIntStateOf(SyncStorage.loadPending(context).size) }
  var logs by remember { mutableStateOf(SyncStorage.loadLogs(context)) }
  var hasReceiveSms by remember {
    mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED)
  }
  var hasReadSms by remember {
    mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED)
  }
  val permLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { res ->
    hasReceiveSms = res[Manifest.permission.RECEIVE_SMS] == true ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED
    hasReadSms = res[Manifest.permission.READ_SMS] == true ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED
    toast = if (hasReceiveSms && hasReadSms) "SMS permissions granted." else "Allow SMS permissions for auto-sync."
  }

  // Security & Theme
  var hasCustomPin by remember { mutableStateOf(AppLockManager.hasCustomPin(context)) }
  var biometricEnabled by remember { mutableStateOf(AppLockManager.isBiometricEnabled(context)) }
  var lockTimeoutMs by remember { mutableStateOf(AppLockManager.getLockTimeoutMs(context)) }
  var newPin by remember { mutableStateOf("") }
  var themeMode by remember { mutableStateOf(AuthSessionStore.getThemeMode(context)) }
  val session = remember { AuthSessionStore.load(context) }

  fun baseOrigin() = settings.normalizedUrl.ifBlank { SyncSettings.DEFAULT_SERVER_URL }

  fun showToast(msg: String) {
    toast = msg
    scope.launch {
      delay(3000)
      if (toast == msg) toast = null
    }
  }

  fun fetchData(month: String? = selectedMonth, acctId: String? = selectedAccountId, silent: Boolean = false) {
    if (!silent) refreshing = true
    scope.launch {
      val (res, data) = withContext(Dispatchers.IO) {
        FinanceApi.fetchWorkspace(context, baseOrigin(), month, acctId)
      }
      refreshing = false
      if (res.httpCode == 401) {
        AuthSessionStore.signOut(context)
        onSignedOut()
        return@launch
      }
      if (data != null) {
        workspace = data
        selectedMonth = data.month
        selectedAccountId = data.selectedAccountId
      } else if (!silent) {
        showToast(res.message)
      }
    }
  }

  fun runMutation(payload: JSONObject) {
    refreshing = true
    scope.launch {
      val res = withContext(Dispatchers.IO) {
        FinanceApi.postAction(context, baseOrigin(), payload)
      }
      if (res.ok) {
        showToast(res.message)
        fetchData(silent = true)
      } else {
        refreshing = false
        showToast(res.message)
      }
    }
  }

  fun saveSmsSettings(next: SyncSettings = settings.copy(serverUrl = serverUrl, syncToken = syncToken)) {
    val clean = next.copy(serverUrl = next.normalizedUrl, syncToken = next.syncToken.trim())
    settings = clean
    serverUrl = clean.serverUrl
    syncToken = clean.syncToken
    SyncStorage.saveSettings(context, clean)
  }

  LaunchedEffect(Unit) {
    fetchData(silent = workspace != null)
    while (true) {
      pendingCount = SyncStorage.loadPending(context).size
      logs = SyncStorage.loadLogs(context)
      delay(2500)
    }
  }

  val acctMap = remember(workspace) { workspace?.accounts?.associateBy { it.id } ?: emptyMap() }
  val catMap = remember(workspace) { workspace?.categories?.associateBy { it.slug } ?: emptyMap() }

  Scaffold(
    modifier = modifier.fillMaxSize(),
    containerColor = colors.surface,
    topBar = {
      TopAppBar(
        colors = TopAppBarDefaults.topAppBarColors(
          containerColor = colors.surface,
          titleContentColor = colors.onSurface,
        ),
        title = {
          Text(
            text = when (activeTab) {
              NativeTab.OVERVIEW -> "Finance"
              NativeTab.DAILY -> "Daily"
              NativeTab.LEDGER -> "Transactions"
              NativeTab.PLAN -> "Plan & Owed"
              NativeTab.SYNC -> "SMS & Security"
            },
            fontWeight = FontWeight.SemiBold,
            fontSize = 22.sp,
          )
        },
        actions = {
          if (workspace != null && activeTab in listOf(NativeTab.OVERVIEW, NativeTab.DAILY, NativeTab.LEDGER)) {
            MonthSwitcherBar(
              month = workspace!!.month,
              availableMonths = workspace!!.availableMonths,
              onSelectMonth = { m -> fetchData(month = m, acctId = selectedAccountId) },
            )
            Spacer(modifier = Modifier.width(4.dp))
          }
          IconButton(onClick = { fetchData() }) {
            Icon(Icons.Rounded.Refresh, contentDescription = "Refresh", tint = colors.onSurface)
          }
          IconButton(onClick = onLockNow) {
            Icon(Icons.Rounded.Lock, contentDescription = "Lock app", tint = colors.onSurface)
          }
        },
      )
    },
    floatingActionButton = {
      if (workspace != null && activeTab != NativeTab.SYNC) {
        FloatingActionButton(
          onClick = {
            if (activeTab == NativeTab.PLAN && (planSubtab == "owed" || planSubtab == "iowe")) {
              addDebtMode = planSubtab == "owed"
            } else {
              quickEntryMode = "out"
            }
          },
          containerColor = colors.panel,
          contentColor = Color.White,
        ) {
          Icon(Icons.Rounded.Add, contentDescription = "Quick add")
        }
      }
    },
    bottomBar = {
      NavigationBar(containerColor = colors.card) {
        NativeTab.entries.forEach { tab ->
          NavigationBarItem(
            selected = activeTab == tab,
            onClick = { activeTab = tab },
            icon = { Icon(tab.icon, contentDescription = tab.label) },
            label = {
              Text(
                text = if (tab == NativeTab.SYNC && pendingCount > 0) "Sync ($pendingCount)" else tab.label,
                fontSize = 11.sp,
              )
            },
          )
        }
      }
    },
  ) { innerPadding ->
    Box(
      modifier = Modifier
        .fillMaxSize()
        .padding(innerPadding),
    ) {
      PullToRefreshBox(
        isRefreshing = refreshing,
        onRefresh = { fetchData() },
        modifier = Modifier.fillMaxSize(),
      ) {
        LazyColumn(
          modifier = Modifier.fillMaxSize(),
          contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
          verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
          if (toast != null) {
            item {
              Box(
                modifier = Modifier
                  .fillMaxWidth()
                  .clip(RoundedCornerShape(12.dp))
                  .background(colors.panel)
                  .padding(horizontal = 14.dp, vertical = 10.dp),
              ) {
                Text(toast.orEmpty(), color = Color.White, fontSize = 13.sp)
              }
            }
          }

          val data = workspace
          // ------------------- OVERVIEW -------------------
          if (activeTab == NativeTab.OVERVIEW) {
            if (data == null) {
              item {
                FinCard {
                  Text("Loading your finances…", fontWeight = FontWeight.SemiBold, color = colors.onSurface)
                  Text("Pull down to retry if offline.", fontSize = 12.sp, color = colors.onSurfaceVariant)
                }
              }
            } else {
              item {
                HeroBalanceCard(
                  data = data,
                  hideBalances = hideBalances,
                  onTogglePrivacy = {
                    val next = !hideBalances
                    hideBalances = next
                    SyncStorage.saveHideBalances(context, next)
                  },
                  onQuickIn = { quickEntryMode = "in" },
                  onQuickOut = { quickEntryMode = "out" },
                  onQuickTransfer = { quickEntryMode = "transfer" },
                )
              }

              // Accounts 2-col grid
              item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                  data.accounts.chunked(2).forEach { pair ->
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                      pair.forEach { acct ->
                        AccountBalanceCard(
                          acct = acct,
                          selected = selectedAccountId == acct.id,
                          hideBalances = hideBalances,
                          onClick = {
                            val next = if (selectedAccountId == acct.id) null else acct.id
                            fetchData(month = data.month, acctId = next)
                          },
                          modifier = Modifier.weight(1f),
                        )
                      }
                      if (pair.size == 1) Spacer(modifier = Modifier.weight(1f))
                    }
                  }
                }
              }

              // Monthly Trends (native Canvas bar chart)
              if (data.trends.isNotEmpty()) {
                item {
                  FinCard {
                    Row(
                      modifier = Modifier.fillMaxWidth(),
                      horizontalArrangement = Arrangement.SpaceBetween,
                      verticalAlignment = Alignment.CenterVertically,
                    ) {
                      Text("Monthly Trend", fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = colors.onSurface)
                      Text("In vs Out", fontSize = 11.sp, color = colors.onSurfaceVariant)
                    }
                    Spacer(modifier = Modifier.height(10.dp))
                    MonthlyTrendChart(data.trends)
                  }
                }
              }

              // Top Categories
              if (data.byCategory.isNotEmpty()) {
                item {
                  FinCard {
                    Text("Top Categories", fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = colors.onSurface)
                    Spacer(modifier = Modifier.height(6.dp))
                    data.byCategory.take(6).forEach { row ->
                      RankedBarRow(row, hideBalances) {
                        searchQuery = row.label
                        activeTab = NativeTab.LEDGER
                      }
                    }
                  }
                }
              }

              // Budgets
              if (data.budgets.isNotEmpty()) {
                item {
                  FinCard {
                    Text("Budgets", fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = colors.onSurface)
                    Spacer(modifier = Modifier.height(6.dp))
                    data.budgets.forEach { b ->
                      val barColor = when (b.status) {
                        "over" -> colors.feeColor
                        "warn" -> colors.heldColor
                        else -> parseColorHex(b.colorHex, colors.inColor)
                      }
                      Column(modifier = Modifier.padding(vertical = 4.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                          Text(b.name, fontSize = 13.sp, color = colors.onSurface)
                          Text(
                            "${formatMaybeHidden(b.spent, hideBalances)} / ${formatMaybeHidden(b.monthlyLimit, hideBalances)}",
                            fontFamily = FontFamily.Monospace,
                            fontSize = 11.sp,
                            color = colors.onSurfaceVariant,
                          )
                        }
                        Box(
                          modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)).background(colors.surfaceHigh),
                        ) {
                          Box(
                            modifier = Modifier
                              .fillMaxWidth((b.pct / 100.0).toFloat().coerceIn(0.02f, 1f))
                              .height(6.dp)
                              .clip(RoundedCornerShape(3.dp))
                              .background(barColor),
                          )
                        }
                      }
                    }
                  }
                }
              }

              // Recent Transactions
              item {
                Row(
                  modifier = Modifier.fillMaxWidth(),
                  horizontalArrangement = Arrangement.SpaceBetween,
                  verticalAlignment = Alignment.CenterVertically,
                ) {
                  Text("Recent", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = colors.onSurface)
                  Text(
                    "See all ›",
                    fontSize = 12.sp,
                    color = colors.onSurfaceVariant,
                    modifier = Modifier.clickable { activeTab = NativeTab.LEDGER },
                  )
                }
              }
              items(data.transactions.take(6), key = { it.id }) { tx ->
                TransactionCard(
                  tx = tx,
                  accountName = acctMap[tx.accountId]?.name ?: "Account",
                  categoryName = catMap[tx.categorySlug]?.name ?: tx.categorySlug,
                  hideBalances = hideBalances,
                  onClick = { editingTx = tx },
                )
              }
            }
          }

          // ------------------- DAILY -------------------
          if (activeTab == NativeTab.DAILY && data != null) {
            val sortedDays = data.dailyOut.entries.sortedByDescending { it.key }
            val monthTotal = sortedDays.sumOf { it.value }
            val avgDay = if (sortedDays.isNotEmpty()) monthTotal / sortedDays.size else 0.0
            val peakDay = sortedDays.maxByOrNull { it.value }

            item {
              Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FinCard(modifier = Modifier.weight(1f)) {
                  Text("Total out", fontSize = 11.sp, color = colors.onSurfaceVariant)
                  Text(formatMaybeHidden(monthTotal, hideBalances), fontFamily = FontFamily.Monospace, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = colors.onSurface)
                }
                FinCard(modifier = Modifier.weight(1f)) {
                  Text("Avg / active day", fontSize = 11.sp, color = colors.onSurfaceVariant)
                  Text(formatMaybeHidden(avgDay, hideBalances), fontFamily = FontFamily.Monospace, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = colors.onSurface)
                }
              }
            }

            item {
              FinCard {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                  Text("Daily Spending", fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = colors.onSurface)
                  if (peakDay != null) {
                    Text("Peak ${peakDay.key.takeLast(2)}: ${formatMaybeHidden(peakDay.value, hideBalances)}", fontSize = 11.sp, color = colors.onSurfaceVariant)
                  }
                }
                Spacer(modifier = Modifier.height(10.dp))
                DailySpendBarChart(data.dailyOut, data.month)
              }
            }

            items(sortedDays, key = { it.key }) { (date, total) ->
              val dayTxs = data.transactions.filter { it.txDate == date && it.direction == "out" && !it.isInternalTransfer }
              FinCard(onClick = {
                searchQuery = date
                activeTab = NativeTab.LEDGER
              }) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                  Column {
                    Text(date, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = colors.onSurface)
                    Text("${dayTxs.size} expense(s)", fontSize = 11.sp, color = colors.onSurfaceVariant)
                  }
                  Text(
                    if (hideBalances) MASKED_TEXT else "−${formatMoney(total)}",
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.SemiBold,
                    color = colors.outColor,
                  )
                }
              }
            }
          }

          // ------------------- LEDGER -------------------
          if (activeTab == NativeTab.LEDGER && data != null) {
            item {
              OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                placeholder = { Text("Search recipient, category, date…") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
              )
            }
            item {
              Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
              ) {
                listOf("all" to "All", "in" to "In", "out" to "Out").forEach { (id, lbl) ->
                  PillChip(lbl, dirFilter == id) { dirFilter = id }
                }
                data.accounts.forEach { a ->
                  PillChip(a.name, selectedAccountId == a.id) {
                    val next = if (selectedAccountId == a.id) null else a.id
                    fetchData(month = data.month, acctId = next)
                  }
                }
              }
            }

            val q = searchQuery.trim().lowercase()
            val filtered = data.transactions.filter { tx ->
              if (dirFilter != "all" && tx.direction != dirFilter) return@filter false
              if (q.isNotBlank()) {
                val cat = catMap[tx.categorySlug]?.name ?: ""
                val acct = acctMap[tx.accountId]?.name ?: ""
                val hay = "${tx.counterparty} ${tx.description} ${tx.txDate} $cat $acct".lowercase()
                if (!hay.contains(q)) return@filter false
              }
              true
            }

            items(filtered, key = { it.id }) { tx ->
              TransactionCard(
                tx = tx,
                accountName = acctMap[tx.accountId]?.name ?: "Account",
                categoryName = catMap[tx.categorySlug]?.name ?: tx.categorySlug,
                hideBalances = hideBalances,
                onClick = { editingTx = tx },
              )
            }
          }

          // ------------------- PLAN & OWED -------------------
          if (activeTab == NativeTab.PLAN && data != null) {
            item {
              Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
              ) {
                PillChip("Owed to me (${data.receivables.count { it.status == "open" }})", planSubtab == "owed") { planSubtab = "owed" }
                PillChip("I owe (${data.payables.count { it.status == "open" }})", planSubtab == "iowe") { planSubtab = "iowe" }
                PillChip("Recurring (${data.recurring.size})", planSubtab == "recurring") { planSubtab = "recurring" }
                PillChip("Savings (${data.savings.size})", planSubtab == "savings") { planSubtab = "savings" }
              }
            }

            if (planSubtab == "owed") {
              item {
                FinCard {
                  Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column {
                      Text("Owed to me", fontSize = 12.sp, color = colors.onSurfaceVariant)
                      Text("${data.currency} ${formatMaybeHidden(data.owedToMe, hideBalances)}", fontFamily = FontFamily.Monospace, fontSize = 22.sp, fontWeight = FontWeight.SemiBold, color = colors.owedColor)
                    }
                    Button(
                      onClick = { addDebtMode = true },
                      colors = ButtonDefaults.buttonColors(containerColor = colors.panel, contentColor = Color.White),
                      shape = RoundedCornerShape(10.dp),
                    ) { Text("+ Add") }
                  }
                }
              }
              items(data.receivables, key = { it.id }) { item ->
                FinCard {
                  Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                      Text(item.person, fontWeight = FontWeight.SemiBold, color = colors.onSurface)
                      Text(
                        "${item.reason.ifBlank { item.lentDate }}${if (item.isOverdue) " · OVERDUE" else ""}${if (item.status != "open") " · ${item.status}" else ""}",
                        fontSize = 11.sp,
                        color = if (item.isOverdue) colors.feeColor else colors.onSurfaceVariant,
                      )
                    }
                    Text(
                      "${item.currency} ${formatMaybeHidden(if (item.status == "open") item.remaining else item.amount, hideBalances)}",
                      fontFamily = FontFamily.Monospace,
                      fontWeight = FontWeight.SemiBold,
                      color = colors.onSurface,
                    )
                  }
                  if (item.status == "open") {
                    Spacer(modifier = Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                      OutlinedButton(onClick = { telegramItem = item }) {
                        Icon(Icons.Rounded.Send, contentDescription = null, modifier = Modifier.size(14.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Telegram", fontSize = 12.sp)
                      }
                      OutlinedButton(onClick = {
                        runMutation(JSONObject().put("action", "set_receivable_status").put("id", item.id).put("status", "settled"))
                      }) {
                        Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(14.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Settled", fontSize = 12.sp)
                      }
                    }
                  }
                }
              }
            }

            if (planSubtab == "iowe") {
              item {
                FinCard {
                  Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column {
                      Text("Money I owe", fontSize = 12.sp, color = colors.onSurfaceVariant)
                      Text("${data.currency} ${formatMaybeHidden(data.owedByMe, hideBalances)}", fontFamily = FontFamily.Monospace, fontSize = 22.sp, fontWeight = FontWeight.SemiBold, color = colors.feeColor)
                    }
                    Button(
                      onClick = { addDebtMode = false },
                      colors = ButtonDefaults.buttonColors(containerColor = colors.panel, contentColor = Color.White),
                      shape = RoundedCornerShape(10.dp),
                    ) { Text("+ Add") }
                  }
                }
              }
              items(data.payables, key = { it.id }) { item ->
                FinCard {
                  Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                      Text(item.person, fontWeight = FontWeight.SemiBold, color = colors.onSurface)
                      Text(
                        "${item.reason.ifBlank { item.borrowedDate }}${if (item.isOverdue) " · OVERDUE" else ""}${if (item.status != "open") " · ${item.status}" else ""}",
                        fontSize = 11.sp,
                        color = if (item.isOverdue) colors.feeColor else colors.onSurfaceVariant,
                      )
                    }
                    Text(
                      "${item.currency} ${formatMaybeHidden(if (item.status == "open") item.remaining else item.amount, hideBalances)}",
                      fontFamily = FontFamily.Monospace,
                      fontWeight = FontWeight.SemiBold,
                      color = colors.onSurface,
                    )
                  }
                  if (item.status == "open") {
                    Spacer(modifier = Modifier.height(8.dp))
                    OutlinedButton(onClick = {
                      runMutation(JSONObject().put("action", "set_payable_status").put("id", item.id).put("status", "settled"))
                    }) {
                      Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(14.dp))
                      Spacer(modifier = Modifier.width(4.dp))
                      Text("Mark Paid", fontSize = 12.sp)
                    }
                  }
                }
              }
            }

            if (planSubtab == "recurring") {
              items(data.recurring, key = { it.id }) { r ->
                FinCard {
                  Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                      Text(r.title, fontWeight = FontWeight.SemiBold, color = colors.onSurface)
                      Text("${r.frequency} · Next ${r.nextDueDate}", fontSize = 11.sp, color = colors.onSurfaceVariant)
                    }
                    Text(
                      formatMaybeHidden(r.amount + r.fee, hideBalances),
                      fontFamily = FontFamily.Monospace,
                      fontWeight = FontWeight.SemiBold,
                      color = if (r.direction == "in") colors.inColor else colors.onSurface,
                    )
                  }
                  Spacer(modifier = Modifier.height(8.dp))
                  Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = {
                      runMutation(JSONObject().put("action", "log_recurring").put("id", r.id).put("account_id", r.accountId ?: JSONObject.NULL))
                    }) { Text("Log paid", fontSize = 12.sp) }
                    TextButton(onClick = {
                      runMutation(JSONObject().put("action", "log_recurring").put("id", r.id).put("skip", true))
                    }) { Text("Skip", fontSize = 12.sp) }
                  }
                }
              }
            }

            if (planSubtab == "savings") {
              items(data.savings, key = { it.id }) { g ->
                val barCol = parseColorHex(g.colorHex, colors.inColor)
                FinCard {
                  Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(g.name, fontWeight = FontWeight.SemiBold, color = colors.onSurface)
                    Text("${g.pct.toInt()}%", fontFamily = FontFamily.Monospace, color = barCol, fontWeight = FontWeight.SemiBold)
                  }
                  Spacer(modifier = Modifier.height(4.dp))
                  Text(
                    "${g.currency} ${formatMaybeHidden(g.effectiveAmount, hideBalances)} / ${formatMaybeHidden(g.targetAmount, hideBalances)}",
                    fontFamily = FontFamily.Monospace,
                    fontSize = 12.sp,
                    color = colors.onSurfaceVariant,
                  )
                  Spacer(modifier = Modifier.height(6.dp))
                  Box(modifier = Modifier.fillMaxWidth().height(7.dp).clip(RoundedCornerShape(4.dp)).background(colors.surfaceHigh)) {
                    Box(modifier = Modifier.fillMaxWidth((g.pct / 100.0).toFloat().coerceIn(0.02f, 1f)).height(7.dp).clip(RoundedCornerShape(4.dp)).background(barCol))
                  }
                }
              }
            }
          }

          // ------------------- SMS SYNC & SECURITY -------------------
          if (activeTab == NativeTab.SYNC) {
            item {
              FinCard {
                Text("SMS Auto-Sync", fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = colors.onSurface)
                Spacer(modifier = Modifier.height(6.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                  Column(modifier = Modifier.weight(1f)) {
                    Text("Live listener", fontWeight = FontWeight.Medium, color = colors.onSurface)
                    Text(
                      if (pendingCount > 0) "$pendingCount SMS queued" else "Listening for telebirr, CBE & Siinqee",
                      fontSize = 12.sp,
                      color = colors.onSurfaceVariant,
                    )
                  }
                  Switch(checked = settings.enabled, onCheckedChange = { saveSmsSettings(settings.copy(enabled = it)) })
                }

                if (!hasReceiveSms || !hasReadSms) {
                  Spacer(modifier = Modifier.height(8.dp))
                  Button(
                    onClick = { permLauncher.launch(arrayOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS)) },
                    colors = ButtonDefaults.buttonColors(containerColor = colors.panel, contentColor = Color.White),
                  ) { Text("Grant SMS permissions") }
                }

                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(value = serverUrl, onValueChange = { serverUrl = it }, label = { Text("Server URL") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                  value = syncToken,
                  onValueChange = { syncToken = it },
                  label = { Text("FINANCE_SMS_SYNC_TOKEN") },
                  singleLine = true,
                  visualTransformation = if (showToken) VisualTransformation.None else PasswordVisualTransformation(),
                  trailingIcon = { TextButton(onClick = { showToken = !showToken }) { Text(if (showToken) "Hide" else "Show") } },
                  modifier = Modifier.fillMaxWidth(),
                )
                Spacer(modifier = Modifier.height(8.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                  PillChip("telebirr", settings.telebirrEnabled) { saveSmsSettings(settings.copy(telebirrEnabled = !settings.telebirrEnabled)) }
                  PillChip("CBE", settings.cbeEnabled) { saveSmsSettings(settings.copy(cbeEnabled = !settings.cbeEnabled)) }
                  PillChip("Siinqee", settings.siinqeeEnabled) { saveSmsSettings(settings.copy(siinqeeEnabled = !settings.siinqeeEnabled)) }
                }
                Spacer(modifier = Modifier.height(10.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                  Button(
                    onClick = { saveSmsSettings(); showToast("Settings saved.") },
                    colors = ButtonDefaults.buttonColors(containerColor = colors.panel, contentColor = Color.White),
                  ) { Text("Save") }
                  OutlinedButton(enabled = hasReadSms && syncToken.isNotBlank(), onClick = {
                    saveSmsSettings()
                    scope.launch {
                      val q = withContext(Dispatchers.IO) { SmsInboxScanner.scanAndQueue(context, 30) }
                      showToast(if (q > 0) "Queued $q SMS." else "No new bank SMS.")
                    }
                  }) { Text("Scan 30d") }
                  if (pendingCount > 0) {
                    OutlinedButton(onClick = { SmsSyncWorker.enqueue(context); showToast("Retrying $pendingCount SMS…") }) {
                      Text("Retry ($pendingCount)")
                    }
                  }
                }
              }
            }

            item {
              FinCard {
                Text("Account & Theme", fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = colors.onSurface)
                Spacer(modifier = Modifier.height(4.dp))
                Text("${session.email.ifBlank { "Admin" }} · ${session.daysRemaining} day(s) left (14d session)", fontSize = 12.sp, color = colors.onSurfaceVariant)
                Spacer(modifier = Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                  listOf("system" to "System", "dark" to "Dark", "light" to "Light").forEach { (m, lbl) ->
                    PillChip(lbl, themeMode == m) {
                      themeMode = m
                      AuthSessionStore.setThemeMode(context, m)
                      onThemeChanged(m)
                    }
                  }
                }
                Spacer(modifier = Modifier.height(10.dp))
                OutlinedButton(onClick = {
                  AuthSessionStore.signOut(context)
                  onSignedOut()
                }) { Text("Sign out", color = colors.feeColor) }
              }
            }

            item {
              FinCard {
                Text("PIN & Fingerprint Lock", fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = colors.onSurface)
                Spacer(modifier = Modifier.height(6.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                  Text("Use fingerprint / device PIN", fontSize = 13.sp, color = colors.onSurface)
                  Switch(checked = biometricEnabled, onCheckedChange = {
                    biometricEnabled = it
                    AppLockManager.setBiometricEnabled(context, it)
                  })
                }
                Spacer(modifier = Modifier.height(8.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                  listOf(0L to "Immediate", 15_000L to "15s", 60_000L to "1m", 300_000L to "5m").forEach { (ms, lbl) ->
                    PillChip(lbl, lockTimeoutMs == ms) {
                      lockTimeoutMs = ms
                      AppLockManager.setLockTimeoutMs(context, ms)
                    }
                  }
                }
                Spacer(modifier = Modifier.height(8.dp))
                HorizontalDivider(color = colors.border)
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                  value = newPin,
                  onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) newPin = it },
                  label = { Text(if (hasCustomPin) "Change custom PIN (4–6 digits)" else "Set custom PIN (4–6 digits)") },
                  keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                  visualTransformation = PasswordVisualTransformation(),
                  singleLine = true,
                  modifier = Modifier.fillMaxWidth(),
                )
                Spacer(modifier = Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                  Button(
                    enabled = newPin.length >= 4,
                    onClick = {
                      AppLockManager.setCustomPin(context, newPin)
                      hasCustomPin = true
                      newPin = ""
                      showToast("PIN updated.")
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = colors.panel, contentColor = Color.White),
                  ) { Text("Save PIN") }
                  if (hasCustomPin && AppLockManager.canUseDeviceAuth(context)) {
                    TextButton(onClick = {
                      AppLockManager.clearCustomPin(context)
                      hasCustomPin = false
                      showToast("PIN removed.")
                    }) { Text("Remove PIN") }
                  }
                }
              }
            }

            if (logs.isNotEmpty()) {
              item {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                  Text("SMS Log (${logs.size})", fontWeight = FontWeight.SemiBold, color = colors.onSurface)
                  TextButton(onClick = { SyncStorage.clearLogs(context); logs = emptyList() }) { Text("Clear") }
                }
              }
              items(logs.take(25), key = { it.id }) { entry ->
                SyncLogCard(entry)
              }
            }
          }

          item { Spacer(modifier = Modifier.height(72.dp)) }
        }
      }
    }
  }

  // Modals
  if (quickEntryMode != null && workspace != null) {
    QuickEntryDialog(
      initialMode = quickEntryMode!!,
      accounts = workspace!!.accounts,
      categories = workspace!!.categories,
      onDismiss = { quickEntryMode = null },
      onSubmit = { payload ->
        quickEntryMode = null
        runMutation(payload)
      },
    )
  }

  if (editingTx != null && workspace != null) {
    EditTxDialog(
      tx = editingTx!!,
      categories = workspace!!.categories,
      onDismiss = { editingTx = null },
      onSave = { payload ->
        editingTx = null
        runMutation(payload)
      },
      onDelete = {
        val id = editingTx!!.id
        editingTx = null
        runMutation(JSONObject().put("action", "delete_tx").put("id", id))
      },
    )
  }

  if (addDebtMode != null && workspace != null) {
    AddDebtDialog(
      isReceivable = addDebtMode!!,
      accounts = workspace!!.accounts,
      onDismiss = { addDebtMode = null },
      onSubmit = { payload ->
        addDebtMode = null
        runMutation(payload)
      },
    )
  }

  if (telegramItem != null) {
    TelegramReminderDialog(
      item = telegramItem!!,
      onDismiss = { telegramItem = null },
      onCopied = { showToast(it) },
    )
  }
}

@Composable
private fun PillChip(label: String, selected: Boolean, onClick: () -> Unit) {
  val colors = LocalFinColors.current
  Box(
    modifier = Modifier
      .clip(RoundedCornerShape(999.dp))
      .background(if (selected) colors.panel else colors.card)
      .border(1.dp, if (selected) colors.panel else colors.border, RoundedCornerShape(999.dp))
      .clickable(onClick = onClick)
      .padding(horizontal = 12.dp, vertical = 6.dp),
  ) {
    Text(
      text = label,
      fontSize = 12.sp,
      fontWeight = FontWeight.Medium,
      color = if (selected) Color.White else colors.onSurfaceVariant,
      maxLines = 1,
      overflow = TextOverflow.Ellipsis,
    )
  }
}

@Composable
private fun SyncLogCard(entry: SyncLogEntry) {
  val colors = LocalFinColors.current
  val fmt = remember { SimpleDateFormat("MMM d, HH:mm", Locale.US) }
  FinCard {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
      Text("${entry.provider.uppercase(Locale.US)} · ${entry.sender}", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = colors.onSurface)
      Text(
        entry.status.uppercase(Locale.US),
        fontSize = 10.sp,
        fontFamily = FontFamily.Monospace,
        color = if (entry.status == "error") colors.feeColor else if (entry.status == "imported") colors.inColor else colors.onSurfaceVariant,
      )
    }
    Text(entry.summary, fontSize = 12.sp, color = colors.onSurfaceVariant)
    Text(fmt.format(Date(entry.timestampMillis)), fontSize = 10.sp, color = colors.onSurfaceVariant)
  }
}
