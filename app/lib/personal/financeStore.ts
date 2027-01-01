import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  computeFinanceAnalytics,
  defaultCategoriesFallback,
  isFinanceSchemaMissing,
  normalizeFinanceAccount,
  normalizeFinanceCategory,
  normalizeFinanceTransaction,
  slugifyFinanceKey,
  type FinanceAccount,
  type FinanceAnalytics,
  type FinanceCategory,
  type FinanceTransaction,
  markFinanceDuplicates,
  type FinanceDuplicateProbe,
} from "./financeModel";
import { loadSmsPatterns } from "./financeSmsPatternStore";
import type { SmsPattern } from "./financeSmsPatterns";
import {
  computeFinancePlanningSummary,
  type FinanceBudget,
  type FinancePlan,
  type FinancePlanningSummary,
  type FinanceRecurring,
  type FinanceSavingsGoal,
} from "./financePlanningModel";
import { loadFinancePlanningData } from "./financePlanningStore";
import {
  computeFinanceReceivablesSummary,
  type FinanceReceivable,
  type FinanceReceivablesSummary,
} from "./financeReceivablesModel";
import { loadFinanceReceivablesData } from "./financeReceivablesStore";
import {
  computeConvertedAccountTotal,
  computeFinancePayablesSummary,
  computeMonthlyTrends,
  type FinanceFxRate,
  type FinancePayable,
  type FinancePayablesSummary,
  type FinanceRule,
  type FinanceTrendsSummary,
} from "./financeUpgradesModel";
import { loadFinanceUpgradesData } from "./financeUpgradesStore";

const ACCOUNTS_TABLE = "personal_finance_accounts";
const CATEGORIES_TABLE = "personal_finance_categories";
const TX_TABLE = "personal_finance_transactions";

export const FINANCE_MIGRATION_HINT =
  "Finance tables are not set up yet. Apply supabase/migrations/20261231_personal_finance.sql in Supabase first.";

function wrapSchemaError(error: unknown): never {
  if (isFinanceSchemaMissing(error)) {
    throw new Error(FINANCE_MIGRATION_HINT);
  }
  throw error;
}

export async function listFinanceAccounts(
  client: SupabaseClient,
  { includeArchived = false } = {},
): Promise<FinanceAccount[]> {
  let req = client
    .from(ACCOUNTS_TABLE)
    .select("*")
    .order("is_archived", { ascending: true })
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (!includeArchived) req = req.eq("is_archived", false);
  const { data, error } = await req;
  if (error) wrapSchemaError(error);
  return (data ?? []).map((row) => normalizeFinanceAccount(row as Record<string, unknown>));
}

export async function resolveFinanceAccount(
  client: SupabaseClient,
  idOrSlug: string,
): Promise<FinanceAccount> {
  const value = idOrSlug.trim();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
  let query = client.from(ACCOUNTS_TABLE).select("*").limit(1);
  if (isUuid) {
    query = query.eq("id", value);
  } else {
    query = query.or(`slug.eq.${slugifyFinanceKey(value)},name.ilike.${value.replace(/[%,()*\\]/g, "")}`);
  }
  const { data, error } = await query;
  if (error) wrapSchemaError(error);
  if (!data?.length) throw new Error(`Finance account not found (${idOrSlug}).`);
  return normalizeFinanceAccount(data[0] as Record<string, unknown>);
}

