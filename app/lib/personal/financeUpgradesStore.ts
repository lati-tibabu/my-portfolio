import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  computeFinanceAnalytics,
  isFinanceSchemaMissing,
  normalizeFinanceAccount,
  normalizeFinanceCategory,
  normalizeFinanceTransaction,
  slugifyFinanceKey,
  type FinanceTransaction,
} from "./financeModel";
import {
  computeFinancePlanningSummary,
  type UpcomingEvent,
} from "./financePlanningModel";
import { loadFinancePlanningData } from "./financePlanningStore";
import {
  computeFinanceReceivablesSummary,
  type ReceivableComputed,
} from "./financeReceivablesModel";
import { loadFinanceReceivablesData } from "./financeReceivablesStore";
import {
  isFinanceUpgradesSchemaMissing,
  matchFinanceRule,
  normalizeFinanceFxRate,
  normalizeFinancePayable,
  normalizeFinanceRule,
  computeFinancePayablesSummary,
  type FinanceFxRate,
  type FinancePayable,
  type FinancePayableStatus,
  type FinanceRule,
  type PayableComputed,
} from "./financeUpgradesModel";
import { addDaysToDate, personalToday } from "./model";
import { recordFinanceTransaction } from "./financeStore";

const PAYABLES_TABLE = "personal_finance_payables";
const RULES_TABLE = "personal_finance_rules";
const FX_TABLE = "personal_finance_fx_rates";
const TX_TABLE = "personal_finance_transactions";

export const FINANCE_UPGRADES_MIGRATION_HINT =
  "Finance upgrades tables are not set up yet. Apply supabase/migrations/20270101_02_personal_finance_upgrades.sql in Supabase first.";

const DEFAULT_FX_RATES: FinanceFxRate[] = [
  { currency: "ETB", rate_to_base: 1, updated_at: "" },
  { currency: "USD", rate_to_base: 125, updated_at: "" },
  { currency: "EUR", rate_to_base: 135, updated_at: "" },
  { currency: "GBP", rate_to_base: 158, updated_at: "" },
];

function wrapUpgradesError(error: unknown): never {
  if (isFinanceUpgradesSchemaMissing(error)) {
    throw new Error(FINANCE_UPGRADES_MIGRATION_HINT);
  }
  throw error;
}

// ---------------------------------------------------------------------------
// Payables ("Money I owe")
// ---------------------------------------------------------------------------

export async function listFinancePayables(client: SupabaseClient): Promise<FinancePayable[]> {
  const { data, error } = await client
    .from(PAYABLES_TABLE)
    .select("*")
    .order("status", { ascending: true })
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("borrowed_date", { ascending: false })
    .order("person", { ascending: true });
  if (error) wrapUpgradesError(error);
  return (data ?? []).map((r) => normalizeFinancePayable(r as Record<string, unknown>));
}

export async function upsertFinancePayable(
  client: SupabaseClient,
  input: {
    id?: string;
    person: string;
    reason?: string;
    amount: number;
    amount_paid?: number;
    currency?: string;
    borrowed_date: string;
    due_date?: string | null;
    account_id?: string | null;
    status?: FinancePayableStatus;
    notes?: string;
    recordTx?: boolean;
  },
): Promise<FinancePayable> {
  const amount = Math.round(input.amount * 100) / 100;
  const amountPaid = Math.min(amount, Math.max(0, Math.round((input.amount_paid ?? 0) * 100) / 100));
  const status: FinancePayableStatus =
    input.status === "forgiven"
      ? "forgiven"
      : input.status === "settled" || amountPaid >= amount
        ? "settled"
        : "open";
  const finalPaid = status === "settled" ? amount : amountPaid;

  const payload = {
    person: input.person.trim(),
    reason: input.reason?.trim() ?? "",
    amount,
    amount_paid: finalPaid,
    currency: (input.currency || "ETB").toUpperCase(),
    borrowed_date: input.borrowed_date,
    due_date: input.due_date ?? null,
    account_id: input.account_id ?? null,
    status,
    notes: input.notes?.trim() ?? "",
  };

  if (input.id) {
    const { data, error } = await client
      .from(PAYABLES_TABLE)
      .update(payload)
      .eq("id", input.id)
      .select("*")
      .maybeSingle();
    if (error) wrapUpgradesError(error);
    if (!data) throw new Error("Entry not found.");
    return normalizeFinancePayable(data as Record<string, unknown>);
  }

  const { data, error } = await client.from(PAYABLES_TABLE).insert(payload).select("*").single();
  if (error) wrapUpgradesError(error);
  const created = normalizeFinancePayable(data as Record<string, unknown>);

  if (input.recordTx && input.account_id) {
    await recordFinanceTransaction(client, {
      account_id: input.account_id,
      tx_date: input.borrowed_date,
      direction: "in",
      amount,
      category_slug: "borrowed-money",
      counterparty: created.person,
      description: created.reason ? `Borrowed: ${created.reason}` : `Borrowed from ${created.person}`,
      tags: ["debt", "payable"],
      source: "manual",
    });
  }

  return created;
}

