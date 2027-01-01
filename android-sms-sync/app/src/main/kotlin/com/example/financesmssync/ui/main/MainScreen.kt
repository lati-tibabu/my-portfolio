package com.example.financesmssync.ui.main

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.webkit.CookieManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.navigation3.runtime.NavKey
import com.example.financesmssync.security.AppLockManager
import com.example.financesmssync.sms.SmsInboxScanner
import com.example.financesmssync.sms.SmsSyncWorker
import com.example.financesmssync.sms.SyncApiClient
import com.example.financesmssync.sms.SyncLogEntry
import com.example.financesmssync.sms.SyncSettings
import com.example.financesmssync.sms.SyncStorage
import com.example.financesmssync.ui.theme.LocalFinColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private enum class OverlayMode { NONE, SYNC, SECURITY }

@SuppressLint("SetJavaScriptEnabled")
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun MainScreen(
  onItemClick: (NavKey) -> Unit,
  onLockNow: () -> Unit = {},
  modifier: Modifier = Modifier,
) {
  @Suppress("UNUSED_VARIABLE")
  val unused = onItemClick
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val colors = LocalFinColors.current

  var settings by remember { mutableStateOf(SyncStorage.loadSettings(context)) }
  var serverUrl by remember { mutableStateOf(settings.serverUrl) }
  var syncToken by remember { mutableStateOf(settings.syncToken) }
  var showToken by remember { mutableStateOf(false) }

  var overlay by remember { mutableStateOf(OverlayMode.NONE) }
  var webViewRef by remember { mutableStateOf<WebView?>(null) }
  var pageProgress by remember { mutableIntStateOf(0) }
  var currentUrl by remember { mutableStateOf("") }
  var toast by remember { mutableStateOf<String?>(null) }
  var busy by remember { mutableStateOf(false) }

  var pendingCount by remember { mutableIntStateOf(SyncStorage.loadPending(context).size) }
  var logs by remember { mutableStateOf(SyncStorage.loadLogs(context)) }

  // 14-day session status
  var isExpired by remember { mutableStateOf(SyncStorage.isSessionExpired(context)) }
  var daysLeft by remember { mutableIntStateOf(SyncStorage.sessionDaysRemaining(context)) }

  // SMS permissions
  var hasReceiveSms by remember {
    mutableStateOf(
      ContextCompat.checkSelfPermission(context, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED,
    )
  }
  var hasReadSms by remember {
    mutableStateOf(
      ContextCompat.checkSelfPermission(context, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED,
    )
  }

  val permissionLauncher = rememberLauncherForActivityResult(
    ActivityResultContracts.RequestMultiplePermissions(),
  ) { result ->
    hasReceiveSms = result[Manifest.permission.RECEIVE_SMS] == true ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED
    hasReadSms = result[Manifest.permission.READ_SMS] == true ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED
    toast = if (hasReceiveSms && hasReadSms) "SMS permissions granted." else "Grant SMS permissions to auto-sync."
  }

  // Native file picker for <input type="file"> (e.g. importing SMS .txt files inside WebView)
  var fileCallback by remember { mutableStateOf<ValueCallback<Array<Uri>>?>(null) }
  val filePickerLauncher = rememberLauncherForActivityResult(
    ActivityResultContracts.OpenMultipleDocuments(),
  ) { uris ->
    fileCallback?.onReceiveValue(if (uris.isNotEmpty()) uris.toTypedArray() else null)
    fileCallback = null
  }

  // Security settings
  var hasCustomPin by remember { mutableStateOf(AppLockManager.hasCustomPin(context)) }
  var biometricEnabled by remember { mutableStateOf(AppLockManager.isBiometricEnabled(context)) }
  var lockTimeoutMs by remember { mutableStateOf(AppLockManager.getLockTimeoutMs(context)) }
  var newPinInput by remember { mutableStateOf("") }

  fun baseOrigin(): String {
    val raw = settings.normalizedUrl.ifBlank { SyncSettings.DEFAULT_SERVER_URL }
    // Avoid 307 redirect from apex latitibabu.com -> www.latitibabu.com
    return if (raw.equals("https://latitibabu.com", ignoreCase = true) || raw.equals("http://latitibabu.com", ignoreCase = true)) {
      "https://www.latitibabu.com"
    } else {
      raw
    }
  }
  fun financeUrl(): String = "${baseOrigin()}/personal/finance"
  fun adminLoginUrl(): String = "${baseOrigin()}/admin"

  fun isSameAppHost(host: String): Boolean {
    val h = host.lowercase().removePrefix("www.")
    val appH = (Uri.parse(baseOrigin()).host?.lowercase() ?: "").removePrefix("www.")
    if (h.isBlank() || appH.isBlank()) return false
    return h == appH || h.endsWith(".$appH")
  }

  fun clearAdminSession() {
    CookieManager.getInstance().removeAllCookies(null)
    CookieManager.getInstance().flush()
    SyncStorage.markAdminSignedIn(context, false)
    isExpired = true
    daysLeft = 0
    webViewRef?.loadUrl(adminLoginUrl())
    toast = "Signed out — please sign in with your admin account."
  }

  fun hasSupabaseAuthCookie(url: String): Boolean {
    val cm = CookieManager.getInstance()
    val candidates = listOf(url, currentUrl, baseOrigin(), "https://www.latitibabu.com", "https://latitibabu.com")
    return candidates.any { target ->
      if (target.isBlank()) return@any false
      val cookie = cm.getCookie(target) ?: return@any false
      cookie.contains("sb-") && cookie.contains("auth-token")
    }
  }

  fun saveSettings(next: SyncSettings = settings.copy(serverUrl = serverUrl, syncToken = syncToken)) {
    val clean = next.copy(serverUrl = next.normalizedUrl, syncToken = next.syncToken.trim())
    settings = clean
    serverUrl = clean.serverUrl
    syncToken = clean.syncToken
    SyncStorage.saveSettings(context, clean)
  }

  LaunchedEffect(Unit) {
    // Enforce 14-day session expiration automatically on launch
    if (SyncStorage.isAdminSignedIn(context) && SyncStorage.isSessionExpired(context)) {
      clearAdminSession()
      toast = "Your 14-day session expired. Please sign in again."
    }
    while (true) {
      pendingCount = SyncStorage.loadPending(context).size
      logs = SyncStorage.loadLogs(context)
      // Detect client-side SPA login on /admin (no full page reload needed)
      if (isExpired && hasSupabaseAuthCookie(baseOrigin())) {
        CookieManager.getInstance().flush()
        SyncStorage.markAdminSignedIn(context, true)
        isExpired = false
        daysLeft = 14
        toast = "Signed in — session kept for 14 days."
        if ((Uri.parse(currentUrl).path?.trimEnd('/') ?: "") == "/admin") {
          webViewRef?.loadUrl(financeUrl())
        }
      }
      daysLeft = SyncStorage.sessionDaysRemaining(context)
      delay(2000)
    }
  }

  // Handle Android back button naturally
  BackHandler(enabled = overlay != OverlayMode.NONE || (webViewRef?.canGoBack() == true)) {
    when {
      overlay != OverlayMode.NONE -> overlay = OverlayMode.NONE
      webViewRef?.canGoBack() == true -> webViewRef?.goBack()
    }
  }

  val startUrl = remember(isExpired, settings.normalizedUrl) {
    if (isExpired) adminLoginUrl() else financeUrl()
  }

  Column(
    modifier = modifier
      .fillMaxSize()
      .background(colors.panel)
      .safeDrawingPadding(),
  ) {
    // Compact native top bar (exact Personal Finance monochrome panel)
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .background(colors.panel)
        .padding(horizontal = 10.dp, vertical = 6.dp),
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
      BarPill(
        label = "Finance",
        active = overlay == OverlayMode.NONE && currentUrl.contains("/personal/finance"),
        onClick = {
          overlay = OverlayMode.NONE
          val target = if (SyncStorage.isSessionExpired(context)) adminLoginUrl() else financeUrl()
          webViewRef?.loadUrl(target)
        },
      )
      BarPill(
        label = "↻",
        active = false,
        onClick = {
          overlay = OverlayMode.NONE
          webViewRef?.reload()
        },
      )
      Spacer(modifier = Modifier.weight(1f))
      BarPill(
        label = if (pendingCount > 0) "SMS ($pendingCount)" else "SMS",
        active = overlay == OverlayMode.SYNC,
        accent = if (pendingCount > 0) colors.outColor else null,
        onClick = { overlay = if (overlay == OverlayMode.SYNC) OverlayMode.NONE else OverlayMode.SYNC },
      )
      BarPill(
        label = if (daysLeft > 0) "${daysLeft}d" else "PIN",
        active = overlay == OverlayMode.SECURITY,
        onClick = { overlay = if (overlay == OverlayMode.SECURITY) OverlayMode.NONE else OverlayMode.SECURITY },
      )
      BarPill(
        label = "Lock",
        active = false,
        onClick = onLockNow,
      )
    }

    if (pageProgress in 1..99 && overlay == OverlayMode.NONE) {
      LinearProgressIndicator(
        progress = { pageProgress / 100f },
        color = colors.inColor,
        trackColor = colors.panel,
        modifier = Modifier
          .fillMaxWidth()
          .height(2.dp),
      )
    }

    if (toast != null) {
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .background(colors.inColor)
          .padding(horizontal = 12.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Text(toast.orEmpty(), color = Color.White, fontSize = 12.sp, modifier = Modifier.weight(1f))
        Text(
          "OK",
          color = Color.White,
          fontSize = 11.sp,
          fontWeight = FontWeight.Bold,
          modifier = Modifier.clickable { toast = null }.padding(start = 8.dp),
        )
      }
    }

    // Main content: Full Web Personal Finance UI OR compact native Sync/Security sheet
    Box(
      modifier = Modifier
        .weight(1f)
        .fillMaxWidth()
        .background(colors.surface),
    ) {
      // Keep WebView mounted so switching to SMS/Security never loses scroll/state!
      AndroidView(
        modifier = Modifier.fillMaxSize(),
        factory = { ctx ->
          val cm = CookieManager.getInstance()
          cm.setAcceptCookie(true)

          WebView(ctx).apply {
            cm.setAcceptThirdPartyCookies(this, true)
            this.settings.apply {
              javaScriptEnabled = true
              domStorageEnabled = true
              databaseEnabled = true
              useWideViewPort = true
              loadWithOverviewMode = true
              allowFileAccess = false
              cacheMode = WebSettings.LOAD_DEFAULT
              mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            }

            webChromeClient = object : WebChromeClient() {
              override fun onProgressChanged(view: WebView?, newProgress: Int) {
                pageProgress = newProgress
              }

              override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?,
              ): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = filePathCallback
                filePickerLauncher.launch(arrayOf("text/plain", "*/*"))
                return true
              }
            }

            webViewClient = object : WebViewClient() {
              override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?,
              ): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase() ?: return false
                val host = uri.host?.lowercase() ?: ""

                // Open Telegram reminders (t.me / tg:), mailto:, tel:, and truly external sites natively
                if (
                  scheme == "tg" ||
                  scheme == "mailto" ||
                  scheme == "tel" ||
                  host == "t.me" ||
                  host == "telegram.me" ||
                  (scheme in listOf("http", "https") && !isSameAppHost(host))
                ) {
                  runCatching {
                    ctx.startActivity(Intent(Intent.ACTION_VIEW, uri))
                  }
                  return true
                }
                return false
              }

              override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                val safeUrl = url ?: return
                currentUrl = safeUrl
                CookieManager.getInstance().flush()

                // Auto-detect successful Portfolio Admin sign-in and start the 14-day session clock!
                if (hasSupabaseAuthCookie(safeUrl)) {
                  if (!SyncStorage.isAdminSignedIn(ctx) || SyncStorage.isSessionExpired(ctx)) {
                    SyncStorage.markAdminSignedIn(ctx, true)
                    isExpired = false
                    daysLeft = 14
                    toast = "Signed in — session kept for 14 days."
                  }
                  // Automatically jump straight to /personal/finance after signing in at /admin
                  val path = Uri.parse(safeUrl).path?.trimEnd('/') ?: ""
                  if (path == "/admin") {
                    view?.loadUrl(financeUrl())
                  }
                }
              }
            }

            webViewRef = this
            loadUrl(startUrl)
          }
        },
      )

      // Overlay: SMS Sync Settings & Log
      if (overlay == OverlayMode.SYNC) {
        LazyColumn(
          modifier = Modifier
            .fillMaxSize()
            .background(colors.surface)
            .padding(16.dp),
          verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
          item {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically,
            ) {
              Text("SMS Auto-Sync", fontSize = 20.sp, fontWeight = FontWeight.SemiBold, color = colors.onSurface)
              TextButton(onClick = { overlay = OverlayMode.NONE }) {
                Text("Back to Finance", color = colors.onSurface)
              }
            }
          }

          if (!hasReceiveSms || !hasReadSms) {
            item {
              SheetCard(borderColor = colors.heldColor) {
                Text("SMS permissions required", fontWeight = FontWeight.SemiBold, color = colors.onSurface)
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                  "Allow receiving & reading telebirr, CBE, and Siinqee alerts.",
                  fontSize = 12.sp,
                  color = colors.onSurfaceVariant,
                )
                Spacer(modifier = Modifier.height(8.dp))
                Button(
                  onClick = {
                    permissionLauncher.launch(arrayOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS))
                  },
                  colors = ButtonDefaults.buttonColors(containerColor = colors.panel, contentColor = Color.White),
                  shape = RoundedCornerShape(10.dp),
                ) {
                  Text("Grant SMS permissions")
                }
              }
            }
          }

          item {
            SheetCard {
              Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
              ) {
                Column(modifier = Modifier.weight(1f)) {
                  Text("Live background listener", fontWeight = FontWeight.SemiBold, color = colors.onSurface)
                  Text(
                    if (pendingCount > 0) "$pendingCount SMS queued for retry" else "Syncs telebirr, CBE & Siinqee automatically",
                    fontSize = 12.sp,
                    color = colors.onSurfaceVariant,
                  )
                }
                Switch(
                  checked = settings.enabled,
                  onCheckedChange = { saveSettings(settings.copy(enabled = it)) },
                )
              }

              Spacer(modifier = Modifier.height(10.dp))
              OutlinedTextField(
                value = serverUrl,
                onValueChange = { serverUrl = it },
                label = { Text("Server URL") },
                placeholder = { Text("https://latitibabu.com") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
              )
              Spacer(modifier = Modifier.height(8.dp))
              OutlinedTextField(
                value = syncToken,
                onValueChange = { syncToken = it },
                label = { Text("FINANCE_SMS_SYNC_TOKEN") },
                singleLine = true,
                visualTransformation = if (showToken) VisualTransformation.None else PasswordVisualTransformation(),
                trailingIcon = {
                  TextButton(onClick = { showToken = !showToken }) { Text(if (showToken) "Hide" else "Show") }
                },
                modifier = Modifier.fillMaxWidth(),
              )

              Spacer(modifier = Modifier.height(8.dp))
              FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SheetChip("telebirr", settings.telebirrEnabled) {
                  saveSettings(settings.copy(telebirrEnabled = !settings.telebirrEnabled))
                }
                SheetChip("CBE", settings.cbeEnabled) {
                  saveSettings(settings.copy(cbeEnabled = !settings.cbeEnabled))
                }
                SheetChip("Siinqee", settings.siinqeeEnabled) {
                  saveSettings(settings.copy(siinqeeEnabled = !settings.siinqeeEnabled))
                }
              }

              Spacer(modifier = Modifier.height(10.dp))
              FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                  enabled = !busy,
                  onClick = {
                    saveSettings()
                    busy = true
                    scope.launch {
                      val res = withContext(Dispatchers.IO) {
                        SyncApiClient.fetchSnapshot(settings.normalizedUrl, settings.syncToken)
                      }
                      busy = false
                      toast = if (res.ok) "Saved & connected!" else "Error: ${res.summary}"
                    }
                  },
                  colors = ButtonDefaults.buttonColors(containerColor = colors.panel, contentColor = Color.White),
                  shape = RoundedCornerShape(10.dp),
                ) {
                  Text("Save & Test")
                }
                OutlinedButton(
                  enabled = !busy && hasReadSms && syncToken.isNotBlank(),
                  onClick = {
                    saveSettings()
                    busy = true
                    scope.launch {
                      val q = withContext(Dispatchers.IO) { SmsInboxScanner.scanAndQueue(context, 30) }
                      busy = false
                      toast = if (q > 0) "Queued $q SMS from last 30 days." else "No new bank SMS found."
                    }
                  },
                  shape = RoundedCornerShape(10.dp),
                ) {
                  Text("Scan 30d")
                }
                if (pendingCount > 0) {
                  OutlinedButton(
                    onClick = {
                      SmsSyncWorker.enqueue(context)
                      toast = "Retrying $pendingCount queued SMS…"
                    },
                    shape = RoundedCornerShape(10.dp),
                  ) {
                    Text("Retry ($pendingCount)")
                  }
                }
              }
            }
          }

          item {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically,
            ) {
              Text("Recent SMS Log (${logs.size})", fontWeight = FontWeight.SemiBold, color = colors.onSurface)
              if (logs.isNotEmpty()) {
                TextButton(onClick = { SyncStorage.clearLogs(context); logs = emptyList() }) {
                  Text("Clear")
                }
              }
            }
          }
          items(logs, key = { it.id }) { entry ->
            SheetLogCard(entry)
          }
          item { Spacer(modifier = Modifier.height(20.dp)) }
        }
      }

      // Overlay: Security, 14-day Admin Session & PIN/Fingerprint
      if (overlay == OverlayMode.SECURITY) {
        LazyColumn(
          modifier = Modifier
            .fillMaxSize()
            .background(colors.surface)
            .padding(16.dp),
          verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
          item {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically,
            ) {
              Text("Security & Session", fontSize = 20.sp, fontWeight = FontWeight.SemiBold, color = colors.onSurface)
              TextButton(onClick = { overlay = OverlayMode.NONE }) {
                Text("Back to Finance", color = colors.onSurface)
              }
            }
          }

          item {
            SheetCard {
              Text("Portfolio Admin Session", fontWeight = FontWeight.SemiBold, color = colors.onSurface)
              Spacer(modifier = Modifier.height(4.dp))
              Text(
                text = if (daysLeft > 0) "Active · expires in $daysLeft day(s) (14-day window)" else "Not signed in — open Admin login",
                fontSize = 13.sp,
                color = colors.onSurfaceVariant,
              )
              Spacer(modifier = Modifier.height(10.dp))
              Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                  onClick = {
                    overlay = OverlayMode.NONE
                    webViewRef?.loadUrl(adminLoginUrl())
                  },
                  colors = ButtonDefaults.buttonColors(containerColor = colors.panel, contentColor = Color.White),
                  shape = RoundedCornerShape(10.dp),
                ) {
                  Text("Admin Login")
                }
                OutlinedButton(
                  onClick = {
                    overlay = OverlayMode.NONE
                    clearAdminSession()
                  },
                  shape = RoundedCornerShape(10.dp),
                ) {
                  Text("Sign out")
                }
              }
            }
          }

          item {
            SheetCard {
              Text("PIN & Fingerprint Lock", fontWeight = FontWeight.SemiBold, color = colors.onSurface)
              Spacer(modifier = Modifier.height(8.dp))
              Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
              ) {
                Column(modifier = Modifier.weight(1f)) {
                  Text("Fingerprint / Device PIN", fontWeight = FontWeight.Medium, fontSize = 14.sp, color = colors.onSurface)
                  Text("Unlock on launch & after leaving app.", fontSize = 12.sp, color = colors.onSurfaceVariant)
                }
                Switch(
                  checked = biometricEnabled,
                  onCheckedChange = {
                    biometricEnabled = it
                    AppLockManager.setBiometricEnabled(context, it)
                  },
                )
              }

              Spacer(modifier = Modifier.height(10.dp))
              HorizontalDivider(color = colors.border)
              Spacer(modifier = Modifier.height(10.dp))

              Text("Auto-lock after leaving", fontSize = 12.sp, color = colors.onSurfaceVariant)
              Spacer(modifier = Modifier.height(6.dp))
              FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(
                  AppLockManager.TIMEOUT_IMMEDIATE to "Immediate",
                  AppLockManager.TIMEOUT_15S to "15s",
                  AppLockManager.TIMEOUT_1M to "1 min",
                  AppLockManager.TIMEOUT_5M to "5 min",
                ).forEach { (ms, label) ->
                  SheetChip(label, lockTimeoutMs == ms) {
                    lockTimeoutMs = ms
                    AppLockManager.setLockTimeoutMs(context, ms)
                  }
                }
              }

              Spacer(modifier = Modifier.height(10.dp))
              HorizontalDivider(color = colors.border)
              Spacer(modifier = Modifier.height(10.dp))

              Text(
                if (hasCustomPin) "Change custom Finance PIN" else "Set custom 4–6 digit Finance PIN",
                fontWeight = FontWeight.Medium,
                fontSize = 13.sp,
                color = colors.onSurface,
              )
              Spacer(modifier = Modifier.height(6.dp))
              OutlinedTextField(
                value = newPinInput,
                onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) newPinInput = it },
                label = { Text("4–6 digits") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                visualTransformation = PasswordVisualTransformation(),
                modifier = Modifier.fillMaxWidth(),
              )
              Spacer(modifier = Modifier.height(8.dp))
              Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                  enabled = newPinInput.length >= 4,
                  onClick = {
                    AppLockManager.setCustomPin(context, newPinInput)
                    hasCustomPin = true
                    newPinInput = ""
                    toast = "Custom PIN saved."
                  },
                  colors = ButtonDefaults.buttonColors(containerColor = colors.panel, contentColor = Color.White),
                  shape = RoundedCornerShape(10.dp),
                ) {
                  Text("Save PIN")
                }
                if (hasCustomPin && AppLockManager.canUseDeviceAuth(context)) {
                  OutlinedButton(
                    onClick = {
                      AppLockManager.clearCustomPin(context)
                      hasCustomPin = false
                      toast = "Custom PIN removed (using device lock)."
                    },
                    shape = RoundedCornerShape(10.dp),
                  ) {
                    Text("Remove")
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

@Composable
private fun BarPill(
  label: String,
  active: Boolean,
  accent: Color? = null,
  onClick: () -> Unit,
) {
  Box(
    modifier = Modifier
      .clip(RoundedCornerShape(999.dp))
      .background(
        when {
          accent != null -> accent
          active -> Color(0x33FFFFFF)
          else -> Color(0x14FFFFFF)
        },
      )
      .border(1.dp, if (active) Color(0x66FFFFFF) else Color(0x24FFFFFF), RoundedCornerShape(999.dp))
      .clickable(onClick = onClick)
      .padding(horizontal = 11.dp, vertical = 6.dp),
  ) {
    Text(
      text = label,
      color = Color.White,
      fontSize = 11.sp,
      fontWeight = FontWeight.SemiBold,
    )
  }
}

@Composable
private fun SheetCard(
  borderColor: Color? = null,
  content: @Composable () -> Unit,
) {
  val colors = LocalFinColors.current
  Column(
    modifier = Modifier
      .fillMaxWidth()
      .clip(RoundedCornerShape(16.dp))
      .background(colors.card)
      .border(1.dp, borderColor ?: colors.border, RoundedCornerShape(16.dp))
      .padding(14.dp),
  ) {
    content()
  }
}

@Composable
private fun SheetChip(label: String, selected: Boolean, onClick: () -> Unit) {
  val colors = LocalFinColors.current
  Box(
    modifier = Modifier
      .clip(RoundedCornerShape(999.dp))
      .background(if (selected) colors.panel else colors.surfaceHigh)
      .border(1.dp, if (selected) colors.panel else colors.border, RoundedCornerShape(999.dp))
      .clickable(onClick = onClick)
      .padding(horizontal = 12.dp, vertical = 6.dp),
  ) {
    Text(label, fontSize = 12.sp, fontWeight = FontWeight.Medium, color = if (selected) Color.White else colors.onSurface)
  }
}

@Composable
private fun SheetLogCard(entry: SyncLogEntry) {
  val colors = LocalFinColors.current
  val fmt = remember { SimpleDateFormat("MMM d, HH:mm", Locale.US) }
  val statusColor = when (entry.status) {
    "imported", "merged" -> colors.inColor
    "error" -> colors.feeColor
    else -> colors.onSurfaceVariant
  }
  SheetCard {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
      Text("${entry.provider.uppercase(Locale.US)} · ${entry.sender}", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = colors.onSurface)
      Text(entry.status.uppercase(Locale.US), fontSize = 10.sp, fontFamily = FontFamily.Monospace, color = statusColor)
    }
    Spacer(modifier = Modifier.height(2.dp))
    Text(entry.summary, fontSize = 12.sp, color = colors.onSurfaceVariant)
    Text(fmt.format(Date(entry.timestampMillis)), fontSize = 10.sp, color = colors.onSurfaceVariant)
  }
}
