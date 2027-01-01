package com.example.financesmssync.ui.main

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material.icons.automirrored.outlined.ReceiptLong
import androidx.compose.material.icons.filled.EventNote
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.outlined.EventNote
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Sms
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.ArrowDropDown
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FloatingActionButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.navigation3.runtime.NavKey
import com.example.financesmssync.data.AuthSessionStore
import com.example.financesmssync.data.FinanceApi
import com.example.financesmssync.data.FinanceWorkspaceData
import com.example.financesmssync.data.MobileReceivable
import com.example.financesmssync.data.MobileTx
import com.example.financesmssync.data.SyncKeyManager
import com.example.financesmssync.sms.BankProvider
import com.example.financesmssync.sms.SmsSyncWorker
import com.example.financesmssync.sms.SyncSettings
import com.example.financesmssync.sms.SyncStorage
import com.example.financesmssync.ui.components.EmptyState
import com.example.financesmssync.ui.components.Hairline
import com.example.financesmssync.ui.finance.AddDebtSheet
import com.example.financesmssync.ui.finance.EditTxSheet
import com.example.financesmssync.ui.finance.QuickEntrySheet
import com.example.financesmssync.ui.finance.TelegramReminderSheet
import com.example.financesmssync.ui.finance.formatMonthShort
import com.example.financesmssync.ui.theme.LocalFinColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

private enum class Tab(val label: String, val icon: ImageVector, val selectedIcon: ImageVector) {
  HOME("Home", Icons.Outlined.Home, Icons.Filled.Home),
  ACTIVITY("Activity", Icons.AutoMirrored.Outlined.ReceiptLong, Icons.AutoMirrored.Filled.ReceiptLong),
  PLAN("Plan", Icons.Outlined.EventNote, Icons.Filled.EventNote),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MainScreen(
  onItemClick: (NavKey) -> Unit,
  onLockNow: () -> Unit = {},
  onSignedOut: () -> Unit = {},
  onThemeChanged: (String) -> Unit = {},
  modifier: Modifier = Modifier,
) {
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val colors = LocalFinColors.current
  val snackbar = remember { SnackbarHostState() }

  var tab by rememberSaveable { mutableStateOf(Tab.HOME) }
  var showSettings by rememberSaveable { mutableStateOf(false) }
  var showSync by rememberSaveable { mutableStateOf(false) }
  var syncBank by rememberSaveable { mutableStateOf<BankProvider?>(null) }
  var planSection by rememberSaveable { mutableStateOf("owed") }
  var byDay by rememberSaveable { mutableStateOf(false) }
  var searchQuery by rememberSaveable { mutableStateOf("") }
  var filter by rememberSaveable { mutableStateOf("all") }

  var workspace by remember {
    mutableStateOf(AuthSessionStore.loadCache(context)?.let { FinanceWorkspaceData.fromJson(it) })
  }
  var selectedMonth by remember { mutableStateOf(workspace?.month) }
  var selectedAccountId by remember { mutableStateOf(workspace?.selectedAccountId) }
  var hideBalances by remember { mutableStateOf(SyncStorage.loadHideBalances(context)) }
  var refreshing by remember { mutableStateOf(false) }
  var pendingCount by remember { mutableStateOf(SyncStorage.loadPending(context).size) }

  var quickEntry by remember { mutableStateOf(false) }
  var editingTx by remember { mutableStateOf<MobileTx?>(null) }
  var addDebtMode by remember { mutableStateOf<Boolean?>(null) } // true=receivable, false=payable
  var remindItem by remember { mutableStateOf<MobileReceivable?>(null) }

  // Each tab keeps its own scroll position.
  val listStates = listOf(rememberLazyListState(), rememberLazyListState(), rememberLazyListState())

  fun baseOrigin() = SyncStorage.loadSettings(context).normalizedUrl.ifBlank { SyncSettings.DEFAULT_SERVER_URL }

  fun showMessage(msg: String) {
    scope.launch {
      snackbar.currentSnackbarData?.dismiss()
      snackbar.showSnackbar(msg)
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
        showMessage(res.message)
      }
    }
  }

