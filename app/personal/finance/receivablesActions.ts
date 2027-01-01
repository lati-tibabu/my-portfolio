"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import {
  financeReceivableSchema,
  financeReceivableStatuses,
} from "../../lib/personal/financeReceivablesModel";
import {
  adjustFinanceReceivable,
  deleteFinanceReceivable,
  setFinanceReceivableStatus,
  upsertFinanceReceivable,
} from "../../lib/personal/financeReceivablesStore";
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
}

export async function upsertFinanceReceivableAction(form: FormData): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const id = optStr(form, "id") ?? undefined;
    const parsed = financeReceivableSchema.parse({
      person: str(form, "person"),
      reason: str(form, "reason"),
      amount: cleanNum(form, "amount"),
      amount_repaid: cleanNum(form, "amount_repaid") || "0",
      currency: str(form, "currency") || "ETB",
      lent_date: str(form, "lent_date"),
      due_date: optStr(form, "due_date"),
      account_id: optStr(form, "account_id"),
      project_id: optStr(form, "project_id"),
      telegram_handle: optStr(form, "telegram_handle"),
      telegram_chat_id: optStr(form, "telegram_chat_id"),
      status: str(form, "status") || "open",
      notes: str(form, "notes"),
    });
    const recordTx = !id && form.get("record_tx") === "on";
    await upsertFinanceReceivable(client, { id, ...parsed, recordTx });
    revalidateFinance();
    return {
      ok: true,
      message: id ? "Entry updated." : recordTx ? "Saved & logged money out." : "Saved.",
    };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function adjustFinanceReceivableAction(form: FormData): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const id = personalIdSchema.parse(str(form, "id"));
    const mode = str(form, "mode") === "lent_more" ? "lent_more" : "repaid";
    const amount = Number(cleanNum(form, "amount"));
    if (!Number.isFinite(amount) || amount <= 0) {
      return { error: "Enter an amount greater than 0." };
    }
    const accountId = optStr(form, "account_id");
    const txDate = optStr(form, "tx_date") ?? undefined;
    await adjustFinanceReceivable(client, id, { amount, mode, accountId, txDate });
    revalidateFinance();
    return {
      ok: true,
      message:
        mode === "repaid"
          ? accountId
            ? "Repayment saved & logged."
            : "Repayment saved."
          : accountId
            ? "Added & logged money out."
            : "Added to amount owed.",
    };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function setFinanceReceivableStatusAction(
  id: string,
  status: (typeof financeReceivableStatuses)[number],
): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const validStatus = z.enum(financeReceivableStatuses).parse(status);
    await setFinanceReceivableStatus(client, personalIdSchema.parse(id), validStatus);
    revalidateFinance();
    return {
      ok: true,
      message:
        validStatus === "settled"
          ? "Marked settled."
          : validStatus === "forgiven"
            ? "Marked forgiven."
            : "Reopened.",
    };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function deleteFinanceReceivableAction(id: string): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    await deleteFinanceReceivable(client, personalIdSchema.parse(id));
    revalidateFinance();
    return { ok: true, message: "Entry deleted." };
  } catch (error) {
    return { error: formatError(error) };
  }
}
