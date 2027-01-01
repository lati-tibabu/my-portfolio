package com.example.financesmssync.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony

class SmsReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return

    val settings = SyncStorage.loadSettings(context)
    if (!settings.enabled) return

    val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
    if (messages.isNullOrEmpty()) return

    // Stitch multipart PDUs grouped by originating sender address
    val grouped = LinkedHashMap<String, StringBuilder>()
    var latestTimestamp = System.currentTimeMillis()
    for (sms in messages) {
      val sender = sms.displayOriginatingAddress ?: sms.originatingAddress ?: "Unknown"
      grouped.getOrPut(sender) { StringBuilder() }.append(sms.messageBody ?: "")
      if (sms.timestampMillis > 0) latestTimestamp = sms.timestampMillis
    }

    var queuedAny = false
    for ((sender, bodyBuilder) in grouped) {
      val body = bodyBuilder.toString().trim()
      if (body.isEmpty()) continue
      val provider = SmsFilter.detectProvider(sender, body) ?: continue
      if (!settings.isProviderEnabled(provider)) continue
      if (SmsFilter.isObviousNonTransaction(body)) {
        SyncStorage.addLog(
          context,
          SyncLogEntry(
            sender = sender,
            provider = provider.key,
            status = "skipped",
            summary = "Non-transaction notice ignored",
          ),
        )
        continue
      }

      val item = PendingSms(
        sender = sender,
        provider = provider.key,
        body = body,
        receivedAtMillis = latestTimestamp,
      )
      if (SyncStorage.enqueue(context, item)) {
        queuedAny = true
        SyncStorage.addLog(
          context,
          SyncLogEntry(
            sender = sender,
            provider = provider.key,
            status = "queued",
            summary = body.replace('\n', ' ').take(64),
          ),
        )
      }
    }

    if (queuedAny) {
      SmsSyncWorker.enqueue(context)
    }
  }
}