  fun runMutation(payload: JSONObject) {
    refreshing = true
    scope.launch {
      val res = withContext(Dispatchers.IO) {
        FinanceApi.postAction(context, baseOrigin(), payload)
      }
      showMessage(res.message)
      if (res.ok) fetchData(silent = true) else refreshing = false
    }
  }

  fun toggleAccount(id: String) = fetchData(acctId = if (selectedAccountId == id) null else id)

  LaunchedEffect(Unit) {
    // Connect this phone for SMS upload, then send anything already queued.
    launch(Dispatchers.IO) {
      if (SyncKeyManager.ensure(context) == null && SyncStorage.loadPending(context).isNotEmpty()) {
        SmsSyncWorker.enqueue(context)
      }
    }
    fetchData(silent = workspace != null)
    while (true) {
      pendingCount = SyncStorage.loadPending(context).size
      delay(2500)
    }
  }

  BackHandler(enabled = showSync || showSettings || tab != Tab.HOME) {
    if (showSync) showSync = false else if (showSettings) showSettings = false else tab = Tab.HOME
  }

  if (showSync) {
    SyncScreen(
      initialBank = syncBank,
      snackbar = snackbar,
      showMessage = ::showMessage,
      onBack = {
        showSync = false
        fetchData(silent = true)
      },
    )
    return
  }

  if (showSettings) {
    SettingsScreen(
      snackbar = snackbar,
      showMessage = ::showMessage,
      onBack = { showSettings = false },
      onLockNow = onLockNow,
      onSignedOut = onSignedOut,
      onThemeChanged = onThemeChanged,
      onSync = {
        syncBank = it
        showSync = true
      },
    )
    return
  }

  val data = workspace
  val listState = listStates[tab.ordinal]

