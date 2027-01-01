import { z } from "zod";
import { personalDateSchema, personalIdSchema, personalTimeSchema, slugifyPersonalKey } from "./model";

export const financeAccountTypes = ["bank", "wallet", "cash", "savings", "other"] as const;
export const financeDirections = ["in", "out"] as const;
export const financeCategoryDirections = ["in", "out", "both"] as const;
export const financeCategoryKinds = ["income", "expense", "transfer", "fee", "cash_out"] as const;
export const financeSources = ["manual", "mcp", "import", "sms"] as const;

export const hexColorSchema = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex color like #1baf7a.");
export const financeSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9][a-z0-9-]*$/, "Use lowercase letters, numbers, and hyphens.");

export function slugifyFinanceKey(value: string) {
  return slugifyPersonalKey(value).slice(0, 80) || "item";
}

const moneyAmount = z.coerce.number().finite().min(0, "Amount must be 0 or greater.").max(1_000_000_000);
export const nullableFinanceMoney = z.coerce.number().finite().min(-1_000_000_000).max(1_000_000_000).nullable();

export const financeAccountSchema = z.object({
  slug: financeSlugSchema.optional(),
  name: z.string().trim().min(1, "Enter an account name.").max(120),
  account_type: z.enum(financeAccountTypes).default("bank"),
  currency: z.string().trim().min(2).max(10).default("ETB").transform((v) => v.toUpperCase()),
  color: hexColorSchema.default("#2a78d6"),
  /** Data URI; null removes it, undefined leaves it unchanged. */
  logo: z
    .string()
    .max(12000, "Logo is too large.")
    .regex(/^data:image\/(png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, "Logo must be a PNG or WebP image.")
    .nullable()
    .optional(),
  opening_balance: z.coerce.number().finite().min(-1_000_000_000).max(1_000_000_000).default(0),
  opening_date: personalDateSchema.nullable().default(null),
  include_in_total: z.boolean().default(true),
  is_archived: z.boolean().default(false),
  notes: z.string().trim().max(2000).default(""),
  sort_order: z.coerce.number().int().min(0).max(10_000).default(100),
});

export const financeAccountPatchSchema = financeAccountSchema.partial();

export const financeCategorySchema = z.object({
  slug: financeSlugSchema.optional(),
  name: z.string().trim().min(1, "Enter a category name.").max(120),
  direction: z.enum(financeCategoryDirections).default("out"),
  kind: z.enum(financeCategoryKinds).default("expense"),
  color: hexColorSchema.default("#2a78d6"),
  sort_order: z.coerce.number().int().min(0).max(10_000).default(500),
});

export const financeTransactionSchema = z
  .object({
    account_id: personalIdSchema,
    tx_date: personalDateSchema,
    tx_time: personalTimeSchema.nullable().default(null),
    direction: z.enum(financeDirections),
    amount: moneyAmount,
    fee: moneyAmount.default(0),
    fee_estimated: z.boolean().default(false),
    category_slug: financeSlugSchema.default("uncategorized"),
    counterparty: z.string().trim().max(200).default(""),
    description: z.string().trim().max(2000).default(""),
    reported_balance: nullableFinanceMoney.default(null),
    transfer_account_id: personalIdSchema.nullable().default(null),
    is_internal_transfer: z.boolean().default(false),
    is_held: z.boolean().default(false),
    held_for: z.string().trim().max(160).default(""),
    pass_through_amount: moneyAmount.default(0),
    pass_through_for: z.string().trim().max(160).default(""),
    needs_review: z.boolean().default(false),
    is_atm_cashout: z.boolean().default(false),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]).transform((tags) => [...new Set(tags.map((t) => t.toLowerCase()))]),
    project_id: personalIdSchema.nullable().default(null),
    external_ref: z.string().trim().min(1).max(200).nullable().default(null),
    source: z.enum(financeSources).default("manual"),
  })
  .refine((v) => v.amount > 0 || v.fee > 0, {
    message: "Enter an amount or a fee greater than 0.",
    path: ["amount"],
  })
  .refine((v) => v.pass_through_amount <= v.amount, {
    message: "Pass-through amount cannot exceed the transaction amount.",
    path: ["pass_through_amount"],
  });

export const financeTransactionPatchSchema = z.object({
  account_id: personalIdSchema.optional(),
  tx_date: personalDateSchema.optional(),
  tx_time: personalTimeSchema.nullable().optional(),
  direction: z.enum(financeDirections).optional(),
  amount: moneyAmount.optional(),
  fee: moneyAmount.optional(),
  fee_estimated: z.boolean().optional(),
  category_slug: financeSlugSchema.optional(),
  counterparty: z.string().trim().max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  reported_balance: nullableFinanceMoney.optional(),
  is_internal_transfer: z.boolean().optional(),
  is_held: z.boolean().optional(),
  held_for: z.string().trim().max(160).optional(),
  pass_through_amount: moneyAmount.optional(),
  pass_through_for: z.string().trim().max(160).optional(),
  needs_review: z.boolean().optional(),
  is_atm_cashout: z.boolean().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).transform((tags) => [...new Set(tags.map((t) => t.toLowerCase()))]).optional(),
  project_id: personalIdSchema.nullable().optional(),
});

