import {
  effectiveCategorySlug,
  monthBounds,
  type FinanceTransaction,
} from "./financeModel";
import { formatIsoDateUtc, parseIsoDateUtc } from "./financePlanningModel";

export type DailyExpenseCategorySlice = {
  slug: string;
  amount: number;
  count: number;
};

export type DailyExpenseDay = {
  date: string;
  total: number;
  fees: number;
  count: number;
  income: number;
  transactions: FinanceTransaction[];
  by_category: DailyExpenseCategorySlice[];
};

export type DailyBarPoint = {
  date: string;
  day: number;
  total: number;
  count: number;
};

export type DailyExpensesSummary = {
  month: string;
  today: string;
  days: DailyExpenseDay[];
  all_days_map: Record<string, DailyExpenseDay>;
  month_bars: DailyBarPoint[];
  month_total: number;
  month_tx_count: number;
  active_days_count: number;
  elapsed_days: number;
  daily_avg_elapsed: number;
  daily_avg_active: number;
  highest_day: { date: string; total: number; count: number } | null;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const dt = parseIsoDateUtc(isoDate);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatIsoDateUtc(dt);
}

export function formatShortDayLabel(isoDate: string, todayIso: string): string {
  if (isoDate === todayIso) return "Today";
  if (isoDate === shiftIsoDate(todayIso, -1)) return "Yesterday";
  const dt = parseIsoDateUtc(isoDate);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

export function computeDailyExpensesSummary({
  transactions,
  month,
  selectedAccountId = null,
  today = new Date().toISOString().slice(0, 10),
}: {
  transactions: FinanceTransaction[];
  month: string;
  selectedAccountId?: string | null;
  today?: string;
}): DailyExpensesSummary {
  const dayMap = new Map<string, DailyExpenseDay>();

  const ensureDay = (date: string): DailyExpenseDay => {
    let entry = dayMap.get(date);
    if (!entry) {
      entry = {
        date,
        total: 0,
        fees: 0,
        count: 0,
        income: 0,
        transactions: [],
        by_category: [],
      };
      dayMap.set(date, entry);
    }
    return entry;
  };

  let monthTotal = 0;
  let monthTxCount = 0;

  for (const tx of transactions) {
    if (month !== "all" && !tx.tx_date.startsWith(`${month}-`)) continue;
    if (selectedAccountId && tx.account_id !== selectedAccountId) continue;

    if (tx.direction === "out") {
      const isInternalOut = tx.is_internal_transfer && selectedAccountId === null;
      const ownAmount = Math.max(0, tx.amount - tx.pass_through_amount);
      const val = round2((isInternalOut ? 0 : ownAmount) + tx.fee);
      if (val <= 0) continue;

      const day = ensureDay(tx.tx_date);
      day.total = round2(day.total + val);
      day.fees = round2(day.fees + tx.fee);
      day.count += 1;
      day.transactions.push(tx);

      const catSlug = effectiveCategorySlug(tx);
      const existingCat = day.by_category.find((c) => c.slug === catSlug);
      if (existingCat) {
        existingCat.amount = round2(existingCat.amount + val);
        existingCat.count += 1;
      } else {
        day.by_category.push({ slug: catSlug, amount: val, count: 1 });
      }

      monthTotal = round2(monthTotal + val);
      monthTxCount += 1;
    } else if (!(tx.is_internal_transfer && selectedAccountId === null) && !tx.is_held) {
      const ownAmount = Math.max(0, tx.amount - tx.pass_through_amount);
      if (ownAmount > 0) {
        const day = ensureDay(tx.tx_date);
        day.income = round2(day.income + ownAmount);
      }
    }
  }

  const allDaysObj: Record<string, DailyExpenseDay> = {};
  const expenseDays: DailyExpenseDay[] = [];
  let highestDay: DailyExpensesSummary["highest_day"] = null;

  for (const day of dayMap.values()) {
    day.transactions.sort((a, b) =>
      `${b.tx_time ?? "00:00"}-${b.created_at}`.localeCompare(`${a.tx_time ?? "00:00"}-${a.created_at}`),
    );
    day.by_category.sort((a, b) => b.amount - a.amount);
    allDaysObj[day.date] = day;

    if (day.total > 0) {
      expenseDays.push(day);
      if (!highestDay || day.total > highestDay.total) {
        highestDay = { date: day.date, total: day.total, count: day.count };
      }
    }
  }

  expenseDays.sort((a, b) => b.date.localeCompare(a.date));

  const isMonth = /^\d{4}-\d{2}$/.test(month);
  const currentMonth = today.slice(0, 7);
  const monthBars: DailyBarPoint[] = [];
  let elapsedDays = 0;

  if (isMonth) {
    const { days: totalDaysInMonth } = monthBounds(month);
    for (let d = 1; d <= totalDaysInMonth; d += 1) {
      const iso = `${month}-${String(d).padStart(2, "0")}`;
      const info = dayMap.get(iso);
      monthBars.push({
        date: iso,
        day: d,
        total: info?.total ?? 0,
        count: info?.count ?? 0,
      });
    }
    if (month === currentMonth) {
      elapsedDays = Math.min(totalDaysInMonth, Math.max(1, Number(today.slice(8, 10))));
    } else if (month < currentMonth) {
      elapsedDays = totalDaysInMonth;
    } else {
      elapsedDays = 0;
    }
  } else {
    elapsedDays = Math.max(1, expenseDays.length);
  }

  const activeDaysCount = expenseDays.length;
  const dailyAvgElapsed = elapsedDays > 0 ? round2(monthTotal / elapsedDays) : 0;
  const dailyAvgActive = activeDaysCount > 0 ? round2(monthTotal / activeDaysCount) : 0;

  return {
    month,
    today,
    days: expenseDays,
    all_days_map: allDaysObj,
    month_bars: monthBars,
    month_total: monthTotal,
    month_tx_count: monthTxCount,
    active_days_count: activeDaysCount,
    elapsed_days: elapsedDays,
    daily_avg_elapsed: dailyAvgElapsed,
    daily_avg_active: dailyAvgActive,
    highest_day: highestDay,
  };
}
