import type { SupabaseClient } from "@supabase/supabase-js";
import { slugifyFinanceKey } from "./financeModel";
import {
  advanceDueDate,
  isFinancePlanningSchemaMissing,
  normalizeFinanceBudget,
  normalizeFinancePlan,
  normalizeFinanceRecurring,
  normalizeFinanceSavings,
  type FinanceBudget,
  type FinanceFrequency,
  type FinancePlan,
  type FinancePlanPriority,
  type FinancePlanStatus,
  type FinanceRecurring,
  type FinanceSavingsGoal,
  type FinanceSavingsStatus,
} from "./financePlanningModel";
import { recordFinanceTransaction, recordFinanceTransfer } from "./financeStore";

const RECURRING_TABLE = "personal_finance_recurring";
const PLANS_TABLE = "personal_finance_plans";
const SAVINGS_TABLE = "personal_finance_savings";
const BUDGETS_TABLE = "personal_finance_budgets";

export const FINANCE_PLANNING_MIGRATION_HINT =
  "Planning tables are not set up yet. Apply supabase/migrations/20261231_02_personal_finance_planning.sql in Supabase first.";

function wrapPlanningError(error: unknown): never {
  if (isFinancePlanningSchemaMissing(error)) {
    throw new Error(FINANCE_PLANNING_MIGRATION_HINT);
  }
  throw error;
}

// ---------------------------------------------------------------------------
// Recurring Payments & Income
// ---------------------------------------------------------------------------

export async function listFinanceRecurring(
  client: SupabaseClient,
  { activeOnly = false } = {},
): Promise<FinanceRecurring[]> {
  let req = client
    .from(RECURRING_TABLE)
    .select("*")
    .order("is_active", { ascending: false })
    .order("next_due_date", { ascending: true })
    .order("title", { ascending: true });
  if (activeOnly) req = req.eq("is_active", true);
  const { data, error } = await req;
  if (error) wrapPlanningError(error);
  return (data ?? []).map((r) => normalizeFinanceRecurring(r as Record<string, unknown>));
}