export async function upsertFinanceAccount(
  client: SupabaseClient,
  input: {
    id?: string;
    slug?: string;
    name: string;
    account_type?: FinanceAccount["account_type"];
    currency?: string;
    color?: string;
    logo?: string | null;
    opening_balance?: number;
    opening_date?: string | null;
    include_in_total?: boolean;
    is_archived?: boolean;
    notes?: string;
    sort_order?: number;
  },
): Promise<FinanceAccount> {
  const slug = slugifyFinanceKey(input.slug || input.name);
  const payload = {
    slug,
    name: input.name.trim(),
    ...(input.account_type !== undefined ? { account_type: input.account_type } : {}),
    ...(input.currency !== undefined ? { currency: input.currency.toUpperCase() } : {}),
    ...(input.color !== undefined ? { color: input.color } : {}),
    ...(input.logo !== undefined ? { logo: input.logo } : {}),
    ...(input.opening_balance !== undefined ? { opening_balance: input.opening_balance } : {}),
    ...(input.opening_date !== undefined ? { opening_date: input.opening_date } : {}),
    ...(input.include_in_total !== undefined ? { include_in_total: input.include_in_total } : {}),
    ...(input.is_archived !== undefined ? { is_archived: input.is_archived } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
    ...(input.sort_order !== undefined ? { sort_order: input.sort_order } : {}),
  };

  if (input.id) {
    const { data, error } = await client
      .from(ACCOUNTS_TABLE)
      .update(payload)
      .eq("id", input.id)
      .select("*")
      .maybeSingle();
    if (error) wrapSchemaError(error);
    if (!data) throw new Error("Finance account not found.");
    return normalizeFinanceAccount(data as Record<string, unknown>);
  }

  const { data, error } = await client
    .from(ACCOUNTS_TABLE)
    .upsert(payload, { onConflict: "slug" })
    .select("*")
    .single();
  if (error) wrapSchemaError(error);
  return normalizeFinanceAccount(data as Record<string, unknown>);
}

export async function listFinanceCategories(client: SupabaseClient): Promise<FinanceCategory[]> {
  const { data, error } = await client
    .from(CATEGORIES_TABLE)
    .select("*")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error) wrapSchemaError(error);
  const rows = (data ?? []).map((row) => normalizeFinanceCategory(row as Record<string, unknown>));
  if (rows.length > 0) return rows;
  return defaultCategoriesFallback.map((cat, idx) => ({
    ...cat,
    id: `default-${idx}`,
    created_at: "",
    updated_at: "",
  }));
}

export async function upsertFinanceCategory(
  client: SupabaseClient,
  input: {
    slug?: string;
    name: string;
    direction?: FinanceCategory["direction"];
    kind?: FinanceCategory["kind"];
    color?: string;
    sort_order?: number;
  },
): Promise<FinanceCategory> {
  const slug = slugifyFinanceKey(input.slug || input.name);
  const { data, error } = await client
    .from(CATEGORIES_TABLE)
    .upsert(
      {
        slug,
        name: input.name.trim(),
        direction: input.direction ?? "out",
        kind: input.kind ?? "expense",
        color: input.color ?? "#2a78d6",
        sort_order: input.sort_order ?? 500,
      },
      { onConflict: "slug" },
    )
    .select("*")
    .single();
  if (error) wrapSchemaError(error);
  return normalizeFinanceCategory(data as Record<string, unknown>);
}

export async function listAllFinanceTransactions(
  client: SupabaseClient,
  limit = 5000,
): Promise<FinanceTransaction[]> {
  const { data, error } = await client
    .from(TX_TABLE)
    .select("*")
    .order("tx_date", { ascending: true })
    .order("tx_time", { ascending: true, nullsFirst: true })
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) wrapSchemaError(error);
  return (data ?? []).map((row) => normalizeFinanceTransaction(row as Record<string, unknown>));
}

export type FinanceTxFilter = {
  month?: string;
  from_date?: string;
  to_date?: string;
  account_id?: string;
  direction?: "in" | "out";
  category_slug?: string;
  counterparty?: string;
  needs_review?: boolean;
  is_held?: boolean;
  is_internal_transfer?: boolean;
  query?: string;
  limit?: number;
  offset?: number;
};

