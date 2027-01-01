"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FiArrowUpRight, FiCheck, FiChevronRight, FiEdit2, FiPlus, FiRefreshCw, FiTrash2, FiX } from "react-icons/fi";
import type { FinanceAccount } from "../../../lib/personal/financeModel";
import {
  adjustFinancePayableAction,
  deleteFinancePayableAction,
  setFinancePayableStatusAction,
  upsertFinancePayableAction,
} from "../upgradesActions";
import type {
  FinancePayable,
  FinancePayablesSummary,
  PayableComputed,
} from "../../../lib/personal/financeUpgradesModel";
import { MASKED_AMOUNT, formatMaybeHidden } from "./balancePrivacy";

/** Compact overview card shown inside the Overview tab so "Money I owe" is always visible. */
export function PayablesOverviewCard({
  currency,
  summary,
  missingUpgradesSchema,
  hideBalances = false,
  onOpenPayables,
  onNewPayable,
  onAdjustPayable,
}: {
  currency: string;
  summary: FinancePayablesSummary;
  missingUpgradesSchema: boolean;
  hideBalances?: boolean;
  onOpenPayables: () => void;
  onNewPayable: () => void;
  onAdjustPayable: (item: PayableComputed, mode: "paid" | "borrowed_more") => void;
}) {
  if (missingUpgradesSchema) return null;
  const openItems = summary.items.filter((i) => i.status === "open" && i.remaining > 0);

  return (
    <section className="pw-card fin-snap-card mb-6" aria-label="Money I owe">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <FiArrowUpRight size={15} aria-hidden="true" /> Money I owe
          </h2>
          {summary.overdue_count > 0 && <span className="pw-badge pw-badge-warn">{summary.overdue_count} overdue</span>}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="pw-btn pw-btn-sm" onClick={onNewPayable}>
            <FiPlus size={13} aria-hidden="true" /> Add
          </button>
          <button type="button" className="fin-link-btn" onClick={onOpenPayables}>
            Manage <FiChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      {openItems.length === 0 ? (
        <p className="pw-meta text-sm">You don&apos;t owe anyone right now. Click <strong>Add</strong> to record a debt or loan.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 mb-3 border-b border-[var(--cd-outline-variant)]">
            <p className="fin-snap-big fin-sensitive text-[var(--fin-fee)]">
              {currency} {formatMaybeHidden(summary.owed_by_me_total, hideBalances)}
            </p>
            <p className="pw-meta">
              {summary.people_count} {summary.people_count === 1 ? "person" : "people"} · {summary.open_count} open
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {openItems.slice(0, 3).map((item) => (
              <div key={item.id} className="fin-owed-mini">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{item.person}</p>
                  <p className="fin-snap-meta truncate">{item.reason || item.due_date || item.borrowed_date}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono text-sm font-semibold fin-sensitive">
                    {item.currency !== currency ? `${item.currency} ` : ""}
                    {formatMaybeHidden(item.remaining, hideBalances)}
                  </span>
                  <button
                    type="button"
                    className="fin-mini-check"
                    title="Record payment"
                    aria-label={`Record payment to ${item.person}`}
                    onClick={() => onAdjustPayable(item, "paid")}
                  >
                    <FiCheck size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

export function PayablesSection({
  currency,
  summary,
  missingUpgradesSchema,
  hideBalances,
  onNewPayable,
  onEditPayable,
  onAdjustPayable,
  onNotify,
}: {
  currency: string;
  accounts: FinanceAccount[];
  summary: FinancePayablesSummary;
  missingUpgradesSchema: boolean;
  hideBalances: boolean;
  onNewPayable: () => void;
  onEditPayable: (item: FinancePayable) => void;
  onAdjustPayable: (item: PayableComputed, mode: "paid" | "borrowed_more") => void;
  onNotify: (msg: string) => void;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [, startTransition] = useTransition();

  const items = summary.items.filter((i) => (filter === "open" ? i.status === "open" : true));

  const runAction = (fn: () => Promise<{ error?: string; message?: string }>) => {
    startTransition(async () => {
      const res = await fn();
      onNotify(res.error ?? res.message ?? "Updated.");
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      {missingUpgradesSchema && (
        <div className="pw-card border-[var(--fin-held)] bg-[var(--fin-held-soft)] text-sm">
          Apply <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-[var(--cd-surface-high)]">supabase/migrations/20270101_02_personal_finance_upgrades.sql</code> in Supabase to enable &quot;Money I owe&quot;, rules, FX rates, and splits.
        </div>
      )}

      <div className="pw-card flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="pw-meta">I owe (open)</p>
          <p className="text-2xl font-bold mt-1 fin-sensitive">
            {currency} {formatMaybeHidden(summary.owed_by_me_total, hideBalances)}
          </p>
          <p className="pw-meta mt-0.5">
            {summary.open_count} open · {summary.people_count} {summary.people_count === 1 ? "person" : "people"}
            {summary.overdue_count > 0 ? ` · ${summary.overdue_count} overdue` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="fin-pills">
            <button type="button" className="fin-pill" aria-pressed={filter === "open"} onClick={() => setFilter("open")}>Open</button>
            <button type="button" className="fin-pill" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All</button>
          </div>
          <button type="button" className="pw-btn pw-btn-primary" disabled={missingUpgradesSchema} onClick={onNewPayable}>
            <FiPlus size={15} aria-hidden="true" /> Add debt
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="pw-card pw-empty">No {filter === "open" ? "open debts" : "entries"} recorded.</div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <div key={item.id} className="pw-card flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">{item.person}</p>
                  {item.is_overdue && <span className="pw-badge pw-badge-warn">Overdue</span>}
                  {item.status !== "open" && <span className="pw-badge">{item.status}</span>}
                </div>
                <p className="pw-meta mt-0.5">
                  {item.reason || "No reason"} · Borrowed {item.borrowed_date}
                  {item.due_date ? ` · Due ${item.due_date}` : ""}
                </p>
                {item.amount_paid > 0 && item.status === "open" && (
                  <p className="pw-meta mt-0.5 fin-sensitive">
                    Paid {formatMaybeHidden(item.amount_paid, hideBalances)} of {formatMaybeHidden(item.amount, hideBalances)} ({item.pct_paid.toFixed(0)}%)
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <p className="font-semibold fin-sensitive text-right">
                  {hideBalances ? MASKED_AMOUNT : `${item.currency} ${formatMaybeHidden(item.status === "open" ? item.remaining : item.amount, hideBalances)}`}
                </p>
                <div className="flex items-center gap-1.5">
                  {item.status === "open" ? (
                    <>
                      <button type="button" className="pw-btn pw-btn-sm" onClick={() => onAdjustPayable(item, "paid")}>
                        Pay
                      </button>
                      <button
                        type="button"
                        className="pw-btn pw-btn-sm"
                        title="Mark settled"
                        onClick={() => runAction(() => setFinancePayableStatusAction(item.id, "settled"))}
                      >
                        <FiCheck size={14} aria-hidden="true" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="pw-btn pw-btn-sm"
                      title="Reopen"
                      onClick={() => runAction(() => setFinancePayableStatusAction(item.id, "open"))}
                    >
                      <FiRefreshCw size={13} aria-hidden="true" />
                    </button>
                  )}
                  <button type="button" className="pw-btn pw-btn-sm" title="Edit" onClick={() => onEditPayable(item)}>
                    <FiEdit2 size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="pw-btn pw-btn-sm"
                    title="Delete"
                    onClick={() => runAction(() => deleteFinancePayableAction(item.id))}
                  >
                    <FiTrash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function PayableModal({
  open,
  item,
  accounts,
  defaultCurrency,
  onClose,
  onSaved,
}: {
  open: boolean;
  item: FinancePayable | null;
  accounts: FinanceAccount[];
  defaultCurrency: string;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="fin-modal-backdrop" role="dialog" aria-modal="true" aria-label={item ? "Edit debt" : "Add debt"} onClick={onClose}>
      <form
        className="fin-modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setError(null);
          startTransition(async () => {
            const res = await upsertFinancePayableAction(form);
            if (res.error) setError(res.error);
            else {
              onSaved(res.message ?? "Saved.");
              onClose();
              router.refresh();
            }
          });
        }}
      >
        <div className="fin-modal-head">
          <h2 className="text-lg font-semibold">{item ? "Edit money I owe" : "Add money I owe"}</h2>
          <button type="button" className="fin-icon-btn" onClick={onClose} aria-label="Close"><FiX size={18} aria-hidden="true" /></button>
        </div>
        <div className="fin-modal-body grid gap-3">
          {item && <input type="hidden" name="id" value={item.id} />}
          <label className="pw-label">
            Who I owe
            <input name="person" required defaultValue={item?.person ?? ""} className="pw-input" placeholder="Person or lender" />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="pw-label">
              Total amount
              <input name="amount" required inputMode="decimal" defaultValue={item?.amount ?? ""} className="pw-input" placeholder="0.00" />
            </label>
            <label className="pw-label">
              Currency
              <input name="currency" defaultValue={item?.currency ?? defaultCurrency} className="pw-input uppercase" maxLength={10} />
            </label>
          </div>
          <label className="pw-label">
            Reason
            <input name="reason" defaultValue={item?.reason ?? ""} className="pw-input" placeholder="e.g. Short-term loan, rent share" />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="pw-label">
              Borrowed date
              <input name="borrowed_date" type="date" required defaultValue={item?.borrowed_date ?? today} className="pw-input" />
            </label>
            <label className="pw-label">
              Due date (optional)
              <input name="due_date" type="date" defaultValue={item?.due_date ?? ""} className="pw-input" />
            </label>
          </div>
          <label className="pw-label">
            Account (optional)
            <select name="account_id" defaultValue={item?.account_id ?? ""} className="pw-select">
              <option value="">None</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          {!item && (
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" name="record_tx" />
              Also log this as money in on the chosen account
            </label>
          )}
          <label className="pw-label">
            Notes
            <textarea name="notes" defaultValue={item?.notes ?? ""} className="pw-textarea min-h-[70px]" />
          </label>
          {error && <p className="text-sm text-[var(--color-error)]" role="alert">{error}</p>}
        </div>
        <div className="fin-modal-foot">
          <button type="button" className="pw-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="pw-btn pw-btn-primary" disabled={pending}>{pending ? "Saving..." : "Save"}</button>
        </div>
      </form>
    </div>
  );
}

export function PayableAdjustModal({
  item,
  mode,
  accounts,
  onClose,
  onSaved,
}: {
  item: PayableComputed | null;
  mode: "paid" | "borrowed_more";
  accounts: FinanceAccount[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onClose]);

  if (!item) return null;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="fin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Record debt payment" onClick={onClose}>
      <form
        className="fin-modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setError(null);
          startTransition(async () => {
            const res = await adjustFinancePayableAction(form);
            if (res.error) setError(res.error);
            else {
              onSaved(res.message ?? "Saved.");
              onClose();
              router.refresh();
            }
          });
        }}
      >
        <div className="fin-modal-head">
          <h2 className="text-lg font-semibold">
            {mode === "paid" ? `Pay back ${item.person}` : `Borrow more from ${item.person}`}
          </h2>
          <button type="button" className="fin-icon-btn" onClick={onClose} aria-label="Close"><FiX size={18} aria-hidden="true" /></button>
        </div>
        <div className="fin-modal-body grid gap-3">
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="mode" value={mode} />
          <label className="pw-label">
            Amount ({item.currency})
            <input
              name="amount"
              required
              inputMode="decimal"
              defaultValue={mode === "paid" ? item.remaining : ""}
              className="pw-input"
              placeholder="0.00"
            />
          </label>
          <label className="pw-label">
            Log transaction on account (optional)
            <select name="account_id" defaultValue={item.account_id ?? ""} className="pw-select">
              <option value="">Do not log transaction</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="pw-label">
            Date
            <input name="tx_date" type="date" defaultValue={today} className="pw-input" />
          </label>
          {error && <p className="text-sm text-[var(--color-error)]" role="alert">{error}</p>}
        </div>
        <div className="fin-modal-foot">
          <button type="button" className="pw-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="pw-btn pw-btn-primary" disabled={pending}>{pending ? "Saving..." : "Save"}</button>
        </div>
      </form>
    </div>
  );
}
