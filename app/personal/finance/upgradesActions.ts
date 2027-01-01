"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import {
  bulkImportFinanceTransactions,
  listAllFinanceTransactions,
  updateFinanceTransaction,
} from "../../lib/personal/financeStore";
import {
  financeFxRateSchema,
  financePayableSchema,
  financePayableStatuses,
  financeRuleSchema,
} from "../../lib/personal/financeUpgradesModel";
import {
  adjustFinancePayable,
  applyFinanceRulesToExisting,
  deleteFinancePayable,
  deleteFinanceRule,
  setFinancePayableStatus,
  splitFinanceTransaction,
  upsertFinanceFxRate,
  upsertFinancePayable,
  upsertFinanceRule,
} from "../../lib/personal/financeUpgradesStore";
import {
  deleteSmsPattern,
  saveSmsPattern,
  setSmsPatternActive,
  smsPatternSchema,
} from "../../lib/personal/financeSmsPatternStore";
import { personalIdSchema } from "../../lib/personal/model";
import type { FinanceActionResult } from "./actions";

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const optStr = (form: FormData, key: string) => {
  const v = str(form, key);
  return v ? v : null;
};
const cleanNum = (form: FormData, key: string) => str(form, key).replaceAll(",", "");

function formatError(error: unknown): string {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    const field = issue.path[0]?.toString().replaceAll("_", " ");
    return field ? `${field}: ${issue.message}` : issue.message;
  }
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Could not save change.";
}

function revalidateFinance() {
  revalidatePath("/personal/finance");
  revalidatePath("/personal", "layout");
  revalidatePath("/personal/today");
  revalidatePath("/personal/review");
}

// ---------------------------------------------------------------------------
// SMS patterns
// ---------------------------------------------------------------------------