export async function listFinanceTransactions(
  client: SupabaseClient,
  filter: FinanceTxFilter = {},
): Promise<{ transactions: FinanceTransaction[]; total: number }> {
  let req = client.from(TX_TABLE).select("*", { count: "exact" });

  if (filter.month && /^\d{4}-\d{2}$/.test(filter.month)) {
    const [year, month] = filter.month.split("-").map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    req = req.gte("tx_date", `${filter.month}-01`).lte("tx_date", `${filter.month}-${String(lastDay).padStart(2, "0")}`);
  }
  if (filter.from_date) req = req.gte("tx_date", filter.from_date);
  if (filter.to_date) req = req.lte("tx_date", filter.to_date);
  if (filter.account_id) req = req.eq("account_id", filter.account_id);
  if (filter.direction) req = req.eq("direction", filter.direction);
  if (filter.category_slug) req = req.eq("category_slug", filter.category_slug);
  if (filter.counterparty) req = req.ilike("counterparty", `%${filter.counterparty.replace(/[%,()*\\]/g, "")}%`);
  if (filter.needs_review !== undefined) req = req.eq("needs_review", filter.needs_review);
  if (filter.is_held !== undefined) req = req.eq("is_held", filter.is_held);
  if (filter.is_internal_transfer !== undefined) req = req.eq("is_internal_transfer", filter.is_internal_transfer);
  const cleanedQ = filter.query?.replace(/[%,()*\\]/g, " ").trim();
  if (cleanedQ) {
    req = req.or(`counterparty.ilike.%${cleanedQ}%,description.ilike.%${cleanedQ}%,category_slug.ilike.%${cleanedQ}%,held_for.ilike.%${cleanedQ}%`);
  }

  const limit = filter.limit ?? 100;
  const offset = filter.offset ?? 0;

  const { data, count, error } = await req
    .order("tx_date", { ascending: false })
    .order("tx_time", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) wrapSchemaError(error);

  return {
    transactions: (data ?? []).map((row) => normalizeFinanceTransaction(row as Record<string, unknown>)),
    total: count ?? 0,
  };
}

export async function recordFinanceTransaction(
  client: SupabaseClient,
  input: {
    account_id: string;
    tx_date: string;
    tx_time?: string | null;
    direction: "in" | "out";
    amount: number;
    fee?: number;
    fee_estimated?: boolean;
    category_slug?: string;
    counterparty?: string;
    description?: string;
    reported_balance?: number | null;
    transfer_account_id?: string | null;
    is_internal_transfer?: boolean;
    is_held?: boolean;
    held_for?: string;
    pass_through_amount?: number;
    pass_through_for?: string;
    needs_review?: boolean;
    is_atm_cashout?: boolean;
    tags?: string[];
    project_id?: string | null;
    external_ref?: string | null;
    source?: "manual" | "mcp" | "import" | "sms";
  },
): Promise<FinanceTransaction> {
  const row = {
    account_id: input.account_id,
    tx_date: input.tx_date,
    tx_time: input.tx_time ?? null,
    direction: input.direction,
    amount: input.amount,
    fee: input.fee ?? 0,
    fee_estimated: input.fee_estimated ?? false,
    category_slug: input.category_slug ? slugifyFinanceKey(input.category_slug) : "uncategorized",
    counterparty: input.counterparty ?? "",
    description: input.description ?? "",
    reported_balance: input.reported_balance ?? null,
    transfer_account_id: input.transfer_account_id ?? null,
    is_internal_transfer: input.is_internal_transfer ?? false,
    is_held: input.is_held ?? false,
    held_for: input.held_for ?? "",
    pass_through_amount: input.pass_through_amount ?? 0,
    pass_through_for: input.pass_through_for ?? "",
    needs_review: input.needs_review ?? false,
    is_atm_cashout: input.is_atm_cashout ?? false,
    tags: input.tags ?? [],
    project_id: input.project_id ?? null,
    external_ref: input.external_ref ?? null,
    source: input.source ?? "manual",
  };

  const { data, error } = await client.from(TX_TABLE).insert(row).select("*").single();
  if (error) wrapSchemaError(error);
  return normalizeFinanceTransaction(data as Record<string, unknown>);
}

