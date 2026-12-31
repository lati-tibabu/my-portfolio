import { z } from "zod";
import { personalDateSchema, personalIdSchema } from "./model";
import {
  financeDirections,
  financeSlugSchema,
  hexColorSchema,
  normalizeFinanceNumber,
  type FinanceAccountSummary,
  type FinanceCategory,
  type RankedRow,
} from "./financeModel";

export const financeFrequencies = ["weekly", "biweekly", "monthly", "quarterly", "yearly"] as const;
export const financePlanPriorities = ["low", "medium", "high"] as const;
export const financePlanStatuses = ["planned", "in_progress", "done", "cancelled"] as const;
export const financeSavingsStatuses = ["active", "completed", "paused"] as const;

export type FinanceFrequency = (typeof financeFrequencies)[number];
export type FinancePlanPriority = (typeof financePlanPriorities)[number];
export type FinancePlanStatus = (typeof financePlanStatuses)[number];
export type FinanceSavingsStatus = (typeof financeSavingsStatuses)[number];

const positiveMoney = z.coerce.number().finite().positive("Amount must be greater than 0.").max(1_000_000_000);
const nonNegativeMoney = z.coerce.number().finite().min(0, "Amount must be 0 or greater.").max(1_000_000_000);

export const financeRecurringSchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(160),
  direction: z.enum(financeDirections).default("out"),
  amount: positiveMoney,
  fee: nonNegativeMoney.default(0),
  account_id: personalIdSchema.nullable().default(null),
  category_slug: financeSlugSchema.default("bills-utilities"),
  counterparty: z.string().trim().max(200).default(""),
  frequency: z.enum(financeFrequencies).default("monthly"),
  next_due_date: personalDateSchema,
  end_date: personalDateSchema.nullable().default(null),
  is_active: z.boolean().default(true),
  last_paid_date: personalDateSchema.nullable().default(null),
  notes: z.string().trim().max(2000).default(""),
});

export const financeRecurringPatchSchema = financeRecurringSchema.partial();

export const financePlanSchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(160),
  direction: z.enum(financeDirections).default("out"),
  amount: positiveMoney,
  target_date: personalDateSchema.nullable().default(null),
  priority: z.enum(financePlanPriorities).default("medium"),
  status: z.enum(financePlanStatuses).default("planned"),
  account_id: personalIdSchema.nullable().default(null),
  category_slug: financeSlugSchema.default("uncategorized"),
  counterparty: z.string().trim().max(200).default(""),
  notes: z.string().trim().max(2000).default(""),
  linked_tx_id: personalIdSchema.nullable().default(null),
});

export const financePlanPatchSchema = financePlanSchema.partial();

export const financeSavingsSchema = z.object({
  name: z.string().trim().min(1, "Enter a goal name.").max(120),
  target_amount: positiveMoney,
  current_amount: nonNegativeMoney.default(0),
  currency: z.string().trim().min(2).max(10).default("ETB").transform((v) => v.toUpperCase()),
  target_date: personalDateSchema.nullable().default(null),
  monthly_contribution: nonNegativeMoney.default(0),
  account_id: personalIdSchema.nullable().default(null),
  sync_with_account: z.boolean().default(false),
  color: hexColorSchema.default("#1baf7a"),
  status: z.enum(financeSavingsStatuses).default("active"),
  notes: z.string().trim().max(2000).default(""),
});

export const financeSavingsPatchSchema = financeSavingsSchema.partial();

export const financeBudgetSchema = z.object({
  category_slug: financeSlugSchema,
  monthly_limit: positiveMoney,
});

export type FinanceRecurring = {
  id: string;
  title: string;
  direction: (typeof financeDirections)[number];
  amount: number;
  fee: number;
  account_id: string | null;
  category_slug: string;
  counterparty: string;
  frequency: FinanceFrequency;
  next_due_date: string;
  end_date: string | null;
  is_active: boolean;
  last_paid_date: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
};

