import { z } from "zod";
import { personalDateSchema, personalIdSchema } from "./model";
import {
  effectiveCategorySlug,
  normalizeFinanceNumber,
  ownAmount,
  shiftMonth,
  type FinanceAccountSummary,
  type FinanceCategory,
  type FinanceTransaction,
} from "./financeModel";
import { daysUntil } from "./financePlanningModel";

// ---------------------------------------------------------------------------
// Payables ("Money I owe")
// ---------------------------------------------------------------------------

export const financePayableStatuses = ["open", "settled", "forgiven"] as const;
export type FinancePayableStatus = (typeof financePayableStatuses)[number];

const positiveMoney = z.coerce.number().finite().positive("Amount must be greater than 0.").max(1_000_000_000);
const nonNegativeMoney = z.coerce.number().finite().min(0, "Amount must be 0 or greater.").max(1_000_000_000);

export const financePayableSchema = z
  .object({
    person: z.string().trim().min(1, "Enter who you owe.").max(160),
    reason: z.string().trim().max(300).default(""),
    amount: positiveMoney,
    amount_paid: nonNegativeMoney.default(0),
    currency: z
      .string()
      .trim()
      .min(2)
      .max(10)
      .default("ETB")
      .transform((v) => v.toUpperCase()),
    borrowed_date: personalDateSchema,
    due_date: personalDateSchema.nullable().default(null),
    account_id: personalIdSchema.nullable().default(null),
    status: z.enum(financePayableStatuses).default("open"),
    notes: z.string().trim().max(2000).default(""),
  })
  .refine((v) => v.amount_paid <= v.amount, {
    message: "Paid amount cannot exceed total owed.",
    path: ["amount_paid"],
  });

export type FinancePayable = {
  id: string;
  person: string;
  reason: string;
  amount: number;
  amount_paid: number;
  currency: string;
  borrowed_date: string;
  due_date: string | null;
  account_id: string | null;
  status: FinancePayableStatus;
  notes: string;
  created_at: string;
  updated_at: string;
};

export type PayableComputed = FinancePayable & {
  remaining: number;
  pct_paid: number;
  days_until_due: number | null;
  is_overdue: boolean;
};

export type PayablePersonSummary = {
  key: string;
  person: string;
  currency: string;
  total_owed: number;
  total_paid: number;
  remaining: number;
  open_count: number;
  earliest_due_date: string | null;
  has_overdue: boolean;
};

export type FinancePayablesSummary = {
  today: string;
  currency: string;
  items: PayableComputed[];
  by_person: PayablePersonSummary[];
  owed_by_me_total: number;
  open_count: number;
  people_count: number;
  overdue_count: number;
  paid_total: number;
  other_currency_count: number;
};

// ---------------------------------------------------------------------------
// Counterparty Auto-Categorization Rules
// ---------------------------------------------------------------------------

export const financeRuleMatchTypes = ["contains", "starts_with", "exact", "regex"] as const;
export const financeRuleDirections = ["in", "out", "both"] as const;

export const financeRuleSchema = z.object({
  name: z.string().trim().min(1, "Enter a rule name.").max(120),
  pattern: z.string().trim().min(1, "Enter text or pattern to match.").max(200),
  match_type: z.enum(financeRuleMatchTypes).default("contains"),
  direction: z.enum(financeRuleDirections).default("both"),
  category_slug: z.string().trim().min(1).max(80).default("uncategorized"),
  is_internal_transfer: z.boolean().default(false),
  is_atm_cashout: z.boolean().default(false),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  priority: z.coerce.number().int().min(0).max(10_000).default(100),
  is_active: z.boolean().default(true),
});

