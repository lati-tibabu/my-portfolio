"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import {
  financeBudgetSchema,
  financePlanSchema,
  financePlanStatuses,
  financeRecurringSchema,
  financeSavingsSchema,
} from "../../lib/personal/financePlanningModel";
import {
  adjustFinanceSavings,
  completeFinancePlanAndLog,
  deleteFinanceBudget,
  deleteFinancePlan,
  deleteFinanceRecurring,
  deleteFinanceSavings,
  logAndAdvanceRecurring,
  setFinancePlanStatus,
  toggleFinanceRecurringActive,
  upsertFinanceBudget,
  upsertFinancePlan,
  upsertFinanceRecurring,
  upsertFinanceSavings,
} from "../../lib/personal/financePlanningStore";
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

// ---------------------------------------------------------------------------
// Recurring Payments & Income
// ---------------------------------------------------------------------------

export async function upsertFinanceRecurringAction(form: FormData): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const id = optStr(form, "id") ?? undefined;
    const parsed = financeRecurringSchema.parse({
      title: str(form, "title"),
      direction: str(form, "direction") || "out",
      amount: cleanNum(form, "amount"),
      fee: cleanNum(form, "fee") || "0",
      account_id: optStr(form, "account_id"),
      category_slug: str(form, "category_slug") || "bills-utilities",
      counterparty: str(form, "counterparty"),
      frequency: str(form, "frequency") || "monthly",
      next_due_date: str(form, "next_due_date"),
      end_date: optStr(form, "end_date"),
      is_active: form.get("is_active") !== "off",
      notes: str(form, "notes"),
    });
    await upsertFinanceRecurring(client, { id, ...parsed });
    revalidateFinance();
    return { ok: true, message: id ? "Recurring item updated." : "Recurring item added." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function logFinanceRecurringAction(
  id: string,
  options: { accountId?: string | null; paidDate?: string; skip?: boolean } = {},
): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const validId = personalIdSchema.parse(id);
    await logAndAdvanceRecurring(client, validId, options);
    revalidateFinance();
    return { ok: true, message: options.skip ? "Skipped to next date." : "Logged & advanced." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function toggleFinanceRecurringAction(id: string, active: boolean): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    await toggleFinanceRecurringActive(client, personalIdSchema.parse(id), active);
    revalidateFinance();
    return { ok: true, message: active ? "Resumed." : "Paused." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function deleteFinanceRecurringAction(id: string): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    await deleteFinanceRecurring(client, personalIdSchema.parse(id));
    revalidateFinance();
    return { ok: true, message: "Recurring item deleted." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

// ---------------------------------------------------------------------------
// Future Plans
// ---------------------------------------------------------------------------

export async function upsertFinancePlanAction(form: FormData): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const id = optStr(form, "id") ?? undefined;
    const parsed = financePlanSchema.parse({
      title: str(form, "title"),
      direction: str(form, "direction") || "out",
      amount: cleanNum(form, "amount"),
      target_date: optStr(form, "target_date"),
      priority: str(form, "priority") || "medium",
      status: str(form, "status") || "planned",
      account_id: optStr(form, "account_id"),
      category_slug: str(form, "category_slug") || "uncategorized",
      counterparty: str(form, "counterparty"),
      notes: str(form, "notes"),
    });
    await upsertFinancePlan(client, { id, ...parsed });
    revalidateFinance();
    return { ok: true, message: id ? "Plan updated." : "Plan added." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function setFinancePlanStatusAction(
  id: string,
  status: (typeof financePlanStatuses)[number],
): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    await setFinancePlanStatus(client, personalIdSchema.parse(id), z.enum(financePlanStatuses).parse(status));
    revalidateFinance();
    return { ok: true, message: `Marked ${status.replace("_", " ")}.` };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function completeFinancePlanAction(
  id: string,
  options: { accountId?: string | null; txDate?: string } = {},
): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    await completeFinancePlanAndLog(client, personalIdSchema.parse(id), options);
    revalidateFinance();
    return { ok: true, message: "Completed & logged." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function deleteFinancePlanAction(id: string): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    await deleteFinancePlan(client, personalIdSchema.parse(id));
    revalidateFinance();
    return { ok: true, message: "Plan deleted." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

// ---------------------------------------------------------------------------
// Savings Goals
// ---------------------------------------------------------------------------

export async function upsertFinanceSavingsAction(form: FormData): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const id = optStr(form, "id") ?? undefined;
    const parsed = financeSavingsSchema.parse({
      name: str(form, "name"),
      target_amount: cleanNum(form, "target_amount"),
      current_amount: cleanNum(form, "current_amount") || "0",
      currency: str(form, "currency") || "ETB",
      target_date: optStr(form, "target_date"),
      monthly_contribution: cleanNum(form, "monthly_contribution") || "0",
      account_id: optStr(form, "account_id"),
      sync_with_account: form.get("sync_with_account") === "on",
      color: str(form, "color") || "#1baf7a",
      status: str(form, "status") || "active",
      notes: str(form, "notes"),
    });
    await upsertFinanceSavings(client, { id, ...parsed });
    revalidateFinance();
    return { ok: true, message: id ? "Goal updated." : "Goal added." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function adjustFinanceSavingsAction(form: FormData): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const id = personalIdSchema.parse(str(form, "id"));
    const mode = str(form, "mode") === "withdraw" ? -1 : 1;
    const rawAmount = Number(cleanNum(form, "amount"));
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      return { error: "Enter an amount greater than 0." };
    }
    const fromAccountId = optStr(form, "from_account_id");
    const txDate = optStr(form, "tx_date") ?? undefined;
    await adjustFinanceSavings(client, id, {
      delta: mode * rawAmount,
      fromAccountId,
      txDate,
    });
    revalidateFinance();
    return { ok: true, message: mode > 0 ? "Added to savings." : "Withdrawn from savings." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function deleteFinanceSavingsAction(id: string): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    await deleteFinanceSavings(client, personalIdSchema.parse(id));
    revalidateFinance();
    return { ok: true, message: "Goal deleted." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

// ---------------------------------------------------------------------------
// Monthly Budgets
// ---------------------------------------------------------------------------

export async function upsertFinanceBudgetAction(form: FormData): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    const parsed = financeBudgetSchema.parse({
      category_slug: str(form, "category_slug"),
      monthly_limit: cleanNum(form, "monthly_limit"),
    });
    await upsertFinanceBudget(client, parsed);
    revalidateFinance();
    return { ok: true, message: "Budget saved." };
  } catch (error) {
    return { error: formatError(error) };
  }
}

export async function deleteFinanceBudgetAction(id: string): Promise<FinanceActionResult> {
  const client = await requirePersonalAdmin();
  try {
    await deleteFinanceBudget(client, personalIdSchema.parse(id));
    revalidateFinance();
    return { ok: true, message: "Budget removed." };
  } catch (error) {
    return { error: formatError(error) };
  }
}
