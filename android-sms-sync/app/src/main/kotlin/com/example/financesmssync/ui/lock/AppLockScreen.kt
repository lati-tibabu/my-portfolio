package com.example.financesmssync.ui.lock

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import com.example.financesmssync.security.AppLockManager
import com.example.financesmssync.ui.theme.FinPalette

@Composable
fun AppLockScreen(
  activity: FragmentActivity,
  onUnlocked: () -> Unit,
) {
  val context = LocalContext.current
  val hasCustomPin = remember { AppLockManager.hasCustomPin(context) }
  val canUseDeviceAuth = remember { AppLockManager.canUseDeviceAuth(context) }
  val biometricEnabled = remember { AppLockManager.isBiometricEnabled(context) }

  // If neither device auth nor custom PIN exists yet, force setting a 4-digit PIN first!
  var settingUpPin by remember { mutableStateOf(!hasCustomPin && !canUseDeviceAuth) }
  var confirmPinStage by remember { mutableStateOf<String?>(null) }
  var pin by remember { mutableStateOf("") }
  var error by remember { mutableStateOf<String?>(null) }

  fun launchDevicePrompt() {
    error = null
    AppLockManager.promptDeviceAuth(
      activity = activity,
      onSuccess = onUnlocked,
      onError = { msg -> error = msg },
    )
  }

  LaunchedEffect(Unit) {
    if (canUseDeviceAuth && biometricEnabled && !settingUpPin) {
      launchDevicePrompt()
    }
  }

  fun onDigit(d: String) {
    error = null
    if (pin.length >= 6) return
    val next = pin + d
    pin = next
    if (!settingUpPin && hasCustomPin && next.length == 4) {
      if (AppLockManager.verifyCustomPin(context, next)) {
        onUnlocked()
      } else {
        error = "Wrong PIN"
        pin = ""
      }
    }
  }

  fun submitPinAction() {
    if (pin.length < 4) {
      error = "Enter at least 4 digits"
      return
    }
    if (settingUpPin) {
      if (confirmPinStage == null) {
        confirmPinStage = pin
        pin = ""
      } else if (confirmPinStage == pin) {
        AppLockManager.setCustomPin(context, pin)
        onUnlocked()
      } else {
        error = "PINs did not match — try again"
        confirmPinStage = null
        pin = ""
      }
    } else if (hasCustomPin) {
      if (AppLockManager.verifyCustomPin(context, pin)) {
        onUnlocked()
      } else {
        error = "Wrong PIN"
        pin = ""
      }
    }
  }

  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(FinPalette.DarkPanel)
      .padding(horizontal = 24.dp, vertical = 40.dp),
  ) {
    Column(
      modifier = Modifier.fillMaxSize(),
      horizontalAlignment = Alignment.CenterHorizontally,
      verticalArrangement = Arrangement.SpaceBetween,
    ) {
      Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier.padding(top = 24.dp),
      ) {
        Text(
          text = "FINANCE",
          fontFamily = FontFamily.Monospace,
          fontSize = 11.sp,
          letterSpacing = 2.sp,
          color = Color(0xAAFFFFFF),
        )
        Spacer(modifier = Modifier.height(10.dp))
        Text(
          text = when {
            settingUpPin && confirmPinStage == null -> "Create a lock PIN"
            settingUpPin -> "Confirm your PIN"
            else -> "Locked"
          },
          fontSize = 26.sp,
          fontWeight = FontWeight.Light,
          fontFamily = FontFamily.Monospace,
          color = Color.White,
        )
        Spacer(modifier = Modifier.height(6.dp))
        Text(
          text = when {
            settingUpPin -> "No device screen lock detected. Set a 4–6 digit PIN to protect your finances."
            canUseDeviceAuth && hasCustomPin -> "Enter your PIN or unlock with fingerprint / device lock."
            canUseDeviceAuth -> "Unlock with fingerprint, face, or your device PIN."
            else -> "Enter your Finance PIN to continue."
          },
          fontSize = 13.sp,
          color = Color(0xB3FFFFFF),
          textAlign = TextAlign.Center,
          modifier = Modifier.padding(horizontal = 16.dp),
        )
      }

      // PIN dots + Keypad (when custom PIN exists or setting up)
      if (hasCustomPin || settingUpPin) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
          Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            val dotCount = if (pin.length > 4) pin.length else 4
            for (i in 0 until dotCount) {
              val filled = i < pin.length
              Box(
                modifier = Modifier
                  .size(14.dp)
                  .clip(CircleShape)
                  .background(if (filled) FinPalette.DarkIn else Color.Transparent)
                  .border(1.5.dp, if (filled) FinPalette.DarkIn else Color(0x66FFFFFF), CircleShape),
              )
            }
          }

          if (error != null) {
            Spacer(modifier = Modifier.height(12.dp))
            Text(text = error.orEmpty(), fontSize = 12.sp, color = FinPalette.DarkFee)
          } else {
            Spacer(modifier = Modifier.height(28.dp))
          }

          val rows = listOf(
            listOf("1", "2", "3"),
            listOf("4", "5", "6"),
            listOf("7", "8", "9"),
            listOf("⌫", "0", "OK"),
          )
          Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            for (row in rows) {
              Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                for (key in row) {
                  Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                      .size(72.dp)
                      .clip(RoundedCornerShape(18.dp))
                      .background(Color(0x18FFFFFF))
                      .border(1.dp, Color(0x28FFFFFF), RoundedCornerShape(18.dp))
                      .clickable {
                        when (key) {
                          "⌫" -> if (pin.isNotEmpty()) pin = pin.dropLast(1)
                          "OK" -> submitPinAction()
                          else -> onDigit(key)
                        }
                      },
                  ) {
                    Text(
                      text = key,
                      fontSize = if (key == "OK") 15.sp else 24.sp,
                      fontWeight = if (key == "OK") FontWeight.SemiBold else FontWeight.Light,
                      fontFamily = FontFamily.Monospace,
                      color = if (key == "OK") FinPalette.DarkIn else Color.White,
                    )
                  }
                }
              }
            }
          }
        }
      } else if (error != null) {
        Text(text = error.orEmpty(), fontSize = 13.sp, color = FinPalette.DarkFee, textAlign = TextAlign.Center)
      } else {
        Spacer(modifier = Modifier.height(12.dp))
      }

      // Bottom biometric unlock button
      Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
        modifier = Modifier.fillMaxWidth(),
      ) {
        if (canUseDeviceAuth && !settingUpPin) {
          Button(
            onClick = ::launchDevicePrompt,
            colors = ButtonDefaults.buttonColors(
              containerColor = FinPalette.LightIn,
              contentColor = Color.White,
            ),
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier
              .fillMaxWidth()
              .height(48.dp),
          ) {
            Text("Unlock with Fingerprint / Device PIN", fontWeight = FontWeight.SemiBold)
          }
        }

        if (!hasCustomPin && !settingUpPin) {
          OutlinedButton(
            onClick = { settingUpPin = true; confirmPinStage = null; pin = "" },
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth(),
          ) {
            Text("Set custom Finance PIN instead", color = Color.White)
          }
        } else if (settingUpPin && canUseDeviceAuth) {
          TextButton(onClick = { settingUpPin = false; confirmPinStage = null; pin = "" }) {
            Text("Cancel PIN setup", color = Color(0xB3FFFFFF))
          }
        }
      }
    }
  }
}
