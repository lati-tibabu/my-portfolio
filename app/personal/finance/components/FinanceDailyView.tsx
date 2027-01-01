"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  FiArrowUpRight,
  FiCalendar,
  FiChevronLeft,
  FiChevronRight,
  FiEdit2,
  FiPlus,
  FiX,
} from "react-icons/fi";
import {
  formatMoney,
  effectiveCategorySlug,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceTransaction,
} from "../../../lib/personal/financeModel";
import {
  formatShortDayLabel,
  shiftIsoDate,
  type DailyBarPoint,
  type DailyExpensesSummary,
} from "../../../lib/personal/financeDailyModel";
import { addFinanceTransactionAction } from "../actions";
import {
  MASKED_AMOUNT,
  MASKED_SHORT,
  formatMaybeHidden,
} from "./balancePrivacy";

const DAILY_LIMIT_STORAGE_KEY = "finance-daily-limit";
const QUICK_CAT_STORAGE_KEY = "finance-daily-last-category";

function localTimeNow() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

/** Interactive daily bar chart for the active month. */
function DailySpendingBars({
  bars,
  selectedDay,
  dailyLimit,
  currency,
  hideBalances,
  onSelectDay,
}: {
  bars: DailyBarPoint[];
  selectedDay: string;
  dailyLimit: number | null;
  currency: string;
  hideBalances: boolean;
  onSelectDay: (iso: string) => void;
}) {
  const [hover, setHover] = useState<DailyBarPoint | null>(null);

  if (!bars.length) return null;

  const W = 720;
  const H = 160;
  const padTop = 18;
  const padBot = 24;
  const plotH = H - padTop - padBot;
  const slotW = W / bars.length;
  const barW = Math.max(4, Math.min(18, slotW * 0.68));
  const maxVal = Math.max(
    1,
    dailyLimit ?? 0,
    ...bars.map((b) => b.total),
  );
  const yOf = (v: number) => padTop + plotH - (v / maxVal) * plotH;

  return (
    <div className="fin-chart-wrap">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 min-h-[20px]">
        {hover ? (
          <p className="text-xs font-mono">
            <strong>{hover.date}</strong> ·{" "}
            <span className="fin-sensitive">{currency} {formatMaybeHidden(hover.total, hideBalances)}</span> ·{" "}
            {hover.count} {hover.count === 1 ? "expense" : "expenses"}
          </p>
        ) : (
          <p className="pw-meta text-xs">Click any bar to inspect that day</p>
        )}
        <span className="pw-meta font-mono text-xs fin-sensitive">
          peak {hideBalances ? MASKED_SHORT : formatMoney(Math.max(0, ...bars.map((b) => b.total)))}
        </span>
      </div>
      <svg
        className="fin-svg"
        viewBox={`0 0 ${W} ${H}`}
        height={H}
        role="img"
        aria-label="Daily expenses bar chart"
        onMouseLeave={() => setHover(null)}
      >
        {/* Limit dashed line */}
        {dailyLimit !== null && dailyLimit > 0 && (
          <g>
            <line
              x1={0}
              y1={yOf(dailyLimit)}
              x2={W}
              y2={yOf(dailyLimit)}
              stroke="var(--fin-held)"
              strokeWidth={1.5}
              strokeDasharray="5 4"
            />
            <text
              x={W}
              y={Math.max(11, yOf(dailyLimit) - 4)}
              textAnchor="end"
              className="fin-muted-svg fin-sensitive"
            >
              limit {hideBalances ? MASKED_SHORT : formatMoney(dailyLimit)}
            </text>
          </g>
        )}

        {/* Baseline */}
        <line
          x1={0}
          y1={padTop + plotH}
          x2={W}
          y2={padTop + plotH}
          stroke="var(--cd-outline-variant)"
          strokeWidth={1}
        />

        {bars.map((b, i) => {
          const cx = i * slotW + slotW / 2;
          const isSelected = b.date === selectedDay;
          const isOver = dailyLimit !== null && dailyLimit > 0 && b.total > dailyLimit;
          const h = b.total > 0 ? Math.max(3, (b.total / maxVal) * plotH) : 0;
          const y = padTop + plotH - h;
          const fill = isSelected
            ? "var(--cd-primary-container)"
            : isOver
              ? "var(--fin-fee)"
              : "var(--fin-out)";
          const showTick =
            b.day === 1 || b.day === 8 || b.day === 15 || b.day === 22 || b.day === bars.length;

          return (
            <g
              key={b.date}
              style={{ cursor: "pointer" }}
              onClick={() => onSelectDay(b.date)}
              onMouseEnter={() => setHover(b)}
              role="button"
              tabIndex={0}
              aria-label={
                hideBalances
                  ? `${b.date}, ${b.count} expenses`
                  : `${b.date}: ${currency} ${formatMoney(b.total)} (${b.count} expenses)`
              }
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectDay(b.date);
                }
              }}
            >
              {/* Hit area */}
              <rect
                x={i * slotW}
                y={padTop}
                width={slotW}
                height={plotH}
                fill={isSelected ? "color-mix(in srgb, var(--cd-primary-container) 12%, transparent)" : "transparent"}
                rx={4}
              />
              {h > 0 ? (
                <rect
                  x={cx - barW / 2}
                  y={y}
                  width={barW}
                  height={h}
                  rx={Math.min(4, barW / 2)}
                  fill={fill}
                  opacity={isSelected ? 1 : 0.85}
                />
              ) : (
                <circle
                  cx={cx}
                  cy={padTop + plotH - 2}
                  r={1.5}
                  fill="var(--cd-outline-variant)"
                />
              )}
              {showTick && (
                <text x={cx} y={H - 6} textAnchor="middle" className="fin-muted-svg">
                  {b.day}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Compact overview card shown inside the Overview tab. */
export function DailyExpensesOverviewCard({
  currency,
  summary,
  hideBalances = false,
  onOpenDaily,
  onQuickAddToday,
}: {
  currency: string;
  summary: DailyExpensesSummary;
  hideBalances?: boolean;
  onOpenDaily: () => void;
  onQuickAddToday: () => void;
}) {
  const todayEntry = summary.all_days_map[summary.today];
  const todayTotal = todayEntry?.total ?? 0;
  const todayCount = todayEntry?.count ?? 0;

  return (
    <section className="pw-card fin-snap-card mb-6" aria-label="Today's expenses">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="font-semibold text-sm flex items-center gap-2">
          <FiCalendar size={15} aria-hidden="true" /> Daily expenses
        </h2>
        <div className="flex items-center gap-2">
          <button type="button" className="pw-btn pw-btn-sm" onClick={onQuickAddToday}>
            <FiPlus size={13} aria-hidden="true" /> Add today
          </button>
          <button type="button" className="fin-link-btn" onClick={onOpenDaily}>
            Daily view <FiChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="fin-daily-ov-cell">
          <span className="fin-stat-label">Today</span>
          <strong className="font-mono text-lg font-semibold tabular-nums fin-sensitive">
            {currency} {formatMaybeHidden(todayTotal, hideBalances)}
          </strong>
          <span className="pw-meta">
            {todayCount} {todayCount === 1 ? "expense" : "expenses"}
          </span>
        </div>
        <div className="fin-daily-ov-cell">
          <span className="fin-stat-label">Daily avg</span>
          <strong className="font-mono text-lg font-semibold tabular-nums fin-sensitive">
            {currency} {formatMaybeHidden(summary.daily_avg_elapsed, hideBalances)}
          </strong>
          <span className="pw-meta">
            across {summary.elapsed_days} {summary.elapsed_days === 1 ? "day" : "days"}
          </span>
        </div>
        <div className="fin-daily-ov-cell">
          <span className="fin-stat-label">Highest day</span>
          <strong className="font-mono text-lg font-semibold tabular-nums fin-sensitive">
            {summary.highest_day
              ? `${currency} ${formatMaybeHidden(summary.highest_day.total, hideBalances)}`
              : "—"}
          </strong>
          <span className="pw-meta">
            {summary.highest_day ? summary.highest_day.date : "No expenses"}
          </span>
        </div>
      </div>
    </section>
  );
}

/** Full Daily Expenses tab. */
export function DailyExpensesSection({
  currency,
  summary,
  accounts,
  categories,
  defaultAccountId,
  selectedAccountId = null,
  missingSchema,
  hideBalances = false,
  onEditTx,
  onNotify,
}: {
  currency: string;
  summary: DailyExpensesSummary;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  defaultAccountId: string | null;
  selectedAccountId?: string | null;
  missingSchema: boolean;
  hideBalances?: boolean;
  onEditTx: (tx: FinanceTransaction) => void;
  onNotify: (msg: string) => void;
}) {
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.is_archived), [accounts]);
  const outCategories = useMemo(
    () =>
      categories.filter(
        (c) => (c.direction === "out" || c.direction === "both") && c.slug !== "internal-transfer",
      ),
    [categories],
  );
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.slug, c])), [categories]);

  const initialDay = useMemo(() => {
    if (summary.month === "all" || summary.month === summary.today.slice(0, 7)) {
      return summary.today;
    }
    return summary.days[0]?.date ?? `${summary.month}-01`;
  }, [summary.month, summary.today, summary.days]);

  const [selectedDay, setSelectedDay] = useState(initialDay);
  const [dailyLimit, setDailyLimit] = useState<number | null>(null);
  const [editingLimit, setEditingLimit] = useState(false);
  const [limitDraft, setLimitDraft] = useState("");

  // Inline quick-add state
  const amountInputRef = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState("");
  const [fee, setFee] = useState("");
  const [what, setWhat] = useState("");
  const [categorySlug, setCategorySlug] = useState(() =>
    outCategories.some((c) => c.slug === "food-dining")
      ? "food-dining"
      : outCategories[0]?.slug ?? "uncategorized",
  );
  const [accountId, setAccountId] = useState(
    defaultAccountId && activeAccounts.some((a) => a.id === defaultAccountId)
      ? defaultAccountId
      : activeAccounts[0]?.id ?? "",
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setSelectedDay(initialDay);
  }, [initialDay]);

  useEffect(() => {
    if (defaultAccountId && activeAccounts.some((a) => a.id === defaultAccountId)) {
      setAccountId(defaultAccountId);
    } else if (!activeAccounts.some((a) => a.id === accountId)) {
      setAccountId(activeAccounts[0]?.id ?? "");
    }
  }, [defaultAccountId, activeAccounts, accountId]);

  useEffect(() => {
    try {
      const savedLimit = Number(localStorage.getItem(DAILY_LIMIT_STORAGE_KEY));
      if (Number.isFinite(savedLimit) && savedLimit > 0) {
        setDailyLimit(savedLimit);
      }
      const savedCat = localStorage.getItem(QUICK_CAT_STORAGE_KEY);
      if (savedCat && outCategories.some((c) => c.slug === savedCat)) {
        setCategorySlug(savedCat);
      }
    } catch {
      /* Storage can be disabled. */
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const dayEntry = summary.all_days_map[selectedDay];
  const dayTotal = dayEntry?.total ?? 0;
  const dayFees = dayEntry?.fees ?? 0;
  const dayCount = dayEntry?.count ?? 0;
  const dayTxs = dayEntry?.transactions ?? [];
  const limitPct = dailyLimit && dailyLimit > 0 ? Math.min(100, (dayTotal / dailyLimit) * 100) : 0;
  const isOverLimit = dailyLimit !== null && dailyLimit > 0 && dayTotal > dailyLimit;
  const maxDayTotal = Math.max(1, ...summary.days.map((d) => d.total));

  function saveDailyLimit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = limitDraft.replaceAll(",", "").trim();
    if (!cleaned) {
      setDailyLimit(null);
      try {
        localStorage.removeItem(DAILY_LIMIT_STORAGE_KEY);
      } catch {
        /* ignore */
      }
      setEditingLimit(false);
      onNotify("Daily limit cleared.");
      return;
    }
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      onNotify("Enter a limit greater than 0.");
      return;
    }
    setDailyLimit(parsed);
    try {
      localStorage.setItem(DAILY_LIMIT_STORAGE_KEY, String(parsed));
    } catch {
      /* ignore */
    }
    setEditingLimit(false);
    onNotify("Daily limit saved.");
  }

  function handleQuickAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const cleanedAmt = amount.replaceAll(",", "").trim();
    if (!cleanedAmt || Number(cleanedAmt) <= 0) {
      setError("Enter an amount greater than 0.");
      return;
    }
    if (!accountId) {
      setError("Select an account first.");
      return;
    }

    const form = new FormData();
    form.set("mode", "out");
    form.set("direction", "out");
    form.set("account_id", accountId);
    form.set("tx_date", selectedDay);
    if (selectedDay === summary.today) form.set("tx_time", localTimeNow());
    form.set("amount", cleanedAmt);
    form.set("fee", fee.replaceAll(",", "").trim() || "0");
    form.set("category_slug", categorySlug);
    form.set("counterparty", what.trim());
    form.set("description", "");
    form.set("tags", "daily");

    startTransition(async () => {
      const res = await addFinanceTransactionAction(form);
      if (res.error) {
        setError(res.error);
        return;
      }
      try {
        localStorage.setItem(QUICK_CAT_STORAGE_KEY, categorySlug);
      } catch {
        /* ignore */
      }
      setAmount("");
      setFee("");
      setWhat("");
      onNotify(`Added to ${selectedDay}.`);
      amountInputRef.current?.focus();
    });
  }

  return (
    <section className="space-y-6 mb-8">
      {/* KPI Strip */}
      <div className="fin-stat-strip">
        <div className="fin-stat-tile">
          <span className="fin-stat-label">{formatShortDayLabel(selectedDay, summary.today)}</span>
          <strong className={`fin-stat-val fin-sensitive ${isOverLimit ? "text-[var(--fin-fee)]" : ""}`}>
            {currency} {formatMaybeHidden(dayTotal, hideBalances)}
          </strong>
          <span className="pw-meta text-xs">
            {dayCount} {dayCount === 1 ? "item" : "items"}
            {dayFees > 0 ? (
              <> · fee <span className="fin-sensitive">{formatMaybeHidden(dayFees, hideBalances)}</span></>
            ) : ""}
          </span>
        </div>

        <div className="fin-stat-tile">
          <span className="fin-stat-label">Daily avg</span>
          <strong className="fin-stat-val fin-sensitive">
            {currency} {formatMaybeHidden(summary.daily_avg_elapsed, hideBalances)}
          </strong>
          <span className="pw-meta text-xs">
            {summary.active_days_count} active ·{" "}
            <span className="fin-sensitive">{formatMaybeHidden(summary.daily_avg_active, hideBalances)}</span>/active
          </span>
        </div>

        <button
          type="button"
          className="fin-stat-tile text-left hover:border-[var(--cd-outline)] transition-colors cursor-pointer"
          disabled={!summary.highest_day}
          onClick={() => summary.highest_day && setSelectedDay(summary.highest_day.date)}
        >
          <span className="fin-stat-label">Highest day</span>
          <strong className="fin-stat-val fin-sensitive">
            {summary.highest_day
              ? `${currency} ${formatMaybeHidden(summary.highest_day.total, hideBalances)}`
              : "—"}
          </strong>
          <span className="pw-meta text-xs">
            {summary.highest_day ? `${summary.highest_day.date} · ${summary.highest_day.count}×` : "No expenses"}
          </span>
        </button>

        <div className="fin-stat-tile">
          <div className="flex items-center justify-between gap-2">
            <span className="fin-stat-label">Daily limit</span>
            {!editingLimit && (
              <button
                type="button"
                className="fin-link-btn text-[11px]"
                onClick={() => {
                  setLimitDraft(dailyLimit ? String(dailyLimit) : "");
                  setEditingLimit(true);
                }}
              >
                {dailyLimit ? "Edit" : "Set"}
              </button>
            )}
          </div>
          {editingLimit ? (
            <form className="flex items-center gap-1.5 mt-1" onSubmit={saveDailyLimit}>
              <input
                type="text"
                inputMode="decimal"
                className="pw-input py-1 px-2 text-xs min-w-0 flex-1"
                placeholder="e.g. 500"
                value={limitDraft}
                onChange={(e) => setLimitDraft(e.target.value)}
                autoFocus
                aria-label="Daily spending limit"
              />
              <button type="submit" className="pw-btn pw-btn-sm">Save</button>
              <button
                type="button"
                className="fin-icon-tiny"
                aria-label="Cancel"
                onClick={() => setEditingLimit(false)}
              >
                <FiX size={13} />
              </button>
            </form>
          ) : dailyLimit ? (
            <>
              <strong className={`fin-stat-val fin-sensitive ${isOverLimit ? "text-[var(--fin-fee)]" : ""}`}>
                {currency} {formatMaybeHidden(dailyLimit, hideBalances)}
              </strong>
              <div className="fin-bar-track mt-1" style={{ height: 5 }}>
                <span
                  className="fin-bar-fill"
                  style={{
                    width: `${Math.max(dayTotal > 0 ? 2 : 0, limitPct)}%`,
                    background: isOverLimit ? "var(--fin-fee)" : limitPct >= 80 ? "var(--fin-held)" : "var(--fin-in)",
                  }}
                />
              </div>
            </>
          ) : (
            <>
              <strong className="fin-stat-val text-[var(--cd-on-surface-variant)]">—</strong>
              <span className="pw-meta text-xs">Optional target</span>
            </>
          )}
        </div>
      </div>

      {/* Inline Quick Add Expense */}
      {!missingSchema && activeAccounts.length > 0 && (
        <form className="pw-card fin-daily-quick" onSubmit={handleQuickAdd}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <FiPlus size={15} aria-hidden="true" /> Quick add expense for{" "}
              <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-[var(--cd-surface-container)]">
                {formatShortDayLabel(selectedDay, summary.today)} · {selectedDay}
              </span>
            </h2>
          </div>

          <fieldset disabled={pending} className="pw-fields fin-daily-quick-grid">
            <label className="pw-label">
              Amount ({currency})
              <input
                ref={amountInputRef}
                type="text"
                inputMode="decimal"
                className="pw-input font-mono"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </label>
            <label className="pw-label">
              What / where
              <input
                type="text"
                className="pw-input"
                placeholder="Coffee, lunch, taxi…"
                value={what}
                onChange={(e) => setWhat(e.target.value)}
                maxLength={200}
              />
            </label>
            <label className="pw-label">
              Category
              <select
                className="pw-select"
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
              >
                {outCategories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Account
              <select
                className="pw-select"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Fee
              <input
                type="text"
                inputMode="decimal"
                className="pw-input font-mono"
                placeholder="0"
                value={fee}
                onChange={(e) => setFee(e.target.value)}
              />
            </label>
            <button type="submit" className="pw-btn pw-btn-primary fin-daily-add-btn">
              <FiPlus size={15} aria-hidden="true" /> {pending ? "Saving…" : "Add"}
            </button>
          </fieldset>
          {error && (
            <p className="pw-error mt-2" role="alert">
              {error}
            </p>
          )}
        </form>
      )}

      {/* Monthly Daily Spending Bar Chart */}
      {summary.month_bars.length > 0 && (
        <div className="pw-card">
          <div className="pw-section-head">
            <h2 className="pw-section-title">Daily trend</h2>
            <span className="font-mono text-sm font-semibold fin-sensitive">
              {currency} {formatMaybeHidden(summary.month_total, hideBalances)}
            </span>
          </div>
          <DailySpendingBars
            bars={summary.month_bars}
            selectedDay={selectedDay}
            dailyLimit={dailyLimit}
            currency={currency}
            hideBalances={hideBalances}
            onSelectDay={setSelectedDay}
          />
        </div>
      )}

      {/* Selected Day Breakdown */}
      <div className="pw-card">
        <div className="fin-daily-day-head">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="fin-month-bar" role="group" aria-label="Select day">
              <button
                type="button"
                className="fin-month-btn"
                aria-label="Previous day"
                onClick={() => setSelectedDay(shiftIsoDate(selectedDay, -1))}
              >
                <FiChevronLeft size={16} aria-hidden="true" />
              </button>
              <input
                type="date"
                className="fin-month-select"
                aria-label="Choose date"
                value={selectedDay}
                onChange={(e) => e.target.value && setSelectedDay(e.target.value)}
              />
              <button
                type="button"
                className="fin-month-btn"
                aria-label="Next day"
                onClick={() => setSelectedDay(shiftIsoDate(selectedDay, 1))}
              >
                <FiChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
            {selectedDay !== summary.today && (
              <button
                type="button"
                className="pw-btn pw-btn-sm"
                onClick={() => setSelectedDay(summary.today)}
              >
                Today
              </button>
            )}
          </div>
          <div className="text-right">
            <p className="font-mono text-base font-semibold tabular-nums fin-sensitive">
              {currency} {formatMaybeHidden(dayTotal, hideBalances)}
            </p>
            {dayEntry && dayEntry.income > 0 && (
              <p className="pw-meta text-xs text-[var(--fin-in)] fin-sensitive">
                +{formatMaybeHidden(dayEntry.income, hideBalances)} in
              </p>
            )}
          </div>
        </div>

        {/* Selected day category chips */}
        {dayEntry && dayEntry.by_category.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-4">
            {dayEntry.by_category.map((slice) => {
              const cat = categoryMap.get(slice.slug);
              return (
                <span key={slice.slug} className="fin-daily-cat-chip">
                  <span className="fin-dot" style={{ background: cat?.color ?? "#64748b" }} />
                  <span>{cat?.name ?? slice.slug}</span>
                  <strong className="font-mono fin-sensitive">
                    {formatMaybeHidden(slice.amount, hideBalances)}
                  </strong>
                </span>
              );
            })}
          </div>
        )}

        {dayTxs.length === 0 ? (
          <p className="pw-empty">No expenses logged for {selectedDay}.</p>
        ) : (
          <div className="space-y-2">
            {dayTxs.map((tx) => {
              const acct = accountMap.get(tx.account_id);
              const cat = categoryMap.get(effectiveCategorySlug(tx));
              const ownAmt = Math.max(0, tx.amount - tx.pass_through_amount);
              const isInternalOut = tx.is_internal_transfer && selectedAccountId === null;
              const total = (isInternalOut ? 0 : ownAmt) + tx.fee;
              return (
                <button
                  key={tx.id}
                  type="button"
                  className="fin-tx-card"
                  onClick={() => onEditTx(tx)}
                >
                  <span className="fin-tx-icon fin-tx-out" aria-hidden="true">
                    <FiArrowUpRight />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-sm">
                      {tx.counterparty || tx.description || cat?.name || "Expense"}
                    </p>
                    <p className="mt-0.5 truncate pw-meta">
                      {tx.tx_time ? `${tx.tx_time} · ` : ""}
                      {acct?.name ?? "Account"} · {cat?.name ?? effectiveCategorySlug(tx)}
                      {tx.counterparty && tx.description ? ` · ${tx.description}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <p className="fin-amt-out fin-sensitive">
                        {hideBalances ? MASKED_AMOUNT : `−${formatMoney(total)}`}
                      </p>
                      {tx.fee > 0 && (
                        <p className="fin-amt-fee text-xs fin-sensitive">
                          fee {formatMaybeHidden(tx.fee, hideBalances)}
                        </p>
                      )}
                    </div>
                    <FiEdit2 size={14} className="text-[var(--cd-on-surface-variant)]" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Day-by-Day Summary List */}
      {summary.days.length > 0 && (
        <div className="pw-card">
          <div className="pw-section-head">
            <h2 className="pw-section-title">By day</h2>
            <span className="pw-meta">{summary.days.length} days</span>
          </div>
          <div className="space-y-1.5">
            {summary.days.map((d) => {
              const active = d.date === selectedDay;
              const isOver = dailyLimit !== null && dailyLimit > 0 && d.total > dailyLimit;
              return (
                <button
                  key={d.date}
                  type="button"
                  className="fin-daily-row"
                  data-active={active}
                  onClick={() => setSelectedDay(d.date)}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <span className="text-sm font-medium">
                        <strong>{formatShortDayLabel(d.date, summary.today)}</strong>{" "}
                        <span className="pw-meta text-xs font-mono">
                          {d.date} · {d.count}×
                        </span>
                      </span>
                      <span className={`font-mono text-sm font-semibold tabular-nums fin-sensitive ${isOver ? "text-[var(--fin-fee)]" : ""}`}>
                        {currency} {formatMaybeHidden(d.total, hideBalances)}
                      </span>
                    </div>
                    <div className="fin-bar-track" style={{ height: 5 }}>
                      <span
                        className="fin-bar-fill"
                        style={{
                          width: `${Math.max(2, (d.total / maxDayTotal) * 100)}%`,
                          background: isOver ? "var(--fin-fee)" : active ? "var(--cd-primary-container)" : "var(--fin-out)",
                        }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
