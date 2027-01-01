package com.example.financesmssync.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

@Immutable
data class FinColors(
  val isDark: Boolean,
  val surface: Color,
  val card: Color,
  val surfaceHigh: Color,
  val onSurface: Color,
  val onSurfaceVariant: Color,
  val border: Color,
  val panel: Color,
  val inColor: Color,
  val outColor: Color,
  val feeColor: Color,
  val heldColor: Color,
  val moveColor: Color,
  val owedColor: Color,
)

val LocalFinColors = staticCompositionLocalOf {
  FinColors(
    isDark = false,
    surface = FinPalette.LightSurface,
    card = FinPalette.LightCard,
    surfaceHigh = FinPalette.LightSurfaceHigh,
    onSurface = FinPalette.LightOnSurface,
    onSurfaceVariant = FinPalette.LightOnSurfaceVariant,
    border = FinPalette.LightOutlineVariant,
    panel = FinPalette.LightPanel,
    inColor = FinPalette.LightIn,
    outColor = FinPalette.LightOut,
    feeColor = FinPalette.LightFee,
    heldColor = FinPalette.LightHeld,
    moveColor = FinPalette.LightMove,
    owedColor = FinPalette.LightOwed,
  )
}

private val LightColorScheme = lightColorScheme(
  primary = FinPalette.LightOnSurface,
  onPrimary = Color.White,
  primaryContainer = FinPalette.LightOnSurface,
  onPrimaryContainer = Color.White,
  inversePrimary = Color.White,
  secondary = FinPalette.LightOnSurface,
  onSecondary = Color.White,
  secondaryContainer = FinPalette.LightSurfaceHigh,
  onSecondaryContainer = FinPalette.LightOnSurface,
  tertiary = FinPalette.LightOnSurface,
  onTertiary = Color.White,
  tertiaryContainer = FinPalette.LightSurfaceHigh,
  onTertiaryContainer = FinPalette.LightOnSurface,
  background = FinPalette.LightSurface,
  onBackground = FinPalette.LightOnSurface,
  surface = FinPalette.LightSurface,
  onSurface = FinPalette.LightOnSurface,
  surfaceVariant = FinPalette.LightSurfaceHigh,
  onSurfaceVariant = FinPalette.LightOnSurfaceVariant,
  surfaceTint = Color.Transparent,
  inverseSurface = FinPalette.LightOnSurface,
  inverseOnSurface = FinPalette.LightSurface,
  surfaceBright = FinPalette.LightCard,
  surfaceDim = FinPalette.LightSurface,
  surfaceContainerLowest = FinPalette.LightCard,
  surfaceContainerLow = FinPalette.LightCard,
  surfaceContainer = FinPalette.LightCard,
  surfaceContainerHigh = FinPalette.LightCard,
  surfaceContainerHighest = FinPalette.LightSurfaceHigh,
  outline = FinPalette.LightOnSurfaceVariant,
  outlineVariant = FinPalette.LightOutlineVariant,
  error = FinPalette.LightFee,
)

private val DarkColorScheme = darkColorScheme(
  primary = Color(0xFFE8E8E8),
  onPrimary = Color(0xFF171717),
  primaryContainer = Color(0xFFE8E8E8),
  onPrimaryContainer = Color(0xFF171717),
  inversePrimary = Color(0xFF171717),
  secondary = Color(0xFFE8E8E8),
  onSecondary = Color(0xFF171717),
  secondaryContainer = FinPalette.DarkSurfaceHigh,
  onSecondaryContainer = FinPalette.DarkOnSurface,
  tertiary = Color(0xFFE8E8E8),
  onTertiary = Color(0xFF171717),
  tertiaryContainer = FinPalette.DarkSurfaceHigh,
  onTertiaryContainer = FinPalette.DarkOnSurface,
  background = FinPalette.DarkSurface,
  onBackground = FinPalette.DarkOnSurface,
  surface = FinPalette.DarkSurface,
  onSurface = FinPalette.DarkOnSurface,
  surfaceVariant = FinPalette.DarkSurfaceHigh,
  onSurfaceVariant = FinPalette.DarkOnSurfaceVariant,
  surfaceTint = Color.Transparent,
  inverseSurface = FinPalette.DarkOnSurface,
  inverseOnSurface = FinPalette.DarkSurface,
  surfaceBright = FinPalette.DarkCard,
  surfaceDim = FinPalette.DarkSurface,
  surfaceContainerLowest = FinPalette.DarkCard,
  surfaceContainerLow = FinPalette.DarkCard,
  surfaceContainer = FinPalette.DarkCard,
  surfaceContainerHigh = FinPalette.DarkCard,
  surfaceContainerHighest = FinPalette.DarkSurfaceHigh,
  outline = FinPalette.DarkOnSurfaceVariant,
  outlineVariant = FinPalette.DarkOutlineVariant,
  error = FinPalette.DarkFee,
)

@Composable
fun FinanceSMSSyncTheme(
  darkTheme: Boolean = isSystemInDarkTheme(),
  content: @Composable () -> Unit,
) {
  val finColors = if (darkTheme) {
    FinColors(
      isDark = true,
      surface = FinPalette.DarkSurface,
      card = FinPalette.DarkCard,
      surfaceHigh = FinPalette.DarkSurfaceHigh,
      onSurface = FinPalette.DarkOnSurface,
      onSurfaceVariant = FinPalette.DarkOnSurfaceVariant,
      border = FinPalette.DarkOutlineVariant,
      panel = FinPalette.DarkPanel,
      inColor = FinPalette.DarkIn,
      outColor = FinPalette.DarkOut,
      feeColor = FinPalette.DarkFee,
      heldColor = FinPalette.DarkHeld,
      moveColor = FinPalette.DarkMove,
      owedColor = FinPalette.DarkOwed,
    )
  } else {
    FinColors(
      isDark = false,
      surface = FinPalette.LightSurface,
      card = FinPalette.LightCard,
      surfaceHigh = FinPalette.LightSurfaceHigh,
      onSurface = FinPalette.LightOnSurface,
      onSurfaceVariant = FinPalette.LightOnSurfaceVariant,
      border = FinPalette.LightOutlineVariant,
      panel = FinPalette.LightPanel,
      inColor = FinPalette.LightIn,
      outColor = FinPalette.LightOut,
      feeColor = FinPalette.LightFee,
      heldColor = FinPalette.LightHeld,
      moveColor = FinPalette.LightMove,
      owedColor = FinPalette.LightOwed,
    )
  }

  CompositionLocalProvider(LocalFinColors provides finColors) {
    MaterialTheme(
      colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme,
      typography = Typography,
      content = content,
    )
  }
}