export const financeTransferSchema = z
  .object({
    from_account_id: personalIdSchema,
    to_account_id: personalIdSchema,
    tx_date: personalDateSchema,
    tx_time: personalTimeSchema.nullable().default(null),
    amount: z.coerce.number().finite().positive("Transfer amount must be greater than 0.").max(1_000_000_000),
    fee: moneyAmount.default(0),
    fee_estimated: z.boolean().default(false),
    description: z.string().trim().max(2000).default(""),
    reported_balance_from: nullableFinanceMoney.default(null),
    reported_balance_to: nullableFinanceMoney.default(null),
    pass_through_amount: moneyAmount.default(0),
    pass_through_for: z.string().trim().max(160).default(""),
    external_ref: z.string().trim().min(1).max(200).nullable().default(null),
    source: z.enum(financeSources).default("manual"),
  })
  .refine((v) => v.from_account_id !== v.to_account_id, {
    message: "Choose two different accounts for a transfer.",
    path: ["to_account_id"],
  })
  .refine((v) => v.pass_through_amount <= v.amount, {
    message: "Pass-through amount cannot exceed the transfer amount.",
    path: ["pass_through_amount"],
  });

export type FinanceAccount = {
  id: string;
  slug: string;
  name: string;
  account_type: (typeof financeAccountTypes)[number];
  currency: string;
  color: string;
  /** Cacheable path of the account's logo, never the image itself. */
  logo_url: string | null;
  opening_balance: number;
  opening_date: string | null;
  include_in_total: boolean;
  is_archived: boolean;
  notes: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type FinanceCategory = {
  id: string;
  slug: string;
  name: string;
  direction: (typeof financeCategoryDirections)[number];
  kind: (typeof financeCategoryKinds)[number];
  color: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type FinanceTransaction = {
  id: string;
  account_id: string;
  tx_date: string;
  tx_time: string | null;
  direction: (typeof financeDirections)[number];
  amount: number;
  fee: number;
  fee_estimated: boolean;
  category_slug: string;
  counterparty: string;
  description: string;
  reported_balance: number | null;
  transfer_pair_id: string | null;
  transfer_account_id: string | null;
  is_internal_transfer: boolean;
  is_held: boolean;
  held_for: string;
  pass_through_amount: number;
  pass_through_for: string;
  needs_review: boolean;
  is_atm_cashout: boolean;
  tags: string[];
  project_id: string | null;
  note_id?: string | null;
  receipt_url?: string | null;
  split_group_id?: string | null;
  external_ref: string | null;
  source: (typeof financeSources)[number];
  created_at: string;
  updated_at: string;
};

export function isFinanceSchemaMissing(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: unknown; message?: unknown };
  const code = typeof e.code === "string" ? e.code : "";
  const message = typeof e.message === "string" ? e.message : "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    /personal_finance_/i.test(message) && /(does not exist|not found|schema cache)/i.test(message)
  );
}

/** Supabase returns Postgres numeric columns as strings; coerce cleanly. */
export function normalizeFinanceNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function normalizeFinanceAccount(row: Record<string, unknown>): FinanceAccount {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    account_type: (row.account_type as FinanceAccount["account_type"]) || "bank",
    currency: String(row.currency || "ETB"),
    color: String(row.color || "#2a78d6"),
    logo_url: row.logo_hash ? `/api/finance/logo/${row.logo_hash}` : null,
    opening_balance: normalizeFinanceNumber(row.opening_balance),
    opening_date: row.opening_date ? String(row.opening_date) : null,
    include_in_total: row.include_in_total !== false,
    is_archived: Boolean(row.is_archived),
    notes: String(row.notes ?? ""),
    sort_order: normalizeFinanceNumber(row.sort_order, 100),
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export function normalizeFinanceCategory(row: Record<string, unknown>): FinanceCategory {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    direction: (row.direction as FinanceCategory["direction"]) || "out",
    kind: (row.kind as FinanceCategory["kind"]) || "expense",
    color: String(row.color || "#2a78d6"),
    sort_order: normalizeFinanceNumber(row.sort_order, 500),
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export function normalizeFinanceTransaction(row: Record<string, unknown>): FinanceTransaction {
  return {
    id: String(row.id),
    account_id: String(row.account_id),
    tx_date: String(row.tx_date),
    tx_time: row.tx_time ? String(row.tx_time).slice(0, 5) : null,
    direction: row.direction === "in" ? "in" : "out",
    amount: normalizeFinanceNumber(row.amount),
    fee: normalizeFinanceNumber(row.fee),
    fee_estimated: Boolean(row.fee_estimated),
    category_slug: String(row.category_slug || "uncategorized"),
    counterparty: String(row.counterparty ?? ""),
    description: String(row.description ?? ""),
    reported_balance: row.reported_balance === null || row.reported_balance === undefined ? null : normalizeFinanceNumber(row.reported_balance),
    transfer_pair_id: row.transfer_pair_id ? String(row.transfer_pair_id) : null,
    transfer_account_id: row.transfer_account_id ? String(row.transfer_account_id) : null,
    is_internal_transfer: Boolean(row.is_internal_transfer),
    is_held: Boolean(row.is_held),
    held_for: String(row.held_for ?? ""),
    pass_through_amount: normalizeFinanceNumber(row.pass_through_amount),
    pass_through_for: String(row.pass_through_for ?? ""),
    needs_review: Boolean(row.needs_review),
    is_atm_cashout: Boolean(row.is_atm_cashout),
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    project_id: row.project_id ? String(row.project_id) : null,
    note_id: row.note_id ? String(row.note_id) : null,
    receipt_url: row.receipt_url ? String(row.receipt_url) : null,
    split_group_id: row.split_group_id ? String(row.split_group_id) : null,
    external_ref: row.external_ref ? String(row.external_ref) : null,
    source: (row.source as FinanceTransaction["source"]) || "manual",
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export function formatMoney(amount: number, currency = "ETB", withSymbol = false) {
  const formatted = amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return withSymbol ? `${currency} ${formatted}` : formatted;
}

export function formatMonthLabel(monthKey: string) {
  if (monthKey === "all") return "All time";
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) return monthKey;
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, 1)),
  );
}

