"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import {
  financeAccountSchema,
  financeCategorySchema,
  financeTransactionPatchSchema,
  financeTransactionSchema,
  financeTransferSchema,
} from "../../lib/personal/financeModel";
import {
  deleteFinanceTransaction,
  recordFinanceTransaction,
  recordFinanceTransfer,
  updateFinanceTransaction,
  upsertFinanceAccount,
  upsertFinanceCategory,
} from "../../lib/personal/financeStore";
import { personalIdSchema } from "../../lib/personal/model";

export type FinanceActionResult = { ok?: boolean; error?: string; message?: string };

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const optStr = (form: FormData, key: string) => {
  const v = str(form, key);
  return v ? v : null;
};
const optNum = (form: FormData, key: string) => {
  const v = str(form, key);
  if (!v) return null;
  const n = Number(v.replaceAll(",", ""));
  return Number.isFinite(n) ? n : Number.NaN;
};

function formatActionError(error: unknown): string {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    const field = issue.path[0]?.toString().replaceAll("_", " ");
    return field ? `${field}: ${issue.message}` : issue.message;
  }
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Could not save finance change.";
}

function revalidateFinance() {
  revalidatePath("/personal/finance");
  revalidatePath("/personal", "layout");
}

export async function addFinanceTransactionAction(form: FormData): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const mode = str(form, "mode");
    if (mode === "transfer") {
      const parsed = financeTransferSchema.parse({
        from_account_id: str(form, "from_account_id"),
        to_account_id: str(form, "to_account_id"),
        tx_date: str(form, "tx_date"),
        tx_time: optStr(form, "tx_time"),
        amount: str(form, "amount").replaceAll(",", ""),
        fee: str(form, "fee").replaceAll(",", "") || "0",
        fee_estimated: form.get("fee_estimated") === "on",
        description: str(form, "description"),
        pass_through_amount: str(form, "pass_through_amount").replaceAll(",", "") || "0",
        pass_through_for: str(form, "pass_through_for"),
        source: "manual",
      });
      await recordFinanceTransfer(client, parsed);
      revalidateFinance();
      return { ok: true, message: "Transfer recorded." };
    }

    const rawTags = str(form, "tags");
    const parsed = financeTransactionSchema.parse({
      account_id: str(form, "account_id"),
      tx_date: str(form, "tx_date"),
      tx_time: optStr(form, "tx_time"),
      direction: str(form, "direction"),
      amount: str(form, "amount").replaceAll(",", "") || "0",
      fee: str(form, "fee").replaceAll(",", "") || "0",
      fee_estimated: form.get("fee_estimated") === "on",
      category_slug: str(form, "category_slug") || "uncategorized",
      counterparty: str(form, "counterparty"),
      description: str(form, "description"),
      is_held: form.get("is_held") === "on",
      held_for: str(form, "held_for"),
      pass_through_amount: str(form, "pass_through_amount").replaceAll(",", "") || "0",
      pass_through_for: str(form, "pass_through_for"),
      needs_review: form.get("needs_review") === "on",
      is_atm_cashout: form.get("is_atm_cashout") === "on",
      tags: rawTags ? rawTags.split(",").map((t) => t.trim()).filter(Boolean) : [],
      project_id: optStr(form, "project_id"),
      source: "manual",
    });

    await recordFinanceTransaction(client, parsed);
    revalidateFinance();
    return { ok: true, message: parsed.direction === "in" ? "Money in recorded." : "Money out recorded." };
  } catch (error) {
    return { error: formatActionError(error) };
  }
}

