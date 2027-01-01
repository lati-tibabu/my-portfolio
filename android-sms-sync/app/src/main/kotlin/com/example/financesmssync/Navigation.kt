package com.example.financesmssync

import androidx.compose.runtime.Composable
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.ui.NavDisplay
import com.example.financesmssync.ui.main.MainScreen

@Composable
fun MainNavigation(
  onLockNow: () -> Unit = {},
  onSignedOut: () -> Unit = {},
  onThemeChanged: (String) -> Unit = {},
) {
  val backStack = rememberNavBackStack(Main)

  NavDisplay(
    backStack = backStack,
    onBack = { backStack.removeLastOrNull() },
    entryProvider =
      entryProvider {
        entry<Main> {
          MainScreen(
            onItemClick = { navKey -> backStack.add(navKey) },
            onLockNow = onLockNow,
            onSignedOut = onSignedOut,
            onThemeChanged = onThemeChanged,
          )
        }
      },
  )
}
