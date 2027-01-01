package com.example.financesmssync

import android.graphics.Color
import android.os.Bundle
import androidx.activity.SystemBarStyle
import android.view.WindowManager
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.fragment.app.FragmentActivity
import com.example.financesmssync.data.AuthSessionStore
import com.example.financesmssync.security.AppLockManager
import com.example.financesmssync.sms.SyncKeyWorker
import com.example.financesmssync.ui.auth.NativeAdminLoginScreen
import com.example.financesmssync.ui.lock.AppLockScreen
import com.example.financesmssync.ui.theme.FinanceSMSSyncTheme
import com.example.financesmssync.ui.theme.LocalFinColors

class MainActivity : FragmentActivity() {
  private var unlocked by mutableStateOf(false)
  private var signedIn by mutableStateOf(false)
  private var themeMode by mutableStateOf("system")
  private var backgroundedAtMs: Long = 0L

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    // Block screenshots & hide balances in Android's recent-apps switcher
    window.setFlags(
      WindowManager.LayoutParams.FLAG_SECURE,
      WindowManager.LayoutParams.FLAG_SECURE,
    )

    signedIn = AuthSessionStore.load(this).isValidWithin14Days
    themeMode = AuthSessionStore.getThemeMode(this)

    SyncKeyWorker.schedule(this)
    enableEdgeToEdge()
    setContent {
      val dark = when (themeMode) {
        "dark" -> true
        "light" -> false
        else -> isSystemInDarkTheme()
      }
      LaunchedEffect(dark) {
        val style = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT) { dark }
        enableEdgeToEdge(statusBarStyle = style, navigationBarStyle = style)
      }
      FinanceSMSSyncTheme(darkTheme = dark) {
        val c = LocalFinColors.current
        Surface(modifier = Modifier.fillMaxSize(), color = c.surface) {
          when {
            !unlocked -> AppLockScreen(
              activity = this@MainActivity,
              onUnlocked = {
                signedIn = AuthSessionStore.load(this@MainActivity).isValidWithin14Days
                unlocked = true
              },
            )
            !signedIn -> NativeAdminLoginScreen(
              onSignedIn = { signedIn = true },
            )
            else -> MainNavigation(
              onLockNow = { unlocked = false },
              onSignedOut = { signedIn = false },
              onThemeChanged = { mode -> themeMode = mode },
            )
          }
        }
      }
    }
  }

  override fun onStop() {
    super.onStop()
    backgroundedAtMs = System.currentTimeMillis()
  }

  override fun onStart() {
    super.onStart()
    if (backgroundedAtMs > 0L && unlocked) {
      val elapsed = System.currentTimeMillis() - backgroundedAtMs
      if (elapsed >= AppLockManager.getLockTimeoutMs(this)) {
        unlocked = false
      }
    }
  }
}
