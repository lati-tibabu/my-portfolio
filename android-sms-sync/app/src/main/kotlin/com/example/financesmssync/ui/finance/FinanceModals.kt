package com.example.financesmssync.ui.finance

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.financesmssync.data.MobileAccount
import com.example.financesmssync.data.MobileCategory
import com.example.financesmssync.data.MobileReceivable
import com.example.financesmssync.data.MobileTx
import com.example.financesmssync.ui.theme.LocalFinColors
import org.json.JSONObject
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private fun todayIso(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

@Composable
fun QuickEntryDialog(
  initialMode: String, // "in" | "out" | "transfer"
  accounts: List<MobileAccount>,
  categories: List<MobileCategory>,
  onDismiss: () -> Unit,
  onSubmit: (JSONObject) -> Unit,
) {
  val colors = LocalFinColors.current
  var mode by remember { mutableStateOf(initialMode) }
  var amount by remember { mutableStateOf("") }
  var fee by remember { mutableStateOf("") }
  var counterparty by remember { mutableStateOf("") }
  var note by remember { mutableStateOf("") }
  var accountId by remember { mutableStateOf(accounts.firstOrNull()?.id ?: "") }
  var toAccountId by remember { mutableStateOf(accounts.getOrNull(1)?.id ?: accounts.firstOrNull()?.id ?: "") }
  var categorySlug by remember { mutableStateOf(if (initialMode == "in") "received-from-people" else "food-dining") }

  AlertDialog(
    onDismissRequest = onDismiss,
    title = { Text("Quick entry", fontWeight = FontWeight.SemiBold) },
    text = {
      Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
          listOf("out" to "Out", "in" to "In", "transfer" to "Transfer").forEach { (id, lbl) ->
            val sel = mode == id
            Box(
              modifier = Modifier
                .clip(RoundedCornerShape(999.dp))
                .background(if (sel) colors.panel else colors.surfaceHigh)
                .clickable { mode = id }
                .padding(horizontal = 12.dp, vertical = 6.dp),
            ) {
              Text(lbl, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = if (sel) Color.White else colors.onSurface)
            }
          }
        }

        OutlinedTextField(
          value = amount,
          onValueChange = { amount = it },
          label = { Text("Amount") },
          keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
          value = fee,
          onValueChange = { fee = it },
          label = { Text("Fee (optional)") },
          keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )

        Text(if (mode == "transfer") "From account" else "Account", fontSize = 11.sp, color = colors.onSurfaceVariant)
        Row(
          modifier = Modifier.horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          accounts.forEach { a ->
            val sel = accountId == a.id
            Box(
              modifier = Modifier
                .clip(RoundedCornerShape(999.dp))
                .background(if (sel) colors.panel else colors.surfaceHigh)
                .clickable { accountId = a.id }
                .padding(horizontal = 10.dp, vertical = 5.dp),
            ) {
              Text(a.name, fontSize = 11.sp, color = if (sel) Color.White else colors.onSurface)
            }
          }
        }

        if (mode == "transfer") {
          Text("To account", fontSize = 11.sp, color = colors.onSurfaceVariant)
          Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
          ) {
            accounts.filter { it.id != accountId }.forEach { a ->
              val sel = toAccountId == a.id
              Box(
                modifier = Modifier
                  .clip(RoundedCornerShape(999.dp))
                  .background(if (sel) colors.panel else colors.surfaceHigh)
                  .clickable { toAccountId = a.id }
                  .padding(horizontal = 10.dp, vertical = 5.dp),
              ) {
                Text(a.name, fontSize = 11.sp, color = if (sel) Color.White else colors.onSurface)
              }
            }
          }
        } else {
          OutlinedTextField(
            value = counterparty,
            onValueChange = { counterparty = it },
            label = { Text(if (mode == "in") "From who" else "To who / merchant") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
          )
          Text("Category", fontSize = 11.sp, color = colors.onSurfaceVariant)
          Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
          ) {
            categories.filter { it.direction == "both" || it.direction == mode }.take(12).forEach { c ->
              val sel = categorySlug == c.slug
              Box(
                modifier = Modifier
                  .clip(RoundedCornerShape(999.dp))
                  .background(if (sel) colors.panel else colors.surfaceHigh)
                  .clickable { categorySlug = c.slug }
                  .padding(horizontal = 10.dp, vertical = 5.dp),
              ) {
                Text(c.name, fontSize = 11.sp, color = if (sel) Color.White else colors.onSurface)
              }
            }
          }
        }

        OutlinedTextField(
          value = note,
          onValueChange = { note = it },
          label = { Text("Note (optional)") },
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )
      }
    },
    confirmButton = {
      Button(
        onClick = {
          val amt = amount.replace(",", "").toDoubleOrNull() ?: return@Button
          val feeVal = fee.replace(",", "").toDoubleOrNull() ?: 0.0
          if (mode == "transfer") {
            onSubmit(
              JSONObject()
                .put("action", "add_transfer")
                .put("from_account_id", accountId)
                .put("to_account_id", toAccountId)
                .put("tx_date", todayIso())
                .put("amount", amt)
                .put("fee", feeVal)
                .put("description", note),
            )
          } else {
            onSubmit(
              JSONObject()
                .put("action", "add_tx")
                .put("account_id", accountId)
                .put("direction", mode)
                .put("tx_date", todayIso())
                .put("amount", amt)
                .put("fee", feeVal)
                .put("category_slug", categorySlug)
                .put("counterparty", counterparty)
                .put("description", note),
            )
          }
        },
        colors = ButtonDefaults.buttonColors(containerColor = colors.panel, contentColor = Color.White),
      ) { Text("Save") }
    },
    dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
  )
}