/** Creates an atomic-feeling paired out + in internal transfer between two owned accounts. */
export async function recordFinanceTransfer(
  client: SupabaseClient,
  input: {
    from_account_id: string;
    to_account_id: string;
    tx_date: string;
    tx_time?: string | null;
    amount: number;
    fee?: number;
    fee_estimated?: boolean;
    description?: string;
    reported_balance_from?: number | null;
    reported_balance_to?: number | null;
    pass_through_amount?: number;
    pass_through_for?: string;
    external_ref?: string | null;
    source?: "manual" | "mcp" | "import" | "sms";
  },
): Promise<{ out_tx: FinanceTransaction; in_tx: FinanceTransaction; pair_id: string }> {
  if (input.from_account_id === input.to_account_id) {
    throw new Error("Choose two different accounts for a transfer.");
  }
  const accounts = await listFinanceAccounts(client, { includeArchived: true });
  const from = accounts.find((a) => a.id === input.from_account_id);
  const to = accounts.find((a) => a.id === input.to_account_id);
  if (!from || !to) throw new Error("One or both accounts were not found.");

  const pairId = randomUUID();
  const baseRef = input.external_ref?.trim();

  const outRow = {
    account_id: from.id,
    tx_date: input.tx_date,
    tx_time: input.tx_time ?? null,
    direction: "out" as const,
    amount: input.amount,
    fee: input.fee ?? 0,
    fee_estimated: input.fee_estimated ?? false,
    category_slug: "internal-transfer",
    counterparty: `My ${to.name}`,
    description: input.description ?? `Transfer to ${to.name}`,
    reported_balance: input.reported_balance_from ?? null,
    transfer_pair_id: pairId,
    transfer_account_id: to.id,
    is_internal_transfer: true,
    pass_through_amount: input.pass_through_amount ?? 0,
    pass_through_for: input.pass_through_for ?? "",
    external_ref: baseRef ? `${baseRef}:out` : null,
    source: input.source ?? "manual",
  };

  const inRow = {
    account_id: to.id,
    tx_date: input.tx_date,
    tx_time: input.tx_time ?? null,
    direction: "in" as const,
    amount: input.amount,
    fee: 0,
    fee_estimated: false,
    category_slug: "internal-transfer",
    counterparty: from.name,
    description: input.description ?? `Transfer from ${from.name}`,
    reported_balance: input.reported_balance_to ?? null,
    transfer_pair_id: pairId,
    transfer_account_id: from.id,
    is_internal_transfer: true,
    pass_through_amount: input.pass_through_amount ?? 0,
    pass_through_for: input.pass_through_for ?? "",
    external_ref: baseRef ? `${baseRef}:in` : null,
    source: input.source ?? "manual",
  };

  const { data, error } = await client.from(TX_TABLE).insert([outRow, inRow]).select("*");
  if (error) wrapSchemaError(error);
  const inserted = (data ?? []).map((row) => normalizeFinanceTransaction(row as Record<string, unknown>));
  const out_tx = inserted.find((t) => t.direction === "out") ?? inserted[0];
  const in_tx = inserted.find((t) => t.direction === "in") ?? inserted[1];
  return { out_tx, in_tx, pair_id: pairId };
}

export async function updateFinanceTransaction(
  client: SupabaseClient,
  id: string,
  changes: Partial<
    Pick<
      FinanceTransaction,
      | "account_id"
      | "tx_date"
      | "tx_time"
      | "direction"
      | "amount"
      | "fee"
      | "fee_estimated"
      | "category_slug"
      | "counterparty"
      | "description"
      | "reported_balance"
      | "is_internal_transfer"
      | "is_held"
      | "held_for"
      | "pass_through_amount"
      | "pass_through_for"
      | "needs_review"
      | "is_atm_cashout"
      | "tags"
      | "project_id"
    >
  >,
): Promise<FinanceTransaction> {
  const patch: Record<string, unknown> = { ...changes };
  if (changes.category_slug !== undefined) {
    patch.category_slug = slugifyFinanceKey(changes.category_slug);
  }
  const { data, error } = await client
    .from(TX_TABLE)
    .update(patch)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) wrapSchemaError(error);
  if (!data) throw new Error("Transaction not found.");
  return normalizeFinanceTransaction(data as Record<string, unknown>);
}

