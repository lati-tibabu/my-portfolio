"use client";

import { useState, useTransition } from "react";
import {
  FiAlertTriangle,
  FiCalendar,
  FiCheck,
  FiChevronRight,
  FiEdit2,
  FiMinus,
  FiPause,
  FiPlay,
  FiPlus,
  FiRepeat,
  FiSkipForward,
  FiTarget,
  FiTrash2,
} from "react-icons/fi";
import {
  formatMoney,
  type FinanceAccount,
  type FinanceCategory,
} from "../../../lib/personal/financeModel";
import { MASKED_SHORT, formatMaybeHidden } from "./balancePrivacy";
import {
  daysUntil,
  dueBadgeLabel,
  frequencyLabel,
  monthlyEquivalent,
  type FinanceBudget,
  type FinancePlan,
  type FinancePlanningSummary,
  type FinanceRecurring,
  type FinanceSavingsGoal,
  type SavingsGoalComputed,
} from "../../../lib/personal/financePlanningModel";
import {
  completeFinancePlanAction,
  deleteFinanceBudgetAction,
  logFinanceRecurringAction,
  setFinancePlanStatusAction,
  toggleFinanceRecurringAction,
} from "../planningActions";

function MissingPlanningNotice() {
  return (
    <div className="pw-card border-[var(--fin-held)] bg-[var(--fin-held-soft)]" role="alert">
      <div className="flex items-start gap-3 text-sm">
        <FiAlertTriangle size={18} className="mt-0.5 shrink-0 text-[var(--fin-held)]" aria-hidden="true" />
        <p>
          Apply{" "}
          <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-[var(--cd-surface-high)]">
            supabase/migrations/20261231_02_personal_finance_planning.sql
          </code>{" "}
          in Supabase SQL Editor to enable recurring payments, plans, savings, and budgets.
        </p>
      </div>
    </div>
  );
}

/** 30-day projected cashflow mini step-line SVG */
export function CashflowForecastChart({
  points,
  currency,
  hideBalances = false,
}: {
  points: FinancePlanningSummary["forecast_points"];
  currency: string;
  hideBalances?: boolean;
}) {
  if (points.length <= 1) {
    return (
      <div className="fin-forecast-empty">
        <span className="fin-num text-lg font-semibold fin-sensitive">
          {currency} {formatMaybeHidden(points[0]?.balance ?? 0, hideBalances)}
        </span>
      </div>
    );
  }

  const W = 680;
  const H = 136;
  const padY = 20;
  const values = points.map((p) => p.balance);
  const minVal = Math.min(0, ...values);
  const maxVal = Math.max(1, ...values);
  const range = Math.max(1, maxVal - minVal);
  const xOf = (i: number) => (i / Math.max(1, points.length - 1)) * W;
  const yOf = (v: number) => padY + (H - padY * 2) - ((v - minVal) / range) * (H - padY * 2);

  let line = `M${xOf(0)},${yOf(points[0].balance)}`;
  for (let i = 1; i < points.length; i += 1) {
    line += ` H${xOf(i)} V${yOf(points[i].balance)}`;
  }
  const area = `${line} V${H - padY} H0 Z`;
  const zeroY = yOf(0);
  const endBal = points[points.length - 1].balance;
  const stroke = endBal < 0 ? "var(--fin-fee)" : "var(--fin-in)";

  return (
    <div className="fin-chart-wrap">
      <svg className="fin-svg" viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label="30-day balance forecast">
        {minVal < 0 && (
          <line x1={0} y1={zeroY} x2={W} y2={zeroY} stroke="var(--fin-fee)" strokeDasharray="4 4" strokeOpacity={0.55} />
        )}
        <path d={area} fill={stroke} fillOpacity={0.12} />
        <path d={line} fill="none" stroke={stroke} strokeWidth={2.2} />
        {points.map((p, i) => (
          <circle key={`${p.date}-${i}`} cx={xOf(i)} cy={yOf(p.balance)} r={i === 0 || i === points.length - 1 ? 4 : 3} fill={stroke}>
            <title>{`${p.date} · ${p.label} · ${currency} ${formatMaybeHidden(p.balance, hideBalances)}`}</title>
          </circle>
        ))}
        <text x={0} y={12} className="fin-muted-svg fin-sensitive">Today · {hideBalances ? MASKED_SHORT : formatMoney(points[0].balance)}</text>
        <text x={W} y={12} textAnchor="end" className="fin-muted-svg fin-sensitive">Day 30 · {hideBalances ? MASKED_SHORT : formatMoney(endBal)}</text>
      </svg>
    </div>
  );
}