@Composable
fun EditTxDialog(
  tx: MobileTx,
  categories: List<MobileCategory>,
  onDismiss: () -> Unit,
  onSave: (JSONObject) -> Unit,
  onDelete: () -> Unit,
) {
  val colors = LocalFinColors.current
  var counterparty by remember { mutableStateOf(tx.counterparty) }
  var description by remember { mutableStateOf(tx.description) }
  var categorySlug by remember { mutableStateOf(tx.categorySlug) }
  var isAtm by remember { mutableStateOf(tx.isAtmCashout) }
  var isHeld by remember { mutableStateOf(tx.isHeld) }
  var needsReview by remember { mutableStateOf(tx.needsReview) }

  AlertDialog(
    onDismissRequest = onDismiss,
    title = { Text("${if (tx.direction == "in") "+" else "−"}${formatMoney(tx.amount)}", fontWeight = FontWeight.SemiBold) },
    text = {
      Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(
          value = counterparty,
          onValueChange = { counterparty = it },
          label = { Text("Who or what") },
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
          value = description,
          onValueChange = { description = it },
          label = { Text("Note") },
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )
        Text("Category", fontSize = 11.sp, color = colors.onSurfaceVariant)
        Row(
          modifier = Modifier.horizontalScroll(rememberScrollState()),
          horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          categories.forEach { c ->
            val sel = categorySlug == c.slug
            Box(
              modifier = Modifier
                .clip(RoundedCornerShape(999.dp))
                .background(if (sel) colors.panel else colors.surfaceHigh)
                .clickable { categorySlug = c.slug }
                .padding(horizontal = 10.dp, vertical = 5.dp),
            ) {
              Text(c.name, fontSize = 11.sp, color = if (sel) Color.White else colors.onSurface)
            }
          }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
          Checkbox(checked = isAtm, onCheckedChange = { isAtm = it })
          Text("ATM cash out", fontSize = 13.sp)
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
          Checkbox(checked = isHeld, onCheckedChange = { isHeld = it })
          Text("Held for someone", fontSize = 13.sp)
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
          Checkbox(checked = needsReview, onCheckedChange = { needsReview = it })
          Text("Needs review", fontSize = 13.sp)
        }
      }
    },
    confirmButton = {
      Button(
        onClick = {
          onSave(
            JSONObject()
              .put("action", "update_tx")
              .put("id", tx.id)
              .put("counterparty", counterparty)
              .put("description", description)
              .put("category_slug", categorySlug)
              .put("is_atm_cashout", isAtm)
              .put("is_held", isHeld)
              .put("needs_review", needsReview),
          )
        },
        colors = ButtonDefaults.buttonColors(containerColor = colors.panel, contentColor = Color.White),
      ) { Text("Save") }
    },
    dismissButton = {
      Row {
        TextButton(onClick = onDelete) { Text("Delete", color = colors.feeColor) }
        TextButton(onClick = onDismiss) { Text("Cancel") }
      }
    },
  )
}