export async function deleteFinanceTransaction(
  client: SupabaseClient,
  id: string,
  { deletePair = true } = {},
): Promise<{ deleted_ids: string[] }> {
  const { data: existing, error: fetchError } = await client
    .from(TX_TABLE)
    .select("id,transfer_pair_id")
    .eq("id", id)
    .maybeSingle();
  if (fetchError) wrapSchemaError(fetchError);
  if (!existing) throw new Error("Transaction not found.");

  const pairId = existing.transfer_pair_id ? String(existing.transfer_pair_id) : null;
  if (deletePair && pairId) {
    const { data: deleted, error } = await client
      .from(TX_TABLE)
      .delete()
      .eq("transfer_pair_id", pairId)
      .select("id");
    if (error) wrapSchemaError(error);
    return { deleted_ids: (deleted ?? []).map((r) => String(r.id)) };
  }

  const { error } = await client.from(TX_TABLE).delete().eq("id", id);
  if (error) wrapSchemaError(error);
  return { deleted_ids: [id] };
}

/** Which of these rows are already recorded, by reference or by what the bank reported. */
export async function findFinanceDuplicates(
  client: SupabaseClient,
  rows: FinanceDuplicateProbe[],
): Promise<boolean[]> {
  if (!rows.length) return [];
  const dates = rows.map((r) => r.tx_date).sort();
  const columns = "id,account_id,tx_date,tx_time,direction,amount,fee,reported_balance,external_ref";
  const existing = new Map<string, FinanceDuplicateProbe>();

  for (let from = 0; ; from += 1000) {
    const { data, error } = await client
      .from(TX_TABLE)
      .select(columns)
      .gte("tx_date", dates[0])
      .lte("tx_date", dates[dates.length - 1])
      .order("id")
      .range(from, from + 999);
    if (error) wrapSchemaError(error);
    for (const row of data ?? []) existing.set(String(row.id), row as FinanceDuplicateProbe);
    if ((data?.length ?? 0) < 1000) break;
  }

  // A reference stays unique even if its date was edited afterwards.
  const refs = rows.map((r) => r.external_ref).filter((ref): ref is string => Boolean(ref));
  for (let i = 0; i < refs.length; i += 100) {
    const { data, error } = await client.from(TX_TABLE).select(columns).in("external_ref", refs.slice(i, i + 100));
    if (error) wrapSchemaError(error);
    for (const row of data ?? []) existing.set(String(row.id), row as FinanceDuplicateProbe);
  }

  return markFinanceDuplicates(rows, [...existing.values()]);
}

