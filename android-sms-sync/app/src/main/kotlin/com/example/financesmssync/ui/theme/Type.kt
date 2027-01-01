@file:OptIn(ExperimentalTextApi::class)

package com.example.financesmssync.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.example.financesmssync.R

private fun variable(res: Int, weight: FontWeight) =
  Font(res, weight, variationSettings = FontVariation.Settings(FontVariation.weight(weight.weight)))

private val weights = listOf(FontWeight.Light, FontWeight.Normal, FontWeight.Medium, FontWeight.SemiBold)

/** Titles. One weight only: never set it bold. */
val Serif = FontFamily(Font(R.font.dm_serif_display))
val Sans = FontFamily(weights.map { variable(R.font.plus_jakarta_sans, it) })
val Mono = FontFamily(weights.map { variable(R.font.jetbrains_mono, it) })

private fun serif(size: Int) =
  TextStyle(fontFamily = Serif, fontSize = size.sp, lineHeight = (size * 1.15f).sp, letterSpacing = (-0.02).em)

private fun sans(size: Int, weight: FontWeight = FontWeight.Normal) =
  TextStyle(fontFamily = Sans, fontWeight = weight, fontSize = size.sp, lineHeight = (size * 1.45f).sp)

val Typography =
  Typography(
    displayLarge = serif(48),
    displayMedium = serif(40),
    displaySmall = serif(34),
    headlineLarge = serif(32),
    headlineMedium = serif(28),
    headlineSmall = serif(24),
    titleLarge = serif(24),
    titleMedium = sans(15, FontWeight.SemiBold),
    titleSmall = sans(14, FontWeight.SemiBold),
    bodyLarge = sans(15),
    bodyMedium = sans(14),
    bodySmall = sans(12),
    labelLarge = sans(14, FontWeight.SemiBold),
    labelMedium = sans(12, FontWeight.Medium),
    labelSmall =
      TextStyle(fontFamily = Mono, fontSize = 11.sp, lineHeight = 16.sp, letterSpacing = 0.12.em),
  )