export async function adjustFinancePayable(
  client: SupabaseClient,
  id: string,
  {
    amount,
    mode,
    accountId,
    txDate,
  }: {
    amount: number;
    mode: "paid" | "borrowed_more";
    accountId?: string | null;
    txDate?: string;
  },
): Promise<FinancePayable> {
  const { data: existingRow, error: fetchErr } = await client
    .from(PAYABLES_TABLE)
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) wrapUpgradesError(fetchErr);
  if (!existingRow) throw new Error("Entry not found.");
  const existing = normalizeFinancePayable(existingRow as Record<string, unknown>);

  const delta = Math.round(Math.abs(amount) * 100) / 100;
  if (delta <= 0) throw new Error("Enter an amount greater than 0.");

  let nextAmount = existing.amount;
  let nextPaid = existing.amount_paid;
  let nextStatus: FinancePayableStatus = existing.status;

  if (mode === "paid") {
    nextPaid = Math.min(existing.amount, Math.round((existing.amount_paid + delta) * 100) / 100);
    if (nextPaid >= existing.amount) nextStatus = "settled";
  } else {
    nextAmount = Math.round((existing.amount + delta) * 100) / 100;
    nextStatus = "open";
  }

  const { data, error } = await client
    .from(PAYABLES_TABLE)
    .update({ amount: nextAmount, amount_paid: nextPaid, status: nextStatus })
    .eq("id", id)
    .select("*")
    .single();
  if (error) wrapUpgradesError(error);
  const updated = normalizeFinancePayable(data as Record<string, unknown>);

  if (accountId) {
    await recordFinanceTransaction(client, {
      account_id: accountId,
      tx_date: txDate || new Date().toISOString().slice(0, 10),
      direction: mode === "paid" ? "out" : "in",
      amount: delta,
      category_slug: mode === "paid" ? "debt-repayment" : "borrowed-money",
      counterparty: updated.person,
      description:
        mode === "paid"
          ? updated.reason
            ? `Paid back: ${updated.reason}`
            : `Paid back ${updated.person}`
          : updated.reason
            ? `Borrowed more: ${updated.reason}`
            : `Borrowed more from ${updated.person}`,
      tags: ["debt", "payable"],
      source: "manual",
    });
  }

  return updated;
}

export async function setFinancePayableStatus(
  client: SupabaseClient,
  id: string,
  status: FinancePayableStatus,
): Promise<FinancePayable> {
  const { data: existingRow, error: fetchErr } = await client
    .from(PAYABLES_TABLE)
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) wrapUpgradesError(fetchErr);
  if (!existingRow) throw new Error("Entry not found.");
  const existing = normalizeFinancePayable(existingRow as Record<string, unknown>);

  const patch =
    status === "settled"
      ? { status, amount_paid: existing.amount }
      : status === "forgiven"
        ? { status }
        : {
            status,
            amount_paid: existing.amount_paid >= existing.amount ? 0 : existing.amount_paid,
          };

  const { data, error } = await client
    .from(PAYABLES_TABLE)
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) wrapUpgradesError(error);
  return normalizeFinancePayable(data as Record<string, unknown>);
}

export async function deleteFinancePayable(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from(PAYABLES_TABLE).delete().eq("id", id);
  if (error) wrapUpgradesError(error);
}

// ---------------------------------------------------------------------------
// Counterparty Rules
// ---------------------------------------------------------------------------

export async function listFinanceRules(client: SupabaseClient): Promise<FinanceRule[]> {
  const { data, error } = await client
    .from(RULES_TABLE)
    .select("*")
    .order("is_active", { ascending: false })
    .order("priority", { ascending: true })
    .order("name", { ascending: true });
  if (error) wrapUpgradesError(error);
  return (data ?? []).map((r) => normalizeFinanceRule(r as Record<string, unknown>));
}