export async function bulkImportFinanceTransactions(
  client: SupabaseClient,
  rows: Array<{
    account_id: string;
    tx_date: string;
    tx_time?: string | null;
    direction: "in" | "out";
    amount: number;
    fee?: number;
    fee_estimated?: boolean;
    category_slug?: string;
    counterparty?: string;
    description?: string;
    reported_balance?: number | null;
    transfer_account_id?: string | null;
    is_internal_transfer?: boolean;
    is_held?: boolean;
    held_for?: string;
    pass_through_amount?: number;
    pass_through_for?: string;
    needs_review?: boolean;
    is_atm_cashout?: boolean;
    tags?: string[];
    project_id?: string | null;
    external_ref?: string | null;
    source?: "manual" | "mcp" | "import" | "sms";
  }>,
): Promise<{ imported: number; skipped: number }> {
  if (!rows.length) return { imported: 0, skipped: 0 };

  const normalized = rows.map((input) => ({
    account_id: input.account_id,
    tx_date: input.tx_date,
    tx_time: input.tx_time ?? null,
    direction: input.direction,
    amount: input.amount,
    fee: input.fee ?? 0,
    fee_estimated: input.fee_estimated ?? false,
    category_slug: input.category_slug ? slugifyFinanceKey(input.category_slug) : "uncategorized",
    counterparty: input.counterparty ?? "",
    description: input.description ?? "",
    reported_balance: input.reported_balance ?? null,
    transfer_account_id: input.transfer_account_id ?? null,
    is_internal_transfer: input.is_internal_transfer ?? false,
    is_held: input.is_held ?? false,
    held_for: input.held_for ?? "",
    pass_through_amount: input.pass_through_amount ?? 0,
    pass_through_for: input.pass_through_for ?? "",
    needs_review: input.needs_review ?? false,
    is_atm_cashout: input.is_atm_cashout ?? false,
    tags: input.tags ?? [],
    project_id: input.project_id ?? null,
    external_ref: input.external_ref ?? null,
    source: input.source ?? "import",
  }));

  const duplicate = await findFinanceDuplicates(client, normalized);
  const fresh = normalized.filter((_, i) => !duplicate[i]);
  const withRef = fresh.filter((r) => r.external_ref);
  const withoutRef = fresh.filter((r) => !r.external_ref);
  let imported = 0;

  if (withRef.length) {
    const { data, error } = await client
      .from(TX_TABLE)
      .upsert(withRef, { onConflict: "external_ref", ignoreDuplicates: true })
      .select("id");
    if (error) wrapSchemaError(error);
    imported += data?.length ?? 0;
  }

  if (withoutRef.length) {
    const { data, error } = await client.from(TX_TABLE).insert(withoutRef).select("id");
    if (error) wrapSchemaError(error);
    imported += data?.length ?? 0;
  }

  return { imported, skipped: Math.max(0, rows.length - imported) };
}

