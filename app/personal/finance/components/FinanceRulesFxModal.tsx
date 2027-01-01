"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FiPlay, FiPlus, FiTrash2, FiX } from "react-icons/fi";
import type { FinanceCategory } from "../../../lib/personal/financeModel";
import type { FinanceFxRate, FinanceRule } from "../../../lib/personal/financeUpgradesModel";
import {
  applyRulesToUncategorizedAction,
  deleteFinanceRuleAction,
  upsertFinanceFxRateAction,
  upsertFinanceRuleAction,
} from "../upgradesActions";
import type { SmsPattern } from "../../../lib/personal/financeSmsPatterns";
import FinanceSmsPatternsPanel, { type SmsDraftSeed } from "./FinanceSmsPatternsPanel";

export default function FinanceRulesFxModal({
  open,
  categories,
  rules,
  fxRates,
  missingUpgradesSchema,
  smsPatterns,
  missingSmsPatternsSchema,
  smsSeed,
  onClose,
  onSaved,
}: {
  open: boolean;
  categories: FinanceCategory[];
  rules: FinanceRule[];
  fxRates: FinanceFxRate[];
  missingUpgradesSchema: boolean;
  smsPatterns: SmsPattern[];
  missingSmsPatternsSchema: boolean;
  /** A message to start a new pattern from. */
  smsSeed?: SmsDraftSeed | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"sms" | "rules" | "fx">("sms");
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

  useEffect(() => {
    if (open && smsSeed) setTab("sms");
  }, [open, smsSeed]);

  if (!open) return null;

  return (
    <div className="fin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Finance settings" onClick={onClose}>
      <div className="fin-modal fin-modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="fin-modal-head">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold">Settings</h2>
            <div className="fin-pills">
              <button type="button" className="fin-pill" aria-pressed={tab === "sms"} onClick={() => setTab("sms")}>
                SMS patterns
              </button>
              <button type="button" className="fin-pill" aria-pressed={tab === "rules"} onClick={() => setTab("rules")}>
                Auto-rules ({rules.length})
              </button>
              <button type="button" className="fin-pill" aria-pressed={tab === "fx"} onClick={() => setTab("fx")}>
                FX rates
              </button>
            </div>
          </div>
          <button type="button" className="fin-icon-btn" onClick={onClose} aria-label="Close"><FiX size={18} aria-hidden="true" /></button>
        </div>

        <div className="fin-modal-body space-y-4">
          {tab === "sms" && (
            <FinanceSmsPatternsPanel
              key={smsSeed?.sample ?? "list"}
              patterns={smsPatterns}
              categories={categories}
              missingSchema={missingSmsPatternsSchema}
              seed={smsSeed}
              onSaved={onSaved}
            />
          )}

          {tab !== "sms" && missingUpgradesSchema && (
            <div className="rounded-xl border border-[var(--fin-held)] bg-[var(--fin-held-soft)] p-3 text-xs">
              Apply <code className="font-mono">supabase/migrations/20270101_02_personal_finance_upgrades.sql</code> first.
            </div>
          )}

          {tab === "rules" && (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="pw-meta">
                  Match counterparty/description on SMS import or existing unlabeled debits.
                </p>
                <button
                  type="button"
                  className="pw-btn pw-btn-sm"
                  disabled={pending || missingUpgradesSchema || rules.length === 0}
                  onClick={() => {
                    startTransition(async () => {
                      const res = await applyRulesToUncategorizedAction();
                      if (res.error) setError(res.error);
                      else {
                        onSaved(res.message ?? "Done.");
                        router.refresh();
                      }
                    });
                  }}
                >
                  <FiPlay size={13} aria-hidden="true" /> Run on review queue
                </button>
              </div>

              <form
                className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto_auto] items-end rounded-xl border border-[var(--cd-outline-variant)] p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const formEl = e.currentTarget;
                  const form = new FormData(formEl);
                  setError(null);
                  startTransition(async () => {
                    const res = await upsertFinanceRuleAction(form);
                    if (res.error) setError(res.error);
                    else {
                      formEl.reset();
                      onSaved(res.message ?? "Rule added.");
                      router.refresh();
                    }
                  });
                }}
              >
                <label className="pw-label">
                  Name
                  <input name="name" required className="pw-input py-1.5 text-sm" placeholder="e.g. Clinic visits" />
                </label>
                <label className="pw-label">
                  Contains text
                  <input name="pattern" required className="pw-input py-1.5 text-sm" placeholder="e.g. Clinic" />
                </label>
                <label className="pw-label">
                  Direction
                  <select name="direction" className="pw-select py-1.5 text-sm" defaultValue="both">
                    <option value="both">Both</option>
                    <option value="out">Out</option>
                    <option value="in">In</option>
                  </select>
                </label>
                <label className="pw-label">
                  Category
                  <select name="category_slug" className="pw-select py-1.5 text-sm" defaultValue="food-dining">
                    {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                  </select>
                </label>
                <button type="submit" className="pw-btn pw-btn-primary py-1.5" disabled={pending || missingUpgradesSchema}>
                  <FiPlus size={15} aria-hidden="true" /> Add
                </button>
              </form>

              {rules.length === 0 ? (
                <p className="pw-empty text-sm">No auto-categorization rules yet.</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-auto">
                  {rules.map((rule) => (
                    <div key={rule.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--cd-outline-variant)] px-3 py-2 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium truncate">
                          {rule.name} <span className="pw-meta font-normal">· &quot;{rule.pattern}&quot;</span>
                        </p>
                        <p className="pw-meta text-xs">
                          {rule.match_type} · {rule.direction} → <span className="font-mono">{rule.category_slug}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        className="pw-btn pw-btn-sm"
                        aria-label={`Delete ${rule.name}`}
                        onClick={() => {
                          startTransition(async () => {
                            const res = await deleteFinanceRuleAction(rule.id);
                            if (res.error) setError(res.error);
                            else {
                              onSaved(res.message ?? "Deleted.");
                              router.refresh();
                            }
                          });
                        }}
                      >
                        <FiTrash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === "fx" && (
            <>
              <p className="pw-meta">
                Manual exchange rates to ETB, used to convert foreign-currency accounts &amp; debts in totals.
              </p>
              <form
                className="flex flex-wrap items-end gap-2 rounded-xl border border-[var(--cd-outline-variant)] p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const formEl = e.currentTarget;
                  const form = new FormData(formEl);
                  setError(null);
                  startTransition(async () => {
                    const res = await upsertFinanceFxRateAction(form);
                    if (res.error) setError(res.error);
                    else {
                      formEl.reset();
                      onSaved(res.message ?? "Saved.");
                      router.refresh();
                    }
                  });
                }}
              >
                <label className="pw-label">
                  Currency
                  <input name="currency" required className="pw-input py-1.5 text-sm uppercase w-24" placeholder="USD" maxLength={10} />
                </label>
                <label className="pw-label">
                  1 unit = ETB
                  <input name="rate_to_base" required inputMode="decimal" className="pw-input py-1.5 text-sm w-32" placeholder="125" />
                </label>
                <button type="submit" className="pw-btn pw-btn-primary py-1.5" disabled={pending || missingUpgradesSchema}>
                  Save rate
                </button>
              </form>

              <div className="grid gap-2 sm:grid-cols-2">
                {fxRates.map((fx) => (
                  <div key={fx.currency} className="flex items-center justify-between rounded-lg border border-[var(--cd-outline-variant)] px-3 py-2 text-sm">
                    <span className="font-semibold font-mono">{fx.currency}</span>
                    <span className="pw-meta">{fx.rate_to_base} ETB</span>
                  </div>
                ))}
              </div>
            </>
          )}

          {error && <p className="text-sm text-[var(--color-error)]" role="alert">{error}</p>}
        </div>

        <div className="fin-modal-foot">
          <button type="button" className="pw-btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
