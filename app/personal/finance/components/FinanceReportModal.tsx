"use client";

import { useEffect, useState } from "react";
import { FiDownload, FiFileText, FiX } from "react-icons/fi";
import {
  formatMonthLabel,
  type FinanceAccount,
  type FinanceAnalytics,
  type FinanceCategory,
  type FinanceTransaction,
} from "../../../lib/personal/financeModel";
import type { FinancePlanningSummary } from "../../../lib/personal/financePlanningModel";
import type { FinanceReceivablesSummary } from "../../../lib/personal/financeReceivablesModel";
import type { FinancePayablesSummary, FinanceTrendsSummary } from "../../../lib/personal/financeUpgradesModel";
import type { DailyExpensesSummary } from "../../../lib/personal/financeDailyModel";
import {
  buildFinanceReportPdf,
  type FinanceReportSections,
} from "../../../lib/personal/financeReportPdf";

const SECTION_LABELS: { key: keyof FinanceReportSections; label: string }[] = [
  { key: "summary", label: "Executive summary & KPIs" },
  { key: "accounts", label: "Account balances" },
  { key: "categoriesAndPeople", label: "Categories & top recipients" },
  { key: "trends", label: "6-month income vs. spending chart" },
  { key: "daily", label: "Daily spending rhythm chart" },
  { key: "fees", label: "Fees & charges breakdown" },
  { key: "planningAndGoals", label: "Budgets & savings goals" },
  { key: "owed", label: "Owed to me & money I owe" },
  { key: "ledger", label: "Full transaction ledger" },
];

export default function FinanceReportModal({
  open,
  analytics,
  accounts,
  categories,
  transactions,
  planning,
  receivables,
  payables,
  trends,
  daily,
  defaultHideBalances,
  onClose,
  onGenerated,
}: {
  open: boolean;
  analytics: FinanceAnalytics;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  transactions: FinanceTransaction[];
  planning: FinancePlanningSummary;
  receivables: FinanceReceivablesSummary;
  payables: FinancePayablesSummary;
  trends: FinanceTrendsSummary;
  daily: DailyExpensesSummary;
  defaultHideBalances: boolean;
  onClose: () => void;
  onGenerated: (msg: string) => void;
}) {
  const periodLabel = formatMonthLabel(analytics.month);
  const [title, setTitle] = useState(`Finance Report — ${periodLabel}`);
  const [maskAmounts, setMaskAmounts] = useState(defaultHideBalances);
  const [generating, setGenerating] = useState(false);
  const [sections, setSections] = useState<FinanceReportSections>({
    summary: true,
    accounts: true,
    categoriesAndPeople: true,
    trends: true,
    daily: true,
    fees: true,
    planningAndGoals: true,
    owed: true,
    ledger: true,
  });

  useEffect(() => {
    if (!open) return;
    setTitle(`Finance Report — ${formatMonthLabel(analytics.month)}`);
    setMaskAmounts(defaultHideBalances);
  }, [open, analytics.month, defaultHideBalances]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const selectedAcct = analytics.selected_account_id
    ? accounts.find((a) => a.id === analytics.selected_account_id)
    : null;

  function handleDownload() {
    setGenerating(true);
    try {
      const doc = buildFinanceReportPdf({
        title: title.trim() || `Finance Report — ${periodLabel}`,
        analytics,
        accounts,
        categories,
        transactions,
        planning,
        receivables,
        payables,
        trends,
        daily,
        hideBalances: maskAmounts,
        sections,
      });
      const fileSlug = `finance-report-${analytics.month}${selectedAcct ? `-${selectedAcct.slug}` : ""}.pdf`;
      doc.save(fileSlug);
      onGenerated(`Downloaded ${fileSlug}`);
      onClose();
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="fin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Generate A4 PDF report" onClick={onClose}>
      <div className="fin-modal" onClick={(e) => e.stopPropagation()}>
        <div className="fin-modal-head">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <FiFileText size={18} aria-hidden="true" /> Generate A4 PDF Report
            </h2>
            <p className="pw-meta mt-0.5">
              {periodLabel} · {selectedAcct ? selectedAcct.name : "All accounts"} · {transactions.length} transactions
            </p>
          </div>
          <button type="button" className="fin-icon-btn" onClick={onClose} aria-label="Close">
            <FiX size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="fin-modal-body space-y-4">
          <label className="pw-label">
            Report title
            <input
              type="text"
              className="pw-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
            />
          </label>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold uppercase tracking-wide pw-meta">Sections to include</p>
              <button
                type="button"
                className="text-xs pw-meta hover:underline"
                onClick={() => {
                  const allOn = Object.values(sections).every(Boolean);
                  const nextVal = !allOn;
                  setSections({
                    summary: nextVal,
                    accounts: nextVal,
                    categoriesAndPeople: nextVal,
                    trends: nextVal,
                    daily: nextVal,
                    fees: nextVal,
                    planningAndGoals: nextVal,
                    owed: nextVal,
                    ledger: nextVal,
                  });
                }}
              >
                {Object.values(sections).every(Boolean) ? "Uncheck all" : "Select all"}
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {SECTION_LABELS.map(({ key, label }) => (
                <label
                  key={key}
                  className="flex items-center gap-2 rounded-lg border border-[var(--cd-outline-variant)] px-3 py-2 text-xs cursor-pointer hover:bg-[var(--cd-surface-high)]"
                >
                  <input
                    type="checkbox"
                    checked={sections[key]}
                    onChange={(e) => setSections((prev) => ({ ...prev, [key]: e.target.checked }))}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 rounded-xl border border-[var(--cd-outline-variant)] p-3 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={maskAmounts}
              onChange={(e) => setMaskAmounts(e.target.checked)}
            />
            <span>
              <strong className="block text-sm">Redact / mask amounts</strong>
              <span className="pw-meta text-xs">Replaces all monetary values with ****** for safe sharing.</span>
            </span>
          </label>
        </div>

        <div className="fin-modal-foot">
          <button type="button" className="pw-btn" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="pw-btn pw-btn-primary"
            disabled={generating || !Object.values(sections).some(Boolean)}
            onClick={handleDownload}
          >
            <FiDownload size={15} aria-hidden="true" />
            {generating ? "Generating…" : "Download A4 PDF"}
          </button>
        </div>
      </div>
    </div>
  );
}