export async function upsertFinanceRecurring(
  client: SupabaseClient,
  input: {
    id?: string;
    title: string;
    direction?: "in" | "out";
    amount: number;
    fee?: number;
    account_id?: string | null;
    category_slug?: string;
    counterparty?: string;
    frequency?: FinanceFrequency;
    next_due_date: string;
    end_date?: string | null;
    is_active?: boolean;
    last_paid_date?: string | null;
    notes?: string;
  },
): Promise<FinanceRecurring> {
  const payload = {
    title: input.title.trim(),
    ...(input.direction !== undefined ? { direction: input.direction } : {}),
    amount: input.amount,
    ...(input.fee !== undefined ? { fee: input.fee } : {}),
    ...(input.account_id !== undefined ? { account_id: input.account_id } : {}),
    ...(input.category_slug !== undefined ? { category_slug: slugifyFinanceKey(input.category_slug) } : {}),
    ...(input.counterparty !== undefined ? { counterparty: input.counterparty } : {}),
    ...(input.frequency !== undefined ? { frequency: input.frequency } : {}),
    next_due_date: input.next_due_date,
    ...(input.end_date !== undefined ? { end_date: input.end_date } : {}),
    ...(input.is_active !== undefined ? { is_active: input.is_active } : {}),
    ...(input.last_paid_date !== undefined ? { last_paid_date: input.last_paid_date } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
  };

  if (input.id) {
    const { data, error } = await client
      .from(RECURRING_TABLE)
      .update(payload)
      .eq("id", input.id)
      .select("*")
      .maybeSingle();
    if (error) wrapPlanningError(error);
    if (!data) throw new Error("Recurring item not found.");
    return normalizeFinanceRecurring(data as Record<string, unknown>);
  }

  const { data, error } = await client.from(RECURRING_TABLE).insert(payload).select("*").single();
  if (error) wrapPlanningError(error);
  return normalizeFinanceRecurring(data as Record<string, unknown>);
}

export async function deleteFinanceRecurring(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from(RECURRING_TABLE).delete().eq("id", id);
  if (error) wrapPlanningError(error);
}

export async function logAndAdvanceRecurring(
  client: SupabaseClient,
  id: string,
  {
    accountId,
    paidDate,
    skip = false,
  }: { accountId?: string | null; paidDate?: string; skip?: boolean } = {},
): Promise<{ recurring: FinanceRecurring; tx_id: string | null }> {
  const { data: row, error } = await client.from(RECURRING_TABLE).select("*").eq("id", id).maybeSingle();
  if (error) wrapPlanningError(error);
  if (!row) throw new Error("Recurring item not found.");
  const item = normalizeFinanceRecurring(row as Record<string, unknown>);

  const nextDue = advanceDueDate(item.next_due_date, item.frequency);
  const effectiveDate = paidDate || new Date().toISOString().slice(0, 10);
  let txId: string | null = null;

  if (!skip) {
    const targetAccountId = accountId ?? item.account_id;
    if (!targetAccountId) throw new Error("Choose an account before logging this recurring item.");
    const tx = await recordFinanceTransaction(client, {
      account_id: targetAccountId,
      tx_date: effectiveDate,
      direction: item.direction,
      amount: item.amount,
      fee: item.direction === "out" ? item.fee : 0,
      category_slug: item.category_slug,
      counterparty: item.counterparty || item.title,
      description: item.notes ? `${item.title} · ${item.notes}` : item.title,
      tags: ["recurring"],
      source: "manual",
    });
    txId = tx.id;
  }

  const stillActive = item.end_date ? nextDue <= item.end_date : item.is_active;
  const { data: updated, error: updateError } = await client
    .from(RECURRING_TABLE)
    .update({
      next_due_date: nextDue,
      ...(skip ? {} : { last_paid_date: effectiveDate }),
      is_active: stillActive,
    })
    .eq("id", id)
    .select("*")
    .single();
  if (updateError) wrapPlanningError(updateError);
  return { recurring: normalizeFinanceRecurring(updated as Record<string, unknown>), tx_id: txId };
}

export async function toggleFinanceRecurringActive(
  client: SupabaseClient,
  id: string,
  isActive: boolean,
): Promise<FinanceRecurring> {
  const { data, error } = await client
    .from(RECURRING_TABLE)
    .update({ is_active: isActive })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) wrapPlanningError(error);
  if (!data) throw new Error("Recurring item not found.");
  return normalizeFinanceRecurring(data as Record<string, unknown>);
}

// ---------------------------------------------------------------------------
// Future Plans
// ---------------------------------------------------------------------------

