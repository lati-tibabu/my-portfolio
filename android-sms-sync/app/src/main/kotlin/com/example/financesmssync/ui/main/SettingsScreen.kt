package com.example.financesmssync.ui.main

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.example.financesmssync.data.AuthSessionStore
import com.example.financesmssync.data.FinanceWorkspaceData
import com.example.financesmssync.ui.components.BankLogo
import com.example.financesmssync.data.SyncKeyManager
import com.example.financesmssync.security.AppLockManager
import com.example.financesmssync.sms.BankProvider
import com.example.financesmssync.sms.SmsInboxScanner
import com.example.financesmssync.sms.SmsSyncWorker
import com.example.financesmssync.sms.SyncStorage
import com.example.financesmssync.ui.components.ButtonShape
import com.example.financesmssync.ui.components.Group
import com.example.financesmssync.ui.components.Hairline
import com.example.financesmssync.ui.components.Kicker
import com.example.financesmssync.ui.components.ListRow
import com.example.financesmssync.ui.components.Section
import com.example.financesmssync.ui.components.Segmented
import com.example.financesmssync.ui.components.SwitchRow
import com.example.financesmssync.ui.theme.LocalFinColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private val SMS_PERMISSIONS = arrayOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun SettingsScreen(
  snackbar: SnackbarHostState,
  showMessage: (String) -> Unit,
  onBack: () -> Unit,
  onLockNow: () -> Unit,
  onSignedOut: () -> Unit,
  onThemeChanged: (String) -> Unit,
) {
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val colors = LocalFinColors.current

  var settings by remember { mutableStateOf(SyncStorage.loadSettings(context)) }
  var serverUrl by remember { mutableStateOf(settings.serverUrl) }
  var connected by remember { mutableStateOf(SyncStorage.loadSyncKey(context).token.isNotBlank()) }
  var busy by remember { mutableStateOf(false) }
  var pendingCount by remember { mutableStateOf(SyncStorage.loadPending(context).size) }
  var logs by remember { mutableStateOf(SyncStorage.loadLogs(context)) }

  fun granted() = SMS_PERMISSIONS.all { ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED }
  var smsGranted by remember { mutableStateOf(granted()) }
  val permLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
    smsGranted = granted()
    showMessage(if (smsGranted) "SMS permissions granted." else "Allow SMS permissions for auto-sync.")
  }

  var hasCustomPin by remember { mutableStateOf(AppLockManager.hasCustomPin(context)) }
  var biometricEnabled by remember { mutableStateOf(AppLockManager.isBiometricEnabled(context)) }
  var lockTimeoutMs by remember { mutableStateOf(AppLockManager.getLockTimeoutMs(context)) }
  var newPin by remember { mutableStateOf("") }
  var themeMode by remember { mutableStateOf(AuthSessionStore.getThemeMode(context)) }
  val session = remember { AuthSessionStore.load(context) }
  // For the bank logos: taken from the last synced workspace.
  val accounts = remember {
    AuthSessionStore.loadCache(context)?.let { FinanceWorkspaceData.fromJson(it) }?.accounts.orEmpty()
  }
  val timeFormat = remember { SimpleDateFormat("MMM d, HH:mm", Locale.US) }

  fun save(next: com.example.financesmssync.sms.SyncSettings = settings.copy(serverUrl = serverUrl)) {
    val clean = next.copy(serverUrl = next.normalizedUrl)
    settings = clean
    serverUrl = clean.serverUrl
    SyncStorage.saveSettings(context, clean)
  }

  fun connect() {
    scope.launch {
      busy = true
      val problem = withContext(Dispatchers.IO) { SyncKeyManager.ensure(context) }
      busy = false
      connected = SyncStorage.loadSyncKey(context).token.isNotBlank()
      showMessage(problem ?: "Phone connected.")
    }
  }

  fun scanToday(bank: BankProvider) {
    save()
    scope.launch {
      val n = withContext(Dispatchers.IO) { SmsInboxScanner.scanToday(context, bank) }
      showMessage(if (n > 0) "Queued $n ${bank.label} SMS." else "No new ${bank.label} SMS today.")
    }
  }

  LaunchedEffect(Unit) {
    while (true) {
      delay(2500)
      pendingCount = SyncStorage.loadPending(context).size
      logs = SyncStorage.loadLogs(context)
      connected = SyncStorage.loadSyncKey(context).token.isNotBlank()
    }
  }

  Scaffold(
    containerColor = colors.surface,
    snackbarHost = { SnackbarHost(snackbar) },
    topBar = {
      TopAppBar(
        title = { Text("Settings") },
        navigationIcon = {
          IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back") }
        },
      )
    },
  ) { padding ->
    LazyColumn(
      modifier = Modifier.fillMaxSize().padding(padding),
      contentPadding = PaddingValues(16.dp),
      verticalArrangement = Arrangement.spacedBy(20.dp),
    ) {
      item("sms") {
        Section("Bank SMS") {
          SwitchRow(
            "Sync new messages",
            settings.enabled,
            { save(settings.copy(enabled = it)) },
            detail = if (pendingCount > 0) "$pendingCount waiting to upload" else "Up to date",
          )
          Hairline()
          BankProvider.entries.forEach { bank ->
            val enabled = settings.isProviderEnabled(bank)
            fun setEnabled(on: Boolean) = save(
              when (bank) {
                BankProvider.TELEBIRR -> settings.copy(telebirrEnabled = on)
                BankProvider.CBE -> settings.copy(cbeEnabled = on)
                BankProvider.SIINQEE -> settings.copy(siinqeeEnabled = on)
              },
            )
            val account = accounts.find { it.slug.contains(bank.key, true) || it.name.contains(bank.key, true) }
            ListRow(
              bank.label,
              onClick = { setEnabled(!enabled) },
              leading = { BankLogo(account?.logoUrl, bank.label) },
            ) {
              if (enabled && smsGranted && connected) {
                TextButton(onClick = { scanToday(bank) }) { Text("Scan today") }
              }
              Switch(checked = enabled, onCheckedChange = ::setEnabled)
            }
            Hairline()
          }
          if (!smsGranted) {
            ListRow("Allow SMS access", detail = "Required to read bank messages", onClick = { permLauncher.launch(SMS_PERMISSIONS) }) {
              Text("Allow")
            }
          } else {
            val canScan = connected
            ListRow(
              "Scan the last 30 days",
              detail = if (canScan) "Queue older bank messages" else "Connect this phone first",
              onClick = if (!canScan) null else {
                {
                  save()
                  scope.launch {
                    val n = withContext(Dispatchers.IO) { SmsInboxScanner.scanAndQueue(context, 30) }
                    showMessage(if (n > 0) "Queued $n SMS." else "No new bank SMS.")
                  }
                }
              },
            )
          }
          if (pendingCount > 0) {
            Hairline()
            ListRow("Retry upload", onClick = { SmsSyncWorker.enqueue(context); showMessage("Retrying $pendingCount SMS…") })
          }
        }
      }

      item("server") {
        Section("Connection") {
          ListRow(
            if (connected) "Phone connected" else "Phone not connected",
            detail = if (connected) "The sync key renews itself every week" else "Sign in again if this does not work",
            onClick = if (connected || busy) null else ::connect,
          ) {
            if (!connected) Text(if (busy) "Connecting…" else "Connect")
          }
          Hairline()
          Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            OutlinedTextField(
              value = serverUrl,
              onValueChange = { serverUrl = it },
              label = { Text("Server URL") },
              singleLine = true,
              shape = ButtonShape,
              modifier = Modifier.fillMaxWidth(),
            )
            Button(onClick = { save(); connect() }, shape = ButtonShape) { Text("Save") }
          }
        }
      }

      item("security") {
        Section("Security") {
          SwitchRow("Fingerprint or device lock", biometricEnabled, {
            biometricEnabled = it
            AppLockManager.setBiometricEnabled(context, it)
          })
          Hairline()
          Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Kicker("Lock after leaving the app")
            Segmented(listOf(0L to "At once", 15_000L to "15 s", 60_000L to "1 min", 300_000L to "5 min"), lockTimeoutMs) {
              lockTimeoutMs = it
              AppLockManager.setLockTimeoutMs(context, it)
            }
          }
          Hairline()
          Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
              value = newPin,
              onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) newPin = it },
              label = { Text(if (hasCustomPin) "New PIN, 4 to 6 digits" else "Set a PIN, 4 to 6 digits") },
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
              visualTransformation = PasswordVisualTransformation(),
              singleLine = true,
              shape = ButtonShape,
              modifier = Modifier.fillMaxWidth(),
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
              Button(
                enabled = newPin.length >= 4,
                shape = ButtonShape,
                onClick = {
                  AppLockManager.setCustomPin(context, newPin)
                  hasCustomPin = true
                  newPin = ""
                  showMessage("PIN updated.")
                },
              ) { Text("Save PIN") }
              if (hasCustomPin && AppLockManager.canUseDeviceAuth(context)) {
                TextButton(onClick = {
                  AppLockManager.clearCustomPin(context)
                  hasCustomPin = false
                  showMessage("PIN removed.")
                }) { Text("Remove PIN") }
              }
            }
          }
          Hairline()
          ListRow("Lock now", onClick = onLockNow)
        }
      }

      item("appearance") {
        Section("Appearance") {
          Column(Modifier.padding(16.dp)) {
            Segmented(listOf("system" to "System", "light" to "Light", "dark" to "Dark"), themeMode) {
              themeMode = it
              AuthSessionStore.setThemeMode(context, it)
              onThemeChanged(it)
            }
          }
        }
      }

      item("account") {
        Section("Account") {
          ListRow(session.email.ifBlank { "Admin" }, detail = "Signed in for ${session.daysRemaining} more day(s)")
          Hairline()
          Row(Modifier.padding(horizontal = 4.dp)) {
            TextButton(
              enabled = !busy,
              onClick = {
                busy = true
                scope.launch {
                  // Revoke first, while this phone still holds the key.
                  withContext(Dispatchers.IO) { SyncKeyManager.revoke(context) }
                  AuthSessionStore.signOut(context)
                  onSignedOut()
                }
              },
            ) { Text("Sign out", color = colors.feeColor) }
          }
        }
      }

      if (logs.isNotEmpty()) {
        item("log") {
          Section("Sync log", action = { TextButton(onClick = { SyncStorage.clearLogs(context); logs = emptyList() }) { Text("Clear") } }) {
            logs.take(25).forEachIndexed { i, entry ->
              if (i > 0) Hairline()
              ListRow(
                "${entry.provider.uppercase(Locale.US)} · ${entry.status}",
                detail = "${entry.summary}\n${timeFormat.format(Date(entry.timestampMillis))}",
                detailColor = if (entry.status == "error") colors.feeColor else null,
              )
            }
          }
        }
      }
    }
  }
}