@Composable
fun AddDebtDialog(
  isReceivable: Boolean,
  accounts: List<MobileAccount>,
  onDismiss: () -> Unit,
  onSubmit: (JSONObject) -> Unit,
) {
  val colors = LocalFinColors.current
  var person by remember { mutableStateOf("") }
  var amount by remember { mutableStateOf("") }
  var reason by remember { mutableStateOf("") }
  var dueDate by remember { mutableStateOf("") }
  var tgHandle by remember { mutableStateOf("") }
  var recordTx by remember { mutableStateOf(false) }
  var accountId by remember { mutableStateOf(accounts.firstOrNull()?.id ?: "") }

  AlertDialog(
    onDismissRequest = onDismiss,
    title = { Text(if (isReceivable) "Owed to me" else "Money I owe", fontWeight = FontWeight.SemiBold) },
    text = {
      Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(value = person, onValueChange = { person = it }, label = { Text("Person") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(
          value = amount,
          onValueChange = { amount = it },
          label = { Text("Amount (ETB)") },
          keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(value = reason, onValueChange = { reason = it }, label = { Text("Reason") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = dueDate, onValueChange = { dueDate = it }, label = { Text("Due date (YYYY-MM-DD, optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        if (isReceivable) {
          OutlinedTextField(value = tgHandle, onValueChange = { tgHandle = it }, label = { Text("Telegram @username / phone") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
          Checkbox(checked = recordTx, onCheckedChange = { recordTx = it })
          Text(if (isReceivable) "Also log money out" else "Also log money in", fontSize = 12.sp)
        }
      }
    },
    confirmButton = {
      Button(
        onClick = {
          val amt = amount.replace(",", "").toDoubleOrNull() ?: return@Button
          if (person.isBlank()) return@Button
          val obj = JSONObject()
            .put("action", if (isReceivable) "upsert_receivable" else "upsert_payable")
            .put("person", person.trim())
            .put("amount", amt)
            .put("reason", reason.trim())
            .put("currency", "ETB")
            .put(if (isReceivable) "lent_date" else "borrowed_date", todayIso())
            .put("record_tx", recordTx)
            .put("account_id", if (recordTx) accountId else JSONObject.NULL)
          if (dueDate.isNotBlank()) obj.put("due_date", dueDate.trim())
          if (isReceivable && tgHandle.isNotBlank()) obj.put("telegram_handle", tgHandle.trim())
          onSubmit(obj)
        },
        colors = ButtonDefaults.buttonColors(containerColor = colors.panel, contentColor = Color.White),
      ) { Text("Save") }
    },
    dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
  )
}

@Composable
fun TelegramReminderDialog(
  item: MobileReceivable,
  onDismiss: () -> Unit,
  onCopied: (String) -> Unit,
) {
  val context = LocalContext.current
  val colors = LocalFinColors.current
  val firstName = item.person.trim().split(" ").firstOrNull().orEmpty().ifBlank { item.person }
  val amt = "${item.currency} ${formatMoney(item.remaining)}"
  val reasonPart = if (item.reason.isNotBlank()) " (${item.reason})" else ""

  var lang by remember { mutableStateOf("en") }
  fun templateText(code: String): String = when (code) {
    "om" -> "Akkam $firstName? Yaadachiisa salphaa: qarshiin $amt$reasonPart na biraa qabdan ammallee hin deebine. Yeroo siif mijatu naaf ergi, galatoomi!"
    "am" -> "ሰላም $firstName፣ ቀላል ማስታወሻ፦ $amt$reasonPart ገና አልተመለሰም። ሲመችህ/ሽ ብትልክልኝ አመሰግናለሁ!"
    else -> "Hey $firstName! Just a friendly reminder about the $amt$reasonPart whenever you get a chance. Thanks so much!"
  }
  var message by remember { mutableStateOf(templateText("en")) }
  var handle by remember { mutableStateOf(item.telegramHandle.orEmpty()) }

  AlertDialog(
    onDismissRequest = onDismiss,
    title = { Text("Remind ${item.person} on Telegram", fontWeight = FontWeight.SemiBold, fontSize = 17.sp) },
    text = {
      Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
          listOf("en" to "English", "om" to "Oromo", "am" to "አማርኛ").forEach { (code, lbl) ->
            val sel = lang == code
            Box(
              modifier = Modifier
                .clip(RoundedCornerShape(999.dp))
                .background(if (sel) colors.panel else colors.surfaceHigh)
                .clickable {
                  lang = code
                  message = templateText(code)
                }
                .padding(horizontal = 10.dp, vertical = 5.dp),
            ) {
              Text(lbl, fontSize = 11.sp, color = if (sel) Color.White else colors.onSurface)
            }
          }
        }
        OutlinedTextField(
          value = handle,
          onValueChange = { handle = it },
          label = { Text("@username or +2519... (optional)") },
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
          value = message,
          onValueChange = { message = it },
          label = { Text("Message") },
          minLines = 3,
          modifier = Modifier.fillMaxWidth(),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          OutlinedButton(
            onClick = {
              val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
              cm.setPrimaryClip(ClipData.newPlainText("Reminder", message))
              onCopied("Copied message.")
            },
          ) { Text("Copy") }
          Button(
            onClick = {
              val enc = URLEncoder.encode(message, "UTF-8")
              val clean = handle.trim().removePrefix("https://t.me/").removePrefix("@").trimEnd('/')
              val url = when {
                clean.isBlank() -> "https://t.me/share/url?url=%20&text=$enc"
                clean.matches(Regex("^\\+?\\d{9,15}$")) -> {
                  val p = if (clean.startsWith("+")) clean else "+$clean"
                  "https://t.me/$p?text=$enc"
                }
                else -> "https://t.me/$clean?text=$enc"
              }
              runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
              onDismiss()
            },
            colors = ButtonDefaults.buttonColors(containerColor = colors.panel, contentColor = Color.White),
          ) { Text("Open Telegram") }
        }
      }
    },
    confirmButton = {},
    dismissButton = { TextButton(onClick = onDismiss) { Text("Close") } },
  )
}
