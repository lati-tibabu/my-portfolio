"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { FiTrash2, FiX } from "react-icons/fi";
import {
  formatMoney,
  type FinanceAccount,
} from "../../../lib/personal/financeModel";
import {
  financeReceivableStatuses,
  type FinanceReceivable,
  type ReceivableComputed,
} from "../../../lib/personal/financeReceivablesModel";
import {
  adjustFinanceReceivableAction,
  deleteFinanceReceivableAction,
  upsertFinanceReceivableAction,
} from "../receivablesActions";

function useDialogSync(open: boolean, ref: React.RefObject<HTMLDialogElement | null>) {
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open, ref]);
}

function todayLocal() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function ReceivableModal({
  open,
  item,
  accounts,
  projects = [],
  defaultCurrency,
  knownPeople,
  onClose,
  onSaved,
}: {
  open: boolean;
  item: FinanceReceivable | null;
  accounts: FinanceAccount[];
  projects?: { id: string; title: string }[];
  defaultCurrency: string;
  knownPeople: string[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useDialogSync(open, ref);
  const [accountId, setAccountId] = useState(item?.account_id ?? "");
  const [recordTx, setRecordTx] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setAccountId(item?.account_id ?? "");
    setRecordTx(false);
    setError(null);
  }, [open, item]);

  const activeAccounts = accounts.filter((a) => !a.is_archived);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    if (item) form.set("id", item.id);
    form.set("account_id", accountId);
    if (!item && recordTx && accountId) form.set("record_tx", "on");
    else form.delete("record_tx");

    startTransition(async () => {
      const res = await upsertFinanceReceivableAction(form);
      if (res.error) return setError(res.error);
      onSaved(res.message ?? "Saved.");
      onClose();
    });
  }

  function handleDelete() {
    if (!item || !window.confirm(`Delete "${item.person}" (${formatMoney(item.amount)})?`)) return;
    startTransition(async () => {
      const res = await deleteFinanceReceivableAction(item.id);
      if (res.error) return setError(res.error);
      onSaved(res.message ?? "Deleted.");
      onClose();
    });
  }

  return (
    <dialog ref={ref} className="fin-dialog" onCancel={onClose} onClose={onClose}>
      <div className="fin-dialog-head">
        <h2 className="font-heading text-xl">{item ? "Edit owed entry" : "Money someone owes me"}</h2>
        <button type="button" className="pa-icon-button" onClick={onClose} aria-label="Close">
          <FiX size={20} aria-hidden="true" />
        </button>
      </div>
      <form key={item?.id ?? "new"} className="fin-dialog-body" onSubmit={handleSubmit}>
        <fieldset disabled={pending} className="pw-fields space-y-3.5">
          <label className="pw-label">
            Person
            <input
              name="person"
              list="fin-owed-people-list"
              required
              className="pw-input"
              defaultValue={item?.person ?? ""}
              placeholder="Who owes you?"
              maxLength={160}
              autoFocus
            />
            {knownPeople.length > 0 && (
              <datalist id="fin-owed-people-list">
                {knownPeople.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            )}
          </label>

          <label className="pw-label">
            Reason
            <input
              name="reason"
              className="pw-input"
              defaultValue={item?.reason ?? ""}
              placeholder="Optional (e.g. Lunch, Loan, Ticket)"
              maxLength={300}
            />
          </label>

          <div className="grid gap-3 grid-cols-2">
            <label className="pw-label">
              Total owed
              <input
                name="amount"
                required
                type="text"
                inputMode="decimal"
                className="pw-input"
                defaultValue={item ? String(item.amount) : ""}
                placeholder="0.00"
              />
            </label>
            <label className="pw-label">
              Already repaid
              <input
                name="amount_repaid"
                type="text"
                inputMode="decimal"
                className="pw-input"
                defaultValue={item ? String(item.amount_repaid) : "0"}
                placeholder="0.00"
              />
            </label>
          </div>

          <div className="grid gap-3 grid-cols-2">
            <label className="pw-label">
              Lent date
              <input
                name="lent_date"
                required
                type="date"
                className="pw-input"
                defaultValue={item?.lent_date ?? todayLocal()}
              />
            </label>
            <label className="pw-label">
              Due date
              <input
                name="due_date"
                type="date"
                className="pw-input"
                defaultValue={item?.due_date ?? ""}
              />
            </label>
          </div>

          <div className="grid gap-3 grid-cols-3">
            <label className="pw-label col-span-2">
              Account (optional)
              <select
                className="pw-select"
                value={accountId}
                onChange={(e) => {
                  const val = e.target.value;
                  setAccountId(val);
                  if (!val) setRecordTx(false);
                }}
              >
                <option value="">None</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Currency
              <input
                name="currency"
                type="text"
                className="pw-input"
                defaultValue={item?.currency ?? defaultCurrency}
                maxLength={10}
              />
            </label>
          </div>

          {!item && accountId && (
            <label className="flex items-start gap-2 text-sm cursor-pointer rounded-xl border border-[var(--cd-outline-variant)] p-3">
              <input
                type="checkbox"
                checked={recordTx}
                onChange={(e) => setRecordTx(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong className="block">Also record money out from this account</strong>
                <span className="pw-meta">
                  Leave unchecked if you already logged the transfer or are adding an older debt.
                </span>
              </span>
            </label>
          )}

          {item && (
            <label className="pw-label">
              Status
              <select name="status" className="pw-select" defaultValue={item.status}>
                {financeReceivableStatuses.map((s) => (
                  <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>
                ))}
              </select>
            </label>
          )}

          <label className="pw-label">
            Telegram @username or phone (optional)
            <input
              name="telegram_handle"
              type="text"
              className="pw-input"
              defaultValue={item?.telegram_handle ?? ""}
              placeholder="@username or +2519..."
              maxLength={120}
            />
          </label>

          {projects.length > 0 && (
            <label className="pw-label">
              Linked project (optional)
              <select name="project_id" className="pw-select" defaultValue={item?.project_id ?? ""}>
                <option value="">None</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            </label>
          )}

          <label className="pw-label">
            Note
            <input name="notes" type="text" className="pw-input" defaultValue={item?.notes ?? ""} maxLength={2000} />
          </label>

          {error && <p className="pw-error" role="alert">{error}</p>}

          <div className="flex items-center gap-2 pt-2">
            {item && (
              <button type="button" className="pw-btn fin-btn-danger" onClick={handleDelete} aria-label="Delete entry">
                <FiTrash2 size={15} />
              </button>
            )}
            <button type="button" className="pw-btn flex-1" onClick={onClose}>Cancel</button>
            <button type="submit" className="pw-btn pw-btn-primary flex-[2]">
              {pending ? "Saving…" : item ? "Save" : "Add entry"}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}

export function ReceivableAdjustModal({
  item,
  mode,
  accounts,
  onClose,
  onSaved,
}: {
  item: ReceivableComputed | null;
  mode: "repaid" | "lent_more";
  accounts: FinanceAccount[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useDialogSync(Boolean(item), ref);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setError(null);
    setAmount("");
  }, [item?.id, mode]);

  if (!item) return <dialog ref={ref} className="fin-dialog" />;

  const activeAccounts = accounts.filter((a) => !a.is_archived);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!item) return;
    setError(null);
    const form = new FormData(e.currentTarget);
    form.set("id", item.id);
    form.set("mode", mode);
    form.set("amount", amount);
    startTransition(async () => {
      const res = await adjustFinanceReceivableAction(form);
      if (res.error) return setError(res.error);
      onSaved(res.message ?? "Updated.");
      onClose();
    });
  }

  return (
    <dialog ref={ref} className="fin-dialog" onCancel={onClose} onClose={onClose}>
      <div className="fin-dialog-head">
        <h2 className="font-heading text-xl">
          {mode === "repaid" ? `Repayment from ${item.person}` : `Lent more to ${item.person}`}
        </h2>
        <button type="button" className="pa-icon-button" onClick={onClose} aria-label="Close">
          <FiX size={20} aria-hidden="true" />
        </button>
      </div>
      <form key={`${item.id}-${mode}`} className="fin-dialog-body" onSubmit={handleSubmit}>
        <fieldset disabled={pending} className="pw-fields space-y-3.5">
          <div className="flex justify-between text-sm text-[var(--cd-on-surface-variant)]">
            <span>Remaining {item.currency} {formatMoney(item.remaining)}</span>
            <span>Total {formatMoney(item.amount)}</span>
          </div>

          <label className="pw-label">
            Amount ({item.currency})
            <input
              name="amount"
              required
              type="text"
              inputMode="decimal"
              className="fin-amount-input"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />
          </label>

          {mode === "repaid" && item.remaining > 0 && (
            <div className="fin-chip-grid">
              <button
                type="button"
                className="fin-choice-chip"
                onClick={() => setAmount(String(item.remaining))}
              >
                Full remaining ({formatMoney(item.remaining)})
              </button>
            </div>
          )}

          <div className="grid gap-3 grid-cols-2">
            <label className="pw-label">
              Date
              <input name="tx_date" type="date" className="pw-input" defaultValue={todayLocal()} />
            </label>
            <label className="pw-label">
              {mode === "repaid" ? "Log money in to" : "Log money out from"}
              <select name="account_id" className="pw-select" defaultValue="">
                <option value="">No transaction</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
          </div>

          {error && <p className="pw-error" role="alert">{error}</p>}

          <div className="flex gap-2 pt-2">
            <button type="button" className="pw-btn flex-1" onClick={onClose}>Cancel</button>
            <button type="submit" className="pw-btn pw-btn-primary flex-[2]">
              {pending ? "Saving…" : mode === "repaid" ? "Save repayment" : "Add amount"}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
