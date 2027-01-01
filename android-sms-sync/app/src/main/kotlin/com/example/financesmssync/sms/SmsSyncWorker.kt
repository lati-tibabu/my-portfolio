package com.example.financesmssync.sms

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.example.financesmssync.data.SyncKeyManager
import java.util.concurrent.TimeUnit

class SmsSyncWorker(
  context: Context,
  params: WorkerParameters,
) : CoroutineWorker(context, params) {

  override suspend fun doWork(): Result {
    val pending = SyncStorage.loadPending(applicationContext)
    if (pending.isEmpty()) return Result.success()

    val problem = SyncKeyManager.ensure(applicationContext)
    if (problem != null) {
      SyncStorage.addLog(
        applicationContext,
        SyncLogEntry(
          sender = "System",
          provider = "sync",
          status = "error",
          summary = "Not connected: $problem ${pending.size} SMS queued.",
        ),
      )
      return Result.success()
    }

    // Send in chunks of 50 so backfill stays fast and well within payload limits
    val chunks = pending.chunked(50)
    var shouldRetry = false

    for (chunk in chunks) {
      var result = send(chunk)
      // An expired or revoked key can be replaced while the admin session lasts.
      if (result.httpCode == 401 && SyncKeyManager.replace(applicationContext) == null) result = send(chunk)
      if (result.ok) {
        SyncStorage.removePendingIds(applicationContext, chunk.map { it.id }.toSet())
        val first = chunk.first()
        SyncStorage.addLog(
          applicationContext,
          SyncLogEntry(
            sender = if (chunk.size == 1) first.sender else "${chunk.size} SMS batch",
            provider = if (chunk.size == 1) first.provider else "batch",
            status = result.status,
            summary = result.summary,
          ),
        )
      } else {
        SyncStorage.addLog(
          applicationContext,
          SyncLogEntry(
            sender = if (chunk.size == 1) chunk.first().sender else "${chunk.size} SMS batch",
            provider = if (chunk.size == 1) chunk.first().provider else "batch",
            status = "error",
            summary = result.summary,
          ),
        )
        if (result.retryable) {
          shouldRetry = true
          break
        } else {
          // Drop malformed / unauthorized batch only on 400 so 401/403 keep queued until token is fixed
          if (result.httpCode == 400) {
            SyncStorage.removePendingIds(applicationContext, chunk.map { it.id }.toSet())
          }
          break
        }
      }
    }

    return if (shouldRetry) Result.retry() else Result.success()
  }

  private fun send(chunk: List<PendingSms>): ApiResult {
    val key = SyncStorage.loadSyncKey(applicationContext)
    return SyncApiClient.sendMessages(key.server, key.token, chunk)
  }

  companion object {
    private const val WORK_NAME = "finance_sms_sync_queue"

    fun enqueue(context: Context) {
      val constraints = Constraints.Builder()
        .setRequiredNetworkType(NetworkType.CONNECTED)
        .build()

      val request = OneTimeWorkRequestBuilder<SmsSyncWorker>()
        .setConstraints(constraints)
        .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
        .build()

      WorkManager.getInstance(context.applicationContext)
        .enqueueUniqueWork(WORK_NAME, ExistingWorkPolicy.REPLACE, request)
    }
  }
}