export async function loadFinanceWorkspace(
  client: SupabaseClient,
  { month, accountId = null }: { month?: string; accountId?: string | null } = {},
): Promise<{
  missingSchema: boolean;
  missingPlanningSchema: boolean;
  missingReceivablesSchema: boolean;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  transactions: FinanceTransaction[];
  availableMonths: string[];
  analytics: FinanceAnalytics;
  projects: { id: string; title: string }[];
  recurring: FinanceRecurring[];
  plans: FinancePlan[];
  savings: FinanceSavingsGoal[];
  budgets: FinanceBudget[];
  planning: FinancePlanningSummary;
  receivables: FinanceReceivable[];
  receivablesSummary: FinanceReceivablesSummary;
  missingUpgradesSchema: boolean;
  payables: FinancePayable[];
  payablesSummary: FinancePayablesSummary;
  rules: FinanceRule[];
  fxRates: FinanceFxRate[];
  trends: FinanceTrendsSummary;
  convertedTotal: number;
  hasForeignCurrency: boolean;
  missingFxCurrencies: string[];
  smsPatterns: SmsPattern[];
  missingSmsPatternsSchema: boolean;
  notes: { id: string; title: string; slug: string }[];
}> {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const [accounts, categories, transactions, projectsRes, planningData, receivablesData, upgradesData, notesRes] = await Promise.all([
      listFinanceAccounts(client, { includeArchived: true }),
      listFinanceCategories(client),
      listAllFinanceTransactions(client),
      client.from("personal_projects").select("id,title").order("title", { ascending: true }).limit(100),
      loadFinancePlanningData(client),
      loadFinanceReceivablesData(client),
      loadFinanceUpgradesData(client),
      client.from("notes").select("id,title,slug").order("updated_at", { ascending: false }).limit(80),
    ]);
    const sms = await loadSmsPatterns(client);

    const monthSet = new Set<string>(transactions.map((t) => t.tx_date.slice(0, 7)));
    const currentMonth = new Date().toISOString().slice(0, 7);
    monthSet.add(currentMonth);
    const availableMonths = [...monthSet].sort((a, b) => b.localeCompare(a));

    const chosenMonth =
      month === "all" || (month && /^\d{4}-\d{2}$/.test(month))
        ? month
        : transactions.length
          ? availableMonths[0]
          : currentMonth;

    const validAccountId =
      accountId && accounts.some((a) => a.id === accountId) ? accountId : null;

    const analytics = computeFinanceAnalytics({
      accounts,
      categories,
      allTransactions: transactions,
      month: chosenMonth,
      accountId: validAccountId,
    });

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

    const receivablesSummary = computeFinanceReceivablesSummary({
      receivables: receivablesData.receivables,
      currency: analytics.currency,
      today,
    });

    const payablesSummary = computeFinancePayablesSummary({
      payables: upgradesData.payables,
      currency: analytics.currency,
      fxRates: upgradesData.fxRates,
      today,
    });

    const trends = computeMonthlyTrends({
      transactions,
      selectedMonth: chosenMonth,
      selectedAccountId: validAccountId,
      monthsCount: 12,
      categories,
    });

    const fxTotal = computeConvertedAccountTotal(analytics.accounts, upgradesData.fxRates, analytics.currency);

    return {
      missingSchema: false,
      smsPatterns: sms.patterns,
      missingSmsPatternsSchema: sms.missing,
      missingPlanningSchema: planningData.missingPlanningSchema,
      missingReceivablesSchema: receivablesData.missingReceivablesSchema,
      missingUpgradesSchema: upgradesData.missingUpgradesSchema,
      accounts,
      categories,
      transactions,
      availableMonths,
      analytics,
      projects: (projectsRes.data ?? []) as { id: string; title: string }[],
      recurring: planningData.recurring,
      plans: planningData.plans,
      savings: planningData.savings,
      budgets: planningData.budgets,
      planning,
      receivables: receivablesData.receivables,
      receivablesSummary,
      payables: upgradesData.payables,
      payablesSummary,
      rules: upgradesData.rules,
      fxRates: upgradesData.fxRates,
      trends,
      convertedTotal: fxTotal.total,
      hasForeignCurrency: fxTotal.hasForeignCurrency,
      missingFxCurrencies: fxTotal.missingCurrencies,
      notes: ((notesRes.data ?? []) as { id: string; title: string; slug: string }[]),
    };
  } catch (error) {
    if (isFinanceSchemaMissing(error) || (error instanceof Error && error.message === FINANCE_MIGRATION_HINT)) {
      const currentMonth = new Date().toISOString().slice(0, 7);
      const fallbackCats = defaultCategoriesFallback.map((c, idx) => ({
        ...c,
        id: `default-${idx}`,
        created_at: "",
        updated_at: "",
      }));
      const analytics = computeFinanceAnalytics({
        accounts: [],
        categories: fallbackCats,
        allTransactions: [],
        month: currentMonth,
      });
      return {
        missingSchema: true,
      smsPatterns: [],
      missingSmsPatternsSchema: true,
        missingPlanningSchema: true,
        missingReceivablesSchema: true,
        missingUpgradesSchema: true,
        accounts: [],
        categories: fallbackCats,
        transactions: [],
        availableMonths: [currentMonth],
        analytics,
        projects: [],
        recurring: [],
        plans: [],
        savings: [],
        budgets: [],
        planning: computeFinancePlanningSummary({
          mineNow: 0,
          moneyIn: 0,
          moneyOut: 0,
          accounts: [],
          categories: fallbackCats,
          byCategory: [],
          recurring: [],
          plans: [],
          savings: [],
          budgets: [],
          today,
        }),
        receivables: [],
        receivablesSummary: computeFinanceReceivablesSummary({
          receivables: [],
          currency: analytics.currency,
          today,
        }),
        payables: [],
        payablesSummary: computeFinancePayablesSummary({
          payables: [],
          currency: analytics.currency,
          today,
        }),
        rules: [],
        fxRates: [],
        trends: computeMonthlyTrends({
          transactions: [],
          selectedMonth: currentMonth,
          monthsCount: 12,
          categories: fallbackCats,
        }),
        convertedTotal: 0,
        hasForeignCurrency: false,
        missingFxCurrencies: [],
        notes: [],
      };
    }
    throw error;
  }
}
