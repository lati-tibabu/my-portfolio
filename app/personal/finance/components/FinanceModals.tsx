"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { FiArrowDownLeft, FiArrowUpRight, FiCheck, FiChevronDown, FiSliders, FiTrash2, FiUsers, FiX } from "react-icons/fi";
import {
  financeAccountTypes,
  formatMoney,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceTransaction,
} from "../../../lib/personal/financeModel";
import {
  addFinanceTransactionAction,
  deleteFinanceTransactionAction,
  updateFinanceTransactionAction,
  upsertFinanceAccountAction,
} from "../actions";
import AccountLogo, { shrinkLogo } from "./AccountLogo";
import { splitFinanceTransactionAction, updateTransactionMetaAction } from "../upgradesActions";

export type EntryMode = "out" | "in" | "transfer";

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
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function timeLocal() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export function QuickEntryModal({
  open,
  initialMode,
  accounts,
  categories,
  projects,
  defaultAccountId,
  onClose,
  onSaved,
}: {
  open: boolean;
  initialMode: EntryMode;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  projects: { id: string; title: string }[];
  defaultAccountId: string | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useDialogSync(open, dialogRef);

  const activeAccounts = accounts.filter((a) => !a.is_archived);
  const [mode, setMode] = useState<EntryMode>(initialMode);
  const [accountId, setAccountId] = useState(defaultAccountId ?? activeAccounts[0]?.id ?? "");
  const [toAccountId, setToAccountId] = useState(activeAccounts[1]?.id ?? activeAccounts[0]?.id ?? "");
  const [categorySlug, setCategorySlug] = useState(initialMode === "in" ? "received-from-people" : "small-sends");
  const [isHeld, setIsHeld] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setError(null);
    setIsHeld(false);
    const first = defaultAccountId && activeAccounts.some((a) => a.id === defaultAccountId)
      ? defaultAccountId
      : activeAccounts[0]?.id ?? "";
    setAccountId(first);
    setToAccountId(activeAccounts.find((a) => a.id !== first)?.id ?? first);
    setCategorySlug(initialMode === "in" ? "received-from-people" : "small-sends");
  }, [open, initialMode, defaultAccountId]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredCats = categories.filter((c) => {
    if (mode === "in") return c.direction === "in" || c.direction === "both";
    return (c.direction === "out" || c.direction === "both") && c.slug !== "internal-transfer";
  });

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    form.set("mode", mode);
    if (mode === "transfer") {
      form.set("from_account_id", accountId);
      form.set("to_account_id", toAccountId);
    } else {
      form.set("direction", mode);
      form.set("account_id", accountId);
      form.set("category_slug", categorySlug);
    }

    startTransition(async () => {
      const res = await addFinanceTransactionAction(form);
      if (res.error) {
        setError(res.error);
        return;
      }
      onSaved(res.message ?? "Saved.");
      onClose();
    });
  }

  return (
    <dialog ref={dialogRef} className="fin-dialog" onCancel={onClose} onClose={onClose}>
      <div className="fin-dialog-head">
        <h2 className="font-heading text-xl">
          {mode === "in" ? "Money in" : mode === "out" ? "Money out" : "Move between accounts"}
        </h2>
        <button type="button" className="pa-icon-button" onClick={onClose} aria-label="Close">
          <FiX size={20} aria-hidden="true" />
        </button>
      </div>
      <form className="fin-dialog-body" onSubmit={handleSubmit}>
        <div className="fin-mode-switch" role="group" aria-label="Transaction type">
          <button
            type="button"
            aria-pressed={mode === "out"}
            onClick={() => {
              setMode("out");
              setCategorySlug("small-sends");
            }}
          >
            − Money out
          </button>
          <button
            type="button"
            aria-pressed={mode === "in"}
            onClick={() => {
              setMode("in");
              setCategorySlug("received-from-people");
            }}
          >
            + Money in
          </button>
          <button type="button" aria-pressed={mode === "transfer"} onClick={() => setMode("transfer")}>
            ⇄ Transfer
          </button>
        </div>

        <fieldset disabled={pending} className="pw-fields space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="pw-label sm:col-span-2">
              Amount (ETB)
              <input
                name="amount"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                className="fin-amount-input"
                autoFocus
                required={mode === "transfer"}
              />
            </label>
          </div>

          <div>
            <p className="pw-label mb-1.5">{mode === "transfer" ? "From account" : "Account"}</p>
            <div className="fin-chip-grid">
              {activeAccounts.map((acct) => (
                <button
                  key={acct.id}
                  type="button"
                  className="fin-choice-chip"
                  aria-pressed={accountId === acct.id}
                  onClick={() => setAccountId(acct.id)}
                >
                  <span className="fin-dot" style={{ background: acct.color }} />
                  {acct.name}
                </button>
              ))}
            </div>
          </div>

          {mode === "transfer" && (
            <div>
              <p className="pw-label mb-1.5">To account</p>
              <div className="fin-chip-grid">
                {activeAccounts
                  .filter((a) => a.id !== accountId)
                  .map((acct) => (
                    <button
                      key={acct.id}
                      type="button"
                      className="fin-choice-chip"
                      aria-pressed={toAccountId === acct.id}
                      onClick={() => setToAccountId(acct.id)}
                    >
                      <span className="fin-dot" style={{ background: acct.color }} />
                      {acct.name}
                    </button>
                  ))}
              </div>
            </div>
          )}

          {mode !== "transfer" && (
            <div>
              <p className="pw-label mb-1.5">Category</p>
              <div className="fin-chip-grid">
                {filteredCats.slice(0, 8).map((cat) => (
                  <button
                    key={cat.slug}
                    type="button"
                    className="fin-choice-chip"
                    aria-pressed={categorySlug === cat.slug}
                    onClick={() => setCategorySlug(cat.slug)}
                  >
                    <span className="fin-dot" style={{ background: cat.color }} />
                    {cat.name.length > 22 ? `${cat.name.slice(0, 21)}…` : cat.name}
                  </button>
                ))}
              </div>
              <select
                className="pw-select mt-2"
                aria-label="All categories"
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
              >
                {filteredCats.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid gap-3 grid-cols-2">
            <label className="pw-label">
              Fee
              <input name="fee" type="text" inputMode="decimal" placeholder="0.00" className="pw-input" />
            </label>
            <label className="pw-label">
              Date
              <input name="tx_date" type="date" defaultValue={todayLocal()} required className="pw-input" />
            </label>
          </div>

          {mode !== "transfer" && (
            <label className="pw-label">
              {mode === "in" ? "From" : "To"}
              <input
                name="counterparty"
                type="text"
                className="pw-input"
                placeholder="Name or place"
                maxLength={200}
              />
            </label>
          )}

          <label className="pw-label">
            Note
            <input name="description" type="text" className="pw-input" placeholder="Optional" maxLength={2000} />
          </label>

          <details className="pw-details rounded-xl border border-[var(--cd-outline-variant)] p-3">
            <summary>More details</summary>
            <div className="mt-3 space-y-3">
              <label className="pw-label">
                Time
                <input name="tx_time" type="time" defaultValue={timeLocal()} className="pw-input" />
              </label>

              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input name="fee_estimated" type="checkbox" />
                Estimated fee
              </label>

              {mode !== "transfer" && (
                <>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      name="is_held"
                      type="checkbox"
                      checked={isHeld}
                      onChange={(e) => setIsHeld(e.target.checked)}
                    />
                    Held for someone
                  </label>
                  {isHeld && (
                    <label className="pw-label">
                      Held for
                      <input name="held_for" type="text" className="pw-input" placeholder="Name" maxLength={160} />
                    </label>
                  )}
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input name="is_atm_cashout" type="checkbox" />
                    ATM cash out
                  </label>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input name="needs_review" type="checkbox" />
                    Flag for later review
                  </label>
                </>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="pw-label">
                  Pass-through amount
                  <input name="pass_through_amount" type="text" inputMode="decimal" className="pw-input" placeholder="0.00" />
                </label>
                <label className="pw-label">
                  Pass-through for
                  <input name="pass_through_for" type="text" className="pw-input" placeholder="e.g. John Doe" maxLength={160} />
                </label>
              </div>

              {mode !== "transfer" && projects.length > 0 && (
                <label className="pw-label">
                  Link to project
                  <select name="project_id" className="pw-select" defaultValue="">
                    <option value="">None</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {mode !== "transfer" && (
                <label className="pw-label">
                  Tags (comma-separated)
                  <input name="tags" type="text" className="pw-input" placeholder="clinic, cash, urgent" />
                </label>
              )}
            </div>
          </details>

          {error && (
            <p className="pw-error" role="alert">
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-1">
            <button type="button" className="pw-btn flex-1" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="pw-btn pw-btn-primary flex-[2]">
              {pending ? "Saving…" : mode === "in" ? "Save money in" : mode === "out" ? "Save money out" : "Save transfer"}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}

function TransactionAmount({ tx, accounts }: { tx: FinanceTransaction; accounts: FinanceAccount[] }) {
  const [accountId, setAccountId] = useState(tx.account_id);
  const account = accounts.find((item) => item.id === accountId);
  return (
    <>
      <div className="fin-direction" role="radiogroup" aria-label="Direction">
        <label>
          <input className="sr-only" type="radio" name="direction" value="out" defaultChecked={tx.direction === "out"} />
          <FiArrowUpRight /> Money out
        </label>
        <label>
          <input className="sr-only" type="radio" name="direction" value="in" defaultChecked={tx.direction === "in"} />
          <FiArrowDownLeft /> Money in
        </label>
      </div>
      <label className="pw-label">
        Amount
        <span className="fin-currency-input">
          <input className="pw-input" name="amount" inputMode="decimal" defaultValue={tx.amount} />
          <span aria-hidden="true">{account?.currency}</span>
        </span>
      </label>
      <label className="pw-label">
        Fee
        <input className="pw-input" name="fee" inputMode="decimal" defaultValue={tx.fee} />
      </label>
      <label className="pw-label">
        Account
        <select name="account_id" className="pw-select" value={accountId} onChange={(event) => setAccountId(event.target.value)}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

function BalanceOverride({ balance }: { balance: number | null }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="fin-editor-group col-span-full p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>{balance === null ? "Balance calculated automatically" : `Balance override · ${formatMoney(balance)}`}</span>
        <button type="button" className="pw-btn pw-btn-sm" aria-expanded={editing} onClick={() => setEditing(!editing)}>
          {editing ? "Cancel balance edit" : "Edit balance"}
        </button>
      </div>
      {editing && (
        <label className="pw-label mt-3">
          Balance after transaction
          <input name="reported_balance" type="text" inputMode="decimal" className="pw-input" defaultValue={balance ?? ""} placeholder="Auto" />
        </label>
      )}
    </div>
  );
}

export function EditTransactionModal({
  tx,
  accounts,
  categories,
  projects,
  notes = [],
  onClose,
  onSaved,
}: {
  tx: FinanceTransaction | null;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  projects: { id: string; title: string }[];
  notes?: { id: string; title: string; slug: string }[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useDialogSync(Boolean(tx), dialogRef);

  const [error, setError] = useState<string | null>(null);
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitParts, setSplitParts] = useState<{ amount: string; category_slug: string; description: string }[]>([]);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setError(null);
    setSplitOpen(false);
    if (tx) {
      const half = Math.round((tx.amount / 2) * 100) / 100;
      const rest = Math.round((tx.amount - half) * 100) / 100;
      setSplitParts([
        { amount: String(half), category_slug: tx.category_slug, description: "" },
        { amount: String(rest), category_slug: "uncategorized", description: "" },
      ]);
    }
  }, [tx]);

  if (!tx) return <dialog ref={dialogRef} className="fin-dialog" />;

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!tx) return;
    setError(null);
    const form = new FormData(e.currentTarget);
    form.set("id", tx.id);
    form.set("fee_estimated_present", "1");
    form.set("is_held_present", "1");
    form.set("needs_review_present", "1");
    form.set("is_atm_cashout_present", "1");

    const noteIdRaw = form.has("note_id") ? String(form.get("note_id") ?? "").trim() : undefined;
    const receiptRaw = form.has("receipt_url") ? String(form.get("receipt_url") ?? "").trim() : undefined;

    startTransition(async () => {
      const res = await updateFinanceTransactionAction(form);
      if (res.error) {
        setError(res.error);
        return;
      }
      if (
        (noteIdRaw !== undefined && (noteIdRaw || null) !== (tx.note_id ?? null)) ||
        (receiptRaw !== undefined && (receiptRaw || null) !== (tx.receipt_url ?? null))
      ) {
        await updateTransactionMetaAction(tx.id, {
          ...(noteIdRaw !== undefined ? { note_id: noteIdRaw || null } : {}),
          ...(receiptRaw !== undefined ? { receipt_url: receiptRaw || null } : {}),
        });
      }
      onSaved(res.message ?? "Updated.");
      onClose();
    });
  }

  function handleDelete() {
    if (!tx) return;
    const msg = tx.is_internal_transfer
      ? "Delete this transfer (both sides)?"
      : `Delete this ${formatMoney(tx.amount)} transaction?`;
    if (!window.confirm(msg)) return;
    startTransition(async () => {
      const res = await deleteFinanceTransactionAction(tx.id);
      if (res.error) {
        setError(res.error);
        return;
      }
      onSaved(res.message ?? "Deleted.");
      onClose();
    });
  }

  return (
    <dialog ref={dialogRef} className="fin-dialog fin-editor" aria-labelledby="fin-edit-title" onCancel={onClose} onClose={onClose}>
      <div className="fin-dialog-head">
        <h2 id="fin-edit-title" className="text-xl font-semibold tracking-tight">
          {tx.is_internal_transfer ? "Edit transfer leg" : "Edit transaction"}
        </h2>
        <button type="button" className="pa-icon-button" onClick={onClose} aria-label="Close">
          <FiX size={20} aria-hidden="true" />
        </button>
      </div>
      <form key={tx.id} onSubmit={handleSave}>
        <div className="fin-editor-scroll">
          <fieldset disabled={pending} className="pw-fields fin-editor-grid">
            <TransactionAmount tx={tx} accounts={accounts} />
            <label className="pw-label">
              Who or what
              <input name="counterparty" type="text" className="pw-input" placeholder="e.g. John Doe" defaultValue={tx.counterparty} maxLength={200} />
            </label>
            <label className="pw-label">
              Date
              <input name="tx_date" type="date" className="pw-input" defaultValue={tx.tx_date} />
            </label>
            <label className="pw-label">
              Time
              <input name="tx_time" type="time" className="pw-input" defaultValue={tx.tx_time ?? ""} />
            </label>
            <label className="pw-label">
              Category
              <select name="category_slug" className="pw-select" defaultValue={tx.category_slug}>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Note
              <textarea rows={2} placeholder="Add a note" name="description" className="pw-textarea" defaultValue={tx.description} maxLength={2000} />
            </label>
            <details className="fin-editor-group" open={Boolean(tx.is_held || tx.held_for || tx.pass_through_amount || tx.pass_through_for)}>
              <summary><FiUsers /> Held &amp; pass-through <FiChevronDown /></summary>
              <div className="fin-editor-grid">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input name="is_held" type="checkbox" defaultChecked={tx.is_held} />
                  Held for someone else
                </label>
                <label className="pw-label">
                  Held for
                  <input name="held_for" type="text" className="pw-input" defaultValue={tx.held_for} placeholder="e.g. John Doe" />
                </label>
                <label className="pw-label">
                  Pass-through amount
                  <input name="pass_through_amount" type="text" inputMode="decimal" className="pw-input" defaultValue={String(tx.pass_through_amount)} />
                </label>
                <label className="pw-label">
                  Pass-through for
                  <input name="pass_through_for" type="text" className="pw-input" defaultValue={tx.pass_through_for} placeholder="e.g. John Doe" />
                </label>
              </div>
            </details>
            <details className="fin-editor-group">
              <summary><FiSliders /> Flags &amp; tags{projects.length > 0 ? " + project" : ""} <FiChevronDown /></summary>
              <div className="fin-editor-grid">
                <label className="pw-label">
                  Tags (comma-separated)
                  <input name="tags" type="text" className="pw-input" defaultValue={tx.tags.join(", ")} />
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input name="is_atm_cashout" type="checkbox" defaultChecked={tx.is_atm_cashout} />
                  ATM cash out
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input name="needs_review" type="checkbox" defaultChecked={tx.needs_review} />
                  Needs review
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input name="fee_estimated" type="checkbox" defaultChecked={tx.fee_estimated} />
                  Fee estimated
                </label>
                {projects.length > 0 && (
                  <label className="pw-label">
                    Linked project
                    <select name="project_id" className="pw-select" defaultValue={tx.project_id ?? ""}>
                      <option value="">None</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {notes.length > 0 && (
                  <label className="pw-label">
                    Linked note
                    <select name="note_id" className="pw-select" defaultValue={tx.note_id ?? ""}>
                      <option value="">None</option>
                      {notes.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.title}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="pw-label">
                  Receipt URL (optional)
                  <input name="receipt_url" type="url" className="pw-input" placeholder="https://..." defaultValue={tx.receipt_url ?? ""} />
                </label>
              </div>
            </details>

            {!tx.is_internal_transfer && tx.amount > 0 && (
              <details className="fin-editor-group" open={splitOpen} onToggle={(e) => setSplitOpen((e.currentTarget as HTMLDetailsElement).open)}>
                <summary><FiSliders /> Split transaction <FiChevronDown /></summary>
                <div className="space-y-2 pt-1">
                  <p className="pw-meta text-xs">
                    Split {formatMoney(tx.amount)} across categories.
                  </p>
                  {splitParts.map((part, i) => (
                    <div key={i} className="grid gap-2 sm:grid-cols-[100px_1fr_auto]">
                      <input
                        type="text"
                        inputMode="decimal"
                        className="pw-input py-1.5 text-sm"
                        value={part.amount}
                        onChange={(e) => {
                          const next = [...splitParts];
                          next[i] = { ...next[i], amount: e.target.value };
                          setSplitParts(next);
                        }}
                        placeholder="0.00"
                      />
                      <select
                        className="pw-select py-1.5 text-sm"
                        value={part.category_slug}
                        onChange={(e) => {
                          const next = [...splitParts];
                          next[i] = { ...next[i], category_slug: e.target.value };
                          setSplitParts(next);
                        }}
                      >
                        {categories.map((c) => (
                          <option key={c.slug} value={c.slug}>{c.name}</option>
                        ))}
                      </select>
                      {splitParts.length > 2 && (
                        <button
                          type="button"
                          className="pw-btn pw-btn-sm"
                          onClick={() => setSplitParts(splitParts.filter((_, idx) => idx !== i))}
                        >
                          <FiX size={13} />
                        </button>
                      )}
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      className="pw-btn pw-btn-sm"
                      onClick={() => setSplitParts([...splitParts, { amount: "", category_slug: "uncategorized", description: "" }])}
                    >
                      + Add part
                    </button>
                    <button
                      type="button"
                      className="pw-btn pw-btn-sm pw-btn-primary"
                      onClick={() => {
                        setError(null);
                        const parsed = splitParts.map((p) => ({
                          amount: Number(p.amount.replaceAll(",", "")),
                          category_slug: p.category_slug,
                          description: p.description || undefined,
                        }));
                        startTransition(async () => {
                          const res = await splitFinanceTransactionAction(tx.id, parsed);
                          if (res.error) setError(res.error);
                          else {
                            onSaved(res.message ?? "Split saved.");
                            onClose();
                          }
                        });
                      }}
                    >
                      Apply split
                    </button>
                  </div>
                </div>
              </details>
            )}
            <BalanceOverride balance={tx.reported_balance} />
          </fieldset>
        </div>
        {error && <p className="pw-error px-5" role="alert">{error}</p>}
        <div className="fin-editor-footer">
          <button type="button" disabled={pending} className="pw-btn" onClick={handleDelete} aria-label="Delete transaction">
            <FiTrash2 size={16} /> Delete
          </button>
          <button type="submit" disabled={pending} className="pw-btn pw-btn-primary">
            <FiCheck size={17} /> {pending ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function ManageAccountsModal({
  open,
  accounts,
  onClose,
  onSaved,
}: {
  open: boolean;
  accounts: FinanceAccount[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useDialogSync(open, dialogRef);
  const [editing, setEditing] = useState<FinanceAccount | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // undefined: unchanged. "": remove. Otherwise the new image.
  const [logo, setLogo] = useState<string | undefined>(undefined);

  useEffect(() => setLogo(undefined), [editing, open]);

  useEffect(() => {
    if (open) {
      setEditing(null);
      setError(null);
    }
  }, [open]);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    if (editing) form.set("id", editing.id);
    if (logo !== undefined) form.set("logo", logo);
    const formElement = e.currentTarget;
    startTransition(async () => {
      const res = await upsertFinanceAccountAction(form);
      if (res.error) {
        setError(res.error);
        return;
      }
      onSaved(res.message ?? "Account saved.");
      formElement.reset();
      setLogo(undefined);
      setEditing(null);
    });
  }

  return (
    <dialog ref={dialogRef} className="fin-dialog" onCancel={onClose} onClose={onClose}>
      <div className="fin-dialog-head">
        <h2 className="font-heading text-xl">Manage accounts</h2>
        <button type="button" className="pa-icon-button" onClick={onClose} aria-label="Close">
          <FiX size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="fin-dialog-body space-y-5">
        <div className="space-y-2">
          {accounts.map((acct) => (
            <div key={acct.id} className="fin-alert-row justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <AccountLogo account={acct} size={24} />
                <div className="min-w-0">
                  <strong className="block text-sm truncate">{acct.name}</strong>
                  <span className="pw-meta">
                    {acct.account_type} · open {acct.currency} {formatMoney(acct.opening_balance)}
                    {acct.is_archived ? " · archived" : ""}
                  </span>
                </div>
              </div>
              <button type="button" className="pw-btn pw-btn-sm" onClick={() => setEditing(acct)}>
                Edit
              </button>
            </div>
          ))}
        </div>

        <form key={editing?.id ?? "new"} onSubmit={handleSubmit} className="border-t border-[var(--cd-outline-variant)] pt-4 space-y-3">
          <h3 className="font-semibold text-sm">{editing ? `Edit ${editing.name}` : "Add new account"}</h3>
          <fieldset disabled={pending} className="pw-fields space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="pw-label">
                Name
                <input name="name" required className="pw-input" defaultValue={editing?.name ?? ""} placeholder="e.g. Savings account" />
              </label>
              <label className="pw-label">
                Type
                <select name="account_type" className="pw-select" defaultValue={editing?.account_type ?? "bank"}>
                  {financeAccountTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logo} alt="New logo" width={32} height={32} className="fin-logo" />
              ) : logo === undefined && editing ? (
                <AccountLogo account={editing} size={32} />
              ) : null}
              <label className="pw-label flex-1">
                Logo (resized automatically)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="pw-input"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setError(null);
                    try {
                      setLogo(await shrinkLogo(file));
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Could not read that image.");
                    }
                  }}
                />
              </label>
              {(logo || (logo === undefined && editing?.logo_url)) && (
                <button type="button" className="pw-btn pw-btn-sm" onClick={() => setLogo("")}>Remove logo</button>
              )}
            </div>
            <div className="grid gap-3 grid-cols-3">
              <label className="pw-label col-span-2">
                Opening balance
                <input name="opening_balance" type="text" inputMode="decimal" className="pw-input" defaultValue={String(editing?.opening_balance ?? 0)} />
              </label>
              <label className="pw-label">
                Color
                <input name="color" type="color" className="pw-input h-10 p-1" defaultValue={editing?.color ?? "#2a78d6"} />
              </label>
            </div>
            <div className="grid gap-3 grid-cols-2">
              <label className="pw-label">
                Opening date
                <input name="opening_date" type="date" className="pw-input" defaultValue={editing?.opening_date ?? ""} />
              </label>
              <label className="pw-label">
                Currency
                <input name="currency" type="text" className="pw-input" defaultValue={editing?.currency ?? "ETB"} maxLength={10} />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input name="is_archived" type="checkbox" defaultChecked={editing?.is_archived ?? false} />
              Archive account
            </label>
            {error && <p className="pw-error" role="alert">{error}</p>}
            <div className="flex gap-2">
              {editing && (
                <button type="button" className="pw-btn" onClick={() => setEditing(null)}>
                  Cancel edit
                </button>
              )}
              <button type="submit" className="pw-btn pw-btn-primary ml-auto">
                {pending ? "Saving…" : editing ? "Update account" : "Add account"}
              </button>
            </div>
          </fieldset>
        </form>
      </div>
    </dialog>
  );
}
