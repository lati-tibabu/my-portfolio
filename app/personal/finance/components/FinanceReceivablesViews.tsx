"use client";

import { useMemo, useState, useTransition } from "react";
import {
  FiAlertTriangle,
  FiArrowDownLeft,
  FiCheck,
  FiChevronRight,
  FiEdit2,
  FiPlus,
  FiRotateCcw,
  FiSend,
  FiUsers,
} from "react-icons/fi";
import type { FinanceAccount } from "../../../lib/personal/financeModel";
import { dueBadgeLabel } from "../../../lib/personal/financePlanningModel";
import type {
  FinanceReceivable,
  FinanceReceivablesSummary,
  ReceivableComputed,
} from "../../../lib/personal/financeReceivablesModel";
import { setFinanceReceivableStatusAction } from "../receivablesActions";
import { formatMaybeHidden } from "./balancePrivacy";

function MissingReceivablesNotice() {
  return (
    <div className="pw-card border-[var(--fin-held)] bg-[var(--fin-held-soft)]" role="alert">
      <div className="flex items-start gap-3 text-sm">
        <FiAlertTriangle size={18} className="mt-0.5 shrink-0 text-[var(--fin-held)]" aria-hidden="true" />
        <p>
          Apply{" "}
          <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-[var(--cd-surface-high)]">
            supabase/migrations/20270101_personal_finance_receivables.sql
          </code>{" "}
          in Supabase SQL Editor to track money someone owes you.
        </p>
      </div>
    </div>
  );
}

