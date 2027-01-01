package com.example.financesmssync.security

import android.content.Context
import android.os.Build
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import java.security.MessageDigest
import java.security.SecureRandom

object AppLockManager {
  private const val PREFS = "finance_app_lock_prefs"
  private const val KEY_PIN_HASH = "pin_hash"
  private const val KEY_PIN_SALT = "pin_salt"
  private const val KEY_USE_BIOMETRIC = "use_biometric"
  private const val KEY_LOCK_TIMEOUT_MS = "lock_timeout_ms"

  const val TIMEOUT_IMMEDIATE = 0L
  const val TIMEOUT_15S = 15_000L
  const val TIMEOUT_1M = 60_000L
  const val TIMEOUT_5M = 300_000L

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun hasCustomPin(context: Context): Boolean =
    !prefs(context).getString(KEY_PIN_HASH, null).isNullOrBlank()

  fun setCustomPin(context: Context, pin: String) {
    val saltBytes = ByteArray(16).also { SecureRandom().nextBytes(it) }
    val salt = saltBytes.joinToString("") { "%02x".format(it) }
    val hash = hashPin(pin, salt)
    prefs(context).edit()
      .putString(KEY_PIN_SALT, salt)
      .putString(KEY_PIN_HASH, hash)
      .apply()
  }

  fun clearCustomPin(context: Context) {
    prefs(context).edit().remove(KEY_PIN_SALT).remove(KEY_PIN_HASH).apply()
  }

  fun verifyCustomPin(context: Context, pin: String): Boolean {
    val p = prefs(context)
    val salt = p.getString(KEY_PIN_SALT, null) ?: return false
    val saved = p.getString(KEY_PIN_HASH, null) ?: return false
    val candidate = hashPin(pin, salt)
    return MessageDigest.isEqual(saved.toByteArray(Charsets.UTF_8), candidate.toByteArray(Charsets.UTF_8))
  }

  fun isBiometricEnabled(context: Context): Boolean =
    prefs(context).getBoolean(KEY_USE_BIOMETRIC, true)

  fun setBiometricEnabled(context: Context, enabled: Boolean) {
    prefs(context).edit().putBoolean(KEY_USE_BIOMETRIC, enabled).apply()
  }

  fun getLockTimeoutMs(context: Context): Long =
    prefs(context).getLong(KEY_LOCK_TIMEOUT_MS, TIMEOUT_15S)

  fun setLockTimeoutMs(context: Context, ms: Long) {
    prefs(context).edit().putLong(KEY_LOCK_TIMEOUT_MS, ms).apply()
  }

  private fun hashPin(pin: String, salt: String): String {
    val digest = MessageDigest.getInstance("SHA-256")
    val bytes = digest.digest("$salt:$pin".toByteArray(Charsets.UTF_8))
    return bytes.joinToString("") { "%02x".format(it) }
  }

  fun allowedAuthenticators(): Int {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      BiometricManager.Authenticators.BIOMETRIC_STRONG or
        BiometricManager.Authenticators.BIOMETRIC_WEAK or
        BiometricManager.Authenticators.DEVICE_CREDENTIAL
    } else {
      @Suppress("DEPRECATION")
      BiometricManager.Authenticators.BIOMETRIC_WEAK or
        BiometricManager.Authenticators.DEVICE_CREDENTIAL
    }
  }

  fun canUseDeviceAuth(context: Context): Boolean {
    val bm = BiometricManager.from(context)
    return bm.canAuthenticate(allowedAuthenticators()) == BiometricManager.BIOMETRIC_SUCCESS
  }

  fun promptDeviceAuth(
    activity: FragmentActivity,
    title: String = "Unlock Finance",
    subtitle: String = "Use fingerprint, face, or device PIN",
    onSuccess: () -> Unit,
    onError: (String) -> Unit,
  ) {
    val executor = ContextCompat.getMainExecutor(activity)
    val callback = object : BiometricPrompt.AuthenticationCallback() {
      override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
        super.onAuthenticationSucceeded(result)
        onSuccess()
      }

      override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
        super.onAuthenticationError(errorCode, errString)
        if (
          errorCode != BiometricPrompt.ERROR_USER_CANCELED &&
          errorCode != BiometricPrompt.ERROR_NEGATIVE_BUTTON
        ) {
          onError(errString.toString())
        }
      }

      override fun onAuthenticationFailed() {
        super.onAuthenticationFailed()
        onError("Not recognized — try again.")
      }
    }

    val prompt = BiometricPrompt(activity, executor, callback)
    val info = BiometricPrompt.PromptInfo.Builder()
      .setTitle(title)
      .setSubtitle(subtitle)
      .setAllowedAuthenticators(allowedAuthenticators())
      .build()
    prompt.authenticate(info)
  }
}