/** Compact overview row shown inside the main Overview tab */
export function PlanningOverviewStrip({
  currency,
  planning,
  missingPlanningSchema,
  onOpenPlan,
  onOpenSavings,
  onNotify,
  hideBalances = false,
}: {
  currency: string;
  planning: FinancePlanningSummary;
  missingPlanningSchema: boolean;
  onOpenPlan: () => void;
  onOpenSavings: () => void;
  onNotify: (msg: string) => void;
  hideBalances?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  if (missingPlanningSchema) return null;

  const hasContent =
    planning.upcoming_30d.length > 0 ||
    planning.savings_goals.length > 0 ||
    planning.budgets.length > 0 ||
    planning.recurring_monthly_out > 0 ||
    planning.planned_active_out > 0;

  if (!hasContent) {
    return (
      <section className="fin-quick-cta-row mb-6">
        <button type="button" className="fin-quick-cta" onClick={onOpenPlan}>
          <FiRepeat size={16} aria-hidden="true" />
          <span>Recurring &amp; plans</span>
          <FiChevronRight size={15} className="ml-auto opacity-60" aria-hidden="true" />
        </button>
        <button type="button" className="fin-quick-cta" onClick={onOpenSavings}>
          <FiTarget size={16} aria-hidden="true" />
          <span>Savings goals</span>
          <FiChevronRight size={15} className="ml-auto opacity-60" aria-hidden="true" />
        </button>
      </section>
    );
  }

  return (
    <section className="fin-overview-plan-grid mb-6" aria-label="Planning snapshot">
      {/* Upcoming bills & plans */}
      <div className="pw-card fin-snap-card">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <FiCalendar size={15} aria-hidden="true" /> Upcoming 30d
          </h2>
          <button type="button" className="fin-link-btn" onClick={onOpenPlan}>
            Plan <FiChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
        {planning.upcoming_30d.length === 0 ? (
          <p className="text-sm text-[var(--cd-on-surface-variant)]">Clear for 30 days</p>
        ) : (
          <div className="space-y-2">
            {planning.upcoming_30d.slice(0, 3).map((ev) => {
              const badge = dueBadgeLabel(ev.daysAway);
              return (
                <div key={ev.key} className="fin-snap-row">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{ev.title}</p>
                    <p className="fin-snap-meta">
                      <span className={`fin-due-pill fin-due-${badge.tone}`}>{badge.label}</span>
                      <span>{ev.date}</span>
                    </p>
                  </div>
                  <span className={`${ev.direction === "in" ? "fin-amt-in" : "fin-amt-out"} text-sm fin-sensitive`}>
                    {hideBalances ? formatMaybeHidden(ev.amount, true) : `${ev.direction === "in" ? "+" : "−"}${formatMoney(ev.amount)}`}
                  </span>
                  {ev.kind === "recurring" && ev.account_id && (
                    <button
                      type="button"
                      className="fin-mini-check"
                      title="Log & advance"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          const res = await logFinanceRecurringAction(ev.id);
                          onNotify(res.error ?? res.message ?? "Logged.");
                        })
                      }
                    >
                      <FiCheck size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Savings progress */}
      <div className="pw-card fin-snap-card">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <FiTarget size={15} aria-hidden="true" /> Savings
          </h2>
          <button type="button" className="fin-link-btn" onClick={onOpenSavings}>
            Goals <FiChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
        {planning.savings_goals.length === 0 ? (
          <p className="text-sm text-[var(--cd-on-surface-variant)]">No goals yet</p>
        ) : (
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-semibold font-mono fin-sensitive">{currency} {formatMaybeHidden(planning.savings_total_current, hideBalances)}</span>
                <span className="text-[var(--cd-on-surface-variant)] font-mono">
                  {planning.savings_total_pct.toFixed(0)}% of <span className="fin-sensitive">{formatMaybeHidden(planning.savings_total_target, hideBalances)}</span>
                </span>
              </div>
              <div className="fin-bar-track"><span className="fin-bar-fill" style={{ width: `${Math.max(2, planning.savings_total_pct)}%`, background: "var(--fin-in)" }} /></div>
            </div>
            {planning.savings_goals.slice(0, 2).map((g) => (
              <div key={g.id} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="truncate font-medium">{g.name}</span>
                  <span className="font-mono text-[var(--cd-on-surface-variant)]">{g.pct.toFixed(0)}%</span>
                </div>
                <div className="fin-bar-track" style={{ height: 6 }}><span className="fin-bar-fill" style={{ width: `${Math.max(2, g.pct)}%`, background: g.color }} /></div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Safe to spend & 30d forecast */}
      <div className="pw-card fin-snap-card flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h2 className="font-semibold text-sm">Safe to spend</h2>
          <span className="pw-meta">30d outlook</span>
        </div>
        <p className={`fin-snap-big fin-sensitive ${planning.safe_to_spend < 0 ? "text-[var(--fin-fee)]" : ""}`}>
          {currency} {formatMaybeHidden(planning.safe_to_spend, hideBalances)}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="fin-mini-stat">
            <span className="text-[var(--cd-on-surface-variant)]">Committed</span>
            <strong className="font-mono fin-sensitive">{formatMaybeHidden(planning.recurring_due_30d_out + planning.planned_due_30d_out, hideBalances)}</strong>
          </div>
          <div className="fin-mini-stat">
            <span className="text-[var(--cd-on-surface-variant)]">Projected</span>
            <strong className="font-mono fin-sensitive">{formatMaybeHidden(planning.projected_30d_balance, hideBalances)}</strong>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Budgets card (reused in Overview and Plan tab) */
export function BudgetsCard({
  budgets,
  currency,
  editable = false,
  onAdd,
  onEdit,
  onNotify,
  hideBalances = false,
}: {
  budgets: FinancePlanningSummary["budgets"];
  currency: string;
  editable?: boolean;
  onAdd?: () => void;
  onEdit?: (budget: FinanceBudget) => void;
  onNotify?: (msg: string) => void;
  hideBalances?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <div className="pw-card">
      <div className="pw-section-head">
        <h2 className="pw-section-title">Budgets</h2>
        {editable && onAdd && (
          <button type="button" className="pw-btn pw-btn-sm" onClick={onAdd}>
            <FiPlus size={14} aria-hidden="true" /> Budget
          </button>
        )}
      </div>
      {budgets.length === 0 ? (
        <p className="text-sm text-[var(--cd-on-surface-variant)]">No limits set.</p>
      ) : (
        <div className="space-y-3.5">
          {budgets.map((b) => {
            const barColor = b.status === "over" ? "var(--fin-fee)" : b.status === "warn" ? "var(--fin-held)" : b.color;
            return (
              <div key={b.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="fin-dot" style={{ background: b.color }} />
                    <span className="truncate font-medium">{b.name}</span>
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`font-mono text-xs fin-sensitive ${b.status === "over" ? "text-[var(--fin-fee)] font-semibold" : "text-[var(--cd-on-surface-variant)]"}`}>
                      {currency} {formatMaybeHidden(b.spent, hideBalances)} / {formatMaybeHidden(b.monthly_limit, hideBalances)}
                    </span>
                    {editable && onEdit && (
                      <button type="button" className="fin-icon-tiny" aria-label={`Edit ${b.name} budget`} onClick={() => onEdit(b)}>
                        <FiEdit2 size={13} />
                      </button>
                    )}
                    {editable && (
                      <button
                        type="button"
                        className="fin-icon-tiny"
                        aria-label={`Remove ${b.name} budget`}
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await deleteFinanceBudgetAction(b.id);
                            onNotify?.(res.error ?? res.message ?? "Removed.");
                          })
                        }
                      >
                        <FiTrash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="fin-bar-track">
                  <span className="fin-bar-fill" style={{ width: `${Math.min(100, Math.max(2, b.pct))}%`, background: barColor }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Full Plan & Recurring tab */
export function PlanSection({
  currency,
  accounts,
  categories,
  recurring,
  plans,
  planning,
  missingPlanningSchema,
  onNewRecurring,
  onEditRecurring,
  onNewPlan,
  onEditPlan,
  onNewBudget,
  onEditBudget,
  onNotify,
  hideBalances = false,
}: {
  currency: string;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  recurring: FinanceRecurring[];
  plans: FinancePlan[];
  planning: FinancePlanningSummary;
  missingPlanningSchema: boolean;
  onNewRecurring: () => void;
  onEditRecurring: (item: FinanceRecurring) => void;
  onNewPlan: () => void;
  onEditPlan: (item: FinancePlan) => void;
  onNewBudget: () => void;
  onEditBudget: (budget: FinanceBudget) => void;
  onNotify: (msg: string) => void;
  hideBalances?: boolean;
}) {
  const [planFilter, setPlanFilter] = useState<"active" | "done" | "all">("active");
  const [pending, startTransition] = useTransition();

  if (missingPlanningSchema) return <MissingPlanningNotice />;

  const acctMap = new Map(accounts.map((a) => [a.id, a]));
  const catMap = new Map(categories.map((c) => [c.slug, c]));

  const visiblePlans = plans.filter((p) => {
    if (planFilter === "active") return p.status === "planned" || p.status === "in_progress";
    if (planFilter === "done") return p.status === "done" || p.status === "cancelled";
    return true;
  });

  return (
    <section className="space-y-6 mb-8">
      {/* KPI summary */}
      <div className="fin-stat-strip">
        <div className="fin-stat-tile">
          <span className="fin-stat-label">Recurring / mo</span>
          <strong className="fin-stat-val text-[var(--fin-out)] fin-sensitive">
            {hideBalances ? formatMaybeHidden(planning.recurring_monthly_out, true) : `−${formatMoney(planning.recurring_monthly_out)}`}
          </strong>
        </div>
        <div className="fin-stat-tile">
          <span className="fin-stat-label">Recurring in / mo</span>
          <strong className="fin-stat-val text-[var(--fin-in)] fin-sensitive">
            {hideBalances ? formatMaybeHidden(planning.recurring_monthly_in, true) : `+${formatMoney(planning.recurring_monthly_in)}`}
          </strong>
        </div>
        <div className="fin-stat-tile">
          <span className="fin-stat-label">Planned out</span>
          <strong className="fin-stat-val fin-sensitive">{formatMaybeHidden(planning.planned_active_out, hideBalances)}</strong>
        </div>
        <div className="fin-stat-tile">
          <span className="fin-stat-label">Safe to spend</span>
          <strong className={`fin-stat-val fin-sensitive ${planning.safe_to_spend < 0 ? "text-[var(--fin-fee)]" : ""}`}>
            {formatMaybeHidden(planning.safe_to_spend, hideBalances)}
          </strong>
        </div>
      </div>

      {/* 30d forecast */}
      <div className="pw-card">
        <div className="pw-section-head">
          <h2 className="pw-section-title">30-day forecast</h2>
          <span className="fin-num text-sm font-semibold fin-sensitive">
            {currency} {formatMaybeHidden(planning.projected_30d_balance, hideBalances)}
          </span>
        </div>
        <CashflowForecastChart points={planning.forecast_points} currency={currency} hideBalances={hideBalances} />
      </div>

      {/* Recurring payments & income */}
      <div className="pw-card">
        <div className="pw-section-head">
          <h2 className="pw-section-title">Recurring</h2>
          <button type="button" className="pw-btn pw-btn-primary pw-btn-sm" onClick={onNewRecurring}>
            <FiPlus size={14} aria-hidden="true" /> Add
          </button>
        </div>

        {recurring.length === 0 ? (
          <p className="pw-empty">No recurring bills or income yet.</p>
        ) : (
          <div className="space-y-2.5">
            {recurring.map((r) => {
              const acct = r.account_id ? acctMap.get(r.account_id) : null;
              const cat = catMap.get(r.category_slug);
              const diff = daysUntil(r.next_due_date, planning.today);
              const badge = dueBadgeLabel(diff);
              const total = r.direction === "out" ? r.amount + r.fee : r.amount;
              return (
                <div key={r.id} className={`fin-item-row ${!r.is_active ? "opacity-55" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-sm">{r.title}</span>
                      <span className="fin-tag-badge fin-tag-move">{frequencyLabel(r.frequency)}</span>
                      {r.is_active ? (
                        <span className={`fin-due-pill fin-due-${badge.tone}`}>{badge.label}</span>
                      ) : (
                        <span className="fin-tag-badge">Paused</span>
                      )}
                    </div>
                    <p className="pw-meta mt-0.5 flex flex-wrap items-center gap-x-2">
                      <span>{r.next_due_date}</span>
                      {acct && (
                        <span className="inline-flex items-center gap-1">
                          <span className="fin-dot" style={{ background: acct.color }} /> {acct.name}
                        </span>
                      )}
                      <span>{cat?.name ?? r.category_slug}</span>
                      <span className="fin-sensitive">~{formatMaybeHidden(monthlyEquivalent(total, r.frequency), hideBalances)}/mo</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                    <span className={`${r.direction === "in" ? "fin-amt-in" : "fin-amt-out"} fin-sensitive`}>
                      {hideBalances ? formatMaybeHidden(total, true) : `${r.direction === "in" ? "+" : "−"}${formatMoney(total)}`}
                    </span>
                    <div className="fin-item-actions">
                      {r.is_active && (
                        <>
                          <button
                            type="button"
                            className="pw-btn pw-btn-sm"
                            disabled={pending || !r.account_id}
                            title={r.account_id ? "Log & advance" : "Assign an account first"}
                            onClick={() =>
                              startTransition(async () => {
                                const res = await logFinanceRecurringAction(r.id);
                                onNotify(res.error ?? res.message ?? "Logged.");
                              })
                            }
                          >
                            <FiCheck size={13} aria-hidden="true" /> Log
                          </button>
                          <button
                            type="button"
                            className="fin-icon-tiny"
                            title="Skip"
                            aria-label={`Skip ${r.title}`}
                            disabled={pending}
                            onClick={() =>
                              startTransition(async () => {
                                const res = await logFinanceRecurringAction(r.id, { skip: true });
                                onNotify(res.error ?? res.message ?? "Skipped.");
                              })
                            }
                          >
                            <FiSkipForward size={14} />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="fin-icon-tiny"
                        title={r.is_active ? "Pause" : "Resume"}
                        aria-label={r.is_active ? `Pause ${r.title}` : `Resume ${r.title}`}
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await toggleFinanceRecurringAction(r.id, !r.is_active);
                            onNotify(res.error ?? res.message ?? "Updated.");
                          })
                        }
                      >
                        {r.is_active ? <FiPause size={14} /> : <FiPlay size={14} />}
                      </button>
                      <button type="button" className="fin-icon-tiny" aria-label={`Edit ${r.title}`} onClick={() => onEditRecurring(r)}>
                        <FiEdit2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Future plans */}
      <div className="pw-card">
        <div className="pw-section-head">
          <h2 className="pw-section-title">Future plans</h2>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="fin-pills" role="group" aria-label="Plan status">
              {(["active", "done", "all"] as const).map((f) => (
                <button key={f} type="button" className="fin-pill fin-pill-sm" aria-pressed={planFilter === f} onClick={() => setPlanFilter(f)}>
                  {f === "active" ? "Active" : f === "done" ? "Closed" : "All"}
                </button>
              ))}
            </div>
            <button type="button" className="pw-btn pw-btn-primary pw-btn-sm" onClick={onNewPlan}>
              <FiPlus size={14} aria-hidden="true" /> Add
            </button>
          </div>
        </div>

        {visiblePlans.length === 0 ? (
          <p className="pw-empty">No plans here.</p>
        ) : (
          <div className="space-y-2.5">
            {visiblePlans.map((p) => {
              const acct = p.account_id ? acctMap.get(p.account_id) : null;
              const isActive = p.status === "planned" || p.status === "in_progress";
              return (
                <div key={p.id} className={`fin-item-row ${!isActive ? "opacity-60" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`fin-prio-dot fin-prio-${p.priority}`} title={p.priority} />
                      <span className={`font-semibold text-sm ${p.status === "done" ? "line-through" : ""}`}>{p.title}</span>
                      <span className="fin-tag-badge">{p.status.replace("_", " ")}</span>
                    </div>
                    <p className="pw-meta mt-0.5 flex flex-wrap items-center gap-x-2">
                      <span>{p.target_date ?? "Unscheduled"}</span>
                      {acct && (
                        <span className="inline-flex items-center gap-1">
                          <span className="fin-dot" style={{ background: acct.color }} /> {acct.name}
                        </span>
                      )}
                      {p.notes && <span className="truncate max-w-[34ch]">{p.notes}</span>}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                    <span className={`${p.direction === "in" ? "fin-amt-in" : "fin-amt-out"} fin-sensitive`}>
                      {hideBalances ? formatMaybeHidden(p.amount, true) : `${p.direction === "in" ? "+" : "−"}${formatMoney(p.amount)}`}
                    </span>
                    <div className="fin-item-actions">
                      {isActive ? (
                        <button
                          type="button"
                          className="pw-btn pw-btn-sm"
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = p.account_id
                                ? await completeFinancePlanAction(p.id)
                                : await setFinancePlanStatusAction(p.id, "done");
                              onNotify(res.error ?? res.message ?? "Done.");
                            })
                          }
                        >
                          <FiCheck size={13} aria-hidden="true" /> {p.account_id ? "Complete" : "Done"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="pw-btn pw-btn-sm"
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await setFinancePlanStatusAction(p.id, "planned");
                              onNotify(res.error ?? res.message ?? "Reopened.");
                            })
                          }
                        >
                          Reopen
                        </button>
                      )}
                      <button type="button" className="fin-icon-tiny" aria-label={`Edit ${p.title}`} onClick={() => onEditPlan(p)}>
                        <FiEdit2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Budgets */}
      <BudgetsCard
        budgets={planning.budgets}
        currency={currency}
        editable
        onAdd={onNewBudget}
        onEdit={onEditBudget}
        onNotify={onNotify}
        hideBalances={hideBalances}
      />
    </section>
  );
}

/** Full Savings Goals tab */
export function SavingsSection({
  currency,
  accounts,
  planning,
  missingPlanningSchema,
  onNewGoal,
  onEditGoal,
  onAdjustGoal,
  hideBalances = false,
}: {
  currency: string;
  accounts: FinanceAccount[];
  planning: FinancePlanningSummary;
  missingPlanningSchema: boolean;
  onNewGoal: () => void;
  onEditGoal: (goal: FinanceSavingsGoal) => void;
  onAdjustGoal: (goal: SavingsGoalComputed, mode: "deposit" | "withdraw") => void;
  hideBalances?: boolean;
}) {
  if (missingPlanningSchema) return <MissingPlanningNotice />;

  const acctMap = new Map(accounts.map((a) => [a.id, a]));

  return (
    <section className="space-y-6 mb-8">
      <div className="pw-card fin-savings-hero">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="pw-meta">Saved</p>
            <p className="fin-savings-total fin-sensitive">
              {currency} {formatMaybeHidden(planning.savings_total_current, hideBalances)}
            </p>
            <p className="pw-meta mt-1">
              {planning.savings_total_pct.toFixed(1)}% of {currency} <span className="fin-sensitive">{formatMaybeHidden(planning.savings_total_target, hideBalances)}</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            {planning.savings_rate !== null && (
              <div className="fin-mini-stat">
                <span className="text-[var(--cd-on-surface-variant)] text-xs">Rate</span>
                <strong className={`font-mono text-sm ${planning.savings_rate < 0 ? "text-[var(--fin-fee)]" : "text-[var(--fin-in)]"}`}>
                  {planning.savings_rate >= 0 ? "+" : ""}{planning.savings_rate.toFixed(1)}%
                </strong>
              </div>
            )}
            <button type="button" className="pw-btn pw-btn-primary" onClick={onNewGoal}>
              <FiPlus size={15} aria-hidden="true" /> New goal
            </button>
          </div>
        </div>
        <div className="fin-bar-track mt-4" style={{ height: 10 }}>
          <span
            className="fin-bar-fill"
            style={{ width: `${Math.max(planning.savings_total_current > 0 ? 2 : 0, planning.savings_total_pct)}%`, background: "var(--fin-in)" }}
          />
        </div>
      </div>

      {planning.savings_goals.length === 0 ? (
        <p className="pw-empty">No savings goals yet.</p>
      ) : (
        <div className="fin-goals-grid">
          {planning.savings_goals.map((g) => {
            const linked = g.account_id ? acctMap.get(g.account_id) : null;
            return (
              <div key={g.id} className="pw-card fin-goal-card">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="fin-dot" style={{ background: g.color }} />
                      <h3 className="font-semibold text-base truncate">{g.name}</h3>
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-1 empty:hidden">
                      {g.sync_with_account && linked && (
                        <span className="fin-tag-badge fin-tag-move">Synced · {linked.name}</span>
                      )}
                      {g.status === "completed" && <span className="fin-tag-badge fin-due-ok">Reached</span>}
                      {g.status === "paused" && <span className="fin-tag-badge">Paused</span>}
                    </div>
                  </div>
                  <button type="button" className="fin-icon-tiny" aria-label={`Edit ${g.name}`} onClick={() => onEditGoal(g)}>
                    <FiEdit2 size={14} />
                  </button>
                </div>

                <div className="mt-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono text-xl font-semibold tabular-nums fin-sensitive">
                      {g.currency} {formatMaybeHidden(g.effective_amount, hideBalances)}
                    </span>
                    <span className="font-mono text-sm font-semibold" style={{ color: g.color }}>
                      {g.pct.toFixed(0)}%
                    </span>
                  </div>
                  <div className="fin-bar-track mt-2" style={{ height: 8 }}>
                    <span className="fin-bar-fill" style={{ width: `${Math.max(g.effective_amount > 0 ? 2 : 0, g.pct)}%`, background: g.color }} />
                  </div>
                  <div className="flex flex-wrap justify-between gap-1 mt-2 text-xs text-[var(--cd-on-surface-variant)] font-mono">
                    <span>Goal <span className="fin-sensitive">{formatMaybeHidden(g.target_amount, hideBalances)}</span></span>
                    <span>Left <span className="fin-sensitive">{formatMaybeHidden(g.remaining, hideBalances)}</span></span>
                  </div>
                </div>

                {(g.target_date || g.monthly_needed !== null || g.monthly_contribution > 0) && (
                  <div className="fin-goal-meta">
                    {g.target_date && <span>{g.target_date}</span>}
                    {g.monthly_needed !== null && <span className="fin-sensitive">{formatMaybeHidden(g.monthly_needed, hideBalances)}/mo needed</span>}
                    {g.monthly_needed === null && g.monthly_contribution > 0 && (
                      <span className="fin-sensitive">{formatMaybeHidden(g.monthly_contribution, hideBalances)}/mo planned</span>
                    )}
                  </div>
                )}

                {!g.sync_with_account && (
                  <div className="flex gap-2 mt-4">
                    <button type="button" className="pw-btn pw-btn-sm flex-1" onClick={() => onAdjustGoal(g, "deposit")}>
                      <FiPlus size={13} aria-hidden="true" /> Add
                    </button>
                    <button type="button" className="pw-btn pw-btn-sm flex-1" onClick={() => onAdjustGoal(g, "withdraw")} disabled={g.effective_amount <= 0}>
                      <FiMinus size={13} aria-hidden="true" /> Withdraw
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