export function shiftMonth(monthKey: string, delta: number) {
  const [year, month] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthBounds(monthKey: string): { from: string; to: string; days: number } {
  const [year, month] = monthKey.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    from: `${monthKey}-01`,
    to: `${monthKey}-${String(lastDay).padStart(2, "0")}`,
    days: lastDay,
  };
}

export const defaultCategoriesFallback: Omit<FinanceCategory, "id" | "created_at" | "updated_at">[] = [
  { slug: "salary", name: "Salary", direction: "in", kind: "income", color: "#2a78d6", sort_order: 10 },
  { slug: "client-payment", name: "Client payment", direction: "in", kind: "income", color: "#1baf7a", sort_order: 20 },
  { slug: "received-from-people", name: "Received from people", direction: "in", kind: "income", color: "#3987e5", sort_order: 30 },
  { slug: "deposit-unknown-sender", name: "Deposit, sender not stated", direction: "in", kind: "income", color: "#64748b", sort_order: 40 },
  { slug: "held-for-someone", name: "Held for someone", direction: "in", kind: "income", color: "#eda100", sort_order: 50 },
  { slug: "small-sends", name: "Small sends to people (150 or less)", direction: "out", kind: "expense", color: "#008300", sort_order: 100 },
  { slug: "larger-sends", name: "Larger sends to people (over 150)", direction: "out", kind: "expense", color: "#e87ba4", sort_order: 110 },
  { slug: "bank-transfers-people", name: "Bank transfers to people", direction: "out", kind: "expense", color: "#2a78d6", sort_order: 120 },
  { slug: "family-support", name: "Family support", direction: "out", kind: "expense", color: "#eb6834", sort_order: 130 },
  { slug: "airtime-data", name: "Airtime & data", direction: "out", kind: "expense", color: "#1baf7a", sort_order: 140 },
  { slug: "packages", name: "Packages & bundles", direction: "out", kind: "expense", color: "#199e70", sort_order: 150 },
  { slug: "shop-payment", name: "Shop payment", direction: "out", kind: "expense", color: "#c98500", sort_order: 160 },
  { slug: "food-dining", name: "Food & dining", direction: "out", kind: "expense", color: "#d95926", sort_order: 170 },
  { slug: "transport", name: "Transport & ride", direction: "out", kind: "expense", color: "#0ea5e9", sort_order: 180 },
  { slug: "rent", name: "Rent & housing", direction: "out", kind: "expense", color: "#4a3aa7", sort_order: 185 },
  { slug: "bills-utilities", name: "Bills & utilities", direction: "out", kind: "expense", color: "#6366f1", sort_order: 190 },
  { slug: "subscriptions", name: "Subscriptions", direction: "out", kind: "expense", color: "#3987e5", sort_order: 195 },
  { slug: "cash-out-agent", name: "Cash out (agent)", direction: "out", kind: "cash_out", color: "#eda100", sort_order: 200 },
  { slug: "atm-cash-out", name: "ATM cash out", direction: "out", kind: "cash_out", color: "#c98500", sort_order: 210 },
  { slug: "debit-unknown-recipient", name: "Debit, recipient not stated", direction: "out", kind: "expense", color: "#4a3aa7", sort_order: 220 },
  { slug: "service-fee", name: "Service-fee payment", direction: "out", kind: "fee", color: "#e34948", sort_order: 230 },
  { slug: "card-issuance-fee", name: "Card issuance fee", direction: "out", kind: "fee", color: "#e34948", sort_order: 240 },
  { slug: "savings", name: "Savings", direction: "both", kind: "transfer", color: "#1baf7a", sort_order: 290 },
  { slug: "internal-transfer", name: "Transfer between my accounts", direction: "both", kind: "transfer", color: "#64748b", sort_order: 300 },
  { slug: "uncategorized", name: "Uncategorized", direction: "both", kind: "expense", color: "#767676", sort_order: 999 },
];

// ---------------------------------------------------------------------------
// Analytics Engine (shared by Web UI, Server Loaders & MCP Tools)
// ---------------------------------------------------------------------------