export type FinancePlan = {
  id: string;
  title: string;
  direction: (typeof financeDirections)[number];
  amount: number;
  target_date: string | null;
  priority: FinancePlanPriority;
  status: FinancePlanStatus;
  account_id: string | null;
  category_slug: string;
  counterparty: string;
  notes: string;
  linked_tx_id: string | null;
  created_at: string;
  updated_at: string;
};

export type FinanceSavingsGoal = {
  id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  currency: string;
  target_date: string | null;
  monthly_contribution: number;
  account_id: string | null;
  sync_with_account: boolean;
  color: string;
  status: FinanceSavingsStatus;
  notes: string;
  created_at: string;
  updated_at: string;
};

export type FinanceBudget = {
  id: string;
  category_slug: string;
  monthly_limit: number;
  created_at: string;
  updated_at: string;
};

export function isFinancePlanningSchemaMissing(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: unknown; message?: unknown };
  const code = typeof e.code === "string" ? e.code : "";
  const message = typeof e.message === "string" ? e.message : "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    /personal_finance_(recurring|plans|savings|budgets)/i.test(message) &&
      /(does not exist|not found|schema cache)/i.test(message)
  );
}

export function normalizeFinanceRecurring(row: Record<string, unknown>): FinanceRecurring {
  return {
    id: String(row.id),
    title: String(row.title),
    direction: row.direction === "in" ? "in" : "out",
    amount: normalizeFinanceNumber(row.amount),
    fee: normalizeFinanceNumber(row.fee),
    account_id: row.account_id ? String(row.account_id) : null,
    category_slug: String(row.category_slug || "bills-utilities"),
    counterparty: String(row.counterparty ?? ""),
    frequency: (financeFrequencies.includes(row.frequency as FinanceFrequency)
      ? row.frequency
      : "monthly") as FinanceFrequency,
    next_due_date: String(row.next_due_date),
    end_date: row.end_date ? String(row.end_date) : null,
    is_active: row.is_active !== false,
    last_paid_date: row.last_paid_date ? String(row.last_paid_date) : null,
    notes: String(row.notes ?? ""),
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export function normalizeFinancePlan(row: Record<string, unknown>): FinancePlan {
  return {
    id: String(row.id),
    title: String(row.title),
    direction: row.direction === "in" ? "in" : "out",
    amount: normalizeFinanceNumber(row.amount),
    target_date: row.target_date ? String(row.target_date) : null,
    priority: (financePlanPriorities.includes(row.priority as FinancePlanPriority)
      ? row.priority
      : "medium") as FinancePlanPriority,
    status: (financePlanStatuses.includes(row.status as FinancePlanStatus)
      ? row.status
      : "planned") as FinancePlanStatus,
    account_id: row.account_id ? String(row.account_id) : null,
    category_slug: String(row.category_slug || "uncategorized"),
    counterparty: String(row.counterparty ?? ""),
    notes: String(row.notes ?? ""),
    linked_tx_id: row.linked_tx_id ? String(row.linked_tx_id) : null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export function normalizeFinanceSavings(row: Record<string, unknown>): FinanceSavingsGoal {
  return {
    id: String(row.id),
    name: String(row.name),
    target_amount: normalizeFinanceNumber(row.target_amount),
    current_amount: normalizeFinanceNumber(row.current_amount),
    currency: String(row.currency || "ETB"),
    target_date: row.target_date ? String(row.target_date) : null,
    monthly_contribution: normalizeFinanceNumber(row.monthly_contribution),
    account_id: row.account_id ? String(row.account_id) : null,
    sync_with_account: Boolean(row.sync_with_account),
    color: String(row.color || "#1baf7a"),
    status: (financeSavingsStatuses.includes(row.status as FinanceSavingsStatus)
      ? row.status
      : "active") as FinanceSavingsStatus,
    notes: String(row.notes ?? ""),
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export function normalizeFinanceBudget(row: Record<string, unknown>): FinanceBudget {
  return {
    id: String(row.id),
    category_slug: String(row.category_slug),
    monthly_limit: normalizeFinanceNumber(row.monthly_limit),
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

// ---------------------------------------------------------------------------
// Date & planning calculations
// ---------------------------------------------------------------------------

const round2 = (n: number) => Math.round(n * 100) / 100;

export function frequencyLabel(freq: FinanceFrequency): string {
  switch (freq) {
    case "weekly":
      return "Weekly";
    case "biweekly":
      return "Biweekly";
    case "monthly":
      return "Monthly";
    case "quarterly":
      return "Quarterly";
    case "yearly":
      return "Yearly";
  }
}

export function monthlyEquivalent(amount: number, frequency: FinanceFrequency): number {
  switch (frequency) {
    case "weekly":
      return round2((amount * 52) / 12);
    case "biweekly":
      return round2((amount * 26) / 12);
    case "monthly":
      return round2(amount);
    case "quarterly":
      return round2(amount / 3);
    case "yearly":
      return round2(amount / 12);
  }
}

export function parseIsoDateUtc(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function formatIsoDateUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function advanceDueDate(isoDate: string, frequency: FinanceFrequency): string {
  const dt = parseIsoDateUtc(isoDate);
  const origDay = dt.getUTCDate();
  if (frequency === "weekly") {
    dt.setUTCDate(origDay + 7);
    return formatIsoDateUtc(dt);
  }
  if (frequency === "biweekly") {
    dt.setUTCDate(origDay + 14);
    return formatIsoDateUtc(dt);
  }
  const monthStep = frequency === "quarterly" ? 3 : frequency === "yearly" ? 12 : 1;
  const targetYear = dt.getUTCFullYear();
  const targetMonth = dt.getUTCMonth() + monthStep;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return formatIsoDateUtc(new Date(Date.UTC(targetYear, targetMonth, Math.min(origDay, maxDay))));
}

export function daysUntil(isoDate: string, todayIso: string): number {
  const ms = parseIsoDateUtc(isoDate).getTime() - parseIsoDateUtc(todayIso).getTime();
  return Math.round(ms / 86_400_000);
}

export function dueBadgeLabel(diffDays: number): { label: string; tone: "overdue" | "soon" | "ok" } {
  if (diffDays < 0) return { label: `${Math.abs(diffDays)}d overdue`, tone: "overdue" };
  if (diffDays === 0) return { label: "Today", tone: "overdue" };
  if (diffDays === 1) return { label: "Tomorrow", tone: "soon" };
  if (diffDays <= 7) return { label: `In ${diffDays}d`, tone: "soon" };
  return { label: `In ${diffDays}d`, tone: "ok" };
}

export type UpcomingEvent = {
  key: string;
  kind: "recurring" | "plan";
  id: string;
  title: string;
  direction: "in" | "out";
  amount: number;
  date: string;
  daysAway: number;
  account_id: string | null;
  category_slug: string;
};

export type SavingsGoalComputed = FinanceSavingsGoal & {
  effective_amount: number;
  remaining: number;
  pct: number;
  months_left: number | null;
  monthly_needed: number | null;
};

export type BudgetProgress = FinanceBudget & {
  name: string;
  color: string;
  spent: number;
  remaining: number;
  pct: number;
  status: "ok" | "warn" | "over";
};

export type FinancePlanningSummary = {
  today: string;
  recurring_monthly_out: number;
  recurring_monthly_in: number;
  recurring_monthly_net: number;
  recurring_due_30d_out: number;
  recurring_due_30d_in: number;
  overdue_count: number;
  due_soon_count: number;
  planned_active_out: number;
  planned_active_in: number;
  planned_due_30d_out: number;
  planned_due_30d_in: number;
  safe_to_spend: number;
  projected_30d_balance: number;
  savings_rate: number | null;
  savings_total_current: number;
  savings_total_target: number;
  savings_total_pct: number;
  savings_goals: SavingsGoalComputed[];
  upcoming_30d: UpcomingEvent[];
  forecast_points: { date: string; balance: number; label: string; delta: number }[];
  budgets: BudgetProgress[];
};

export function computeFinancePlanningSummary({
  mineNow,
  moneyIn,
  moneyOut,
  accounts,
  categories,
  byCategory,
  recurring,
  plans,
  savings,
  budgets,
  today = new Date().toISOString().slice(0, 10),
}: {
  mineNow: number;
  moneyIn: number;
  moneyOut: number;
  accounts: FinanceAccountSummary[];
  categories: FinanceCategory[];
  byCategory: RankedRow[];
  recurring: FinanceRecurring[];
  plans: FinancePlan[];
  savings: FinanceSavingsGoal[];
  budgets: FinanceBudget[];
  today?: string;
}): FinancePlanningSummary {
  const acctMap = new Map(accounts.map((a) => [a.id, a]));
  const catMap = new Map(categories.map((c) => [c.slug, c]));
  const spentMap = new Map(byCategory.map((r) => [r.key, r.value]));

  const horizon = formatIsoDateUtc(new Date(parseIsoDateUtc(today).getTime() + 30 * 86_400_000));

  let recurringMonthlyOut = 0;
  let recurringMonthlyIn = 0;
  let recurringDue30Out = 0;
  let recurringDue30In = 0;
  let overdueCount = 0;
  let dueSoonCount = 0;
  const upcoming: UpcomingEvent[] = [];

  for (const r of recurring) {
    if (!r.is_active) continue;
    if (r.end_date && r.end_date < today) continue;
    const totalOut = r.direction === "out" ? r.amount + r.fee : r.amount;
    const monthly = monthlyEquivalent(totalOut, r.frequency);
    if (r.direction === "out") recurringMonthlyOut += monthly;
    else recurringMonthlyIn += monthly;

    const firstDiff = daysUntil(r.next_due_date, today);
    if (firstDiff < 0) overdueCount += 1;
    else if (firstDiff <= 7) dueSoonCount += 1;

    // Expand occurrences within next 30 days (including overdue first occurrence)
    let occDate = r.next_due_date;
    let safety = 0;
    while (occDate <= horizon && safety < 10) {
      if (r.end_date && occDate > r.end_date) break;
      const diff = daysUntil(occDate, today);
      if (r.direction === "out") recurringDue30Out += totalOut;
      else recurringDue30In += r.amount;
      upcoming.push({
        key: `rec-${r.id}-${occDate}`,
        kind: "recurring",
        id: r.id,
        title: r.title,
        direction: r.direction,
        amount: totalOut,
        date: occDate,
        daysAway: diff,
        account_id: r.account_id,
        category_slug: r.category_slug,
      });
      occDate = advanceDueDate(occDate, r.frequency);
      safety += 1;
      if (occDate <= r.next_due_date) break;
    }
  }

  let plannedActiveOut = 0;
  let plannedActiveIn = 0;
  let plannedDue30Out = 0;
  let plannedDue30In = 0;

  for (const p of plans) {
    if (p.status !== "planned" && p.status !== "in_progress") continue;
    if (p.direction === "out") plannedActiveOut += p.amount;
    else plannedActiveIn += p.amount;

    if (p.target_date) {
      const diff = daysUntil(p.target_date, today);
      if (diff <= 30) {
        if (diff < 0) overdueCount += 1;
        else if (diff <= 7) dueSoonCount += 1;
        if (p.direction === "out") plannedDue30Out += p.amount;
        else plannedDue30In += p.amount;
        upcoming.push({
          key: `plan-${p.id}`,
          kind: "plan",
          id: p.id,
          title: p.title,
          direction: p.direction,
          amount: p.amount,
          date: p.target_date,
          daysAway: diff,
          account_id: p.account_id,
          category_slug: p.category_slug,
        });
      }
    }
  }

  upcoming.sort((a, b) => a.date.localeCompare(b.date) || (a.direction === "out" ? -1 : 1));

  // Build 30-day cashflow forecast curve from Mine Now
  let running = mineNow;
  const forecastPoints: FinancePlanningSummary["forecast_points"] = [
    { date: today, balance: round2(running), label: "Today", delta: 0 },
  ];
  for (const ev of upcoming) {
    const delta = ev.direction === "in" ? ev.amount : -ev.amount;
    running = round2(running + delta);
    forecastPoints.push({
      date: ev.date < today ? today : ev.date,
      balance: running,
      label: ev.title,
      delta: round2(delta),
    });
  }

  // Safe to spend = spendable cash minus committed upcoming outflows (next 30d + overdue)
  const safeToSpend = round2(mineNow - recurringDue30Out - plannedDue30Out);
  const projected30dBalance = round2(
    mineNow + recurringDue30In + plannedDue30In - recurringDue30Out - plannedDue30Out,
  );
  const savingsRate = moneyIn > 0 ? round2(((moneyIn - moneyOut) / moneyIn) * 100) : null;

  // Savings goals
  const savingsGoals: SavingsGoalComputed[] = savings.map((goal) => {
    const linked = goal.account_id ? acctMap.get(goal.account_id) : undefined;
    const effective = round2(
      goal.sync_with_account && linked ? Math.max(0, linked.current_balance) : goal.current_amount,
    );
    const remaining = round2(Math.max(0, goal.target_amount - effective));
    const pct = goal.target_amount > 0 ? round2(Math.min(100, (effective / goal.target_amount) * 100)) : 0;
    let monthsLeft: number | null = null;
    let monthlyNeeded: number | null = null;
    if (goal.target_date && remaining > 0) {
      const diffDays = daysUntil(goal.target_date, today);
      monthsLeft = Math.max(1, Math.ceil(Math.max(1, diffDays) / 30.4375));
      monthlyNeeded = round2(remaining / monthsLeft);
    }
    return {
      ...goal,
      effective_amount: effective,
      remaining,
      pct,
      months_left: monthsLeft,
      monthly_needed: monthlyNeeded,
    };
  });

  const activeSavings = savingsGoals.filter((g) => g.status !== "paused");
  const savingsTotalCurrent = round2(activeSavings.reduce((s, g) => s + g.effective_amount, 0));
  const savingsTotalTarget = round2(activeSavings.reduce((s, g) => s + g.target_amount, 0));
  const savingsTotalPct = savingsTotalTarget > 0 ? round2(Math.min(100, (savingsTotalCurrent / savingsTotalTarget) * 100)) : 0;

  // Monthly budgets
  const budgetProgress: BudgetProgress[] = budgets
    .map((b) => {
      const cat = catMap.get(b.category_slug);
      const spent = round2(spentMap.get(b.category_slug) ?? 0);
      const remaining = round2(b.monthly_limit - spent);
      const pct = b.monthly_limit > 0 ? round2((spent / b.monthly_limit) * 100) : 0;
      const status: BudgetProgress["status"] = pct >= 100 ? "over" : pct >= 80 ? "warn" : "ok";
      return {
        ...b,
        name: cat?.name ?? b.category_slug,
        color: cat?.color ?? "#2a78d6",
        spent,
        remaining,
        pct,
        status,
      };
    })
    .sort((a, b) => b.pct - a.pct);

  return {
    today,
    recurring_monthly_out: round2(recurringMonthlyOut),
    recurring_monthly_in: round2(recurringMonthlyIn),
    recurring_monthly_net: round2(recurringMonthlyIn - recurringMonthlyOut),
    recurring_due_30d_out: round2(recurringDue30Out),
    recurring_due_30d_in: round2(recurringDue30In),
    overdue_count: overdueCount,
    due_soon_count: dueSoonCount,
    planned_active_out: round2(plannedActiveOut),
    planned_active_in: round2(plannedActiveIn),
    planned_due_30d_out: round2(plannedDue30Out),
    planned_due_30d_in: round2(plannedDue30In),
    safe_to_spend: safeToSpend,
    projected_30d_balance: projected30dBalance,
    savings_rate: savingsRate,
    savings_total_current: savingsTotalCurrent,
    savings_total_target: savingsTotalTarget,
    savings_total_pct: savingsTotalPct,
    savings_goals: savingsGoals,
    upcoming_30d: upcoming,
    forecast_points: forecastPoints,
    budgets: budgetProgress,
  };
}
