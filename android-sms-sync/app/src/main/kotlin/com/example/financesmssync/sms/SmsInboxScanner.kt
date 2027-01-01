package com.example.financesmssync.sms

import android.content.Context
import android.provider.Telephony

object SmsInboxScanner {
  /** Matching bank messages received from [from] up to, not including, [until]. */
  fun read(context: Context, from: Long, until: Long, only: BankProvider?): List<PendingSms> {
    val settings = SyncStorage.loadSettings(context)
    val found = mutableListOf<PendingSms>()

    val projection = arrayOf(
      Telephony.Sms.Inbox.ADDRESS,
      Telephony.Sms.Inbox.BODY,
      Telephony.Sms.Inbox.DATE,
    )

    context.contentResolver.query(
      Telephony.Sms.Inbox.CONTENT_URI,
      projection,
      "${Telephony.Sms.Inbox.DATE} >= ? AND ${Telephony.Sms.Inbox.DATE} < ?",
      arrayOf(from.toString(), until.toString()),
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
        if (only != null && provider != only) continue
        if (only == null && !settings.isProviderEnabled(provider)) continue
        if (SmsFilter.isObviousNonTransaction(body)) continue

        found.add(PendingSms(sender = sender, provider = provider.key, body = body, receivedAtMillis = date))
      }
    }
    return found
  }
}
