package com.example.financesmssync.ui.finance

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.example.financesmssync.data.MobileAccount
import com.example.financesmssync.data.MobileCategory
import com.example.financesmssync.data.MobileReceivable
import com.example.financesmssync.data.MobileTx
import com.example.financesmssync.ui.components.ButtonShape
import com.example.financesmssync.ui.components.ChipPicker
import com.example.financesmssync.ui.components.Segmented
import com.example.financesmssync.ui.components.SwitchRow
import com.example.financesmssync.ui.theme.LocalFinColors
import org.json.JSONObject
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private fun todayIso(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

private fun parseAmount(text: String): Double? = text.replace(",", "").trim().toDoubleOrNull()?.takeIf { it > 0 }

/** Bottom sheet with a scrolling form: fields stay reachable above the keyboard. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun FormSheet(title: String, onDismiss: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
  ModalBottomSheet(
    onDismissRequest = onDismiss,
    sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
  ) {
    Column(
      Modifier
        .fillMaxWidth()
        .verticalScroll(rememberScrollState())
        .imePadding()
        .navigationBarsPadding()
        .padding(horizontal = 20.dp)
        .padding(bottom = 16.dp),
      verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
      Text(title, style = MaterialTheme.typography.headlineSmall)
      content()
    }
  }
}

@Composable
private fun Field(
  value: String,
  onChange: (String) -> Unit,
  label: String,
  number: Boolean = false,
  minLines: Int = 1,
) {
  OutlinedTextField(
    value = value,
    onValueChange = onChange,
    label = { Text(label) },
    keyboardOptions = KeyboardOptions(keyboardType = if (number) KeyboardType.Decimal else KeyboardType.Text),
    singleLine = minLines == 1,
    minLines = minLines,
    shape = ButtonShape,
    modifier = Modifier.fillMaxWidth(),
  )
}

@Composable
private fun SaveButton(label: String, enabled: Boolean = true, onClick: () -> Unit) {
  Button(
    onClick = onClick,
    enabled = enabled,
    shape = ButtonShape,
    modifier = Modifier.fillMaxWidth().height(52.dp),
  ) { Text(label) }
}

@Composable
fun QuickEntrySheet(
  initialMode: String, // "in" | "out" | "transfer"
  accounts: List<MobileAccount>,
  categories: List<MobileCategory>,
  onDismiss: () -> Unit,
  onSubmit: (JSONObject) -> Unit,
) {
  var mode by remember { mutableStateOf(initialMode) }
  var amount by remember { mutableStateOf("") }
  var fee by remember { mutableStateOf("") }
  var counterparty by remember { mutableStateOf("") }
  var note by remember { mutableStateOf("") }
  var accountId by remember { mutableStateOf(accounts.firstOrNull()?.id ?: "") }
  var toAccountId by remember { mutableStateOf(accounts.getOrNull(1)?.id ?: "") }
  var picked by remember { mutableStateOf(if (initialMode == "in") "received-from-people" else "food-dining") }

  val options = categories.filter { it.direction == "both" || it.direction == mode }
  // A category picked for one direction may not exist for the other.
  val category = if (options.any { it.slug == picked }) picked else options.firstOrNull()?.slug ?: picked
  val amt = parseAmount(amount)
  val valid = amt != null && accountId.isNotBlank() &&
    (mode != "transfer" || (toAccountId.isNotBlank() && toAccountId != accountId))

  FormSheet("New entry", onDismiss) {
    Segmented(listOf("out" to "Expense", "in" to "Income", "transfer" to "Transfer"), mode) { mode = it }
    Field(amount, { amount = it }, "Amount", number = true)
    ChipPicker(
      if (mode == "transfer") "From account" else "Account",
      accounts.map { it.id to it.name },
      accountId,
    ) { accountId = it }

    if (mode == "transfer") {
      ChipPicker("To account", accounts.filter { it.id != accountId }.map { it.id to it.name }, toAccountId) { toAccountId = it }
    } else {
      Field(counterparty, { counterparty = it }, if (mode == "in") "From whom" else "Paid to")
      ChipPicker("Category", options.map { it.slug to it.name }, category) { picked = it }
    }

    Field(fee, { fee = it }, "Fee (optional)", number = true)
    Field(note, { note = it }, "Note (optional)")

    SaveButton("Save", enabled = valid) {
      val payload = JSONObject()
        .put("tx_date", todayIso())
        .put("amount", amt)
        .put("fee", parseAmount(fee) ?: 0.0)
        .put("description", note)
      if (mode == "transfer") {
        payload.put("action", "add_transfer").put("from_account_id", accountId).put("to_account_id", toAccountId)
      } else {
        payload.put("action", "add_tx")
          .put("account_id", accountId)
          .put("direction", mode)
          .put("category_slug", category)
          .put("counterparty", counterparty)
      }
      onSubmit(payload)
    }
  }
}

@Composable
fun EditTxSheet(
  tx: MobileTx,
  categories: List<MobileCategory>,
  onDismiss: () -> Unit,
  onSave: (JSONObject) -> Unit,
  onDelete: () -> Unit,
) {
  var counterparty by remember { mutableStateOf(tx.counterparty) }
  var description by remember { mutableStateOf(tx.description) }
  var categorySlug by remember { mutableStateOf(tx.categorySlug) }
  var isAtm by remember { mutableStateOf(tx.isAtmCashout) }
  var isHeld by remember { mutableStateOf(tx.isHeld) }
  var needsReview by remember { mutableStateOf(tx.needsReview) }
  var confirmDelete by remember { mutableStateOf(false) }

  FormSheet("${if (tx.direction == "in") "+" else "−"}${formatMoney(tx.amount)}", onDismiss) {
    Field(counterparty, { counterparty = it }, "Who or what")
    Field(description, { description = it }, "Note")
    ChipPicker("Category", categories.map { it.slug to it.name }, categorySlug) { categorySlug = it }
    Column {
      SwitchRow("ATM cash out", isAtm, { isAtm = it })
      SwitchRow("Held for someone", isHeld, { isHeld = it })
      SwitchRow("Needs review", needsReview, { needsReview = it })
    }
    SaveButton("Save changes") {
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
    }
    TextButton(onClick = { confirmDelete = true }, modifier = Modifier.fillMaxWidth()) {
      Text("Delete transaction", color = LocalFinColors.current.feeColor)
    }
  }

  if (confirmDelete) {
    AlertDialog(
      onDismissRequest = { confirmDelete = false },
      title = { Text("Delete transaction?") },
      text = { Text("This removes it from your ledger and cannot be undone.") },
      confirmButton = { TextButton(onClick = onDelete) { Text("Delete", color = LocalFinColors.current.feeColor) } },
      dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text("Keep") } },
    )
  }
}

@Composable
fun AddDebtSheet(
  isReceivable: Boolean,
  accounts: List<MobileAccount>,
  onDismiss: () -> Unit,
  onSubmit: (JSONObject) -> Unit,
) {
  var person by remember { mutableStateOf("") }
  var amount by remember { mutableStateOf("") }
  var reason by remember { mutableStateOf("") }
  var dueDate by remember { mutableStateOf("") }
  var tgHandle by remember { mutableStateOf("") }
  var recordTx by remember { mutableStateOf(false) }
  var accountId by remember { mutableStateOf(accounts.firstOrNull()?.id ?: "") }
  val amt = parseAmount(amount)

  FormSheet(if (isReceivable) "Someone owes me" else "I owe someone", onDismiss) {
    Field(person, { person = it }, "Person")
    Field(amount, { amount = it }, "Amount (ETB)", number = true)
    Field(reason, { reason = it }, "Reason")
    Field(dueDate, { dueDate = it }, "Due date, YYYY-MM-DD (optional)")
    if (isReceivable) Field(tgHandle, { tgHandle = it }, "Telegram username or phone (optional)")
    SwitchRow(if (isReceivable) "Also log money out" else "Also log money in", recordTx, { recordTx = it })
    if (recordTx) ChipPicker("Account", accounts.map { it.id to it.name }, accountId) { accountId = it }
    SaveButton("Save", enabled = amt != null && person.isNotBlank()) {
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
    }
  }
}

@Composable
fun TelegramReminderSheet(
  item: MobileReceivable,
  onDismiss: () -> Unit,
  onCopied: (String) -> Unit,
) {
  val context = LocalContext.current
  val firstName = item.person.trim().split(" ").firstOrNull().orEmpty().ifBlank { item.person }
  val amt = "${item.currency} ${formatMoney(item.remaining)}"
  val reasonPart = if (item.reason.isNotBlank()) " (${item.reason})" else ""

  fun templateText(code: String): String = when (code) {
    "om" -> "Akkam $firstName? Yaadachiisa salphaa: qarshiin $amt$reasonPart na biraa qabdan ammallee hin deebine. Yeroo siif mijatu naaf ergi, galatoomi!"
    "am" -> "ሰላም $firstName፣ ቀላል ማስታወሻ፦ $amt$reasonPart ገና አልተመለሰም። ሲመችህ/ሽ ብትልክልኝ አመሰግናለሁ!"
    else -> "Hey $firstName! Just a friendly reminder about the $amt$reasonPart whenever you get a chance. Thanks so much!"
  }

  var lang by remember { mutableStateOf("en") }
  var message by remember { mutableStateOf(templateText("en")) }
  var handle by remember { mutableStateOf(item.telegramHandle.orEmpty()) }

  FormSheet("Remind ${item.person}", onDismiss) {
    Segmented(listOf("en" to "English", "om" to "Oromo", "am" to "አማርኛ"), lang) {
      lang = it
      message = templateText(it)
    }
    Field(handle, { handle = it }, "Telegram username or phone (optional)")
    Field(message, { message = it }, "Message", minLines = 3)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      OutlinedButton(
        onClick = {
          val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
          cm.setPrimaryClip(ClipData.newPlainText("Reminder", message))
          onCopied("Message copied.")
          onDismiss()
        },
        shape = ButtonShape,
        modifier = Modifier.weight(1f).height(52.dp),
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
        shape = ButtonShape,
        modifier = Modifier.weight(1f).height(52.dp),
      ) { Text("Open Telegram") }
    }
  }
}