export async function listFinancePlans(client: SupabaseClient): Promise<FinancePlan[]> {
  const { data, error } = await client
    .from(PLANS_TABLE)
    .select("*")
    .order("status", { ascending: true })
    .order("target_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) wrapPlanningError(error);
  return (data ?? []).map((r) => normalizeFinancePlan(r as Record<string, unknown>));
}

export async function upsertFinancePlan(
  client: SupabaseClient,
  input: {
    id?: string;
    title: string;
    direction?: "in" | "out";
    amount: number;
    target_date?: string | null;
    priority?: FinancePlanPriority;
    status?: FinancePlanStatus;
    account_id?: string | null;
    category_slug?: string;
    counterparty?: string;
    notes?: string;
    linked_tx_id?: string | null;
  },
): Promise<FinancePlan> {
  const payload = {
    title: input.title.trim(),
    ...(input.direction !== undefined ? { direction: input.direction } : {}),
    amount: input.amount,
    ...(input.target_date !== undefined ? { target_date: input.target_date } : {}),
    ...(input.priority !== undefined ? { priority: input.priority } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
    ...(input.account_id !== undefined ? { account_id: input.account_id } : {}),
    ...(input.category_slug !== undefined ? { category_slug: slugifyFinanceKey(input.category_slug) } : {}),
    ...(input.counterparty !== undefined ? { counterparty: input.counterparty } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
    ...(input.linked_tx_id !== undefined ? { linked_tx_id: input.linked_tx_id } : {}),
  };

  if (input.id) {
    const { data, error } = await client
      .from(PLANS_TABLE)
      .update(payload)
      .eq("id", input.id)
      .select("*")
      .maybeSingle();
    if (error) wrapPlanningError(error);
    if (!data) throw new Error("Planned item not found.");
    return normalizeFinancePlan(data as Record<string, unknown>);
  }

  const { data, error } = await client.from(PLANS_TABLE).insert(payload).select("*").single();
  if (error) wrapPlanningError(error);
  return normalizeFinancePlan(data as Record<string, unknown>);
}

export async function deleteFinancePlan(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from(PLANS_TABLE).delete().eq("id", id);
  if (error) wrapPlanningError(error);
}

export async function setFinancePlanStatus(
  client: SupabaseClient,
  id: string,
  status: FinancePlanStatus,
): Promise<FinancePlan> {
  const { data, error } = await client
    .from(PLANS_TABLE)
    .update({ status })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) wrapPlanningError(error);
  if (!data) throw new Error("Planned item not found.");
  return normalizeFinancePlan(data as Record<string, unknown>);
}

export async function completeFinancePlanAndLog(
  client: SupabaseClient,
  id: string,
  { accountId, txDate }: { accountId?: string | null; txDate?: string } = {},
): Promise<{ plan: FinancePlan; tx_id: string }> {
  const { data: row, error } = await client.from(PLANS_TABLE).select("*").eq("id", id).maybeSingle();
  if (error) wrapPlanningError(error);
  if (!row) throw new Error("Planned item not found.");
  const plan = normalizeFinancePlan(row as Record<string, unknown>);

  const targetAccountId = accountId ?? plan.account_id;
  if (!targetAccountId) throw new Error("Choose an account to log this planned item.");

  const tx = await recordFinanceTransaction(client, {
    account_id: targetAccountId,
    tx_date: txDate || new Date().toISOString().slice(0, 10),
    direction: plan.direction,
    amount: plan.amount,
    category_slug: plan.category_slug,
    counterparty: plan.counterparty || plan.title,
    description: plan.notes ? `${plan.title} · ${plan.notes}` : plan.title,
    tags: ["planned"],
    source: "manual",
  });

  const { data: updated, error: updateError } = await client
    .from(PLANS_TABLE)
    .update({ status: "done", linked_tx_id: tx.id })
    .eq("id", id)
    .select("*")
    .single();
  if (updateError) wrapPlanningError(updateError);
  return { plan: normalizeFinancePlan(updated as Record<string, unknown>), tx_id: tx.id };
}

// ---------------------------------------------------------------------------
// Savings Goals
// ---------------------------------------------------------------------------

export async function listFinanceSavings(client: SupabaseClient): Promise<FinanceSavingsGoal[]> {
  const { data, error } = await client
    .from(SAVINGS_TABLE)
    .select("*")
    .order("status", { ascending: true })
    .order("target_date", { ascending: true, nullsFirst: false })
    .order("name", { ascending: true });
  if (error) wrapPlanningError(error);
  return (data ?? []).map((r) => normalizeFinanceSavings(r as Record<string, unknown>));
}

export async function upsertFinanceSavings(
  client: SupabaseClient,
  input: {
    id?: string;
    name: string;
    target_amount: number;
    current_amount?: number;
    currency?: string;
    target_date?: string | null;
    monthly_contribution?: number;
    account_id?: string | null;
    sync_with_account?: boolean;
    color?: string;
    status?: FinanceSavingsStatus;
    notes?: string;
  },
): Promise<FinanceSavingsGoal> {
  const payload = {
    name: input.name.trim(),
    target_amount: input.target_amount,
    ...(input.current_amount !== undefined ? { current_amount: input.current_amount } : {}),
    ...(input.currency !== undefined ? { currency: input.currency.toUpperCase() } : {}),
    ...(input.target_date !== undefined ? { target_date: input.target_date } : {}),
    ...(input.monthly_contribution !== undefined ? { monthly_contribution: input.monthly_contribution } : {}),
    ...(input.account_id !== undefined ? { account_id: input.account_id } : {}),
    ...(input.sync_with_account !== undefined ? { sync_with_account: input.sync_with_account } : {}),
    ...(input.color !== undefined ? { color: input.color } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
  };

  if (input.id) {
    const { data, error } = await client
      .from(SAVINGS_TABLE)
      .update(payload)
      .eq("id", input.id)
      .select("*")
      .maybeSingle();
    if (error) wrapPlanningError(error);
    if (!data) throw new Error("Savings goal not found.");
    return normalizeFinanceSavings(data as Record<string, unknown>);
  }

  const { data, error } = await client.from(SAVINGS_TABLE).insert(payload).select("*").single();
  if (error) wrapPlanningError(error);
  return normalizeFinanceSavings(data as Record<string, unknown>);
}

export async function adjustFinanceSavings(
  client: SupabaseClient,
  id: string,
  {
    delta,
    fromAccountId,
    txDate,
  }: { delta: number; fromAccountId?: string | null; txDate?: string },
): Promise<FinanceSavingsGoal> {
  const { data: row, error } = await client.from(SAVINGS_TABLE).select("*").eq("id", id).maybeSingle();
  if (error) wrapPlanningError(error);
  if (!row) throw new Error("Savings goal not found.");
  const goal = normalizeFinanceSavings(row as Record<string, unknown>);

  const effectiveDate = txDate || new Date().toISOString().slice(0, 10);
  if (fromAccountId && goal.account_id && fromAccountId !== goal.account_id && delta !== 0) {
    await recordFinanceTransfer(client, {
      from_account_id: delta > 0 ? fromAccountId : goal.account_id,
      to_account_id: delta > 0 ? goal.account_id : fromAccountId,
      tx_date: effectiveDate,
      amount: Math.abs(delta),
      description: `${delta > 0 ? "Save to" : "Withdraw from"} ${goal.name}`,
      source: "manual",
    });
  }

  const nextAmount = Math.max(0, Math.round((goal.current_amount + delta) * 100) / 100);
  const nextStatus: FinanceSavingsStatus =
    nextAmount >= goal.target_amount ? "completed" : goal.status === "completed" ? "active" : goal.status;

  const { data: updated, error: updateError } = await client
    .from(SAVINGS_TABLE)
    .update({ current_amount: nextAmount, status: nextStatus })
    .eq("id", id)
    .select("*")
    .single();
  if (updateError) wrapPlanningError(updateError);
  return normalizeFinanceSavings(updated as Record<string, unknown>);
}

export async function deleteFinanceSavings(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from(SAVINGS_TABLE).delete().eq("id", id);
  if (error) wrapPlanningError(error);
}

// ---------------------------------------------------------------------------
// Monthly Category Budgets
// ---------------------------------------------------------------------------

export async function listFinanceBudgets(client: SupabaseClient): Promise<FinanceBudget[]> {
  const { data, error } = await client
    .from(BUDGETS_TABLE)
    .select("*")
    .order("category_slug", { ascending: true });
  if (error) wrapPlanningError(error);
  return (data ?? []).map((r) => normalizeFinanceBudget(r as Record<string, unknown>));
}

export async function upsertFinanceBudget(
  client: SupabaseClient,
  input: { category_slug: string; monthly_limit: number },
): Promise<FinanceBudget> {
  const { data, error } = await client
    .from(BUDGETS_TABLE)
    .upsert(
      {
        category_slug: slugifyFinanceKey(input.category_slug),
        monthly_limit: input.monthly_limit,
      },
      { onConflict: "category_slug" },
    )
    .select("*")
    .single();
  if (error) wrapPlanningError(error);
  return normalizeFinanceBudget(data as Record<string, unknown>);
}

export async function deleteFinanceBudget(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from(BUDGETS_TABLE).delete().eq("id", id);
  if (error) wrapPlanningError(error);
}

// ---------------------------------------------------------------------------
// Safe Loader (never crashes the core finance dashboard if migration 02 isn't applied yet)
// ---------------------------------------------------------------------------

export async function loadFinancePlanningData(client: SupabaseClient): Promise<{
  missingPlanningSchema: boolean;
  recurring: FinanceRecurring[];
  plans: FinancePlan[];
  savings: FinanceSavingsGoal[];
  budgets: FinanceBudget[];
}> {
  try {
    const [recurring, plans, savings, budgets] = await Promise.all([
      listFinanceRecurring(client),
      listFinancePlans(client),
      listFinanceSavings(client),
      listFinanceBudgets(client),
    ]);
    return { missingPlanningSchema: false, recurring, plans, savings, budgets };
  } catch (error) {
    if (
      isFinancePlanningSchemaMissing(error) ||
      (error instanceof Error && error.message === FINANCE_PLANNING_MIGRATION_HINT)
    ) {
      return { missingPlanningSchema: true, recurring: [], plans: [], savings: [], budgets: [] };
    }
    throw error;
  }
}