export async function saveSmsPatternAction(input: unknown): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    await saveSmsPattern(client, smsPatternSchema.parse(input));
    revalidateFinance();
    return { ok: true, message: "SMS pattern saved." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function setSmsPatternActiveAction(id: string, active: boolean): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    await setSmsPatternActive(client, personalIdSchema.parse(id), Boolean(active));
    revalidateFinance();
    return { ok: true, message: active ? "Pattern turned on." : "Pattern turned off." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function deleteSmsPatternAction(id: string): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    await deleteSmsPattern(client, personalIdSchema.parse(id));
    revalidateFinance();
    return { ok: true, message: "Pattern deleted." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

// ---------------------------------------------------------------------------
// SMS Import
// ---------------------------------------------------------------------------

const smsImportRowSchema = z.object({
  account_id: personalIdSchema,
  tx_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  tx_time: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  direction: z.enum(["in", "out"]),
  amount: z.coerce.number().finite().min(0),
  fee: z.coerce.number().finite().min(0).default(0),
  fee_estimated: z.boolean().default(false),
  category_slug: z.string().trim().min(1).max(80),
  counterparty: z.string().trim().max(200).default(""),
  description: z.string().trim().max(2000).default(""),
  reported_balance: z.coerce.number().finite().nullable().optional(),
  is_internal_transfer: z.boolean().default(false),
  transfer_account_id: personalIdSchema.nullable().optional(),
  needs_review: z.boolean().default(false),
  is_atm_cashout: z.boolean().default(false),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  external_ref: z.string().trim().min(1).max(200).nullable().optional(),
});

export async function importParsedSmsAction(
  rawRows: unknown[],
): Promise<FinanceActionResult & { imported?: number; skipped?: number }> {
  const client = await requirePersonalAdmin();
  try {
    const parsed = z.array(smsImportRowSchema).min(1).max(1000).parse(rawRows);
    const result = await bulkImportFinanceTransactions(
      client,
      parsed.map((row) => ({
        account_id: row.account_id,
        tx_date: row.tx_date,
        tx_time: row.tx_time ?? null,
        direction: row.direction,
        amount: row.amount,
        fee: row.fee,
        fee_estimated: row.fee_estimated,
        category_slug: row.category_slug,
        counterparty: row.counterparty,
        description: row.description,
        reported_balance: row.reported_balance ?? null,
        is_internal_transfer: row.is_internal_transfer,
        transfer_account_id: row.transfer_account_id ?? null,
        needs_review: row.needs_review,
        is_atm_cashout: row.is_atm_cashout,
        tags: row.tags,
        external_ref: row.external_ref ?? null,
        source: "sms",
      })),
    );
    revalidateFinance();
    return {
      ok: true,
      imported: result.imported,
      skipped: result.skipped,
      message: `Imported ${result.imported}${result.skipped ? `, skipped ${result.skipped} duplicate${result.skipped === 1 ? "" : "s"}` : ""}.`,
    };
  } catch (error) {
    return { error: formatError(error) };
  }
}

// ---------------------------------------------------------------------------
// Payables ("Money I owe")
// ---------------------------------------------------------------------------

export async function upsertFinancePayableAction(form: FormData): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const id = optStr(form, "id") ?? undefined;
    const parsed = financePayableSchema.parse({
      person: str(form, "person"),
      reason: str(form, "reason"),
      amount: cleanNum(form, "amount"),
      amount_paid: cleanNum(form, "amount_paid") || "0",
      currency: str(form, "currency") || "ETB",
      borrowed_date: str(form, "borrowed_date"),
      due_date: optStr(form, "due_date"),
      account_id: optStr(form, "account_id"),
      status: str(form, "status") || "open",
      notes: str(form, "notes"),
    });
    const recordTx = !id && form.get("record_tx") === "on";
    await upsertFinancePayable(client, { id, ...parsed, recordTx });
    revalidateFinance();
    return {
      ok: true,
      message: id ? "Entry updated." : recordTx ? "Saved & logged money in." : "Saved.",
    };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function adjustFinancePayableAction(form: FormData): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const id = personalIdSchema.parse(str(form, "id"));
    const mode = str(form, "mode") === "borrowed_more" ? "borrowed_more" : "paid";
    const amount = Number(cleanNum(form, "amount"));
    if (!Number.isFinite(amount) || amount <= 0) {
      return { error: "Enter an amount greater than 0." };
    }
    const accountId = optStr(form, "account_id");
    const txDate = optStr(form, "tx_date") ?? undefined;
    await adjustFinancePayable(client, id, { amount, mode, accountId, txDate });
    revalidateFinance();
    return {
      ok: true,
      message:
        mode === "paid"
          ? accountId
            ? "Payment saved & logged."
            : "Payment saved."
          : accountId
            ? "Added & logged money in."
            : "Added to amount owed.",
    };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function setFinancePayableStatusAction(
  id: string,
  status: (typeof financePayableStatuses)[number],
): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const validStatus = z.enum(financePayableStatuses).parse(status);
    await setFinancePayableStatus(client, personalIdSchema.parse(id), validStatus);
    revalidateFinance();
    return {
      ok: true,
      message:
        validStatus === "settled"
          ? "Marked paid."
          : validStatus === "forgiven"
            ? "Marked forgiven."
            : "Reopened.",
    };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function deleteFinancePayableAction(id: string): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    await deleteFinancePayable(client, personalIdSchema.parse(id));
    revalidateFinance();
    return { ok: true, message: "Deleted." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

// ---------------------------------------------------------------------------
// Counterparty Rules & FX Rates
// ---------------------------------------------------------------------------

export async function upsertFinanceRuleAction(form: FormData): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const id = optStr(form, "id") ?? undefined;
    const rawTags = str(form, "tags");
    const parsed = financeRuleSchema.parse({
      name: str(form, "name"),
      pattern: str(form, "pattern"),
      match_type: str(form, "match_type") || "contains",
      direction: str(form, "direction") || "both",
      category_slug: str(form, "category_slug") || "uncategorized",
      is_internal_transfer: form.get("is_internal_transfer") === "on",
      is_atm_cashout: form.get("is_atm_cashout") === "on",
      tags: rawTags ? rawTags.split(",").map((t) => t.trim()).filter(Boolean) : [],
      priority: Number(str(form, "priority") || "100"),
      is_active: form.get("is_active") !== "off",
    });
    await upsertFinanceRule(client, { id, ...parsed });
    revalidateFinance();
    return { ok: true, message: id ? "Rule updated." : "Rule created." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function deleteFinanceRuleAction(id: string): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    await deleteFinanceRule(client, personalIdSchema.parse(id));
    revalidateFinance();
    return { ok: true, message: "Rule deleted." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function applyRulesToUncategorizedAction(): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const all = await listAllFinanceTransactions(client);
    const { updated } = await applyFinanceRulesToExisting(client, all);
    revalidateFinance();
    return {
      ok: true,
      message: updated ? `Auto-categorized ${updated} transaction${updated === 1 ? "" : "s"}.` : "No matches found.",
    };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function upsertFinanceFxRateAction(form: FormData): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const parsed = financeFxRateSchema.parse({
      currency: str(form, "currency"),
      rate_to_base: cleanNum(form, "rate_to_base"),
    });
    await upsertFinanceFxRate(client, parsed);
    revalidateFinance();
    return { ok: true, message: `Saved ${parsed.currency} rate.` };
  } catch (error) {
    return { error: formatError(error) };
  }
}

// ---------------------------------------------------------------------------
// Quick Review Clear & Split Transaction
// ---------------------------------------------------------------------------

export async function quickCategorizeTransactionAction(
  id: string,
  category_slug: string,
  extra?: { is_atm_cashout?: boolean; is_internal_transfer?: boolean },
): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    await updateFinanceTransaction(client, personalIdSchema.parse(id), {
      category_slug,
      needs_review: false,
      ...(extra?.is_atm_cashout !== undefined ? { is_atm_cashout: extra.is_atm_cashout } : {}),
      ...(extra?.is_internal_transfer !== undefined ? { is_internal_transfer: extra.is_internal_transfer } : {}),
    });
    revalidateFinance();
    return { ok: true, message: "Categorized." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function splitFinanceTransactionAction(
  id: string,
  parts: { amount: number; category_slug: string; description?: string; counterparty?: string }[],
): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const validId = personalIdSchema.parse(id);
    const validParts = z
      .array(
        z.object({
          amount: z.coerce.number().finite().positive(),
          category_slug: z.string().trim().min(1).max(80),
          description: z.string().trim().max(2000).optional(),
          counterparty: z.string().trim().max(200).optional(),
        }),
      )
      .min(2)
      .max(10)
      .parse(parts);
    const res = await splitFinanceTransaction(client, validId, validParts);
    revalidateFinance();
    return { ok: true, message: `Split into ${res.created + 1} entries.` };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function updateTransactionMetaAction(
  id: string,
  meta: { note_id?: string | null; receipt_url?: string | null },
): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const { error } = await client
      .from("personal_finance_transactions")
      .update({
        ...(meta.note_id !== undefined ? { note_id: meta.note_id } : {}),
        ...(meta.receipt_url !== undefined ? { receipt_url: meta.receipt_url } : {}),
      })
      .eq("id", personalIdSchema.parse(id));
    if (error) {
      if (error.code === "42703") return { error: "Apply 20270101_02_personal_finance_upgrades.sql first." };
      return { error: error.message };
    }
    revalidateFinance();
    return { ok: true, message: "Saved link." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

// ---------------------------------------------------------------------------
// Telegram Reminder Actions
// ---------------------------------------------------------------------------

export async function saveReceivableTelegramAction(
  id: string,
  input: { telegram_handle: string | null; telegram_chat_id: string | null },
): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const validId = personalIdSchema.parse(id);
    const handle = input.telegram_handle?.trim().slice(0, 120) || null;
    const chatId = input.telegram_chat_id?.trim().slice(0, 64) || null;
    const { error } = await client
      .from("personal_finance_receivables")
      .update({ telegram_handle: handle, telegram_chat_id: chatId })
      .eq("id", validId);
    if (error) {
      if (error.code === "42703") {
        return { error: "Apply supabase/migrations/20270101_02_personal_finance_upgrades.sql first." };
      }
      return { error: error.message };
    }
    revalidateFinance();
    return { ok: true, message: "Telegram contact saved." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function sendTelegramReminderAction({
  chatId,
  message,
}: {
  chatId: string;
  message: string;
}): Promise<FinanceActionResult> {
  await requirePersonalAdmin();
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    return {
      error: "TELEGRAM_BOT_TOKEN is not configured in .env. Use 'Open in Telegram' or 'Copy message' instead.",
    };
  }
  const cleanChat = chatId.trim();
  const cleanMsg = message.trim();
  if (!cleanChat || !cleanMsg) {
    return { error: "Provide both a Telegram chat ID and a message." };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: cleanChat, text: cleanMsg }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
    if (!res.ok || !data.ok) {
      return { error: data.description || "Telegram API rejected the message." };
    }
    return { ok: true, message: "Reminder sent on Telegram!" };
  } catch (error) {
    return { error: formatError(error) };
  }
}