  Scaffold(
    modifier = modifier.fillMaxSize(),
    containerColor = colors.surface,
    snackbarHost = { SnackbarHost(snackbar) },
    topBar = {
      TopAppBar(
        colors = TopAppBarDefaults.topAppBarColors(containerColor = colors.surface),
        title = { Text(tab.label, style = MaterialTheme.typography.headlineMedium) },
        actions = {
          if (data != null && tab != Tab.PLAN) {
            MonthMenu(data.month, data.availableMonths) { fetchData(month = it) }
          }
          IconButton(onClick = {
            syncBank = null
            showSync = true
          }) {
            Icon(Icons.Outlined.Sms, contentDescription = "Import SMS")
          }
          IconButton(onClick = { showSettings = true }) {
            BadgedBox(badge = { if (pendingCount > 0) Badge { Text("$pendingCount") } }) {
              Icon(
                Icons.Outlined.Settings,
                contentDescription = if (pendingCount > 0) "Settings, $pendingCount SMS waiting" else "Settings",
              )
            }
          }
        },
      )
    },
    floatingActionButton = {
      if (data != null) {
        val debt = tab == Tab.PLAN && (planSection == "owed" || planSection == "iowe")
        if (tab != Tab.PLAN || debt) {
          ExtendedFloatingActionButton(
            text = { Text("Add") },
            icon = { Icon(Icons.Rounded.Add, contentDescription = null) },
            expanded = !listState.canScrollBackward,
            onClick = { if (debt) addDebtMode = planSection == "owed" else quickEntry = true },
            containerColor = MaterialTheme.colorScheme.primary,
            contentColor = MaterialTheme.colorScheme.onPrimary,
            elevation = FloatingActionButtonDefaults.elevation(0.dp, 0.dp, 0.dp, 0.dp),
          )
        }
      }
    },
    bottomBar = {
      Column {
        Hairline()
        NavigationBar(containerColor = colors.surface, tonalElevation = 0.dp) {
          Tab.entries.forEach { t ->
            val selected = tab == t
            NavigationBarItem(
              selected = selected,
              onClick = {
                // Tapping the current tab again returns to the top.
                if (selected) scope.launch { listStates[t.ordinal].animateScrollToItem(0) } else tab = t
              },
              icon = { Icon(if (selected) t.selectedIcon else t.icon, contentDescription = null) },
              label = { Text(t.label) },
              colors = NavigationBarItemDefaults.colors(
                selectedIconColor = MaterialTheme.colorScheme.onPrimary,
                selectedTextColor = colors.onSurface,
                indicatorColor = MaterialTheme.colorScheme.primary,
                unselectedIconColor = colors.onSurfaceVariant,
                unselectedTextColor = colors.onSurfaceVariant,
              ),
            )
          }
        }
      }
    },
  ) { innerPadding ->
    PullToRefreshBox(
      isRefreshing = refreshing,
      onRefresh = { fetchData() },
      modifier = Modifier.fillMaxSize().padding(innerPadding),
    ) {
      LazyColumn(
        state = listState,
        modifier = Modifier.fillMaxSize(),
        // Bottom space keeps the last row clear of the Add button.
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
      ) {
        if (data == null) {
          item {
            if (refreshing) EmptyState("Loading", "Fetching your finances…")
            else EmptyState("Nothing to show", "Check your connection, then pull down to retry.")
          }
        } else when (tab) {
          Tab.HOME -> homeTab(
            data = data,
            hideBalances = hideBalances,
            onTogglePrivacy = {
              hideBalances = !hideBalances
              SyncStorage.saveHideBalances(context, hideBalances)
            },
            onSelectAccount = ::toggleAccount,
            onEditTx = { editingTx = it },
            onShowActivity = { q, f ->
              searchQuery = q
              filter = f
              byDay = false
              tab = Tab.ACTIVITY
            },
          )
          Tab.ACTIVITY -> activityTab(
            data = data,
            hideBalances = hideBalances,
            byDay = byDay,
            onByDayChange = { byDay = it },
            query = searchQuery,
            onQueryChange = { searchQuery = it },
            filter = filter,
            onFilterChange = { filter = it },
            onSelectAccount = ::toggleAccount,
            onEditTx = { editingTx = it },
          )
          Tab.PLAN -> planTab(
            data = data,
            hideBalances = hideBalances,
            section = planSection,
            onSectionChange = { planSection = it },
            onRemind = { remindItem = it },
            onMutate = ::runMutation,
          )
        }
      }
    }
  }

  if (data != null) {
    if (quickEntry) {
      QuickEntrySheet(
        initialMode = "out",
        accounts = data.accounts,
        categories = data.categories,
        onDismiss = { quickEntry = false },
        onSubmit = {
          quickEntry = false
          runMutation(it)
        },
      )
    }
    editingTx?.let { tx ->
      EditTxSheet(
        tx = tx,
        categories = data.categories,
        onDismiss = { editingTx = null },
        onSave = {
          editingTx = null
          runMutation(it)
        },
        onDelete = {
          editingTx = null
          runMutation(JSONObject().put("action", "delete_tx").put("id", tx.id))
        },
      )
    }
    addDebtMode?.let { receivable ->
      AddDebtSheet(
        isReceivable = receivable,
        accounts = data.accounts,
        onDismiss = { addDebtMode = null },
        onSubmit = {
          addDebtMode = null
          runMutation(it)
        },
      )
    }
  }
  remindItem?.let { item ->
    TelegramReminderSheet(item = item, onDismiss = { remindItem = null }, onCopied = ::showMessage)
  }
}

@Composable
private fun MonthMenu(month: String, months: List<String>, onSelect: (String) -> Unit) {
  var open by remember { mutableStateOf(false) }
  androidx.compose.foundation.layout.Box {
    TextButton(onClick = { open = true }) {
      Text(formatMonthShort(month))
      Icon(Icons.Rounded.ArrowDropDown, contentDescription = "Change month")
    }
    DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
      months.forEach { m ->
        DropdownMenuItem(
          text = { Text(formatMonthShort(m)) },
          onClick = {
            open = false
            onSelect(m)
          },
        )
      }
    }
  }
}