export async function upsertFinanceRule(
  client: SupabaseClient,
  input: {
    id?: string;
    name: string;
    pattern: string;
    match_type?: FinanceRule["match_type"];
    direction?: FinanceRule["direction"];
    category_slug?: string;
    is_internal_transfer?: boolean;
    is_atm_cashout?: boolean;
    tags?: string[];
    priority?: number;
    is_active?: boolean;
  },
): Promise<FinanceRule> {
  const payload = {
    name: input.name.trim(),
    pattern: input.pattern.trim(),
    match_type: input.match_type ?? "contains",
    direction: input.direction ?? "both",
    category_slug: slugifyFinanceKey(input.category_slug || "uncategorized"),
    is_internal_transfer: Boolean(input.is_internal_transfer),
    is_atm_cashout: Boolean(input.is_atm_cashout),
    tags: (input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 10),
    priority: input.priority ?? 100,
    is_active: input.is_active !== false,
  };
  if (input.id) {
    const { data, error } = await client
      .from(RULES_TABLE)
      .update(payload)
      .eq("id", input.id)
      .select("*")
      .maybeSingle();
    if (error) wrapUpgradesError(error);
    if (!data) throw new Error("Rule not found.");
    return normalizeFinanceRule(data as Record<string, unknown>);
  }
  const { data, error } = await client.from(RULES_TABLE).insert(payload).select("*").single();
  if (error) wrapUpgradesError(error);
  return normalizeFinanceRule(data as Record<string, unknown>);
}

export async function deleteFinanceRule(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from(RULES_TABLE).delete().eq("id", id);
  if (error) wrapUpgradesError(error);
}

export async function applyFinanceRulesToExisting(
  client: SupabaseClient,
  transactions: FinanceTransaction[],
): Promise<{ updated: number }> {
  const rules = await listFinanceRules(client);
  if (!rules.some((r) => r.is_active)) return { updated: 0 };

  let updated = 0;
  for (const tx of transactions) {
    if (!tx.needs_review && tx.category_slug !== "uncategorized" && tx.category_slug !== "debit-unknown-recipient") {
      continue;
    }
    const matched = matchFinanceRule(tx, rules);
    if (!matched) continue;
    const mergedTags = [...new Set([...tx.tags, ...matched.tags])].slice(0, 20);
    const { error } = await client
      .from(TX_TABLE)
      .update({
        category_slug: matched.category_slug,
        is_internal_transfer: matched.is_internal_transfer || tx.is_internal_transfer,
        is_atm_cashout: matched.is_atm_cashout || tx.is_atm_cashout,
        tags: mergedTags,
        needs_review: false,
      })
      .eq("id", tx.id);
    if (error) wrapUpgradesError(error);
    updated += 1;
  }
  return { updated };
}

// ---------------------------------------------------------------------------
// FX Rates
// ---------------------------------------------------------------------------

export async function listFinanceFxRates(client: SupabaseClient): Promise<FinanceFxRate[]> {
  const { data, error } = await client.from(FX_TABLE).select("*").order("currency", { ascending: true });
  if (error) wrapUpgradesError(error);
  const rows = (data ?? []).map((r) => normalizeFinanceFxRate(r as Record<string, unknown>));
  return rows.length ? rows : DEFAULT_FX_RATES;
}

export async function upsertFinanceFxRate(
  client: SupabaseClient,
  input: { currency: string; rate_to_base: number },
): Promise<FinanceFxRate> {
  const currency = input.currency.trim().toUpperCase();
  const { data, error } = await client
    .from(FX_TABLE)
    .upsert({ currency, rate_to_base: input.rate_to_base }, { onConflict: "currency" })
    .select("*")
    .single();
  if (error) wrapUpgradesError(error);
  return normalizeFinanceFxRate(data as Record<string, unknown>);
}

// ---------------------------------------------------------------------------
// Split Transaction
// ---------------------------------------------------------------------------

