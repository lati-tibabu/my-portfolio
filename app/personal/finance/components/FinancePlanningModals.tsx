"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { FiTrash2, FiX } from "react-icons/fi";
import {
  formatMoney,
  type FinanceAccount,
  type FinanceCategory,
} from "../../../lib/personal/financeModel";
import {
  financeFrequencies,
  financePlanPriorities,
  financePlanStatuses,
  financeSavingsStatuses,
  frequencyLabel,
  type FinanceBudget,
  type FinancePlan,
  type FinanceRecurring,
  type FinanceSavingsGoal,
} from "../../../lib/personal/financePlanningModel";
import {
  deleteFinancePlanAction,
  deleteFinanceRecurringAction,
  deleteFinanceSavingsAction,
  adjustFinanceSavingsAction,
  upsertFinanceBudgetAction,
  upsertFinancePlanAction,
  upsertFinanceRecurringAction,
  upsertFinanceSavingsAction,
} from "../planningActions";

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

export function RecurringModal({
  open,
  item,
  accounts,
  categories,
  onClose,
  onSaved,
}: {
  open: boolean;
  item: FinanceRecurring | null;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useDialogSync(open, ref);
  const [direction, setDirection] = useState<"in" | "out">(item?.direction ?? "out");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setDirection(item?.direction ?? "out");
    setError(null);
  }, [open, item]);

  const activeAccounts = accounts.filter((a) => !a.is_archived);
  const filteredCats = categories.filter((c) =>
    direction === "in" ? c.direction === "in" || c.direction === "both" : c.direction === "out" || c.direction === "both",
  );

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    if (item) form.set("id", item.id);
    form.set("direction", direction);
    startTransition(async () => {
      const res = await upsertFinanceRecurringAction(form);
      if (res.error) return setError(res.error);
      onSaved(res.message ?? "Saved.");
      onClose();
    });
  }

  function handleDelete() {
    if (!item || !window.confirm(`Delete "${item.title}"?`)) return;
    startTransition(async () => {
      const res = await deleteFinanceRecurringAction(item.id);
      if (res.error) return setError(res.error);
      onSaved(res.message ?? "Deleted.");
      onClose();
    });
  }

  return (
    <dialog ref={ref} className="fin-dialog" onCancel={onClose} onClose={onClose}>
      <div className="fin-dialog-head">
        <h2 className="font-heading text-xl">{item ? "Edit recurring" : "New recurring"}</h2>
        <button type="button" className="pa-icon-button" onClick={onClose} aria-label="Close">
          <FiX size={20} aria-hidden="true" />
        </button>
      </div>
      <form key={item?.id ?? "new"} className="fin-dialog-body" onSubmit={handleSubmit}>
        <div className="fin-mode-switch fin-mode-2" role="group" aria-label="Direction">
          <button type="button" aria-pressed={direction === "out"} onClick={() => setDirection("out")}>
            − Payment
          </button>
          <button type="button" aria-pressed={direction === "in"} onClick={() => setDirection("in")}>
            + Income
          </button>
        </div>

        <fieldset disabled={pending} className="pw-fields space-y-3.5">
          <label className="pw-label">
            Title
            <input name="title" required className="pw-input" defaultValue={item?.title ?? ""} placeholder="Rent, Internet, Salary…" maxLength={160} autoFocus />
          </label>

          <div className="grid gap-3 grid-cols-2">
            <label className="pw-label">
              Amount
              <input name="amount" required type="text" inputMode="decimal" className="pw-input" defaultValue={item ? String(item.amount) : ""} placeholder="0.00" />
            </label>
            <label className="pw-label">
              Frequency
              <select name="frequency" className="pw-select" defaultValue={item?.frequency ?? "monthly"}>
                {financeFrequencies.map((f) => (
                  <option key={f} value={f}>{frequencyLabel(f)}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-3 grid-cols-2">
            <label className="pw-label">
              Next due
              <input name="next_due_date" required type="date" className="pw-input" defaultValue={item?.next_due_date ?? todayLocal()} />
            </label>
            <label className="pw-label">
              Account
              <select name="account_id" className="pw-select" defaultValue={item?.account_id ?? activeAccounts[0]?.id ?? ""}>
                <option value="">None</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-3 grid-cols-2">
            <label className="pw-label">
              Category
              <select name="category_slug" className="pw-select" defaultValue={item?.category_slug ?? (direction === "in" ? "salary" : "bills-utilities")}>
                {filteredCats.map((c) => (
                  <option key={c.slug} value={c.slug}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              {direction === "out" ? "Fee" : "Source"}
              {direction === "out" ? (
                <input name="fee" type="text" inputMode="decimal" className="pw-input" defaultValue={item ? String(item.fee) : "0"} />
              ) : (
                <input name="counterparty" type="text" className="pw-input" defaultValue={item?.counterparty ?? ""} placeholder="Employer / client" />
              )}
            </label>
          </div>

          {direction === "out" && (
            <label className="pw-label">
              Payee
              <input name="counterparty" type="text" className="pw-input" defaultValue={item?.counterparty ?? ""} placeholder="Landlord, ISP, service…" />
            </label>
          )}

          <div className="grid gap-3 grid-cols-2">
            <label className="pw-label">
              End date
              <input name="end_date" type="date" className="pw-input" defaultValue={item?.end_date ?? ""} />
            </label>
            <label className="pw-label">
              Note
              <input name="notes" type="text" className="pw-input" defaultValue={item?.notes ?? ""} maxLength={2000} />
            </label>
          </div>

          {error && <p className="pw-error" role="alert">{error}</p>}

          <div className="flex items-center gap-2 pt-2">
            {item && (
              <button type="button" className="pw-btn fin-btn-danger" onClick={handleDelete} aria-label="Delete recurring">
                <FiTrash2 size={15} />
              </button>
            )}
            <button type="button" className="pw-btn flex-1" onClick={onClose}>Cancel</button>
            <button type="submit" className="pw-btn pw-btn-primary flex-[2]">
              {pending ? "Saving…" : item ? "Save" : "Add recurring"}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}

export function PlanModal({
  open,
  item,
  accounts,
  categories,
  onClose,
  onSaved,
}: {
  open: boolean;
  item: FinancePlan | null;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useDialogSync(open, ref);
  const [direction, setDirection] = useState<"in" | "out">(item?.direction ?? "out");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setDirection(item?.direction ?? "out");
    setError(null);
  }, [open, item]);

  const activeAccounts = accounts.filter((a) => !a.is_archived);
  const filteredCats = categories.filter((c) =>
    direction === "in" ? c.direction === "in" || c.direction === "both" : c.direction === "out" || c.direction === "both",
  );

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    if (item) form.set("id", item.id);
    form.set("direction", direction);
    startTransition(async () => {
      const res = await upsertFinancePlanAction(form);
      if (res.error) return setError(res.error);
      onSaved(res.message ?? "Saved.");
      onClose();
    });
  }

  function handleDelete() {
    if (!item || !window.confirm(`Delete "${item.title}"?`)) return;
    startTransition(async () => {
      const res = await deleteFinancePlanAction(item.id);
      if (res.error) return setError(res.error);
      onSaved(res.message ?? "Deleted.");
      onClose();
    });
  }

  return (
    <dialog ref={ref} className="fin-dialog" onCancel={onClose} onClose={onClose}>
      <div className="fin-dialog-head">
        <h2 className="font-heading text-xl">{item ? "Edit plan" : "New plan"}</h2>
        <button type="button" className="pa-icon-button" onClick={onClose} aria-label="Close">
          <FiX size={20} aria-hidden="true" />
        </button>
      </div>
      <form key={item?.id ?? "new"} className="fin-dialog-body" onSubmit={handleSubmit}>
        <div className="fin-mode-switch fin-mode-2" role="group" aria-label="Direction">
          <button type="button" aria-pressed={direction === "out"} onClick={() => setDirection("out")}>
            − Expense
          </button>
          <button type="button" aria-pressed={direction === "in"} onClick={() => setDirection("in")}>
            + Expected in
          </button>
        </div>

        <fieldset disabled={pending} className="pw-fields space-y-3.5">
          <label className="pw-label">
            Title
            <input name="title" required className="pw-input" defaultValue={item?.title ?? ""} placeholder="New laptop, trip, client invoice…" maxLength={160} autoFocus />
          </label>

          <div className="grid gap-3 grid-cols-2">
            <label className="pw-label">
              Amount
              <input name="amount" required type="text" inputMode="decimal" className="pw-input" defaultValue={item ? String(item.amount) : ""} placeholder="0.00" />
            </label>
            <label className="pw-label">
              Target date
              <input name="target_date" type="date" className="pw-input" defaultValue={item?.target_date ?? ""} />
            </label>
          </div>

          <div className="grid gap-3 grid-cols-2">
            <label className="pw-label">
              Priority
              <select name="priority" className="pw-select" defaultValue={item?.priority ?? "medium"}>
                {financePlanPriorities.map((p) => (
                  <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Status
              <select name="status" className="pw-select" defaultValue={item?.status ?? "planned"}>
                {financePlanStatuses.map((s) => (
                  <option key={s} value={s}>{s.replace("_", " ").replace(/^./, (c) => c.toUpperCase())}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-3 grid-cols-2">
            <label className="pw-label">
              Account
              <select name="account_id" className="pw-select" defaultValue={item?.account_id ?? activeAccounts[0]?.id ?? ""}>
                <option value="">Any</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Category
              <select name="category_slug" className="pw-select" defaultValue={item?.category_slug ?? (direction === "in" ? "client-payment" : "uncategorized")}>
                {filteredCats.map((c) => (
                  <option key={c.slug} value={c.slug}>{c.name}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="pw-label">
            {direction === "in" ? "From" : "To"}
            <input name="counterparty" type="text" className="pw-input" defaultValue={item?.counterparty ?? ""} maxLength={200} />
          </label>

          <label className="pw-label">
            Note
            <input name="notes" type="text" className="pw-input" defaultValue={item?.notes ?? ""} maxLength={2000} />
          </label>

          {error && <p className="pw-error" role="alert">{error}</p>}

          <div className="flex items-center gap-2 pt-2">
            {item && (
              <button type="button" className="pw-btn fin-btn-danger" onClick={handleDelete} aria-label="Delete plan">
                <FiTrash2 size={15} />
              </button>
            )}
            <button type="button" className="pw-btn flex-1" onClick={onClose}>Cancel</button>
            <button type="submit" className="pw-btn pw-btn-primary flex-[2]">
              {pending ? "Saving…" : item ? "Save" : "Add plan"}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}

export function SavingsGoalModal({
  open,
  goal,
  accounts,
  defaultCurrency,
  onClose,
  onSaved,
}: {
  open: boolean;
  goal: FinanceSavingsGoal | null;
  accounts: FinanceAccount[];
  defaultCurrency: string;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useDialogSync(open, ref);
  const [accountId, setAccountId] = useState(goal?.account_id ?? "");
  const [syncWithAccount, setSyncWithAccount] = useState(goal?.sync_with_account ?? false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setAccountId(goal?.account_id ?? "");
    setSyncWithAccount(goal?.sync_with_account ?? false);
    setError(null);
  }, [open, goal]);

  const activeAccounts = accounts.filter((a) => !a.is_archived);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    if (goal) form.set("id", goal.id);
    form.set("account_id", accountId);
    if (syncWithAccount && accountId) form.set("sync_with_account", "on");
    else form.delete("sync_with_account");
    startTransition(async () => {
      const res = await upsertFinanceSavingsAction(form);
      if (res.error) return setError(res.error);
      onSaved(res.message ?? "Saved.");
      onClose();
    });
  }

  function handleDelete() {
    if (!goal || !window.confirm(`Delete "${goal.name}"?`)) return;
    startTransition(async () => {
      const res = await deleteFinanceSavingsAction(goal.id);
      if (res.error) return setError(res.error);
      onSaved(res.message ?? "Deleted.");
      onClose();
    });
  }

  return (
    <dialog ref={ref} className="fin-dialog" onCancel={onClose} onClose={onClose}>
      <div className="fin-dialog-head">
        <h2 className="font-heading text-xl">{goal ? "Edit goal" : "New savings goal"}</h2>
        <button type="button" className="pa-icon-button" onClick={onClose} aria-label="Close">
          <FiX size={20} aria-hidden="true" />
        </button>
      </div>
      <form key={goal?.id ?? "new"} className="fin-dialog-body" onSubmit={handleSubmit}>
        <fieldset disabled={pending} className="pw-fields space-y-3.5">
          <label className="pw-label">
            Name
            <input name="name" required className="pw-input" defaultValue={goal?.name ?? ""} placeholder="Emergency fund, Car, Travel…" maxLength={120} autoFocus />
          </label>

          <div className="grid gap-3 grid-cols-2">
            <label className="pw-label">
              Target
              <input name="target_amount" required type="text" inputMode="decimal" className="pw-input" defaultValue={goal ? String(goal.target_amount) : ""} placeholder="0.00" />
            </label>
            <label className="pw-label">
              Current
              <input name="current_amount" type="text" inputMode="decimal" className="pw-input" defaultValue={goal ? String(goal.current_amount) : "0"} disabled={syncWithAccount && Boolean(accountId)} />
            </label>
          </div>

          <div className="grid gap-3 grid-cols-2">
            <label className="pw-label">
              Target date
              <input name="target_date" type="date" className="pw-input" defaultValue={goal?.target_date ?? ""} />
            </label>
            <label className="pw-label">
              Monthly plan
              <input name="monthly_contribution" type="text" inputMode="decimal" className="pw-input" defaultValue={goal ? String(goal.monthly_contribution) : "0"} />
            </label>
          </div>

          <div className="grid gap-3 grid-cols-3">
            <label className="pw-label col-span-2">
              Linked account
              <select className="pw-select" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">None</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Color
              <input name="color" type="color" className="pw-input h-10 p-1" defaultValue={goal?.color ?? "#1baf7a"} />
            </label>
          </div>

          {accountId && (
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={syncWithAccount} onChange={(e) => setSyncWithAccount(e.target.checked)} />
              Sync with account balance
            </label>
          )}

          <div className="grid gap-3 grid-cols-2">
            <label className="pw-label">
              Status
              <select name="status" className="pw-select" defaultValue={goal?.status ?? "active"}>
                {financeSavingsStatuses.map((s) => (
                  <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Currency
              <input name="currency" type="text" className="pw-input" defaultValue={goal?.currency ?? defaultCurrency} maxLength={10} />
            </label>
          </div>

          <label className="pw-label">
            Note
            <input name="notes" type="text" className="pw-input" defaultValue={goal?.notes ?? ""} maxLength={2000} />
          </label>

          {error && <p className="pw-error" role="alert">{error}</p>}

          <div className="flex items-center gap-2 pt-2">
            {goal && (
              <button type="button" className="pw-btn fin-btn-danger" onClick={handleDelete} aria-label="Delete goal">
                <FiTrash2 size={15} />
              </button>
            )}
            <button type="button" className="pw-btn flex-1" onClick={onClose}>Cancel</button>
            <button type="submit" className="pw-btn pw-btn-primary flex-[2]">
              {pending ? "Saving…" : goal ? "Save" : "Create goal"}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}

export function SavingsAdjustModal({
  goal,
  mode,
  accounts,
  onClose,
  onSaved,
}: {
  goal: FinanceSavingsGoal | null;
  mode: "deposit" | "withdraw";
  accounts: FinanceAccount[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useDialogSync(Boolean(goal), ref);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setError(null);
  }, [goal?.id, mode]);

  if (!goal) return <dialog ref={ref} className="fin-dialog" />;

  const sourceAccounts = accounts.filter((a) => !a.is_archived && a.id !== goal.account_id);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!goal) return;
    setError(null);
    const form = new FormData(e.currentTarget);
    form.set("id", goal.id);
    form.set("mode", mode);
    startTransition(async () => {
      const res = await adjustFinanceSavingsAction(form);
      if (res.error) return setError(res.error);
      onSaved(res.message ?? "Updated.");
      onClose();
    });
  }

  return (
    <dialog ref={ref} className="fin-dialog" onCancel={onClose} onClose={onClose}>
      <div className="fin-dialog-head">
        <h2 className="font-heading text-xl">
          {mode === "deposit" ? `Add to ${goal.name}` : `Withdraw from ${goal.name}`}
        </h2>
        <button type="button" className="pa-icon-button" onClick={onClose} aria-label="Close">
          <FiX size={20} aria-hidden="true" />
        </button>
      </div>
      <form key={`${goal.id}-${mode}`} className="fin-dialog-body" onSubmit={handleSubmit}>
        <fieldset disabled={pending} className="pw-fields space-y-3.5">
          <div className="flex justify-between text-sm text-[var(--cd-on-surface-variant)]">
            <span>{goal.currency} {formatMoney(goal.current_amount)}</span>
            <span>Goal {formatMoney(goal.target_amount)}</span>
          </div>
          <label className="pw-label">
            Amount ({goal.currency})
            <input name="amount" required type="text" inputMode="decimal" className="fin-amount-input" placeholder="0.00" autoFocus />
          </label>
          <div className="grid gap-3 grid-cols-2">
            <label className="pw-label">
              Date
              <input name="tx_date" type="date" className="pw-input" defaultValue={todayLocal()} />
            </label>
            {goal.account_id && sourceAccounts.length > 0 && (
              <label className="pw-label">
                {mode === "deposit" ? "Transfer from" : "Transfer to"}
                <select name="from_account_id" className="pw-select" defaultValue="">
                  <option value="">No transfer</option>
                  {sourceAccounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {error && <p className="pw-error" role="alert">{error}</p>}

          <div className="flex gap-2 pt-2">
            <button type="button" className="pw-btn flex-1" onClick={onClose}>Cancel</button>
            <button type="submit" className="pw-btn pw-btn-primary flex-[2]">
              {pending ? "Saving…" : mode === "deposit" ? "Add" : "Withdraw"}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}

export function BudgetModal({
  open,
  editing,
  categories,
  existingSlugs,
  onClose,
  onSaved,
}: {
  open: boolean;
  editing: FinanceBudget | null;
  categories: FinanceCategory[];
  existingSlugs: string[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useDialogSync(open, ref);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setError(null);
  }, [open, editing?.id]);

  const outCats = categories.filter(
    (c) => (c.direction === "out" || c.direction === "both") && c.slug !== "internal-transfer" && c.slug !== "savings",
  );
  const choices = editing
    ? outCats
    : outCats.filter((c) => !existingSlugs.includes(c.slug));

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await upsertFinanceBudgetAction(form);
      if (res.error) return setError(res.error);
      onSaved(res.message ?? "Saved.");
      onClose();
    });
  }

  return (
    <dialog ref={ref} className="fin-dialog" onCancel={onClose} onClose={onClose}>
      <div className="fin-dialog-head">
        <h2 className="font-heading text-xl">{editing ? "Edit budget" : "Set budget"}</h2>
        <button type="button" className="pa-icon-button" onClick={onClose} aria-label="Close">
          <FiX size={20} aria-hidden="true" />
        </button>
      </div>
      <form key={editing?.id ?? "new"} className="fin-dialog-body" onSubmit={handleSubmit}>
        <fieldset disabled={pending} className="pw-fields space-y-3.5">
          <label className="pw-label">
            Category
            <select name="category_slug" className="pw-select" defaultValue={editing?.category_slug ?? choices[0]?.slug ?? ""} required>
              {(choices.length ? choices : outCats).map((c) => (
                <option key={c.slug} value={c.slug}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="pw-label">
            Monthly limit
            <input name="monthly_limit" required type="text" inputMode="decimal" className="pw-input" defaultValue={editing ? String(editing.monthly_limit) : ""} placeholder="0.00" autoFocus />
          </label>
          {error && <p className="pw-error" role="alert">{error}</p>}
          <div className="flex gap-2 pt-2">
            <button type="button" className="pw-btn flex-1" onClick={onClose}>Cancel</button>
            <button type="submit" className="pw-btn pw-btn-primary flex-[2]">
              {pending ? "Saving…" : "Save budget"}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
