package com.example.financesmssync

import android.os.Bundle
import android.view.WindowManager
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.fragment.app.FragmentActivity
import com.example.financesmssync.security.AppLockManager
import com.example.financesmssync.ui.lock.AppLockScreen
import com.example.financesmssync.ui.theme.FinanceSMSSyncTheme
import com.example.financesmssync.ui.theme.LocalFinColors

class MainActivity : FragmentActivity() {
  private var unlocked by mutableStateOf(false)
  private var backgroundedAtMs: Long = 0L

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    // Protect balances in recents switcher & block screenshots
    window.setFlags(
      WindowManager.LayoutParams.FLAG_SECURE,
      WindowManager.LayoutParams.FLAG_SECURE,
    )

    enableEdgeToEdge()
    setContent {
      FinanceSMSSyncTheme {
        val c = LocalFinColors.current
        Surface(modifier = Modifier.fillMaxSize(), color = c.surface) {
          if (unlocked) {
            MainNavigation(onLockNow = { unlocked = false })
          } else {
            AppLockScreen(
              activity = this@MainActivity,
              onUnlocked = { unlocked = true },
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