export async function splitFinanceTransaction(
  client: SupabaseClient,
  id: string,
  parts: { amount: number; category_slug: string; description?: string; counterparty?: string }[],
): Promise<{ created: number }> {
  if (parts.length < 2) throw new Error("Provide at least 2 split parts.");
  const { data: origRow, error: fetchErr } = await client
    .from(TX_TABLE)
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) throw fetchErr;
  if (!origRow) throw new Error("Transaction not found.");
  const orig = normalizeFinanceTransaction(origRow as Record<string, unknown>);

  const totalParts = Math.round(parts.reduce((s, p) => s + p.amount, 0) * 100) / 100;
  if (Math.abs(totalParts - orig.amount) > 0.05) {
    throw new Error(`Split amounts (${totalParts.toFixed(2)}) must add up to ${orig.amount.toFixed(2)}.`);
  }

  const splitGroupId = orig.split_group_id || randomUUID();
  const first = parts[0];

  const { error: updErr } = await client
    .from(TX_TABLE)
    .update({
      amount: Math.round(first.amount * 100) / 100,
      category_slug: slugifyFinanceKey(first.category_slug),
      description: first.description?.trim() || orig.description,
      counterparty: first.counterparty?.trim() || orig.counterparty,
      split_group_id: splitGroupId,
      needs_review: false,
    })
    .eq("id", id);
  if (updErr) {
    if (updErr.code === "42703") throw new Error(FINANCE_UPGRADES_MIGRATION_HINT);
    throw updErr;
  }

  const extraRows = parts.slice(1).map((p) => ({
    account_id: orig.account_id,
    tx_date: orig.tx_date,
    tx_time: orig.tx_time,
    direction: orig.direction,
    amount: Math.round(p.amount * 100) / 100,
    fee: 0,
    fee_estimated: false,
    category_slug: slugifyFinanceKey(p.category_slug),
    counterparty: p.counterparty?.trim() || orig.counterparty,
    description: p.description?.trim() || orig.description,
    reported_balance: null,
    is_internal_transfer: false,
    is_held: orig.is_held,
    held_for: orig.held_for,
    pass_through_amount: 0,
    pass_through_for: "",
    needs_review: false,
    is_atm_cashout: orig.is_atm_cashout,
    tags: orig.tags,
    project_id: orig.project_id,
    external_ref: null,
    source: orig.source,
    split_group_id: splitGroupId,
  }));

  const { error: insErr } = await client.from(TX_TABLE).insert(extraRows);
  if (insErr) throw insErr;

  return { created: extraRows.length };
}

// ---------------------------------------------------------------------------
// Soft loader for Finance Workspace + Cross-Workspace Snapshots
// ---------------------------------------------------------------------------

export async function loadFinanceUpgradesData(client: SupabaseClient): Promise<{
  missingUpgradesSchema: boolean;
  payables: FinancePayable[];
  rules: FinanceRule[];
  fxRates: FinanceFxRate[];
}> {
  try {
    const [payablesRes, rulesRes, fxRes] = await Promise.all([
      client
        .from(PAYABLES_TABLE)
        .select("*")
        .order("status", { ascending: true })
        .order("due_date", { ascending: true, nullsFirst: false })
        .order("borrowed_date", { ascending: false })
        .order("person", { ascending: true }),
      client
        .from(RULES_TABLE)
        .select("*")
        .order("is_active", { ascending: false })
        .order("priority", { ascending: true })
        .order("name", { ascending: true }),
      client.from(FX_TABLE).select("*").order("currency", { ascending: true }),
    ]);

    if (
      isFinanceUpgradesSchemaMissing(payablesRes.error) ||
      isFinanceUpgradesSchemaMissing(rulesRes.error) ||
      isFinanceUpgradesSchemaMissing(fxRes.error)
    ) {
      return { missingUpgradesSchema: true, payables: [], rules: [], fxRates: DEFAULT_FX_RATES };
    }
    if (payablesRes.error) throw payablesRes.error;
    if (rulesRes.error) throw rulesRes.error;
    if (fxRes.error) throw fxRes.error;

    const fxRows = (fxRes.data ?? []).map((r) => normalizeFinanceFxRate(r as Record<string, unknown>));
    return {
      missingUpgradesSchema: false,
      payables: (payablesRes.data ?? []).map((r) => normalizeFinancePayable(r as Record<string, unknown>)),
      rules: (rulesRes.data ?? []).map((r) => normalizeFinanceRule(r as Record<string, unknown>)),
      fxRates: fxRows.length ? fxRows : DEFAULT_FX_RATES,
    };
  } catch (err) {
    if (isFinanceUpgradesSchemaMissing(err)) {
      return { missingUpgradesSchema: true, payables: [], rules: [], fxRates: DEFAULT_FX_RATES };
    }
    throw err;
  }
}

export type FinanceCrossWorkspaceSnapshot = {
  available: boolean;
  currency: string;
  today: string;
  mine_now: number;
  safe_to_spend: number;
  owed_to_me_total: number;
  owed_by_me_total: number;
  net_worth: number;
  due_today_or_overdue: UpcomingEvent[];
  due_soon_count: number;
  overdue_receivables: ReceivableComputed[];
  overdue_payables: PayableComputed[];
  needs_review_count: number;
  gap_count: number;
};

