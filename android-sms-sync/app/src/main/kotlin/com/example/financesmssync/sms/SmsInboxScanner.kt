package com.example.financesmssync.sms

import android.content.Context
import android.provider.Telephony

object SmsInboxScanner {
  /**
   * Scans the Android SMS inbox for the last [days] days, queues matching
   * telebirr / CBE / Siinqee transaction messages, and triggers background sync.
   * Deduplication happens automatically on the server via external_ref.
   */
  fun scanAndQueue(context: Context, days: Int = 30): Int {
    val settings = SyncStorage.loadSettings(context)
    val cutoff = System.currentTimeMillis() - days * 86_400_000L
    val found = mutableListOf<PendingSms>()

    val projection = arrayOf(
      Telephony.Sms.Inbox.ADDRESS,
      Telephony.Sms.Inbox.BODY,
      Telephony.Sms.Inbox.DATE,
    )
    val selection = "${Telephony.Sms.Inbox.DATE} >= ?"
    val selectionArgs = arrayOf(cutoff.toString())

    context.contentResolver.query(
      Telephony.Sms.Inbox.CONTENT_URI,
      projection,
      selection,
      selectionArgs,
      "${Telephony.Sms.Inbox.DATE} ASC",
    )?.use { cursor ->
      val addrIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.Inbox.ADDRESS)
      val bodyIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.Inbox.BODY)
      val dateIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.Inbox.DATE)

      while (cursor.moveToNext()) {
        val sender = cursor.getString(addrIdx) ?: continue
        val body = cursor.getString(bodyIdx)?.trim() ?: continue
        val date = cursor.getLong(dateIdx)
        val provider = SmsFilter.detectProvider(sender, body) ?: continue
        if (!settings.isProviderEnabled(provider)) continue
        if (SmsFilter.isObviousNonTransaction(body)) continue

        found.add(
          PendingSms(
            sender = sender,
            provider = provider.key,
            body = body,
            receivedAtMillis = date,
          ),
        )
      }
    }

    val queued = SyncStorage.enqueueAll(context, found)
    if (queued > 0) {
      SyncStorage.addLog(
        context,
        SyncLogEntry(
          sender = "Inbox scan",
          provider = "batch",
          status = "queued",
          summary = "Queued $queued SMS from last $days days",
        ),
      )
      SmsSyncWorker.enqueue(context)
    }
    return queued
  }
}