/** Compact overview card shown inside the Overview tab. */
export function ReceivablesOverviewCard({
  currency,
  summary,
  missingReceivablesSchema,
  hideBalances = false,
  onOpenOwed,
  onNewReceivable,
  onAdjustReceivable,
  onRemindTelegram,
}: {
  currency: string;
  summary: FinanceReceivablesSummary;
  missingReceivablesSchema: boolean;
  hideBalances?: boolean;
  onOpenOwed: () => void;
  onNewReceivable: () => void;
  onAdjustReceivable: (item: ReceivableComputed, mode: "repaid" | "lent_more") => void;
  onRemindTelegram?: (item: ReceivableComputed) => void;
}) {
  if (missingReceivablesSchema) return null;

  const openItems = summary.items.filter((i) => i.status === "open" && i.remaining > 0);
  if (openItems.length === 0) return null;

  return (
    <section className="pw-card fin-snap-card mb-6" aria-label="Money owed to me">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <FiUsers size={15} aria-hidden="true" /> Owed to me
          </h2>
          <span className="fin-tag-badge fin-tag-owed">Not in cash</span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="pw-btn pw-btn-sm" onClick={onNewReceivable}>
            <FiPlus size={13} aria-hidden="true" /> Add
          </button>
          <button type="button" className="fin-link-btn" onClick={onOpenOwed}>
            Manage <FiChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 mb-3 border-b border-[var(--cd-outline-variant)]">
        <p className="fin-snap-big fin-sensitive text-[var(--fin-owed)]">
          {currency} {formatMaybeHidden(summary.owed_total, hideBalances)}
        </p>
        <p className="pw-meta">
          {summary.people_count} {summary.people_count === 1 ? "person" : "people"} · {summary.open_count} open
          {summary.overdue_count > 0 ? ` · ${summary.overdue_count} overdue` : ""}
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {openItems.slice(0, 3).map((item) => {
          const badge = item.days_until_due !== null ? dueBadgeLabel(item.days_until_due) : null;
          return (
            <div key={item.id} className="fin-owed-mini">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{item.person}</p>
                <p className="fin-snap-meta">
                  {badge && <span className={`fin-due-pill fin-due-${badge.tone}`}>{badge.label}</span>}
                  <span className="truncate">{item.reason || item.lent_date}</span>
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-mono text-sm font-semibold fin-sensitive">
                  {item.currency !== currency ? `${item.currency} ` : ""}
                  {formatMaybeHidden(item.remaining, hideBalances)}
                </span>
                {onRemindTelegram && (
                  <button
                    type="button"
                    className="fin-mini-check"
                    title="Remind on Telegram"
                    aria-label={`Remind ${item.person} on Telegram`}
                    onClick={() => onRemindTelegram(item)}
                  >
                    <FiSend size={13} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  className="fin-mini-check"
                  title="Record repayment"
                  aria-label={`Record repayment from ${item.person}`}
                  onClick={() => onAdjustReceivable(item, "repaid")}
                >
                  <FiArrowDownLeft size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Full Owed to me tab. */
export function ReceivablesSection({
  currency,
  accounts,
  summary,
  missingReceivablesSchema,
  hideBalances = false,
  onNewReceivable,
  onEditReceivable,
  onAdjustReceivable,
  onRemindTelegram,
  onNotify,
}: {
  currency: string;
  accounts: FinanceAccount[];
  summary: FinanceReceivablesSummary;
  missingReceivablesSchema: boolean;
  hideBalances?: boolean;
  onNewReceivable: () => void;
  onEditReceivable: (item: FinanceReceivable) => void;
  onAdjustReceivable: (item: ReceivableComputed, mode: "repaid" | "lent_more") => void;
  onRemindTelegram?: (item: ReceivableComputed) => void;
  onNotify: (msg: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<"open" | "settled" | "all">("open");
  const [personFilter, setPersonFilter] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const acctMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const visibleItems = useMemo(() => {
    return summary.items.filter((item) => {
      if (statusFilter === "open" && item.status !== "open") return false;
      if (statusFilter === "settled" && item.status === "open") return false;
      if (personFilter && `${item.person.trim().toLowerCase()}::${item.currency}` !== personFilter) {
        return false;
      }
      return true;
    });
  }, [summary.items, statusFilter, personFilter]);

  if (missingReceivablesSchema) return <MissingReceivablesNotice />;

  return (
    <section className="space-y-6 mb-8">
      {/* Hero Summary */}
      <div className="pw-card fin-owed-hero">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="pw-meta">Owed to me</p>
              <span className="fin-tag-badge fin-tag-owed">Excluded from available cash</span>
            </div>
            <p className="fin-savings-total fin-sensitive text-[var(--fin-owed)]">
              {currency} {formatMaybeHidden(summary.owed_total, hideBalances)}
            </p>
            <p className="pw-meta mt-1">
              {summary.people_count} {summary.people_count === 1 ? "person" : "people"} ·{" "}
              {summary.open_count} open
              {summary.overdue_count > 0 ? ` · ${summary.overdue_count} overdue` : ""}
              {summary.other_currency_count > 0
                ? ` · +${summary.other_currency_count} in other currency`
                : ""}
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {summary.repaid_total > 0 && (
              <div className="fin-mini-stat">
                <span className="text-[var(--cd-on-surface-variant)] text-xs">Collected</span>
                <strong className="font-mono text-sm text-[var(--fin-in)] fin-sensitive">
                  {formatMaybeHidden(summary.repaid_total, hideBalances)}
                </strong>
              </div>
            )}
            <button type="button" className="pw-btn pw-btn-primary" onClick={onNewReceivable}>
              <FiPlus size={15} aria-hidden="true" /> Add owed
            </button>
          </div>
        </div>
      </div>

      {/* Grouped by Person */}
      {summary.by_person.length > 0 && (
        <div className="pw-card">
          <div className="pw-section-head">
            <h2 className="pw-section-title">By person</h2>
            {personFilter && (
              <button type="button" className="pw-btn pw-btn-sm" onClick={() => setPersonFilter(null)}>
                Show all
              </button>
            )}
          </div>
          <div className="fin-people-owed-grid">
            {summary.by_person.map((p) => {
              const active = personFilter === p.key;
              const pct = p.total_owed > 0 ? Math.min(100, (p.total_repaid / p.total_owed) * 100) : 0;
              return (
                <button
                  key={p.key}
                  type="button"
                  className="fin-person-owed-card"
                  data-active={active}
                  onClick={() => {
                    setPersonFilter(active ? null : p.key);
                    setStatusFilter("open");
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm truncate">{p.person}</span>
                    {p.has_overdue && <span className="fin-due-pill fin-due-overdue">Overdue</span>}
                  </div>
                  <p className="font-mono text-lg font-semibold tabular-nums fin-sensitive mt-1">
                    {p.currency} {formatMaybeHidden(p.remaining, hideBalances)}
                  </p>
                  <div className="fin-bar-track mt-2" style={{ height: 5 }}>
                    <span
                      className="fin-bar-fill"
                      style={{
                        width: `${pct > 0 ? Math.max(2, pct) : 0}%`,
                        background: "var(--fin-owed)",
                      }}
                    />
                  </div>
                  <p className="pw-meta mt-1.5 flex justify-between gap-2">
                    <span>{p.open_count} open</span>
                    {p.earliest_due_date && <span>Due {p.earliest_due_date}</span>}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Entries List */}
      <div className="pw-card">
        <div className="pw-section-head">
          <h2 className="pw-section-title">Entries</h2>
          <div className="fin-pills" role="group" aria-label="Status filter">
            {(["open", "settled", "all"] as const).map((f) => (
              <button
                key={f}
                type="button"
                className="fin-pill fin-pill-sm"
                aria-pressed={statusFilter === f}
                onClick={() => setStatusFilter(f)}
              >
                {f === "open" ? "Open" : f === "settled" ? "Settled" : "All"}
              </button>
            ))}
          </div>
        </div>

        {visibleItems.length === 0 ? (
          <p className="pw-empty">
            {summary.items.length === 0 ? "No money owed to you yet." : "No matching entries."}
          </p>
        ) : (
          <div className="space-y-2.5">
            {visibleItems.map((item) => {
              const acct = item.account_id ? acctMap.get(item.account_id) : null;
              const badge =
                item.status === "open" && item.days_until_due !== null
                  ? dueBadgeLabel(item.days_until_due)
                  : null;
              const isOpen = item.status === "open";
              return (
                <div key={item.id} className={`fin-item-row ${!isOpen ? "opacity-65" : ""}`}>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`font-semibold text-sm ${item.status === "settled" ? "line-through" : ""}`}>
                        {item.person}
                      </span>
                      {item.reason && (
                        <span className="text-xs text-[var(--cd-on-surface-variant)]">· {item.reason}</span>
                      )}
                      {badge && (
                        <span className={`fin-due-pill fin-due-${badge.tone}`}>{badge.label}</span>
                      )}
                      {item.status === "settled" && (
                        <span className="fin-tag-badge fin-due-ok">Settled</span>
                      )}
                      {item.status === "forgiven" && (
                        <span className="fin-tag-badge">Forgiven</span>
                      )}
                    </div>
                    <p className="pw-meta flex flex-wrap items-center gap-x-2">
                      <span>Lent {item.lent_date}</span>
                      {item.due_date && <span>Due {item.due_date}</span>}
                      {acct && (
                        <span className="inline-flex items-center gap-1">
                          <span className="fin-dot" style={{ background: acct.color }} /> {acct.name}
                        </span>
                      )}
                      {item.amount_repaid > 0 && (
                        <span className="fin-sensitive">
                          Paid {formatMaybeHidden(item.amount_repaid, hideBalances)} /{" "}
                          {formatMaybeHidden(item.amount, hideBalances)}
                        </span>
                      )}
                      {item.notes && <span className="truncate max-w-[34ch]">{item.notes}</span>}
                    </p>
                    {isOpen && item.amount_repaid > 0 && (
                      <div className="fin-bar-track max-w-xs" style={{ height: 5 }}>
                        <span
                          className="fin-bar-fill"
                          style={{
                            width: `${Math.max(2, item.pct_repaid)}%`,
                            background: "var(--fin-in)",
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                    <div className="text-right">
                      <p className="font-mono text-sm font-semibold tabular-nums fin-sensitive">
                        {item.currency}{" "}
                        {formatMaybeHidden(isOpen ? item.remaining : item.amount, hideBalances)}
                      </p>
                      {isOpen && item.amount_repaid > 0 && (
                        <p className="pw-meta text-[11px]">remaining</p>
                      )}
                    </div>

                    <div className="fin-item-actions">
                      {isOpen ? (
                        <>
                          {onRemindTelegram && (
                            <button
                              type="button"
                              className="pw-btn pw-btn-sm"
                              title="Send Telegram reminder"
                              disabled={pending}
                              onClick={() => onRemindTelegram(item)}
                            >
                              <FiSend size={13} aria-hidden="true" /> Remind
                            </button>
                          )}
                          <button
                            type="button"
                            className="pw-btn pw-btn-sm"
                            disabled={pending}
                            onClick={() => onAdjustReceivable(item, "repaid")}
                          >
                            <FiArrowDownLeft size={13} aria-hidden="true" /> Repay
                          </button>
                          <button
                            type="button"
                            className="fin-icon-tiny"
                            title="Add more lent"
                            aria-label={`Add more lent to ${item.person}`}
                            disabled={pending}
                            onClick={() => onAdjustReceivable(item, "lent_more")}
                          >
                            <FiPlus size={14} />
                          </button>
                          <button
                            type="button"
                            className="fin-icon-tiny"
                            title="Mark settled"
                            aria-label={`Mark ${item.person} settled`}
                            disabled={pending}
                            onClick={() => {
                              if (!window.confirm(`Mark ${item.person}'s entry as fully settled?`)) return;
                              startTransition(async () => {
                                const res = await setFinanceReceivableStatusAction(item.id, "settled");
                                onNotify(res.error ?? res.message ?? "Updated.");
                              });
                            }}
                          >
                            <FiCheck size={14} />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="pw-btn pw-btn-sm"
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await setFinanceReceivableStatusAction(item.id, "open");
                              onNotify(res.error ?? res.message ?? "Reopened.");
                            })
                          }
                        >
                          <FiRotateCcw size={13} aria-hidden="true" /> Reopen
                        </button>
                      )}
                      <button
                        type="button"
                        className="fin-icon-tiny"
                        aria-label={`Edit ${item.person}`}
                        onClick={() => onEditReceivable(item)}
                      >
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
    </section>
  );
}
