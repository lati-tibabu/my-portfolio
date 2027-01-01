import { z } from "zod";
import { personalDateSchema, personalIdSchema } from "./model";
import { normalizeFinanceNumber } from "./financeModel";
import { daysUntil } from "./financePlanningModel";

export const financeReceivableStatuses = ["open", "settled", "forgiven"] as const;
export type FinanceReceivableStatus = (typeof financeReceivableStatuses)[number];

const positiveMoney = z.coerce.number().finite().positive("Amount must be greater than 0.").max(1_000_000_000);
const nonNegativeMoney = z.coerce.number().finite().min(0, "Amount must be 0 or greater.").max(1_000_000_000);

export const financeReceivableSchema = z
  .object({
    person: z.string().trim().min(1, "Enter who owes you.").max(160),
    reason: z.string().trim().max(300).default(""),
    amount: positiveMoney,
    amount_repaid: nonNegativeMoney.default(0),
    currency: z
      .string()
      .trim()
      .min(2)
      .max(10)
      .default("ETB")
      .transform((v) => v.toUpperCase()),
    lent_date: personalDateSchema,
    due_date: personalDateSchema.nullable().default(null),
    account_id: personalIdSchema.nullable().default(null),
    project_id: personalIdSchema.nullable().default(null),
    telegram_handle: z.string().trim().max(120).nullable().optional().default(null),
    telegram_chat_id: z.string().trim().max(64).nullable().optional().default(null),
    status: z.enum(financeReceivableStatuses).default("open"),
    notes: z.string().trim().max(2000).default(""),
  })
  .refine((v) => v.amount_repaid <= v.amount, {
    message: "Repaid amount cannot exceed total owed.",
    path: ["amount_repaid"],
  });

export type FinanceReceivable = {
  id: string;
  person: string;
  reason: string;
  amount: number;
  amount_repaid: number;
  currency: string;
  lent_date: string;
  due_date: string | null;
  account_id: string | null;
  project_id?: string | null;
  telegram_handle?: string | null;
  telegram_chat_id?: string | null;
  status: FinanceReceivableStatus;
  notes: string;
  created_at: string;
  updated_at: string;
};

export type ReceivableComputed = FinanceReceivable & {
  remaining: number;
  pct_repaid: number;
  days_until_due: number | null;
  is_overdue: boolean;
};

export type ReceivablePersonSummary = {
  key: string;
  person: string;
  currency: string;
  total_owed: number;
  total_repaid: number;
  remaining: number;
  open_count: number;
  earliest_due_date: string | null;
  has_overdue: boolean;
};

export type FinanceReceivablesSummary = {
  today: string;
  currency: string;
  items: ReceivableComputed[];
  by_person: ReceivablePersonSummary[];
  owed_total: number;
  open_count: number;
  people_count: number;
  overdue_count: number;
  repaid_total: number;
  other_currency_count: number;
};

export function isFinanceReceivablesSchemaMissing(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: unknown; message?: unknown };
  const code = typeof e.code === "string" ? e.code : "";
  const message = typeof e.message === "string" ? e.message : "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    (/personal_finance_receivables/i.test(message) &&
      /(does not exist|not found|schema cache)/i.test(message))
  );
}

export function normalizeFinanceReceivable(row: Record<string, unknown>): FinanceReceivable {
  const amount = normalizeFinanceNumber(row.amount);
  const rawRepaid = normalizeFinanceNumber(row.amount_repaid);
  return {
    id: String(row.id),
    person: String(row.person ?? ""),
    reason: String(row.reason ?? ""),
    amount,
    amount_repaid: Math.min(amount, Math.max(0, rawRepaid)),
    currency: String(row.currency || "ETB").toUpperCase(),
    lent_date: String(row.lent_date),
    due_date: row.due_date ? String(row.due_date) : null,
    account_id: row.account_id ? String(row.account_id) : null,
    project_id: row.project_id ? String(row.project_id) : null,
    telegram_handle: row.telegram_handle ? String(row.telegram_handle) : null,
    telegram_chat_id: row.telegram_chat_id ? String(row.telegram_chat_id) : null,
    status: (financeReceivableStatuses.includes(row.status as FinanceReceivableStatus)
      ? row.status
      : "open") as FinanceReceivableStatus,
    notes: String(row.notes ?? ""),
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function computeFinanceReceivablesSummary({
  receivables,
  currency = "ETB",
  today = new Date().toISOString().slice(0, 10),
}: {
  receivables: FinanceReceivable[];
  currency?: string;
  today?: string;
}): FinanceReceivablesSummary {
  const baseCurrency = currency.toUpperCase();
  let owedTotal = 0;
  let repaidTotal = 0;
  let openCount = 0;
  let overdueCount = 0;
  let otherCurrencyCount = 0;

  const peopleMap = new Map<string, ReceivablePersonSummary>();

  const items: ReceivableComputed[] = receivables.map((item) => {
    const remaining = item.status === "open" ? round2(Math.max(0, item.amount - item.amount_repaid)) : 0;
    const pctRepaid =
      item.amount > 0 ? round2(Math.min(100, (item.amount_repaid / item.amount) * 100)) : 0;
    const daysAway = item.due_date ? daysUntil(item.due_date, today) : null;
    const isOverdue = item.status === "open" && remaining > 0 && daysAway !== null && daysAway < 0;

    if (item.currency === baseCurrency) {
      if (item.status !== "forgiven") {
        repaidTotal += item.amount_repaid;
      }
      if (item.status === "open" && remaining > 0) {
        owedTotal += remaining;
      }
    } else if (item.status === "open" && remaining > 0) {
      otherCurrencyCount += 1;
    }

    if (item.status === "open") {
      openCount += 1;
      if (isOverdue) overdueCount += 1;

      const personKey = `${item.person.trim().toLowerCase()}::${item.currency}`;
      const existing = peopleMap.get(personKey);
      if (existing) {
        existing.total_owed = round2(existing.total_owed + item.amount);
        existing.total_repaid = round2(existing.total_repaid + item.amount_repaid);
        existing.remaining = round2(existing.remaining + remaining);
        existing.open_count += 1;
        if (item.due_date && (!existing.earliest_due_date || item.due_date < existing.earliest_due_date)) {
          existing.earliest_due_date = item.due_date;
        }
        if (isOverdue) existing.has_overdue = true;
      } else {
        peopleMap.set(personKey, {
          key: personKey,
          person: item.person.trim(),
          currency: item.currency,
          total_owed: round2(item.amount),
          total_repaid: round2(item.amount_repaid),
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
      pct_repaid: pctRepaid,
      days_until_due: daysAway,
      is_overdue: isOverdue,
    };
  });

  const byPerson = [...peopleMap.values()].sort(
    (a, b) =>
      b.remaining - a.remaining ||
      a.person.localeCompare(b.person),
  );

  return {
    today,
    currency: baseCurrency,
    items,
    by_person: byPerson,
    owed_total: round2(owedTotal),
    open_count: openCount,
    people_count: byPerson.length,
    overdue_count: overdueCount,
    repaid_total: round2(repaidTotal),
    other_currency_count: otherCurrencyCount,
  };
}