/** Safe cross-workspace snapshot used by Dashboard and Today without ever breaking those pages. */
export async function loadFinanceCrossWorkspaceSnapshot(
  client: SupabaseClient,
  now = new Date(),
): Promise<FinanceCrossWorkspaceSnapshot> {
  const today = personalToday(undefined, now);
  const empty: FinanceCrossWorkspaceSnapshot = {
    available: false,
    currency: "ETB",
    today,
    mine_now: 0,
    safe_to_spend: 0,
    owed_to_me_total: 0,
    owed_by_me_total: 0,
    net_worth: 0,
    due_today_or_overdue: [],
    due_soon_count: 0,
    overdue_receivables: [],
    overdue_payables: [],
    needs_review_count: 0,
    gap_count: 0,
  };

  try {
    const [acctRes, catRes, txRes, planningData, recData, upgData] = await Promise.all([
      client.from("personal_finance_accounts").select("*").eq("is_archived", false),
      client.from("personal_finance_categories").select("*"),
      client.from(TX_TABLE).select("*").order("tx_date", { ascending: true }).limit(2000),
      loadFinancePlanningData(client),
      loadFinanceReceivablesData(client),
      loadFinanceUpgradesData(client),
    ]);

    if (
      isFinanceSchemaMissing(acctRes.error) ||
      isFinanceSchemaMissing(catRes.error) ||
      isFinanceSchemaMissing(txRes.error)
    ) {
      return empty;
    }
    if (acctRes.error || catRes.error || txRes.error) return empty;

    const accounts = (acctRes.data ?? []).map((r) => normalizeFinanceAccount(r as Record<string, unknown>));
    const categories = (catRes.data ?? []).map((r) => normalizeFinanceCategory(r as Record<string, unknown>));
    const transactions = (txRes.data ?? []).map((r) => normalizeFinanceTransaction(r as Record<string, unknown>));
    const month = today.slice(0, 7);

    const analytics = computeFinanceAnalytics({ accounts, categories, allTransactions: transactions, month });
    const planning = computeFinancePlanningSummary({
      mineNow: analytics.mine_now,
      moneyIn: analytics.money_in,
      moneyOut: analytics.money_out,
      accounts: analytics.accounts,
      categories,
      byCategory: analytics.by_category,
      recurring: planningData.recurring,
      plans: planningData.plans,
      savings: planningData.savings,
      budgets: planningData.budgets,
      today,
    });
    const recSummary = computeFinanceReceivablesSummary({
      receivables: recData.receivables,
      currency: analytics.currency,
      today,
    });
    const paySummary = computeFinancePayablesSummary({
      payables: upgData.payables,
      currency: analytics.currency,
      fxRates: upgData.fxRates,
      today,
    });

    const netWorth = Math.round((analytics.mine_now + recSummary.owed_total - paySummary.owed_by_me_total) * 100) / 100;

    return {
      available: true,
      currency: analytics.currency,
      today,
      mine_now: analytics.mine_now,
      safe_to_spend: planning.safe_to_spend,
      owed_to_me_total: recSummary.owed_total,
      owed_by_me_total: paySummary.owed_by_me_total,
      net_worth: netWorth,
      due_today_or_overdue: planning.upcoming_30d.filter((ev) => ev.daysAway <= 0),
      due_soon_count: planning.overdue_count + planning.due_soon_count,
      overdue_receivables: recSummary.items.filter((r) => r.is_overdue),
      overdue_payables: paySummary.items.filter((p) => p.is_overdue),
      needs_review_count: analytics.needs_review_count,
      gap_count: analytics.gaps.length,
    };
  } catch {
    return empty;
  }
}

export type WeeklyFinanceSnapshot = {
  available: boolean;
  currency: string;
  week_start: string;
  week_end: string;
  money_in: number;
  money_out: number;
  net: number;
  fees: number;
  tx_count: number;
  needs_review_count: number;
  gap_count: number;
  overdue_owed_count: number;
};