export type FinanceRule = {
  id: string;
  name: string;
  pattern: string;
  match_type: (typeof financeRuleMatchTypes)[number];
  direction: (typeof financeRuleDirections)[number];
  category_slug: string;
  is_internal_transfer: boolean;
  is_atm_cashout: boolean;
  tags: string[];
  priority: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// FX Rates
// ---------------------------------------------------------------------------

export const financeFxRateSchema = z.object({
  currency: z
    .string()
    .trim()
    .min(2)
    .max(10)
    .transform((v) => v.toUpperCase()),
  rate_to_base: z.coerce.number().finite().positive("Rate must be greater than 0.").max(1_000_000),
});

export type FinanceFxRate = {
  currency: string;
  rate_to_base: number;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// Multi-Month Trends & MoM Deltas
// ---------------------------------------------------------------------------

export type MonthlyTrendPoint = {
  month: string; // YYYY-MM
  label: string; // e.g. "Dec"
  full_label: string; // e.g. "Dec 2026"
  money_in: number;
  money_out: number;
  net: number;
  fees: number;
  savings_rate: number | null;
  tx_count: number;
};

export type MomDelta = {
  previous_month: string;
  money_in_pct: number | null;
  money_out_pct: number | null;
  fees_pct: number | null;
  net_diff: number;
  category_deltas: Record<string, number | null>; // slug -> % change
};

export type FinanceTrendsSummary = {
  points: MonthlyTrendPoint[];
  avg_in: number;
  avg_out: number;
  avg_fees: number;
  avg_net: number;
  best_month: string | null;
  highest_spend_month: string | null;
  mom: MomDelta | null;
};

export function isFinanceUpgradesSchemaMissing(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: unknown; message?: unknown };
  const code = typeof e.code === "string" ? e.code : "";
  const message = typeof e.message === "string" ? e.message : "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    code === "42703" ||
    (/personal_finance_(payables|rules|fx_rates)/i.test(message) &&
      /(does not exist|not found|schema cache)/i.test(message))
  );
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function normalizeFinancePayable(row: Record<string, unknown>): FinancePayable {
  const amount = normalizeFinanceNumber(row.amount);
  const rawPaid = normalizeFinanceNumber(row.amount_paid);
  return {
    id: String(row.id),
    person: String(row.person ?? ""),
    reason: String(row.reason ?? ""),
    amount,
    amount_paid: Math.min(amount, Math.max(0, rawPaid)),
    currency: String(row.currency || "ETB").toUpperCase(),
    borrowed_date: String(row.borrowed_date),
    due_date: row.due_date ? String(row.due_date) : null,
    account_id: row.account_id ? String(row.account_id) : null,
    status: (financePayableStatuses.includes(row.status as FinancePayableStatus)
      ? row.status
      : "open") as FinancePayableStatus,
    notes: String(row.notes ?? ""),
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export function normalizeFinanceRule(row: Record<string, unknown>): FinanceRule {
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    pattern: String(row.pattern ?? ""),
    match_type: (financeRuleMatchTypes.includes(row.match_type as FinanceRule["match_type"])
      ? row.match_type
      : "contains") as FinanceRule["match_type"],
    direction: (financeRuleDirections.includes(row.direction as FinanceRule["direction"])
      ? row.direction
      : "both") as FinanceRule["direction"],
    category_slug: String(row.category_slug || "uncategorized"),
    is_internal_transfer: Boolean(row.is_internal_transfer),
    is_atm_cashout: Boolean(row.is_atm_cashout),
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    priority: normalizeFinanceNumber(row.priority, 100),
    is_active: row.is_active !== false,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export function normalizeFinanceFxRate(row: Record<string, unknown>): FinanceFxRate {
  return {
    currency: String(row.currency || "ETB").toUpperCase(),
    rate_to_base: normalizeFinanceNumber(row.rate_to_base, 1),
    updated_at: String(row.updated_at ?? ""),
  };
}

export function convertToBaseCurrency(
  amount: number,
  currency: string,
  fxRates: FinanceFxRate[],
  baseCurrency = "ETB",
): { value: number; converted: boolean; missingRate: boolean } {
  const from = currency.toUpperCase();
  const base = baseCurrency.toUpperCase();
  if (from === base) return { value: amount, converted: false, missingRate: false };
  const fromRate = fxRates.find((r) => r.currency === from)?.rate_to_base;
  const baseRate = fxRates.find((r) => r.currency === base)?.rate_to_base ?? 1;
  if (!fromRate || fromRate <= 0 || baseRate <= 0) {
    return { value: amount, converted: false, missingRate: true };
  }
  return { value: round2((amount * fromRate) / baseRate), converted: true, missingRate: false };
}

export function computeConvertedAccountTotal(
  accounts: FinanceAccountSummary[],
  fxRates: FinanceFxRate[],
  baseCurrency = "ETB",
): { total: number; hasForeignCurrency: boolean; missingCurrencies: string[] } {
  let total = 0;
  let hasForeign = false;
  const missing = new Set<string>();
  for (const acct of accounts) {
    if (!acct.include_in_total) continue;
    const res = convertToBaseCurrency(acct.current_balance, acct.currency, fxRates, baseCurrency);
    if (res.converted) hasForeign = true;
    if (res.missingRate) missing.add(acct.currency.toUpperCase());
    total += res.value;
  }
  return { total: round2(total), hasForeignCurrency: hasForeign, missingCurrencies: [...missing] };
}

export function computeFinancePayablesSummary({
  payables,
  currency = "ETB",
  fxRates = [],
  today = new Date().toISOString().slice(0, 10),
}: {
  payables: FinancePayable[];
  currency?: string;
  fxRates?: FinanceFxRate[];
  today?: string;
}): FinancePayablesSummary {
  const baseCurrency = currency.toUpperCase();
  let owedTotal = 0;
  let paidTotal = 0;
  let openCount = 0;
  let overdueCount = 0;
  let otherCurrencyCount = 0;

  const peopleMap = new Map<string, PayablePersonSummary>();

  const items: PayableComputed[] = payables.map((item) => {
    const remaining = item.status === "open" ? round2(Math.max(0, item.amount - item.amount_paid)) : 0;
    const pctPaid = item.amount > 0 ? round2(Math.min(100, (item.amount_paid / item.amount) * 100)) : 0;
    const daysAway = item.due_date ? daysUntil(item.due_date, today) : null;
    const isOverdue = item.status === "open" && remaining > 0 && daysAway !== null && daysAway < 0;

    const convRemaining = convertToBaseCurrency(remaining, item.currency, fxRates, baseCurrency);
    const convPaid = convertToBaseCurrency(item.amount_paid, item.currency, fxRates, baseCurrency);

    if (item.currency === baseCurrency || !convRemaining.missingRate) {
      if (item.status !== "forgiven") paidTotal += convPaid.value;
      if (item.status === "open" && remaining > 0) owedTotal += convRemaining.value;
    } else if (item.status === "open" && remaining > 0) {
      otherCurrencyCount += 1;
    }

    if (item.status === "open") {
      openCount += 1;
      if (isOverdue) overdueCount += 1;
      const key = `${item.person.trim().toLowerCase()}::${item.currency}`;
      const existing = peopleMap.get(key);
      if (existing) {
        existing.total_owed = round2(existing.total_owed + item.amount);
        existing.total_paid = round2(existing.total_paid + item.amount_paid);
        existing.remaining = round2(existing.remaining + remaining);
        existing.open_count += 1;
        if (item.due_date && (!existing.earliest_due_date || item.due_date < existing.earliest_due_date)) {
          existing.earliest_due_date = item.due_date;
        }
        if (isOverdue) existing.has_overdue = true;
      } else {
        peopleMap.set(key, {
          key,
          person: item.person.trim(),
          currency: item.currency,
          total_owed: round2(item.amount),
          total_paid: round2(item.amount_paid),
          remaining,
          open_count: 1,
          earliest_due_date: item.due_date,
          has_overdue: isOverdue,
        });
      }
    }

    return {
      ...item,
      remaining,
      pct_paid: pctPaid,
      days_until_due: daysAway,
      is_overdue: isOverdue,
    };
  });

  const byPerson = [...peopleMap.values()].sort(
    (a, b) => b.remaining - a.remaining || a.person.localeCompare(b.person),
  );

  return {
    today,
    currency: baseCurrency,
    items,
    by_person: byPerson,
    owed_by_me_total: round2(owedTotal),
    open_count: openCount,
    people_count: byPerson.length,
    overdue_count: overdueCount,
    paid_total: round2(paidTotal),
    other_currency_count: otherCurrencyCount,
  };
}

/**
 * Find the highest-priority active rule matching a candidate transaction.
 */
export function matchFinanceRule(
  tx: { direction: "in" | "out"; counterparty: string; description: string },
  rules: FinanceRule[],
): FinanceRule | null {
  const haystack = `${tx.counterparty} ${tx.description}`.trim().toLowerCase();
  const cpOnly = tx.counterparty.trim().toLowerCase();
  if (!haystack) return null;

  const active = [...rules]
    .filter((r) => r.is_active && (r.direction === "both" || r.direction === tx.direction))
    .sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));

  for (const rule of active) {
    const pat = rule.pattern.trim();
    if (!pat) continue;
    const patLower = pat.toLowerCase();
    try {
      if (rule.match_type === "exact") {
        if (cpOnly === patLower || haystack === patLower) return rule;
      } else if (rule.match_type === "starts_with") {
        if (cpOnly.startsWith(patLower) || haystack.startsWith(patLower)) return rule;
      } else if (rule.match_type === "regex") {
        if (new RegExp(pat, "i").test(`${tx.counterparty} ${tx.description}`)) return rule;
      } else {
        if (haystack.includes(patLower)) return rule;
      }
    } catch {
      // Ignore malformed user regex rather than crashing imports
    }
  }
  return null;
}

export function pctChange(current: number, previous: number): number | null {
  if (previous <= 0.004) return current > 0.004 ? 100 : null;
  return round2(((current - previous) / previous) * 100);
}

export function computeMonthlyTrends({
  transactions,
  selectedMonth,
  selectedAccountId = null,
  monthsCount = 6,
  categories = [],
}: {
  transactions: FinanceTransaction[];
  selectedMonth: string;
  selectedAccountId?: string | null;
  monthsCount?: number;
  categories?: FinanceCategory[];
}): FinanceTrendsSummary {
  void categories;
  const scoped = transactions.filter((t) => !selectedAccountId || t.account_id === selectedAccountId);
  const anchorMonth = /^\d{4}-\d{2}$/.test(selectedMonth)
    ? selectedMonth
    : scoped.length
      ? scoped[scoped.length - 1].tx_date.slice(0, 7)
      : new Date().toISOString().slice(0, 7);

  const monthFmt = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
  const fullFmt = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

  const monthKeys: string[] = [];
  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    monthKeys.push(shiftMonth(anchorMonth, -i));
  }

  const aggMap = new Map<
    string,
    { in: number; out: number; fees: number; txCount: number; byCat: Record<string, number> }
  >();
  for (const m of monthKeys) {
    aggMap.set(m, { in: 0, out: 0, fees: 0, txCount: 0, byCat: {} });
  }
  // Ensure previous month is tracked for MoM deltas even if monthsCount === 1
  const prevMonth = shiftMonth(anchorMonth, -1);
  if (!aggMap.has(prevMonth)) {
    aggMap.set(prevMonth, { in: 0, out: 0, fees: 0, txCount: 0, byCat: {} });
  }

  for (const tx of scoped) {
    const mk = tx.tx_date.slice(0, 7);
    const bucket = aggMap.get(mk);
    if (!bucket) continue;
    bucket.txCount += 1;
    bucket.fees = round2(bucket.fees + tx.fee);
    const isInternalOut = !selectedAccountId && tx.is_internal_transfer && tx.direction === "out";
    const isInternalIn = !selectedAccountId && tx.is_internal_transfer && tx.direction === "in";

    if (tx.direction === "in" && !tx.is_held && !isInternalIn) {
      bucket.in = round2(bucket.in + ownAmount(tx));
    } else if (tx.direction === "out") {
      const spend = (isInternalOut ? 0 : ownAmount(tx)) + tx.fee;
      bucket.out = round2(bucket.out + spend);
      if (!isInternalOut) {
        const slug = effectiveCategorySlug(tx);
        const amt = ownAmount(tx);
        if (amt > 0) bucket.byCat[slug] = round2((bucket.byCat[slug] ?? 0) + amt);
      }
      if (tx.fee > 0) bucket.byCat.__fees__ = round2((bucket.byCat.__fees__ ?? 0) + tx.fee);
    }
  }

  const points: MonthlyTrendPoint[] = monthKeys.map((mk) => {
    const [y, mo] = mk.split("-").map(Number);
    const dt = new Date(Date.UTC(y, (mo || 1) - 1, 1));
    const b = aggMap.get(mk)!;
    const net = round2(b.in - b.out);
    return {
      month: mk,
      label: monthFmt.format(dt),
      full_label: fullFmt.format(dt),
      money_in: b.in,
      money_out: b.out,
      net,
      fees: b.fees,
      savings_rate: b.in > 0 ? round2((net / b.in) * 100) : null,
      tx_count: b.txCount,
    };
  });

  const nonEmpty = points.filter((p) => p.tx_count > 0);
  const denom = Math.max(1, nonEmpty.length);
  const avgIn = round2(nonEmpty.reduce((s, p) => s + p.money_in, 0) / denom);
  const avgOut = round2(nonEmpty.reduce((s, p) => s + p.money_out, 0) / denom);
  const avgFees = round2(nonEmpty.reduce((s, p) => s + p.fees, 0) / denom);
  const avgNet = round2(nonEmpty.reduce((s, p) => s + p.net, 0) / denom);

  const bestMonth = nonEmpty.length
    ? [...nonEmpty].sort((a, b) => b.net - a.net)[0].month
    : null;
  const highestSpendMonth = nonEmpty.length
    ? [...nonEmpty].sort((a, b) => b.money_out - a.money_out)[0].month
    : null;

  let mom: MomDelta | null = null;
  if (/^\d{4}-\d{2}$/.test(selectedMonth)) {
    const curr = aggMap.get(anchorMonth);
    const prev = aggMap.get(prevMonth);
    if (curr && prev && prev.txCount > 0) {
      const categoryDeltas: Record<string, number | null> = {};
      const slugs = new Set([...Object.keys(curr.byCat), ...Object.keys(prev.byCat)]);
      for (const slug of slugs) {
        categoryDeltas[slug] = pctChange(curr.byCat[slug] ?? 0, prev.byCat[slug] ?? 0);
      }
      mom = {
        previous_month: prevMonth,
        money_in_pct: pctChange(curr.in, prev.in),
        money_out_pct: pctChange(curr.out, prev.out),
        fees_pct: pctChange(curr.fees, prev.fees),
        net_diff: round2((curr.in - curr.out) - (prev.in - prev.out)),
        category_deltas: categoryDeltas,
      };
    }
  }

  return {
    points,
    avg_in: avgIn,
    avg_out: avgOut,
    avg_fees: avgFees,
    avg_net: avgNet,
    best_month: bestMonth,
    highest_spend_month: highestSpendMonth,
    mom,
  };
}