export type BalancePoint = {
  tx_id: string;
  tx_date: string;
  tx_time: string | null;
  counterparty: string;
  direction: "in" | "out";
  delta: number;
  balance: number;
  reported: boolean;
};

export type ReconciliationGap = {
  account_id: string;
  account_name: string;
  tx_id: string;
  tx_date: string;
  tx_time: string | null;
  expected_balance: number;
  reported_balance: number;
  diff: number;
};

export type FinanceAccountSummary = FinanceAccount & {
  period_opening: number;
  current_balance: number;
  last_balance_date: string | null;
  money_in: number;
  money_out: number;
  fees: number;
  held_in: number;
  tx_count: number;
  gap_count: number;
  history: BalancePoint[];
};

export type FlowNode = {
  key: string;
  label: string;
  value: number;
  color: string;
  kind: "opening" | "income" | "transfer" | "held" | "pass" | "gap" | "expense" | "fee" | "balance";
  category_slug?: string;
};

export type RankedRow = {
  key: string;
  label: string;
  value: number;
  count: number;
  color: string;
  pct: number;
};

export type FinanceTransferEdge = {
  from_account_id: string;
  from_name: string;
  to_account_id: string;
  to_name: string;
  color: string;
  amount: number;
  count: number;
};

export type FinanceAnalytics = {
  month: string;
  currency: string;
  selected_account_id: string | null;
  total_balance: number;
  held_total: number;
  pass_through_total: number;
  mine_now: number;
  money_in: number;
  money_out: number;
  fees_total: number;
  charged_tx_count: number;
  estimated_fees_total: number;
  fee_per_100: number;
  annualized_fees: number;
  net_change: number;
  accounts: FinanceAccountSummary[];
  transfer_edges: FinanceTransferEdge[];
  external_out_by_account: { account_id: string; name: string; color: string; amount: number }[];
  flow_left: FlowNode[];
  flow_right: FlowNode[];
  flow_total: number;
  by_category: RankedRow[];
  top_people: RankedRow[];
  fees_by_account: RankedRow[];
  fees_by_type: RankedRow[];
  top_fees: {
    id: string;
    tx_date: string;
    account_name: string;
    counterparty: string;
    amount: number;
    fee: number;
    fee_estimated: boolean;
  }[];
  daily_out: Record<string, number>;
  daily_in: Record<string, number>;
  gaps: ReconciliationGap[];
  needs_review_count: number;
  held_items: { id: string; tx_date: string; account_name: string; counterparty: string; held_for: string; amount: number; direction: "in" | "out" }[];
  client_payments: { id: string; tx_date: string; account_name: string; counterparty: string; description: string; amount: number; project_id: string | null }[];
  client_payments_total: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

function extractExternalSeq(ref: string | null): number | null {
  if (!ref) return null;
  const m = ref.match(/:(\d+)$/);
  return m ? Number(m[1]) : null;
}

function compareTransactions(a: FinanceTransaction, b: FinanceTransaction): number {
  const dateCmp = a.tx_date.localeCompare(b.tx_date);
  if (dateCmp !== 0) return dateCmp;
  const timeCmp = (a.tx_time ?? "00:00").localeCompare(b.tx_time ?? "00:00");
  if (timeCmp !== 0) return timeCmp;
  // Preserve original SMS/import order when multiple messages arrive in the same minute.
  const seqA = extractExternalSeq(a.external_ref);
  const seqB = extractExternalSeq(b.external_ref);
  if (seqA !== null && seqB !== null && seqA !== seqB) return seqA - seqB;
  const createdCmp = a.created_at.localeCompare(b.created_at);
  if (createdCmp !== 0) return createdCmp;
  return a.id.localeCompare(b.id);
}

export function effectiveCategorySlug(tx: FinanceTransaction) {
  return tx.is_atm_cashout ? "atm-cash-out" : tx.category_slug || "uncategorized";
}

export function ownAmount(tx: FinanceTransaction) {
  return Math.max(0, tx.amount - tx.pass_through_amount);
}

function feeTypeLabel(tx: FinanceTransaction, catName: string) {
  const slug = effectiveCategorySlug(tx);
  if (slug === "card-issuance-fee") return "Card issuance";
  if (slug === "service-fee") return "Service-fee payment";
  if (tx.is_internal_transfer) return "Moving between my accounts";
  if (slug === "cash-out-agent" || slug === "atm-cash-out") return "Cash-out fee";
  if (slug === "family-support") return "Family transfer fee";
  if (tx.needs_review || slug === "debit-unknown-recipient") return "Unlabeled debit fees";
  if (slug === "bank-transfers-people" || slug === "small-sends" || slug === "larger-sends") return "Sending to people";
  return catName;
}

export function computeFinanceAnalytics({
  accounts,
  categories,
  allTransactions,
  month = "all",
  accountId = null,
}: {
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  allTransactions: FinanceTransaction[];
  month?: string;
  accountId?: string | null;
}): FinanceAnalytics {
  const activeAccounts = accounts.filter((a) => !a.is_archived || allTransactions.some((t) => t.account_id === a.id));
  const accountMap = new Map(activeAccounts.map((a) => [a.id, a]));
  const catList = categories.length ? categories : defaultCategoriesFallback.map((c, i) => ({ ...c, id: `fallback-${i}`, created_at: "", updated_at: "" }));
  const catMap = new Map(catList.map((c) => [c.slug, c]));

  const sortedAll = [...allTransactions].sort(compareTransactions);
  const isAllMonths = month === "all" || !/^\d{4}-\d{2}$/.test(month);
  const monthPrefix = isAllMonths ? "" : `${month}-`;

  const periodStart = isAllMonths ? null : `${month}-01`;
  const inPeriod = (tx: FinanceTransaction) => isAllMonths || tx.tx_date.startsWith(monthPrefix);

  const allGaps: ReconciliationGap[] = [];
  const accountSummaries: FinanceAccountSummary[] = [];

  for (const account of activeAccounts) {
    const acctTxs = sortedAll.filter((t) => t.account_id === account.id);
    let running = account.opening_balance;
    let periodOpening = account.opening_balance;
    let periodOpened = false;
    let lastDate: string | null = account.opening_date;
    let moneyIn = 0;
    let moneyOut = 0;
    let fees = 0;
    let heldIn = 0;
    let txCount = 0;
    let gapCount = 0;
    const history: BalancePoint[] = [];

    for (const tx of acctTxs) {
      if (!periodOpened && periodStart && tx.tx_date >= periodStart) {
        periodOpening = running;
        periodOpened = true;
      }

      const delta = tx.direction === "in" ? tx.amount - tx.fee : -(tx.amount + tx.fee);
      const expected = round2(running + delta);

      if (tx.reported_balance !== null) {
        const diff = round2(tx.reported_balance - expected);
        if (Math.abs(diff) > 0.01) {
          const gap: ReconciliationGap = {
            account_id: account.id,
            account_name: account.name,
            tx_id: tx.id,
            tx_date: tx.tx_date,
            tx_time: tx.tx_time,
            expected_balance: expected,
            reported_balance: tx.reported_balance,
            diff,
          };
          if (inPeriod(tx)) {
            allGaps.push(gap);
            gapCount += 1;
          }
        }
        running = tx.reported_balance;
      } else {
        running = expected;
      }

      lastDate = tx.tx_date;

      if (inPeriod(tx)) {
        txCount += 1;
        fees += tx.fee;
        if (tx.direction === "in") {
          moneyIn += tx.amount;
          if (tx.is_held) heldIn += tx.amount;
        } else {
          moneyOut += tx.amount + tx.fee;
        }
        history.push({
          tx_id: tx.id,
          tx_date: tx.tx_date,
          tx_time: tx.tx_time,
          counterparty: tx.counterparty || catMap.get(effectiveCategorySlug(tx))?.name || "Transaction",
          direction: tx.direction,
          delta: round2(delta),
          balance: round2(running),
          reported: tx.reported_balance !== null,
        });
      }
    }

    if (!periodOpened && periodStart) {
      periodOpening = running;
    }

    accountSummaries.push({
      ...account,
      period_opening: round2(periodOpening),
      current_balance: round2(running),
      last_balance_date: lastDate,
      money_in: round2(moneyIn),
      money_out: round2(moneyOut),
      fees: round2(fees),
      held_in: round2(heldIn),
      tx_count: txCount,
      gap_count: gapCount,
      history,
    });
  }

  // Track cumulative held across ALL time so "Mine now" is always accurate even when viewing a single month.
  const heldAllItems = sortedAll.filter((tx) => tx.is_held);
  const heldBalanceAllTime = round2(
    heldAllItems.reduce((sum, tx) => sum + (tx.direction === "in" ? tx.amount : -tx.amount), 0),
  );
  const scopedHeldBalance = accountId
    ? round2(
        heldAllItems
          .filter((tx) => tx.account_id === accountId)
          .reduce((sum, tx) => sum + (tx.direction === "in" ? tx.amount : -tx.amount), 0),
      )
    : heldBalanceAllTime;

  const focusedAccounts = accountId
    ? accountSummaries.filter((a) => a.id === accountId)
    : accountSummaries.filter((a) => a.include_in_total);

  const periodTxs = sortedAll.filter(
    (tx) => inPeriod(tx) && (!accountId || tx.account_id === accountId),
  );
  const allPeriodTxs = sortedAll.filter((tx) => inPeriod(tx));

  const totalBalance = round2(focusedAccounts.reduce((s, a) => s + a.current_balance, 0));
  const heldTotal = Math.max(0, scopedHeldBalance);
  const mineNow = round2(totalBalance - heldTotal);

  const isInternalOut = (tx: FinanceTransaction) =>
    !accountId && tx.is_internal_transfer && tx.direction === "out";
  const isInternalIn = (tx: FinanceTransaction) =>
    !accountId && tx.is_internal_transfer && tx.direction === "in";

  const moneyIn = round2(
    periodTxs
      .filter((tx) => tx.direction === "in" && !tx.is_held && !isInternalIn(tx))
      .reduce((s, tx) => s + ownAmount(tx), 0),
  );

  const moneyOut = round2(
    periodTxs
      .filter((tx) => tx.direction === "out")
      .reduce((s, tx) => s + (isInternalOut(tx) ? 0 : ownAmount(tx)) + tx.fee, 0),
  );

  const passThroughTotal = round2(
    periodTxs
      .filter((tx) => tx.direction === "out" && !isInternalOut(tx))
      .reduce((s, tx) => s + tx.pass_through_amount, 0),
  );

  const chargedTxs = periodTxs.filter((tx) => tx.fee > 0);
  const feesTotal = round2(chargedTxs.reduce((s, tx) => s + tx.fee, 0));
  const estimatedFeesTotal = round2(chargedTxs.filter((tx) => tx.fee_estimated).reduce((s, tx) => s + tx.fee, 0));
  const chargedPrincipal = chargedTxs.reduce((s, tx) => s + tx.amount, 0);
  const feePer100 = chargedPrincipal > 0 ? round2((feesTotal / chargedPrincipal) * 100) : 0;

  // Annualize fees based on span (1 month -> *12)
  const uniqueMonths = new Set(allPeriodTxs.map((t) => t.tx_date.slice(0, 7)));
  const monthCount = Math.max(1, isAllMonths ? uniqueMonths.size : 1);
  const annualizedFees = Math.round((feesTotal / monthCount) * 12);

  // Account-to-account transfer edges (always global across accounts for connection map)
  const edgeMap = new Map<string, FinanceTransferEdge>();
  for (const tx of allPeriodTxs) {
    if (tx.direction === "out" && tx.is_internal_transfer && tx.transfer_account_id) {
      const from = accountMap.get(tx.account_id);
      const to = accountMap.get(tx.transfer_account_id);
      if (!from || !to) continue;
      const key = `${from.id}->${to.id}`;
      const existing = edgeMap.get(key) ?? {
        from_account_id: from.id,
        from_name: from.name,
        to_account_id: to.id,
        to_name: to.name,
        color: from.color,
        amount: 0,
        count: 0,
      };
      existing.amount = round2(existing.amount + tx.amount);
      existing.count += 1;
      edgeMap.set(key, existing);
    }
  }
  const transferEdges = [...edgeMap.values()].sort((a, b) => b.amount - a.amount);

  const externalOutByAccount = activeAccounts
    .filter((a) => a.include_in_total || a.id === accountId)
    .map((account) => {
      const amount = round2(
        allPeriodTxs
          .filter((tx) => tx.account_id === account.id && tx.direction === "out")
          .reduce((s, tx) => s + (tx.is_internal_transfer ? 0 : tx.amount) + tx.fee, 0),
      );
      return { account_id: account.id, name: account.name, color: account.color, amount };
    });

  // Ranked lists helper
  const buildRanked = (
    items: { key: string; label: string; value: number; color: string }[],
  ): RankedRow[] => {
    const map = new Map<string, { label: string; value: number; count: number; color: string }>();
    for (const item of items) {
      if (item.value <= 0.004) continue;
      const prev = map.get(item.key) ?? { label: item.label, value: 0, count: 0, color: item.color };
      prev.value = round2(prev.value + item.value);
      prev.count += 1;
      map.set(item.key, prev);
    }
    const total = [...map.values()].reduce((s, x) => s + x.value, 0) || 1;
    return [...map.entries()]
      .map(([key, v]) => ({ key, ...v, pct: round2((v.value / total) * 100) }))
      .sort((a, b) => b.value - a.value);
  };

  // Where money goes (categories + fees)
  const categoryItems: { key: string; label: string; value: number; color: string }[] = [];
  for (const tx of periodTxs) {
    if (tx.direction !== "out") continue;
    if (tx.fee > 0) {
      categoryItems.push({ key: "__fees__", label: "Fees & charges", value: tx.fee, color: "#e34948" });
    }
    if (isInternalOut(tx)) continue;
    const amt = ownAmount(tx);
    if (amt <= 0) continue;
    const slug = tx.is_internal_transfer ? "internal-transfer" : effectiveCategorySlug(tx);
    const cat = catMap.get(slug);
    const label = tx.is_internal_transfer && tx.transfer_account_id
      ? `To my ${accountMap.get(tx.transfer_account_id)?.name ?? "account"}`
      : cat?.name ?? slug;
    categoryItems.push({ key: slug, label, value: amt, color: cat?.color ?? "#2a78d6" });
  }
  const byCategory = buildRanked(categoryItems);

  const peopleItems = periodTxs
    .filter((tx) => {
      if (tx.direction !== "out" || isInternalOut(tx)) return false;
      if (ownAmount(tx) <= 0) return false;
      const name = tx.counterparty.trim();
      if (!name) return false;
      if (/no recipient/i.test(name)) return false;
      const slug = effectiveCategorySlug(tx);
      if (slug === "airtime-data" || slug === "service-fee" || slug === "card-issuance-fee") return false;
      return true;
    })
    .map((tx) => ({
      key: tx.counterparty.trim(),
      label: tx.counterparty.trim(),
      value: ownAmount(tx),
      color: "#2a78d6",
    }));
  const topPeople = buildRanked(peopleItems).slice(0, 12);

  const feesByAccount = buildRanked(
    chargedTxs.map((tx) => {
      const acct = accountMap.get(tx.account_id);
      return { key: tx.account_id, label: acct?.name ?? "Account", value: tx.fee, color: acct?.color ?? "#e34948" };
    }),
  );

  const feesByType = buildRanked(
    chargedTxs.map((tx) => {
      const cat = catMap.get(effectiveCategorySlug(tx));
      const label = feeTypeLabel(tx, cat?.name ?? "Other");
      return { key: label, label, value: tx.fee, color: "#e34948" };
    }),
  );

  const topFees = [...chargedTxs]
    .sort((a, b) => b.fee - a.fee)
    .slice(0, 8)
    .map((tx) => ({
      id: tx.id,
      tx_date: tx.tx_date,
      account_name: accountMap.get(tx.account_id)?.name ?? "Account",
      counterparty: tx.counterparty || catMap.get(effectiveCategorySlug(tx))?.name || "Charge",
      amount: tx.amount,
      fee: tx.fee,
      fee_estimated: tx.fee_estimated,
    }));

  // Daily heatmap totals
  const dailyOut: Record<string, number> = {};
  const dailyIn: Record<string, number> = {};
  for (const tx of periodTxs) {
    if (tx.direction === "out") {
      const val = (isInternalOut(tx) ? 0 : ownAmount(tx)) + tx.fee;
      if (val > 0) dailyOut[tx.tx_date] = round2((dailyOut[tx.tx_date] ?? 0) + val);
    } else if (!isInternalIn(tx) && !tx.is_held) {
      const val = ownAmount(tx);
      if (val > 0) dailyIn[tx.tx_date] = round2((dailyIn[tx.tx_date] ?? 0) + val);
    }
  }

  // Sankey flow (left sources -> pool -> right destinations + closing balances)
  const leftMap = new Map<string, FlowNode>();
  const rightMap = new Map<string, FlowNode>();
  const addNode = (
    map: Map<string, FlowNode>,
    key: string,
    label: string,
    val: number,
    color: string,
    kind: FlowNode["kind"],
    category_slug?: string,
  ) => {
    if (val <= 0.004) return;
    const prev = map.get(key);
    if (prev) prev.value = round2(prev.value + val);
    else map.set(key, { key, label, value: round2(val), color, kind, category_slug });
  };

  for (const acct of focusedAccounts) {
    if (acct.period_opening > 0) {
      addNode(leftMap, "opening", "Start of period", acct.period_opening, "#64748b", "opening");
    } else if (acct.period_opening < 0) {
      addNode(rightMap, "opening-neg", "Opening deficit", Math.abs(acct.period_opening), "#64748b", "opening");
    }
  }

  for (const tx of periodTxs) {
    const slug = effectiveCategorySlug(tx);
    const cat = catMap.get(slug);
    if (tx.direction === "in") {
      if (tx.is_internal_transfer) {
        if (accountId) {
          const fromName = tx.transfer_account_id ? accountMap.get(tx.transfer_account_id)?.name ?? "account" : "own account";
          addNode(leftMap, `from-${fromName}`, `From my ${fromName}`, tx.amount, "#64748b", "transfer");
        }
      } else if (tx.is_held) {
        const who = tx.held_for ? `Held (${tx.held_for})` : "Held for someone";
        addNode(leftMap, `held-${who}`, who, tx.amount, "#eda100", "held");
      } else {
        const own = ownAmount(tx);
        addNode(leftMap, `in-${slug}`, cat?.name ?? slug, own, cat?.color ?? "#2a78d6", "income", slug);
        if (tx.pass_through_amount > 0) {
          const lbl = tx.pass_through_for ? `Pass-through (${tx.pass_through_for})` : "Passing through";
          addNode(leftMap, `pass-in-${lbl}`, lbl, tx.pass_through_amount, "#eda100", "pass");
        }
      }
    } else {
      if (tx.fee > 0) {
        addNode(rightMap, "__fees__", "Fees & charges", tx.fee, "#e34948", "fee", "__fees__");
      }
      if (tx.is_internal_transfer) {
        if (accountId) {
          const toName = tx.transfer_account_id ? accountMap.get(tx.transfer_account_id)?.name ?? "account" : "own account";
          addNode(rightMap, `to-${toName}`, `To my ${toName}`, tx.amount, "#64748b", "transfer");
        }
      } else {
        const own = ownAmount(tx);
        if (own > 0) {
          addNode(rightMap, slug, cat?.name ?? slug, own, cat?.color ?? "#eb6834", "expense", slug);
        }
        if (tx.pass_through_amount > 0) {
          const lbl = tx.pass_through_for ? `Passed on (${tx.pass_through_for})` : "Passed on";
          addNode(rightMap, `pass-out-${lbl}`, lbl, tx.pass_through_amount, "#eda100", "pass");
        }
      }
    }
  }

  const scopedGaps = allGaps.filter((g) => !accountId || g.account_id === accountId);
  for (const gap of scopedGaps) {
    if (gap.diff > 0) addNode(leftMap, "gap-in", "Unrecorded inflow", gap.diff, "#767676", "gap");
    else addNode(rightMap, "gap-out", "Unrecorded outflow", Math.abs(gap.diff), "#767676", "gap");
  }

  const flowLeft = [...leftMap.values()].sort((a, b) => b.value - a.value);
  const flowRight = [...rightMap.values()].sort((a, b) => b.value - a.value);

  for (const acct of focusedAccounts) {
    if (acct.current_balance > 0) {
      flowRight.push({
        key: `bal-${acct.id}`,
        label: `Still in ${acct.name}`,
        value: acct.current_balance,
        color: acct.color,
        kind: "balance",
      });
    }
  }

  const sumLeft = round2(flowLeft.reduce((s, n) => s + n.value, 0));
  const sumRight = round2(flowRight.reduce((s, n) => s + n.value, 0));
  const flowTotal = Math.max(sumLeft, sumRight, 1);

  const clientPayments = periodTxs
    .filter((tx) => tx.direction === "in" && !tx.is_internal_transfer && (tx.project_id !== null || tx.category_slug === "client-payment"))
    .map((tx) => ({
      id: tx.id,
      tx_date: tx.tx_date,
      account_name: accountMap.get(tx.account_id)?.name ?? "Account",
      counterparty: tx.counterparty || "Client",
      description: tx.description,
      amount: tx.amount,
      project_id: tx.project_id,
    }));

  const clientPaymentsTotal = round2(clientPayments.reduce((s, p) => s + p.amount, 0));

  const heldItems = heldAllItems
    .filter((tx) => !accountId || tx.account_id === accountId)
    .map((tx) => ({
      id: tx.id,
      tx_date: tx.tx_date,
      account_name: accountMap.get(tx.account_id)?.name ?? "Account",
      counterparty: tx.counterparty,
      held_for: tx.held_for || tx.counterparty || "Someone else",
      amount: tx.amount,
      direction: tx.direction,
    }));

  const currency = focusedAccounts[0]?.currency ?? activeAccounts[0]?.currency ?? "ETB";

  return {
    month: isAllMonths ? "all" : month,
    currency,
    selected_account_id: accountId,
    total_balance: totalBalance,
    held_total: heldTotal,
    pass_through_total: passThroughTotal,
    mine_now: mineNow,
    money_in: moneyIn,
    money_out: moneyOut,
    fees_total: feesTotal,
    charged_tx_count: chargedTxs.length,
    estimated_fees_total: estimatedFeesTotal,
    fee_per_100: feePer100,
    annualized_fees: annualizedFees,
    net_change: round2(moneyIn - moneyOut),
    accounts: accountSummaries,
    transfer_edges: transferEdges,
    external_out_by_account: externalOutByAccount,
    flow_left: flowLeft,
    flow_right: flowRight,
    flow_total: flowTotal,
    by_category: byCategory,
    top_people: topPeople,
    fees_by_account: feesByAccount,
    fees_by_type: feesByType,
    top_fees: topFees,
    daily_out: dailyOut,
    daily_in: dailyIn,
    gaps: scopedGaps,
    needs_review_count: periodTxs.filter((tx) => tx.needs_review).length,
    held_items: heldItems,
    client_payments: clientPayments,
    client_payments_total: clientPaymentsTotal,
  };
}

export type FinanceDuplicateProbe = {
  account_id: string;
  tx_date: string;
  tx_time?: string | null;
  direction: string;
  amount: number;
  fee?: number | null;
  reported_balance?: number | null;
  external_ref?: string | null;
};

/**
 * Flags the incoming rows that are already recorded. The same bank message can arrive
 * under another reference (file import, then phone sync), so rows also match on account,
 * day, direction, total moved, balance after and time. Each recorded row matches once.
 */
export function markFinanceDuplicates(incoming: FinanceDuplicateProbe[], existing: FinanceDuplicateProbe[]): boolean[] {
  const minutes = (time?: string | null) => (time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) : null);
  const cents = (row: FinanceDuplicateProbe) => Math.round((Number(row.amount) + Number(row.fee ?? 0)) * 100);
  const used = new Set<number>();
  const result = incoming.map(() => false);
  const seenRefs = new Set<string>();

  // Exact references first, so they claim their own row.
  incoming.forEach((row, i) => {
    if (!row.external_ref) return;
    const at = existing.findIndex((other, j) => !used.has(j) && other.external_ref === row.external_ref);
    if (at >= 0) used.add(at);
    result[i] = at >= 0 || seenRefs.has(row.external_ref);
    seenRefs.add(row.external_ref);
  });

  incoming.forEach((row, i) => {
    if (result[i]) return;
    const time = minutes(row.tx_time);
    const at = existing.findIndex((other, j) => {
      if (used.has(j)) return false;
      if (other.account_id !== row.account_id || other.tx_date !== row.tx_date) return false;
      if (other.direction !== row.direction || cents(other) !== cents(row)) return false;
      const otherTime = minutes(other.tx_time);
      const apart = time !== null && otherTime !== null ? Math.abs(time - otherTime) : null;
      if (row.reported_balance == null || other.reported_balance == null) return apart !== null && apart <= 2;
      if (Math.round(Number(row.reported_balance) * 100) !== Math.round(Number(other.reported_balance) * 100)) return false;
      // The same balance after the same payment is strong evidence, so allow more clock drift.
      return apart === null || apart <= 10;
    });
    if (at >= 0) {
      used.add(at);
      result[i] = true;
    }
  });

  return result;
}
