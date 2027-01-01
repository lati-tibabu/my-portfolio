"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FiAlertTriangle, FiCheck, FiUpload, FiX, FiZap } from "react-icons/fi";
import {
  formatMoney,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceTransaction,
} from "../../../lib/personal/financeModel";
import {
  parseFinanceSms,
  type ParsedSmsTransaction,
  type SmsProvider,
  type SmsProviderHint,
} from "../../../lib/personal/financeSmsParser";
import type { SmsPattern } from "../../../lib/personal/financeSmsPatterns";
import { matchFinanceRule, type FinanceRule } from "../../../lib/personal/financeUpgradesModel";
import { importParsedSmsAction } from "../upgradesActions";
import { formatMaybeHidden } from "./balancePrivacy";

function guessAccountId(accounts: FinanceAccount[], provider: SmsProvider): string {
  const match = accounts.find(
    (a) => a.slug.toLowerCase().includes(provider) || a.name.toLowerCase().includes(provider),
  );
  return match?.id ?? accounts[0]?.id ?? "";
}

const PROVIDER_LABEL: Record<SmsProvider, string> = {
  telebirr: "telebirr",
  cbe: "CBE",
  siinqee: "Siinqee",
};

export default function FinanceSmsImportModal({
  open,
  accounts,
  categories,
  existingTransactions,
  rules,
  patterns,
  hideBalances,
  onClose,
  onImported,
  onAddPattern,
}: {
  open: boolean;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  existingTransactions: FinanceTransaction[];
  rules: FinanceRule[];
  patterns: SmsPattern[];
  onAddPattern: (message: string, provider?: SmsProvider) => void;
  hideBalances: boolean;
  onClose: () => void;
  onImported: (msg: string) => void;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [rawText, setRawText] = useState("");
  const [providerHint, setProviderHint] = useState<SmsProviderHint>("auto");
  const [accountMap, setAccountMap] = useState<Record<SmsProvider, string>>({
    telebirr: "",
    cbe: "",
    siinqee: "",
  });
  const [categoryOverrides, setCategoryOverrides] = useState<Record<string, string>>({});
  const [selectedKeys, setSelectedKeys] = useState<Set<string> | null>(null);
  const [hideDuplicates, setHideDuplicates] = useState(true);
  const [showSkipped, setShowSkipped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setAccountMap({
      telebirr: guessAccountId(accounts, "telebirr"),
      cbe: guessAccountId(accounts, "cbe"),
      siinqee: guessAccountId(accounts, "siinqee"),
    });
    setError(null);
  }, [open, accounts]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const existingRefs = useMemo(() => {
    const refs = new Set<string>();
    for (const tx of existingTransactions) {
      if (tx.external_ref) refs.add(tx.external_ref);
    }
    return refs;
  }, [existingTransactions]);

  const parsed = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseFinanceSms(rawText, providerHint, patterns);
  }, [rawText, providerHint, patterns]);

  const enriched = useMemo(() => {
    if (!parsed) return [];
    const byProviderPrev = new Map<SmsProvider, number>();
    return parsed.transactions.map((tx: ParsedSmsTransaction) => {
      const rule = matchFinanceRule(tx, rules);
      const isDuplicate = Boolean(tx.external_ref && existingRefs.has(tx.external_ref));
      const effectiveCategory = categoryOverrides[tx.key] ?? rule?.category_slug ?? tx.category_slug;
      const effectiveInternal = rule?.is_internal_transfer || tx.is_internal_transfer;
      const effectiveAtm = rule?.is_atm_cashout || tx.is_atm_cashout;
      const effectiveTags = [...new Set([...tx.tags, ...(rule?.tags ?? [])])];

      let gapDiff: number | null = null;
      const prevBal = byProviderPrev.get(tx.provider);
      if (prevBal !== undefined && tx.reported_balance !== null) {
        const delta = tx.direction === "in" ? tx.amount - tx.fee : -(tx.amount + tx.fee);
        const expected = Math.round((prevBal + delta) * 100) / 100;
        const diff = Math.round((tx.reported_balance - expected) * 100) / 100;
        if (Math.abs(diff) > 0.05) gapDiff = diff;
      }
      if (tx.reported_balance !== null) {
        byProviderPrev.set(tx.provider, tx.reported_balance);
      }

      return {
        ...tx,
        isDuplicate,
        matchedRule: rule?.name ?? null,
        effectiveCategory,
        effectiveInternal,
        effectiveAtm,
        effectiveTags,
        effectiveReview: categoryOverrides[tx.key] ? false : rule ? false : tx.needs_review,
        gapDiff,
      };
    });
  }, [parsed, rules, existingRefs, categoryOverrides]);

  const activeSelection = useMemo(() => {
    if (selectedKeys !== null) return selectedKeys;
    return new Set(enriched.filter((r) => !r.isDuplicate).map((r) => r.key));
  }, [enriched, selectedKeys]);

  const visibleRows = useMemo(
    () => (hideDuplicates ? enriched.filter((r) => !r.isDuplicate) : enriched),
    [enriched, hideDuplicates],
  );

  const duplicateCount = enriched.filter((r) => r.isDuplicate).length;
  const gapCount = enriched.filter((r) => r.gapDiff !== null).length;
  const ruleMatchCount = enriched.filter((r) => r.matchedRule !== null).length;
  const selectedRows = enriched.filter((r) => activeSelection.has(r.key));

  if (!open) return null;

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const chunks: string[] = [];
    for (const file of Array.from(files)) {
      chunks.push(await file.text());
    }
    setRawText((prev) => (prev.trim() ? `${prev.trim()}\n\n${chunks.join("\n\n")}` : chunks.join("\n\n")));
    setSelectedKeys(null);
    setCategoryOverrides({});
    setError(null);
  }

  function toggleRow(key: string) {
    const next = new Set(activeSelection);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSelectedKeys(next);
  }

  function handleImport() {
    if (selectedRows.length === 0) {
      setError("Select at least one transaction to import.");
      return;
    }
    setError(null);
    const payload = selectedRows.map((tx) => ({
      account_id: accountMap[tx.provider],
      tx_date: tx.tx_date,
      tx_time: tx.tx_time,
      direction: tx.direction,
      amount: tx.amount,
      fee: tx.fee,
      fee_estimated: tx.fee_estimated,
      category_slug: tx.effectiveCategory,
      counterparty: tx.counterparty,
      description: tx.description,
      reported_balance: tx.reported_balance,
      is_internal_transfer: tx.effectiveInternal,
      transfer_account_id: tx.transfer_target_provider ? accountMap[tx.transfer_target_provider] || null : null,
      needs_review: tx.effectiveReview,
      is_atm_cashout: tx.effectiveAtm,
      tags: tx.effectiveTags,
      external_ref: tx.external_ref,
    }));

    startTransition(async () => {
      const res = await importParsedSmsAction(payload);
      if (res.error) {
        setError(res.error);
        return;
      }
      onImported(res.message ?? `Imported ${res.imported ?? payload.length} transactions.`);
      setRawText("");
      setSelectedKeys(null);
      setCategoryOverrides({});
      onClose();
      router.refresh();
    });
  }

  return (
    <div className="fin-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="fin-sms-title" onClick={onClose}>
      <div className="fin-modal fin-modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="fin-modal-head">
          <div>
            <h2 id="fin-sms-title" className="text-lg font-semibold flex items-center gap-2">
              <FiZap size={18} aria-hidden="true" /> Import SMS (CBE · telebirr · Siinqee)
            </h2>
            <p className="pw-meta mt-0.5">
              Drop one or more exported <code className="font-mono text-xs">.txt</code> files or paste raw messages. Handles English &amp; Afaan Oromo, merges Siinqee Plus notices, and links internal transfers.
            </p>
          </div>
          <button type="button" className="fin-icon-btn" onClick={onClose} aria-label="Close">
            <FiX size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="fin-modal-body space-y-4">
          {/* File upload + Provider hint */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".txt,text/plain"
              multiple
              hidden
              onChange={(e) => handleFiles(e.target.files)}
            />
            <button type="button" className="pw-btn" onClick={() => fileRef.current?.click()}>
              <FiUpload size={15} aria-hidden="true" /> Load .txt file(s)
            </button>
            <select
              className="pw-select w-auto"
              aria-label="Provider detection"
              value={providerHint}
              onChange={(e) => setProviderHint(e.target.value as SmsProviderHint)}
            >
              <option value="auto">Auto-detect bank</option>
              <option value="telebirr">telebirr only</option>
              <option value="cbe">CBE only</option>
              <option value="siinqee">Siinqee only</option>
            </select>
            {rawText && (
              <button
                type="button"
                className="pw-btn"
                onClick={() => {
                  setRawText("");
                  setSelectedKeys(null);
                  setCategoryOverrides({});
                }}
              >
                Clear
              </button>
            )}
          </div>

          <textarea
            className="pw-textarea min-h-[110px] font-mono text-xs"
            placeholder="Paste SMS conversation export or raw CBE / telebirr / Siinqee alerts here..."
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setSelectedKeys(null);
            }}
          />

          {/* Account mapping when providers detected */}
          {parsed && parsed.providers_detected.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--cd-outline-variant)] p-3">
              {parsed.providers_detected.map((prov) => (
                <label key={prov} className="flex items-center gap-2 text-xs font-medium">
                  <span className="pw-badge">{PROVIDER_LABEL[prov]}</span>
                  <span className="pw-meta">→</span>
                  <select
                    className="pw-select w-auto py-1 text-xs"
                    value={accountMap[prov]}
                    onChange={(e) => setAccountMap((prev) => ({ ...prev, [prov]: e.target.value }))}
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          )}

          {/* Parse summary chips */}
          {parsed && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="pw-badge pw-badge-solid">{enriched.length} parsed</span>
              <span className="pw-badge">{selectedRows.length} selected</span>
              {duplicateCount > 0 && <span className="pw-badge">{duplicateCount} already in ledger</span>}
              {parsed.internal_transfer_pairs > 0 && (
                <span className="pw-badge">{parsed.internal_transfer_pairs} transfer pair{parsed.internal_transfer_pairs === 1 ? "" : "s"} linked</span>
              )}
              {parsed.merged_companions > 0 && (
                <span className="pw-badge">{parsed.merged_companions} Siinqee+ merged</span>
              )}
              {ruleMatchCount > 0 && <span className="pw-badge">{ruleMatchCount} rule match{ruleMatchCount === 1 ? "" : "es"}</span>}
              {gapCount > 0 && (
                <span className="pw-badge pw-badge-warn inline-flex items-center gap-1">
                  <FiAlertTriangle size={12} aria-hidden="true" /> {gapCount} balance gap{gapCount === 1 ? "" : "s"}
                </span>
              )}
              {parsed.skipped.length > 0 && (
                <button type="button" className="pw-badge hover:underline" onClick={() => setShowSkipped((v) => !v)}>
                  {parsed.skipped.length} non-tx skipped {showSkipped ? "▴" : "▾"}
                </button>
              )}
              {duplicateCount > 0 && (
                <label className="ml-auto inline-flex items-center gap-1.5 cursor-pointer pw-meta">
                  <input type="checkbox" checked={hideDuplicates} onChange={(e) => setHideDuplicates(e.target.checked)} />
                  Hide duplicates
                </label>
              )}
            </div>
          )}

          {showSkipped && parsed && parsed.skipped.length > 0 && (
            <div className="max-h-36 overflow-auto rounded-lg border border-[var(--cd-outline-variant)] p-2 text-xs space-y-1">
              {parsed.skipped.map((s, i) => (
                <div key={i} className="flex gap-2">
                  <span className="pw-badge shrink-0">{s.provider}</span>
                  <span className="font-medium shrink-0">{s.reason}:</span>
                  <span className="pw-meta truncate">{s.preview}</span>
                  {(s.reason.startsWith("Unrecognized") || s.provider === "unknown") && (
                    <button
                      type="button"
                      className="ml-auto shrink-0 font-semibold underline"
                      // Pasted exports carry a "[date] Sender:" header that is not part of the message.
                      onClick={() => onAddPattern(s.raw_message.replace(/^\[[^\]]+\]\s*[^:\n]+:\s*/, ""), s.provider === "unknown" ? undefined : s.provider)}
                    >
                      Add pattern
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Preview Table */}
          {parsed && visibleRows.length > 0 && (
            <div className="max-h-[340px] overflow-auto rounded-xl border border-[var(--cd-outline-variant)]">
              <table className="fin-ledger-table w-full text-xs">
                <thead>
                  <tr>
                    <th className="w-8">
                      <input
                        type="checkbox"
                        aria-label="Toggle all visible rows"
                        checked={visibleRows.every((r) => activeSelection.has(r.key))}
                        onChange={(e) => {
                          const next = new Set(activeSelection);
                          for (const r of visibleRows) {
                            if (e.target.checked) next.add(r.key);
                            else next.delete(r.key);
                          }
                          setSelectedKeys(next);
                        }}
                      />
                    </th>
                    <th>Date</th>
                    <th>Bank</th>
                    <th>Details</th>
                    <th>Category</th>
                    <th className="fin-num">Amount</th>
                    <th className="fin-num">Fee</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((tx) => (
                    <tr key={tx.key} className={tx.isDuplicate ? "opacity-55" : undefined}>
                      <td>
                        <input
                          type="checkbox"
                          checked={activeSelection.has(tx.key)}
                          onChange={() => toggleRow(tx.key)}
                          aria-label={`Select ${tx.tx_date} ${tx.counterparty || tx.description}`}
                        />
                      </td>
                      <td className="whitespace-nowrap">
                        {tx.tx_date}
                        {tx.tx_time ? <span className="block pw-meta">{tx.tx_time}</span> : null}
                      </td>
                      <td>
                        <span className="pw-badge">{PROVIDER_LABEL[tx.provider]}</span>
                      </td>
                      <td>
                        <div className="font-medium truncate max-w-[240px]">
                          {tx.counterparty || tx.description || "Transaction"}
                        </div>
                        <div className="flex flex-wrap gap-1 mt-0.5">
                          {tx.isDuplicate && <span className="fin-tag-badge">Duplicate</span>}
                          {tx.effectiveInternal && <span className="fin-tag-badge fin-tag-move">Own move</span>}
                          {tx.matchedRule && <span className="fin-tag-badge">{tx.matchedRule}</span>}
                          {tx.effectiveReview && <span className="fin-tag-badge fin-tag-review">Review</span>}
                          {tx.gapDiff !== null && (
                            <span className="fin-tag-badge fin-tag-review" title="Reported balance differs from running SMS balance">
                              Gap {tx.gapDiff > 0 ? "+" : ""}{formatMaybeHidden(tx.gapDiff, hideBalances)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <select
                          className="pw-select py-1 text-xs max-w-[175px]"
                          value={tx.effectiveCategory}
                          onChange={(e) => setCategoryOverrides((prev) => ({ ...prev, [tx.key]: e.target.value }))}
                        >
                          {categories.map((c) => (
                            <option key={c.slug} value={c.slug}>{c.name}</option>
                          ))}
                        </select>
                      </td>
                      <td className={`fin-num fin-sensitive ${tx.direction === "in" ? "fin-amt-in" : "fin-amt-out"}`}>
                        {hideBalances ? "••••" : `${tx.direction === "in" ? "+" : "−"}${formatMoney(tx.amount)}`}
                      </td>
                      <td className="fin-num fin-amt-fee fin-sensitive">
                        {tx.fee > 0 ? formatMaybeHidden(tx.fee, hideBalances) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {error && <p className="text-sm text-[var(--color-error)]" role="alert">{error}</p>}
        </div>

        <div className="fin-modal-foot">
          <button type="button" className="pw-btn" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="pw-btn pw-btn-primary"
            disabled={pending || selectedRows.length === 0}
            onClick={handleImport}
          >
            <FiCheck size={15} aria-hidden="true" />
            {pending ? "Importing..." : `Import ${selectedRows.length} transaction${selectedRows.length === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    </div>
  );
}
