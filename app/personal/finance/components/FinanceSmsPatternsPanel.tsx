"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FiEdit2, FiPlus, FiTrash2, FiZap } from "react-icons/fi";
import type { FinanceCategory } from "../../../lib/personal/financeModel";
import { parseFinanceSms, type SmsProvider } from "../../../lib/personal/financeSmsParser";
import {
  DEFAULT_SMS_PATTERNS,
  SMS_PLACEHOLDERS,
  smsProviders,
  suggestTemplate,
  templateToPattern,
  type SmsPattern,
} from "../../../lib/personal/financeSmsPatterns";
import { deleteSmsPatternAction, saveSmsPatternAction, setSmsPatternActiveAction } from "../upgradesActions";

const PROVIDER_LABEL: Record<SmsProvider, string> = { telebirr: "telebirr", cbe: "CBE", siinqee: "Siinqee" };
const BUILT_IN = new Set(DEFAULT_SMS_PATTERNS.map((p) => p.key));

type Draft = {
  id?: string;
  name: string;
  provider: SmsProvider;
  action: "transaction" | "ignore";
  direction: "in" | "out";
  category_slug: string;
  mode: "template" | "regex";
  source: string;
  sample: string;
};

export type SmsDraftSeed = { sample: string; provider?: SmsProvider };

function newDraft(seed?: SmsDraftSeed): Draft {
  return {
    name: "",
    provider: seed?.provider ?? "telebirr",
    action: "transaction",
    direction: "out",
    category_slug: "uncategorized",
    mode: "template",
    source: seed ? suggestTemplate(seed.sample) : "",
    sample: seed?.sample ?? "",
  };
}

function editDraft(p: SmsPattern): Draft {
  return {
    id: p.id,
    name: p.name,
    provider: p.provider,
    action: p.action === "ignore" ? "ignore" : "transaction",
    direction: p.direction ?? "out",
    category_slug: p.category_slug,
    mode: p.options.template ? "template" : "regex",
    source: p.options.template ?? p.pattern,
    sample: p.sample ?? "",
  };
}

/** What the pattern would read from the sample message. */
function preview(draft: Draft) {
  if (!draft.sample.trim() || !draft.source.trim()) return null;
  const pattern = draft.mode === "template" ? templateToPattern(draft.source) : draft.source;
  try {
    new RegExp(pattern, "i");
  } catch {
    return { ok: false as const, text: "The regular expression is not valid yet." };
  }
  const result = parseFinanceSms(draft.sample.replace(/\n{2,}/g, "\n"), draft.provider, [
    {
      key: "preview",
      provider: draft.provider,
      name: draft.name || "Preview",
      action: draft.action,
      direction: draft.direction,
      pattern,
      category_slug: draft.category_slug,
      priority: 1,
      options: {},
    },
  ]);
  if (draft.action === "ignore") {
    const matched = result.skipped.some((s) => !s.reason.startsWith("Unrecognized"));
    return { ok: matched, text: matched ? "This message will be ignored." : "Does not match the sample yet." };
  }
  const tx = result.transactions[0];
  if (!tx) return { ok: false as const, text: "Does not match the sample yet." };
  return {
    ok: true as const,
    text: [
      `${tx.direction === "in" ? "+" : "−"}${tx.amount}`,
      tx.fee ? `fee ${tx.fee}` : "",
      tx.counterparty ? `with ${tx.counterparty}` : "",
      tx.tx_date,
      tx.reported_balance !== null ? `balance ${tx.reported_balance}` : "",
    ].filter(Boolean).join(" · "),
  };
}

