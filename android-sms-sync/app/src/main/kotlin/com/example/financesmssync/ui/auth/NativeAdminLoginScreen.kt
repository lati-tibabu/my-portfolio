package com.example.financesmssync.ui.auth

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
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
import com.example.financesmssync.data.FinanceApi
import com.example.financesmssync.sms.SyncSettings
import com.example.financesmssync.sms.SyncStorage
import com.example.financesmssync.ui.theme.LocalFinColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun NativeAdminLoginScreen(
  onSignedIn: () -> Unit,
) {
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val colors = LocalFinColors.current

  val saved = remember { SyncStorage.loadSettings(context) }
  var serverUrl by remember { mutableStateOf(saved.serverUrl.ifBlank { SyncSettings.DEFAULT_SERVER_URL }) }
  var showServerField by remember { mutableStateOf(false) }
  var email by remember { mutableStateOf("") }
  var password by remember { mutableStateOf("") }
  var showPassword by remember { mutableStateOf(false) }
  var busy by remember { mutableStateOf(false) }
  var error by remember { mutableStateOf<String?>(null) }

  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(colors.surface)
      .safeDrawingPadding()
      .padding(horizontal = 20.dp),
    contentAlignment = Alignment.Center,
  ) {
    Column(
      modifier = Modifier
        .fillMaxWidth()
        .clip(RoundedCornerShape(22.dp))
        .background(colors.card)
        .border(1.dp, colors.border, RoundedCornerShape(22.dp))
        .padding(24.dp),
      verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
      Column {
        Text(
          text = "PERSONAL FINANCE",
          fontFamily = FontFamily.Monospace,
          fontSize = 10.sp,
          letterSpacing = 1.4.sp,
          color = colors.onSurfaceVariant,
        )
        Spacer(modifier = Modifier.height(6.dp))
        Text(
          text = "Sign in",
          fontSize = 28.sp,
          fontWeight = FontWeight.SemiBold,
          letterSpacing = (-0.6).sp,
          color = colors.onSurface,
        )
        Spacer(modifier = Modifier.height(4.dp))
        Text(
          text = "Use your portfolio admin account. Kept signed in for 14 days behind PIN / fingerprint.",
          fontSize = 13.sp,
          color = colors.onSurfaceVariant,
        )
      }

      OutlinedTextField(
        value = email,
        onValueChange = { email = it },
        label = { Text("Email") },
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
        modifier = Modifier.fillMaxWidth(),
      )

      OutlinedTextField(
        value = password,
        onValueChange = { password = it },
        label = { Text("Password") },
        singleLine = true,
        visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
        trailingIcon = {
          IconButton(onClick = { showPassword = !showPassword }) {
            Icon(
              imageVector = if (showPassword) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
              contentDescription = "Toggle password visibility",
            )
          }
        },
        modifier = Modifier.fillMaxWidth(),
      )

      if (showServerField) {
        OutlinedTextField(
          value = serverUrl,
          onValueChange = { serverUrl = it },
          label = { Text("Server URL") },
          placeholder = { Text("https://www.latitibabu.com") },
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )
      } else {
        Text(
          text = "Server: $serverUrl · Change",
          fontSize = 11.sp,
          color = colors.onSurfaceVariant,
          modifier = Modifier.clickable { showServerField = true },
        )
      }

      if (error != null) {
        Text(
          text = error.orEmpty(),
          fontSize = 12.sp,
          color = colors.feeColor,
        )
      }

      Button(
        enabled = !busy && email.isNotBlank() && password.isNotBlank(),
        onClick = {
          busy = true
          error = null
          SyncStorage.saveSettings(context, saved.copy(serverUrl = serverUrl.trim()))
          scope.launch {
            val res = withContext(Dispatchers.IO) {
              FinanceApi.login(context, serverUrl, email, password)
            }
            busy = false
            if (res.ok) {
              onSignedIn()
            } else {
              error = res.message
            }
          }
        },
        colors = ButtonDefaults.buttonColors(
          containerColor = colors.panel,
          contentColor = Color.White,
        ),
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier
          .fillMaxWidth()
          .height(48.dp),
      ) {
        if (busy) {
          CircularProgressIndicator(
            color = Color.White,
            strokeWidth = 2.dp,
            modifier = Modifier.height(20.dp),
          )
        } else {
          Text("Sign in", fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
        }
      }
    }
  }
}