export async function loadWeeklyFinanceSnapshot(
  client: SupabaseClient,
  weekStart: string,
): Promise<WeeklyFinanceSnapshot> {
  const weekEnd = addDaysToDate(weekStart, 6);
  const empty: WeeklyFinanceSnapshot = {
    available: false,
    currency: "ETB",
    week_start: weekStart,
    week_end: weekEnd,
    money_in: 0,
    money_out: 0,
    net: 0,
    fees: 0,
    tx_count: 0,
    needs_review_count: 0,
    gap_count: 0,
    overdue_owed_count: 0,
  };
  try {
    const [txRes, acctRes, recData] = await Promise.all([
      client.from(TX_TABLE).select("*").gte("tx_date", weekStart).lte("tx_date", weekEnd),
      client.from("personal_finance_accounts").select("*").eq("is_archived", false),
      loadFinanceReceivablesData(client),
    ]);
    if (isFinanceSchemaMissing(txRes.error) || isFinanceSchemaMissing(acctRes.error)) return empty;
    if (txRes.error || acctRes.error) return empty;

    const accounts = (acctRes.data ?? []).map((r) => normalizeFinanceAccount(r as Record<string, unknown>));
    const txs = (txRes.data ?? []).map((r) => normalizeFinanceTransaction(r as Record<string, unknown>));
    const currency = accounts[0]?.currency ?? "ETB";

    let moneyIn = 0;
    let moneyOut = 0;
    let fees = 0;
    let needsReview = 0;
    for (const tx of txs) {
      if (tx.needs_review) needsReview += 1;
      fees += tx.fee;
      if (tx.is_internal_transfer) continue;
      if (tx.direction === "in" && !tx.is_held) {
        moneyIn += Math.max(0, tx.amount - tx.pass_through_amount);
      } else if (tx.direction === "out") {
        moneyOut += Math.max(0, tx.amount - tx.pass_through_amount) + tx.fee;
      }
    }
    const today = personalToday();
    const recSummary = computeFinanceReceivablesSummary({
      receivables: recData.receivables,
      currency,
      today,
    });

    return {
      available: true,
      currency,
      week_start: weekStart,
      week_end: weekEnd,
      money_in: Math.round(moneyIn * 100) / 100,
      money_out: Math.round(moneyOut * 100) / 100,
      net: Math.round((moneyIn - moneyOut) * 100) / 100,
      fees: Math.round(fees * 100) / 100,
      tx_count: txs.length,
      needs_review_count: needsReview,
      gap_count: 0,
      overdue_owed_count: recSummary.overdue_count,
    };
  } catch {
    return empty;
  }
}

export type ProjectFinanceSummary = {
  available: boolean;
  currency: string;
  income_total: number;
  expense_total: number;
  net: number;
  receivable_open_total: number;
  transactions: FinanceTransaction[];
  receivables: ReceivableComputed[];
};

export async function loadProjectFinanceSummary(
  client: SupabaseClient,
  projectId: string,
): Promise<ProjectFinanceSummary> {
  const empty: ProjectFinanceSummary = {
    available: false,
    currency: "ETB",
    income_total: 0,
    expense_total: 0,
    net: 0,
    receivable_open_total: 0,
    transactions: [],
    receivables: [],
  };
  try {
    const [txRes, acctRes, recData] = await Promise.all([
      client
        .from(TX_TABLE)
        .select("*")
        .eq("project_id", projectId)
        .order("tx_date", { ascending: false })
        .limit(50),
      client.from("personal_finance_accounts").select("currency").eq("is_archived", false).limit(1),
      loadFinanceReceivablesData(client),
    ]);
    if (isFinanceSchemaMissing(txRes.error)) return empty;
    if (txRes.error) return empty;

    const currency = acctRes.data?.[0]?.currency ? String(acctRes.data[0].currency) : "ETB";
    const txs = (txRes.data ?? []).map((r) => normalizeFinanceTransaction(r as Record<string, unknown>));
    const incomeTotal = txs
      .filter((t) => t.direction === "in" && !t.is_internal_transfer)
      .reduce((s, t) => s + Math.max(0, t.amount - t.pass_through_amount), 0);
    const expenseTotal = txs
      .filter((t) => t.direction === "out" && !t.is_internal_transfer)
      .reduce((s, t) => s + Math.max(0, t.amount - t.pass_through_amount) + t.fee, 0);

    const linkedRecs = recData.receivables.filter((r) => r.project_id === projectId);
    const recSummary = computeFinanceReceivablesSummary({
      receivables: linkedRecs,
      currency,
      today: personalToday(),
    });

    return {
      available: true,
      currency,
      income_total: Math.round(incomeTotal * 100) / 100,
      expense_total: Math.round(expenseTotal * 100) / 100,
      net: Math.round((incomeTotal - expenseTotal) * 100) / 100,
      receivable_open_total: recSummary.owed_total,
      transactions: txs,
      receivables: recSummary.items,
    };
  } catch {
    return empty;
  }
}