export async function updateFinanceTransactionAction(form: FormData): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const id = personalIdSchema.parse(str(form, "id"));
    const rawTags = form.has("tags") ? str(form, "tags") : undefined;
    const changes = financeTransactionPatchSchema.parse({
      ...(form.has("account_id") ? { account_id: str(form, "account_id") } : {}),
      ...(form.has("tx_date") ? { tx_date: str(form, "tx_date") } : {}),
      ...(form.has("tx_time") ? { tx_time: optStr(form, "tx_time") } : {}),
      ...(form.has("direction") ? { direction: str(form, "direction") } : {}),
      ...(form.has("amount") ? { amount: str(form, "amount").replaceAll(",", "") || "0" } : {}),
      ...(form.has("fee") ? { fee: str(form, "fee").replaceAll(",", "") || "0" } : {}),
      ...(form.has("fee_estimated_present") ? { fee_estimated: form.get("fee_estimated") === "on" } : {}),
      ...(form.has("category_slug") ? { category_slug: str(form, "category_slug") || "uncategorized" } : {}),
      ...(form.has("counterparty") ? { counterparty: str(form, "counterparty") } : {}),
      ...(form.has("description") ? { description: str(form, "description") } : {}),
      ...(form.has("reported_balance") ? { reported_balance: optNum(form, "reported_balance") } : {}),
      ...(form.has("is_held_present") ? { is_held: form.get("is_held") === "on" } : {}),
      ...(form.has("held_for") ? { held_for: str(form, "held_for") } : {}),
      ...(form.has("pass_through_amount") ? { pass_through_amount: str(form, "pass_through_amount").replaceAll(",", "") || "0" } : {}),
      ...(form.has("pass_through_for") ? { pass_through_for: str(form, "pass_through_for") } : {}),
      ...(form.has("needs_review_present") ? { needs_review: form.get("needs_review") === "on" } : {}),
      ...(form.has("is_atm_cashout_present") ? { is_atm_cashout: form.get("is_atm_cashout") === "on" } : {}),
      ...(form.has("project_id") ? { project_id: optStr(form, "project_id") } : {}),
      ...(rawTags !== undefined
        ? { tags: rawTags ? rawTags.split(",").map((t) => t.trim()).filter(Boolean) : [] }
        : {}),
    });

    await updateFinanceTransaction(client, id, changes);
    revalidateFinance();
    return { ok: true, message: "Transaction updated." };
  } catch (error) {
    return { error: formatActionError(error) };
  }
}

export async function toggleFinanceAtmAction(id: string, isAtm: boolean): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const validId = personalIdSchema.parse(id);
    await updateFinanceTransaction(client, validId, {
      is_atm_cashout: isAtm,
      needs_review: isAtm ? false : undefined,
    });
    revalidateFinance();
    return { ok: true, message: isAtm ? "Tagged as ATM cash out." : "ATM tag removed." };
  } catch (error) {
    return { error: formatActionError(error) };
  }
}

export async function deleteFinanceTransactionAction(id: string): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const validId = personalIdSchema.parse(id);
    await deleteFinanceTransaction(client, validId, { deletePair: true });
    revalidateFinance();
    return { ok: true, message: "Transaction deleted." };
  } catch (error) {
    return { error: formatActionError(error) };
  }
}

export async function upsertFinanceAccountAction(form: FormData): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const id = optStr(form, "id") ?? undefined;
    const parsed = financeAccountSchema.parse({
      slug: optStr(form, "slug") ?? undefined,
      name: str(form, "name"),
      account_type: str(form, "account_type") || "bank",
      currency: str(form, "currency") || "ETB",
      color: str(form, "color") || "#2a78d6",
      opening_balance: str(form, "opening_balance").replaceAll(",", "") || "0",
      opening_date: optStr(form, "opening_date"),
      include_in_total: form.get("include_in_total") !== "off",
      is_archived: form.get("is_archived") === "on",
      notes: str(form, "notes"),
      sort_order: str(form, "sort_order") || "100",
      ...(form.has("logo") ? { logo: optStr(form, "logo") } : {}),
    });
    await upsertFinanceAccount(client, { id, ...parsed });
    revalidateFinance();
    return { ok: true, message: id ? "Account updated." : "Account saved." };
  } catch (error) {
    return { error: formatActionError(error) };
  }
}

export async function upsertFinanceCategoryAction(form: FormData): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const parsed = financeCategorySchema.parse({
      slug: optStr(form, "slug") ?? undefined,
      name: str(form, "name"),
      direction: str(form, "direction") || "out",
      kind: str(form, "kind") || "expense",
      color: str(form, "color") || "#2a78d6",
      sort_order: str(form, "sort_order") || "500",
    });
    await upsertFinanceCategory(client, parsed);
    revalidateFinance();
    return { ok: true, message: "Category saved." };
  } catch (error) {
    return { error: formatActionError(error) };
  }
}