export default function FinanceSmsPatternsPanel({
  patterns,
  categories,
  missingSchema,
  seed,
  onSaved,
}: {
  patterns: SmsPattern[];
  categories: FinanceCategory[];
  missingSchema: boolean;
  seed?: SmsDraftSeed | null;
  onSaved: (msg: string) => void;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(() => (seed ? newDraft(seed) : null));
  const [filter, setFilter] = useState<SmsProvider>(seed?.provider ?? "telebirr");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const result = useMemo(() => (draft ? preview(draft) : null), [draft]);

  function run(action: () => Promise<{ error?: string; message?: string }>, done?: () => void) {
    setError(null);
    startTransition(async () => {
      const res = await action();
      if (res.error) return setError(res.error);
      onSaved(res.message ?? "Saved.");
      done?.();
      router.refresh();
    });
  }

  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  if (draft) {
    return (
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => saveSmsPatternAction(draft), () => setDraft(null));
        }}
      >
        <label className="pw-label">
          1. Paste a real message
          <textarea
            className="pw-textarea min-h-[80px] font-mono text-xs"
            value={draft.sample}
            maxLength={2000}
            onChange={(e) => set({ sample: e.target.value })}
          />
        </label>

        <div className="space-y-1">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <label className="pw-label" htmlFor="sms-pattern-source">
              2. {draft.mode === "template" ? "Replace the parts that change with placeholders" : "Regular expression with named groups"}
            </label>
            <div className="flex gap-2">
              {draft.mode === "template" && (
                <button type="button" className="pw-btn pw-btn-sm" disabled={!draft.sample.trim()} onClick={() => set({ source: suggestTemplate(draft.sample) })}>
                  <FiZap size={13} aria-hidden="true" /> Fill from message
                </button>
              )}
              <button
                type="button"
                className="pw-btn pw-btn-sm"
                onClick={() =>
                  set(
                    draft.mode === "template"
                      ? { mode: "regex", source: templateToPattern(draft.source) }
                      : { mode: "template", source: suggestTemplate(draft.sample) },
                  )
                }
              >
                {draft.mode === "template" ? "Use regex" : "Use template"}
              </button>
            </div>
          </div>
          <textarea
            id="sms-pattern-source"
            className="pw-textarea min-h-[80px] font-mono text-xs"
            required
            value={draft.source}
            maxLength={2000}
            placeholder="You paid ETB {amount} to {counterparty} on {date}."
            onChange={(e) => set({ source: e.target.value })}
          />
          {draft.mode === "template" && (
            <p className="pw-meta text-xs">
              {SMS_PLACEHOLDERS.join(" ")} · use {"{*}"} for text to skip, such as your name.
            </p>
          )}
        </div>

        {result && (
          <p className={`rounded-lg border p-2 text-sm ${result.ok ? "border-[var(--cd-outline-variant)]" : "border-[var(--fin-held)] bg-[var(--fin-held-soft)]"}`} role="status">
            {result.text}
          </p>
        )}

        <div className="grid gap-2 sm:grid-cols-2">
          <label className="pw-label">
            Name
            <input className="pw-input" required maxLength={120} value={draft.name} placeholder="e.g. Fuel payment" onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label className="pw-label">
            Bank
            <select className="pw-select" value={draft.provider} onChange={(e) => set({ provider: e.target.value as SmsProvider })}>
              {smsProviders.map((p) => <option key={p} value={p}>{PROVIDER_LABEL[p]}</option>)}
            </select>
          </label>
          <label className="pw-label">
            This message is
            <select
              className="pw-select"
              value={draft.action === "ignore" ? "ignore" : draft.direction}
              onChange={(e) =>
                set(e.target.value === "ignore" ? { action: "ignore" } : { action: "transaction", direction: e.target.value as "in" | "out" })
              }
            >
              <option value="out">Money out</option>
              <option value="in">Money in</option>
              <option value="ignore">Not a transaction (ignore it)</option>
            </select>
          </label>
          {draft.action === "transaction" && (
            <label className="pw-label">
              Category
              <select className="pw-select" value={draft.category_slug} onChange={(e) => set({ category_slug: e.target.value })}>
                {!categories.some((c) => c.slug === draft.category_slug) && <option value={draft.category_slug}>{draft.category_slug}</option>}
                {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </select>
            </label>
          )}
        </div>

        {error && <p className="text-sm text-[var(--color-error)]" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="pw-btn" onClick={() => setDraft(null)}>Cancel</button>
          <button type="submit" className="pw-btn pw-btn-primary" disabled={pending || missingSchema}>Save pattern</button>
        </div>
      </form>
    );
  }

  const visible = patterns.filter((p) => p.provider === filter);

  return (
    <div className="space-y-3">
      {missingSchema && (
        <div className="rounded-xl border border-[var(--fin-held)] bg-[var(--fin-held-soft)] p-3 text-xs">
          Showing the built-in patterns. Apply <code className="font-mono">supabase/migrations/20270103_finance_logos_sms_patterns.sql</code> to edit them.
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="fin-pills">
          {smsProviders.map((p) => (
            <button key={p} type="button" className="fin-pill" aria-pressed={filter === p} onClick={() => setFilter(p)}>
              {PROVIDER_LABEL[p]}
            </button>
          ))}
        </div>
        <button type="button" className="pw-btn pw-btn-primary pw-btn-sm" disabled={missingSchema} onClick={() => setDraft({ ...newDraft(), provider: filter })}>
          <FiPlus size={14} aria-hidden="true" /> New pattern
        </button>
      </div>
      {error && <p className="text-sm text-[var(--color-error)]" role="alert">{error}</p>}
      <div className="space-y-2">
        {visible.map((p) => (
          <div key={p.key} className="flex items-center gap-3 rounded-lg border border-[var(--cd-outline-variant)] px-3 py-2 text-sm">
            <input
              type="checkbox"
              checked={p.is_active !== false}
              disabled={pending || missingSchema || !p.id}
              aria-label={`Use ${p.name}`}
              onChange={(e) => run(() => setSmsPatternActiveAction(p.id!, e.target.checked))}
            />
            <div className="min-w-0 flex-1">
              <p className="font-medium truncate">{p.name}</p>
              <p className="pw-meta text-xs">
                {p.action === "ignore" ? "Ignored" : p.action === "companion" ? "Merged into another" : p.direction === "in" ? "Money in" : "Money out"}
                {BUILT_IN.has(p.key) ? " · built in" : " · yours"}
              </p>
            </div>
            {p.action !== "companion" && (
              <button type="button" className="pw-btn pw-btn-sm" disabled={missingSchema || !p.id} aria-label={`Edit ${p.name}`} onClick={() => setDraft(editDraft(p))}>
                <FiEdit2 size={13} aria-hidden="true" />
              </button>
            )}
            {!BUILT_IN.has(p.key) && (
              <button
                type="button"
                className="pw-btn pw-btn-sm"
                disabled={pending}
                aria-label={`Delete ${p.name}`}
                onClick={() => {
                  if (window.confirm(`Delete "${p.name}"?`)) run(() => deleteSmsPatternAction(p.id!));
                }}
              >
                <FiTrash2 size={13} aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
