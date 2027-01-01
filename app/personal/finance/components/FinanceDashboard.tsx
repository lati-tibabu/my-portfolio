"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  FiAlertTriangle,
  FiArrowDownLeft,
  FiArrowUpRight,
  FiChevronLeft,
  FiChevronRight,
  FiDownload,
  FiEye,
  FiEyeOff,
  FiFileText,
  FiRepeat,
  FiSearch,
  FiSettings,
  FiSliders,
  FiZap,
} from "react-icons/fi";
import {
  effectiveCategorySlug,
  formatMoney,
  formatMonthLabel,
  shiftMonth,
  type FinanceAccount,
  type FinanceAnalytics,
  type FinanceCategory,
  type FinanceTransaction,
} from "../../../lib/personal/financeModel";
import type {
  FinanceBudget,
  FinancePlan,
  FinancePlanningSummary,
  FinanceRecurring,
  FinanceSavingsGoal,
  SavingsGoalComputed,
} from "../../../lib/personal/financePlanningModel";
import { toggleFinanceAtmAction } from "../actions";
import {
  AccountBalanceSparkline,
  AccountMapChart,
  MoneyFlowSankey,
  RankedBarList,
  SpendingCalendar,
} from "./FinanceCharts";
import { EditTransactionModal, ManageAccountsModal, QuickEntryModal, type EntryMode } from "./FinanceModals";
import {
  BudgetModal,
  PlanModal,
  RecurringModal,
  SavingsAdjustModal,
  SavingsGoalModal,
} from "./FinancePlanningModals";
import {
  BudgetsCard,
  PlanningOverviewStrip,
  PlanSection,
  SavingsSection,
} from "./FinancePlanningViews";
import { computeDailyExpensesSummary } from "../../../lib/personal/financeDailyModel";
import { DailyExpensesOverviewCard, DailyExpensesSection } from "./FinanceDailyView";
import type {
  FinanceReceivable,
  FinanceReceivablesSummary,
  ReceivableComputed,
} from "../../../lib/personal/financeReceivablesModel";
import { ReceivableAdjustModal, ReceivableModal } from "./FinanceReceivablesModals";
import { ReceivablesOverviewCard, ReceivablesSection } from "./FinanceReceivablesViews";
import type {
  FinanceFxRate,
  FinancePayable,
  FinancePayablesSummary,
  FinanceRule,
  FinanceTrendsSummary,
  PayableComputed,
} from "../../../lib/personal/financeUpgradesModel";
import { PayableAdjustModal, PayableModal, PayablesOverviewCard, PayablesSection } from "./FinancePayablesViews";
import FinanceTelegramReminderModal from "./FinanceTelegramReminderModal";
import FinanceSmsImportModal from "./FinanceSmsImportModal";
import FinanceTrendsView from "./FinanceTrendsView";
import FinanceRulesFxModal from "./FinanceRulesFxModal";
import FinanceReportModal from "./FinanceReportModal";
import type { SmsDraftSeed } from "./FinanceSmsPatternsPanel";
import AccountLogo from "./AccountLogo";
import type { SmsPattern } from "../../../lib/personal/financeSmsPatterns";
import { applyRulesToUncategorizedAction, quickCategorizeTransactionAction } from "../upgradesActions";
import {
  HIDE_BALANCES_STORAGE_KEY,
  INCLUDE_OWED_STORAGE_KEY,
  MASKED_AMOUNT,
  formatMaybeHidden,
} from "./balancePrivacy";

type SectionTab = "overview" | "daily" | "flow" | "trends" | "plan" | "savings" | "owed" | "fees" | "review" | "ledger";

function MomBadge({ pct, invert = false }: { pct: number | null; invert?: boolean }) {
  if (pct === null || !Number.isFinite(pct) || Math.abs(pct) < 0.5) return null;
  const up = pct > 0;
  const good = invert ? !up : up;
  return (
    <span className={`fin-mom ${good ? "fin-mom-good" : "fin-mom-warn"}`} title="vs previous month">
      {up ? "▲" : "▼"} {Math.abs(pct).toFixed(0)}%
    </span>
  );
}

function TransactionIcon({ tx }: { tx: FinanceTransaction }) {
  const kind = tx.is_internal_transfer ? "move" : tx.direction;
  const Icon = tx.is_internal_transfer ? FiRepeat : tx.direction === "in" ? FiArrowDownLeft : FiArrowUpRight;
  return <span className={`fin-tx-icon fin-tx-${kind}`} aria-hidden="true"><Icon /></span>;
}

function TransactionTags({ tx, hideBalances = false }: { tx: FinanceTransaction; hideBalances?: boolean }) {
  return (
    <>
      {tx.is_held && <span className="fin-tag-badge fin-tag-held">Held{tx.held_for ? `: ${tx.held_for}` : ""}</span>}
      {tx.is_internal_transfer && <span className="fin-tag-badge fin-tag-move">Own move</span>}
      {tx.is_atm_cashout && <span className="fin-tag-badge fin-tag-atm">ATM</span>}
      {tx.needs_review && <span className="fin-tag-badge fin-tag-review">Review</span>}
      {tx.pass_through_amount > 0 && (
        <span className="fin-tag-badge fin-tag-held">
          Pass-through <span className="fin-sensitive">{formatMaybeHidden(tx.pass_through_amount, hideBalances)}</span>
        </span>
      )}
    </>
  );
}

export default function FinanceDashboard({
  missingSchema,
  missingPlanningSchema,
  missingReceivablesSchema,
  accounts,
  categories,
  transactions,
  availableMonths,
  analytics,
  projects,
  recurring,
  plans,
  savings,
  planning,
  receivables,
  receivablesSummary,
  missingUpgradesSchema,
  payables,
  payablesSummary,
  rules,
  fxRates,
  smsPatterns,
  missingSmsPatternsSchema,
  trends,
  convertedTotal,
  hasForeignCurrency,
  missingFxCurrencies,
  notes,
  telegramBotConfigured = false,
}: {
  missingSchema: boolean;
  missingPlanningSchema: boolean;
  missingReceivablesSchema: boolean;
  missingUpgradesSchema: boolean;
  smsPatterns: SmsPattern[];
  missingSmsPatternsSchema: boolean;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  transactions: FinanceTransaction[];
  availableMonths: string[];
  analytics: FinanceAnalytics;
  projects: { id: string; title: string }[];
  recurring: FinanceRecurring[];
  plans: FinancePlan[];
  savings: FinanceSavingsGoal[];
  budgets: FinanceBudget[];
  planning: FinancePlanningSummary;
  receivables: FinanceReceivable[];
  receivablesSummary: FinanceReceivablesSummary;
  payables: FinancePayable[];
  payablesSummary: FinancePayablesSummary;
  rules: FinanceRule[];
  fxRates: FinanceFxRate[];
  trends: FinanceTrendsSummary;
  convertedTotal: number;
  hasForeignCurrency: boolean;
  missingFxCurrencies: string[];
  notes: { id: string; title: string; slug: string }[];
  telegramBotConfigured?: boolean;
}) {
  const router = useRouter();
  const [section, setSection] = useState<SectionTab>("overview");
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState<string | null>(null);
  const [filterWho, setFilterWho] = useState<string | null>(null);
  const [filterDay, setFilterDay] = useState<string | null>(null);
  const [filterDir, setFilterDir] = useState<"all" | "in" | "out">("all");
  const [txPage, setTxPage] = useState(1);
  const [txPageSize, setTxPageSize] = useState(25);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickMode, setQuickMode] = useState<EntryMode>("out");
  const [editingTx, setEditingTx] = useState<FinanceTransaction | null>(null);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [recurringModal, setRecurringModal] = useState<{ open: boolean; item: FinanceRecurring | null }>({ open: false, item: null });
  const [planModal, setPlanModal] = useState<{ open: boolean; item: FinancePlan | null }>({ open: false, item: null });
  const [goalModal, setGoalModal] = useState<{ open: boolean; goal: FinanceSavingsGoal | null }>({ open: false, goal: null });
  const [adjustModal, setAdjustModal] = useState<{ goal: SavingsGoalComputed | null; mode: "deposit" | "withdraw" }>({ goal: null, mode: "deposit" });
  const [budgetModal, setBudgetModal] = useState<{ open: boolean; editing: FinanceBudget | null }>({ open: false, editing: null });
  const [receivableModal, setReceivableModal] = useState<{ open: boolean; item: FinanceReceivable | null }>({ open: false, item: null });
  const [receivableAdjustModal, setReceivableAdjustModal] = useState<{ item: ReceivableComputed | null; mode: "repaid" | "lent_more" }>({ item: null, mode: "repaid" });
  const [owedSubtab, setOwedSubtab] = useState<"receivables" | "payables">("receivables");
  const [payableModal, setPayableModal] = useState<{ open: boolean; item: FinancePayable | null }>({ open: false, item: null });
  const [payableAdjustModal, setPayableAdjustModal] = useState<{ item: PayableComputed | null; mode: "paid" | "borrowed_more" }>({ item: null, mode: "paid" });
  const [telegramItem, setTelegramItem] = useState<ReceivableComputed | null>(null);
  const [smsImportOpen, setSmsImportOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [rulesFxOpen, setRulesFxOpen] = useState(false);
  const [smsSeed, setSmsSeed] = useState<SmsDraftSeed | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [hideBalances, setHideBalances] = useState(true);
  const [includeOwed, setIncludeOwed] = useState(false);
  const [privacyHydrated, setPrivacyHydrated] = useState(false);
  const [, startTransition] = useTransition();

  useEffect(() => {
    try {
      const saved = localStorage.getItem(HIDE_BALANCES_STORAGE_KEY) !== "false";
      setHideBalances(saved);
      if (saved) document.documentElement.dataset.financeHideBalances = "true";
      else delete document.documentElement.dataset.financeHideBalances;

      const savedIncludeOwed = localStorage.getItem(INCLUDE_OWED_STORAGE_KEY) === "true";
      setIncludeOwed(savedIncludeOwed);
    } catch {
      document.documentElement.dataset.financeHideBalances = "true";
    }
    setPrivacyHydrated(true);
  }, []);

  // Keyboard shortcuts for fast daily finance use (ignored when typing in inputs/dialogs).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) return;
      if (document.querySelector("dialog[open], .fin-modal-backdrop")) return;
      const k = e.key.toLowerCase();
      if (k === "n" && !missingSchema) {
        e.preventDefault();
        setQuickMode("out");
        setQuickOpen(true);
      } else if (k === "i" && !missingSchema) {
        e.preventDefault();
        setQuickMode("in");
        setQuickOpen(true);
      } else if (k === "t" && !missingSchema && accounts.length >= 2) {
        e.preventDefault();
        setQuickMode("transfer");
        setQuickOpen(true);
      } else if (k === "s" && !missingSchema) {
        e.preventDefault();
        setSmsImportOpen(true);
      } else if (k === "/") {
        e.preventDefault();
        setSection("ledger");
        setTimeout(() => {
          document.querySelector<HTMLInputElement>("#fin-ledger input[type='search'], #fin-ledger input")?.focus();
        }, 40);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [missingSchema, accounts.length]);

  const toggleHideBalances = () => {
    setHideBalances((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(HIDE_BALANCES_STORAGE_KEY, String(next));
      } catch {
        /* It still works for this visit. */
      }
      if (next) document.documentElement.dataset.financeHideBalances = "true";
      else delete document.documentElement.dataset.financeHideBalances;
      window.dispatchEvent(new Event("fin-privacy-change"));
      return next;
    });
  };

  const toggleIncludeOwed = () => {
    setIncludeOwed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(INCLUDE_OWED_STORAGE_KEY, String(next));
      } catch {
        /* It still works for this visit. */
      }
      return next;
    });
  };

  const knownOwedPeople = useMemo(() => {
    const names = new Set<string>();
    for (const r of receivables) {
      if (r.person.trim()) names.add(r.person.trim());
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [receivables]);

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.slug, c])), [categories]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  };

  const navigateParams = (month: string, accountId: string | null) => {
    setTxPage(1);
    const params = new URLSearchParams();
    params.set("month", month);
    if (accountId) params.set("account", accountId);
    router.push(`/personal/finance?${params.toString()}`);
  };

  const openQuick = (mode: EntryMode) => {
    setQuickMode(mode);
    setQuickOpen(true);
  };

  const jumpToLedger = (patch: { cat?: string | null; who?: string | null; day?: string | null }) => {
    setFilterCategory(patch.cat ?? null);
    setFilterWho(patch.who ?? null);
    setFilterDay(patch.day ?? null);
    setTxPage(1);
    setSection("ledger");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const periodTxs = useMemo(() => {
    return transactions
      .filter((tx) => analytics.month === "all" || tx.tx_date.startsWith(`${analytics.month}-`))
      .filter((tx) => !analytics.selected_account_id || tx.account_id === analytics.selected_account_id)
      .sort((a, b) => `${b.tx_date}T${b.tx_time ?? "00:00"}`.localeCompare(`${a.tx_date}T${a.tx_time ?? "00:00"}`));
  }, [transactions, analytics.month, analytics.selected_account_id]);

  const dailySummary = useMemo(
    () =>
      computeDailyExpensesSummary({
        transactions,
        month: analytics.month,
        selectedAccountId: analytics.selected_account_id,
        today: planning.today,
      }),
    [transactions, analytics.month, analytics.selected_account_id, planning.today],
  );

  const filteredTxs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return periodTxs.filter((tx) => {
      if (filterDir !== "all" && tx.direction !== filterDir) return false;
      if (filterDay && tx.tx_date !== filterDay) return false;
      if (filterWho && tx.counterparty.trim() !== filterWho) return false;
      if (filterCategory) {
        if (filterCategory === "__fees__") {
          if (tx.fee <= 0) return false;
        } else if (filterCategory === "internal-transfer") {
          if (!tx.is_internal_transfer) return false;
        } else if (effectiveCategorySlug(tx) !== filterCategory || tx.is_internal_transfer) {
          return false;
        }
      }
      if (q) {
        const acctName = accountMap.get(tx.account_id)?.name ?? "";
        const catName = categoryMap.get(effectiveCategorySlug(tx))?.name ?? "";
        const hay = `${tx.counterparty} ${tx.description} ${catName} ${acctName} ${tx.held_for} ${tx.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [periodTxs, search, filterDir, filterDay, filterWho, filterCategory, accountMap, categoryMap]);

  const reviewQueue = useMemo(
    () => periodTxs.filter((tx) => tx.direction === "out" && (tx.needs_review || tx.is_atm_cashout || effectiveCategorySlug(tx) === "debit-unknown-recipient")),
    [periodTxs],
  );

  const selectedAccount = analytics.selected_account_id ? accountMap.get(analytics.selected_account_id) ?? null : null;
  const activeFilterCount = [filterCategory, filterWho, filterDay, search.trim() ? "q" : null, filterDir !== "all" ? "d" : null].filter(Boolean).length;
  const planAlertCount = planning.overdue_count + planning.due_soon_count;
  const reviewCount = analytics.gaps.length + reviewQueue.length;
  const showOwedInHero = includeOwed && !analytics.selected_account_id && !missingReceivablesSchema;
  const netWorth = Math.round(
    (analytics.mine_now + receivablesSummary.owed_total - payablesSummary.owed_by_me_total) * 100,
  ) / 100;
  const heroBalance = showOwedInHero
    ? Math.round((analytics.mine_now + receivablesSummary.owed_total) * 100) / 100
    : analytics.mine_now;
  void payables;

  function exportCsv() {
    const header = ["date", "time", "account", "direction", "amount", "fee", "fee_estimated", "category", "counterparty", "description", "reported_balance", "is_held", "held_for", "pass_through_amount", "is_atm_cashout"];
    const esc = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
    const rows = filteredTxs.map((tx) => [
      tx.tx_date,
      tx.tx_time ?? "",
      accountMap.get(tx.account_id)?.name ?? "",
      tx.direction,
      tx.amount,
      tx.fee,
      tx.fee_estimated,
      effectiveCategorySlug(tx),
      tx.counterparty,
      tx.description,
      tx.reported_balance ?? "",
      tx.is_held,
      tx.held_for,
      tx.pass_through_amount,
      tx.is_atm_cashout,
    ]);
    const csv = [header.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `finance-${analytics.month}${selectedAccount ? `-${selectedAccount.slug}` : ""}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalTxPages = Math.max(1, Math.ceil(filteredTxs.length / txPageSize));
  const currentTxPage = Math.min(Math.max(1, txPage), totalTxPages);
  const txPageStart = (currentTxPage - 1) * txPageSize;
  const pagedTxs = useMemo(
    () => filteredTxs.slice(txPageStart, txPageStart + txPageSize),
    [filteredTxs, txPageStart, txPageSize],
  );
  const txPageEnd = Math.min(filteredTxs.length, txPageStart + pagedTxs.length);

  const visiblePageNumbers = useMemo(() => {
    if (totalTxPages <= 5) return Array.from({ length: totalTxPages }, (_, i) => i + 1);
    const pages: (number | "...")[] = [1];
    const start = Math.max(2, currentTxPage - 1);
    const end = Math.min(totalTxPages - 1, currentTxPage + 1);
    if (start > 2) pages.push("...");
    for (let i = start; i <= end; i += 1) pages.push(i);
    if (end < totalTxPages - 1) pages.push("...");
    pages.push(totalTxPages);
    return pages;
  }, [totalTxPages, currentTxPage]);

  const goToTxPage = (page: number) => {
    const next = Math.min(Math.max(1, page), totalTxPages);
    setTxPage(next);
    document.getElementById("fin-ledger")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  let amountCents = 0;
  let feeCents = 0;
  for (const tx of filteredTxs) {
    amountCents += (tx.direction === "in" ? 1 : -1) * Math.round(tx.amount * 100);
    feeCents += Math.round(tx.fee * 100);
  }
  const ledgerAmount = formatMaybeHidden(amountCents / 100, hideBalances);
  const ledgerFees = formatMaybeHidden(feeCents / 100, hideBalances);
  const ledgerNet = formatMaybeHidden((amountCents - feeCents) / 100, hideBalances, analytics.currency, true);

  const filteredInTotal = filteredTxs
    .filter((tx) => tx.direction === "in" && !tx.is_held && !(analytics.selected_account_id === null && tx.is_internal_transfer))
    .reduce((s, tx) => s + Math.max(0, tx.amount - tx.pass_through_amount), 0);
  const filteredOutTotal = filteredTxs
    .filter((tx) => tx.direction === "out")
    .reduce((s, tx) => s + (analytics.selected_account_id === null && tx.is_internal_transfer ? 0 : Math.max(0, tx.amount - tx.pass_through_amount)) + tx.fee, 0);

  return (
    <div className="pw-shell fin-page" data-balances-hydrated={privacyHydrated ? "true" : undefined}>
      <header className="pw-head fin-head">
        <h1 className="pw-title">Finance</h1>

        <div className="fin-header-actions">
          <div className="fin-month-bar" role="group" aria-label="Month selector">
            <button
              type="button"
              className="fin-month-btn"
              disabled={analytics.month === "all"}
              aria-label="Previous month"
              onClick={() => navigateParams(shiftMonth(analytics.month, -1), analytics.selected_account_id)}
            >
              <FiChevronLeft size={17} aria-hidden="true" />
            </button>
            <select
              className="fin-month-select"
              aria-label="Choose month"
              value={analytics.month}
              onChange={(e) => navigateParams(e.target.value, analytics.selected_account_id)}
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
              <option value="all">All time</option>
            </select>
            <button
              type="button"
              className="fin-month-btn"
              disabled={analytics.month === "all"}
              aria-label="Next month"
              onClick={() => navigateParams(shiftMonth(analytics.month, 1), analytics.selected_account_id)}
            >
              <FiChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
          <button type="button" className="pw-btn" onClick={() => setSmsImportOpen(true)} disabled={missingSchema} title="Import bank/wallet SMS (shortcut: S)">
            <FiZap size={15} aria-hidden="true" /> Import SMS
          </button>
          <button type="button" className="pw-btn" onClick={() => setRulesFxOpen(true)} disabled={missingSchema} title="SMS patterns, auto-rules and FX rates">
            <FiSettings size={15} aria-hidden="true" /> Settings
          </button>
          <button type="button" className="pw-btn" onClick={() => setAccountsOpen(true)} disabled={missingSchema}>
            <FiSliders size={15} aria-hidden="true" /> Accounts
          </button>
          <button type="button" className="pw-btn" onClick={() => setReportOpen(true)} disabled={missingSchema} title="Generate A4 PDF report">
            <FiFileText size={15} aria-hidden="true" /> Report
          </button>
          <button type="button" className="pw-btn" onClick={exportCsv} disabled={!filteredTxs.length}>
            <FiDownload size={15} aria-hidden="true" /> CSV
          </button>
        </div>
      </header>

      {missingSchema && (
        <div className="pw-card mb-6 border-[var(--fin-held)] bg-[var(--fin-held-soft)]" role="alert">
          <div className="flex items-start gap-3">
            <FiAlertTriangle size={20} className="mt-0.5 shrink-0 text-[var(--fin-held)]" aria-hidden="true" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold">Setup required</p>
              <p className="text-[var(--cd-on-surface-variant)]">
                Apply <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-[var(--cd-surface-high)]">supabase/migrations/20261231_personal_finance.sql</code> and{" "}
                <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-[var(--cd-surface-high)]">20261231_02_personal_finance_planning.sql</code> in Supabase SQL Editor.
              </p>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className="fixed top-20 right-4 z-70 rounded-xl border border-[var(--cd-outline-variant)] bg-[var(--pa-panel)] px-4 py-2.5 text-sm font-medium text-white shadow-lg"
          role="status"
        >
          {toast}
        </div>
      )}

      {/* Hero Summary */}
      <section className="fin-hero" aria-label="Balance overview">
        <div className="fin-hero-top">
          <div>
            <p className="fin-hero-eyebrow">
              {formatMonthLabel(analytics.month)} · {selectedAccount ? selectedAccount.name : "All accounts"} ·{" "}
              {showOwedInHero ? "Cash + owed" : "Available cash"}
            </p>
            <div className="fin-hero-amount-row">
              <p className="fin-hero-amount fin-sensitive">
                {analytics.currency} {formatMaybeHidden(heroBalance, hideBalances)}
              </p>
              <button
                type="button"
                className="fin-privacy-btn"
                aria-pressed={hideBalances}
                aria-label={hideBalances ? "Show balances" : "Hide balances"}
                title={hideBalances ? "Show balances" : "Hide balances"}
                onClick={toggleHideBalances}
              >
                {hideBalances ? <FiEye size={17} aria-hidden="true" /> : <FiEyeOff size={17} aria-hidden="true" />}
              </button>
            </div>
            <div className="fin-hero-chips">
              {showOwedInHero && (
                <span>Cash <span className="fin-sensitive ml-1">{formatMaybeHidden(analytics.mine_now, hideBalances)}</span></span>
              )}
              {!missingReceivablesSchema && !analytics.selected_account_id && (receivablesSummary.owed_total > 0 || showOwedInHero) && (
                <span>Owed <span className="fin-sensitive ml-1">{formatMaybeHidden(receivablesSummary.owed_total, hideBalances)}</span></span>
              )}
              {!missingUpgradesSchema && !analytics.selected_account_id && payablesSummary.owed_by_me_total > 0 && (
                <span>I owe <span className="fin-sensitive ml-1">{formatMaybeHidden(payablesSummary.owed_by_me_total, hideBalances)}</span></span>
              )}
              {!analytics.selected_account_id && (payablesSummary.owed_by_me_total > 0 || receivablesSummary.owed_total > 0) && (
                <span>Net worth <span className="fin-sensitive ml-1">{formatMaybeHidden(netWorth, hideBalances)}</span></span>
              )}
              {hasForeignCurrency && !analytics.selected_account_id && (
                <span title="Converted using your FX rates">
                  FX total <span className="fin-sensitive ml-1">{formatMaybeHidden(convertedTotal, hideBalances)}</span>
                </span>
              )}
              {missingFxCurrencies.length > 0 && (
                <button type="button" className="fin-hero-toggle" onClick={() => setRulesFxOpen(true)}>
                  Set {missingFxCurrencies.join("/")} rate
                </button>
              )}
              {analytics.held_total > 0 && (
                <span>Total <span className="fin-sensitive ml-1">{formatMaybeHidden(analytics.total_balance, hideBalances)}</span></span>
              )}
              {analytics.held_total > 0 && (
                <span>Held <span className="fin-sensitive ml-1">{formatMaybeHidden(analytics.held_total, hideBalances)}</span></span>
              )}
              {analytics.pass_through_total > 0 && (
                <span>Pass-through <span className="fin-sensitive ml-1">{formatMaybeHidden(analytics.pass_through_total, hideBalances)}</span></span>
              )}
              {!missingPlanningSchema && (planning.recurring_due_30d_out > 0 || planning.planned_due_30d_out > 0) && (
                <span>Safe <span className="fin-sensitive ml-1">{formatMaybeHidden(planning.safe_to_spend, hideBalances)}</span></span>
              )}
              {!missingReceivablesSchema && !analytics.selected_account_id && (
                <button
                  type="button"
                  className="fin-hero-toggle"
                  aria-pressed={includeOwed}
                  onClick={toggleIncludeOwed}
                  title="Include or exclude money someone owes you from the dashboard headline balance"
                >
                  {includeOwed ? "Incl. owed" : "+ Include owed"}
                </button>
              )}
            </div>
          </div>
          <div className="fin-hero-actions">
            <button type="button" className="fin-hero-btn fin-hero-btn-in" onClick={() => openQuick("in")} disabled={missingSchema}>
              <FiArrowDownLeft size={16} aria-hidden="true" /> Money in
            </button>
            <button type="button" className="fin-hero-btn fin-hero-btn-out" onClick={() => openQuick("out")} disabled={missingSchema}>
              <FiArrowUpRight size={16} aria-hidden="true" /> Money out
            </button>
            <button type="button" className="fin-hero-btn" onClick={() => openQuick("transfer")} disabled={missingSchema || accounts.length < 2}>
              <FiRepeat size={15} aria-hidden="true" /> Transfer
            </button>
          </div>
        </div>

        <div className="fin-hero-kpis">
          <div className="fin-kpi">
            <span className="fin-kpi-bar" style={{ background: "#1baf7a" }} />
            <p className="fin-kpi-value fin-sensitive">{formatMaybeHidden(analytics.money_in, hideBalances)}</p>
            <p className="fin-kpi-label">In <MomBadge pct={trends.mom?.money_in_pct ?? null} /></p>
          </div>
          <div className="fin-kpi">
            <span className="fin-kpi-bar" style={{ background: "#eb6834" }} />
            <p className="fin-kpi-value fin-sensitive">{formatMaybeHidden(analytics.money_out, hideBalances)}</p>
            <p className="fin-kpi-label">Out <MomBadge pct={trends.mom?.money_out_pct ?? null} invert /></p>
          </div>
          <div className="fin-kpi">
            <span className="fin-kpi-bar" style={{ background: analytics.net_change >= 0 ? "#3987e5" : "#e34948" }} />
            <p className="fin-kpi-value fin-sensitive">
              {hideBalances
                ? MASKED_AMOUNT
                : `${analytics.net_change >= 0 ? "+" : "−"}${formatMoney(Math.abs(analytics.net_change))}`}
            </p>
            <p className="fin-kpi-label">
              Net{planning.savings_rate !== null ? ` · ${planning.savings_rate >= 0 ? "+" : ""}${planning.savings_rate.toFixed(0)}%` : ""}
            </p>
          </div>
          <div className="fin-kpi">
            <span className="fin-kpi-bar" style={{ background: "#e34948" }} />
            <p className="fin-kpi-value fin-sensitive">{formatMaybeHidden(analytics.fees_total, hideBalances)}</p>
            <p className="fin-kpi-label">
              Fees · {analytics.charged_tx_count}× · {analytics.fee_per_100.toFixed(2)}% <MomBadge pct={trends.mom?.fees_pct ?? null} invert />
            </p>
          </div>
          <div className="fin-kpi">
            <span className="fin-kpi-bar" style={{ background: "#eda100" }} />
            <p className="fin-kpi-value fin-sensitive">{formatMaybeHidden(analytics.held_total, hideBalances)}</p>
            <p className="fin-kpi-label">Held</p>
          </div>
        </div>
      </section>

      {/* Account Pills */}
      {analytics.accounts.length > 0 && (
        <div className="fin-toolbar">
          <div className="fin-pills" role="group" aria-label="Filter by account">
            <button
              type="button"
              className="fin-pill"
              aria-pressed={!analytics.selected_account_id}
              onClick={() => navigateParams(analytics.month, null)}
            >
              All
            </button>
            {analytics.accounts.map((acct) => (
              <button
                key={acct.id}
                type="button"
                className="fin-pill"
                aria-pressed={analytics.selected_account_id === acct.id}
                onClick={() => navigateParams(analytics.month, acct.id)}
              >
                <AccountLogo account={acct} />
                {acct.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Section Tabs */}
      <div className="fin-jump" role="tablist" aria-label="Finance views">
        {(
          [
            ["overview", "Overview"],
            ["daily", "Daily"],
            ["flow", "Flow"],
            ["trends", "Trends"],
            ["plan", "Plan"],
            ["savings", "Savings"],
            ["owed", "Owed"],
            ["fees", "Fees"],
            ["review", "Review"],
            ["ledger", "Transactions"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={section === id} onClick={() => setSection(id)}>
            {label}
            {id === "plan" && planAlertCount > 0 && <span className="fin-count-pill">{planAlertCount}</span>}
            {id === "savings" && savings.length > 0 && <span className="fin-count-pill fin-count-neutral">{savings.length}</span>}
            {id === "owed" && (receivablesSummary.open_count + payablesSummary.open_count) > 0 && (
              <span className={`fin-count-pill ${(receivablesSummary.overdue_count + payablesSummary.overdue_count) > 0 ? "" : "fin-count-neutral"}`}>
                {receivablesSummary.open_count + payablesSummary.open_count}
              </span>
            )}
            {id === "review" && reviewCount > 0 && <span className="fin-count-pill">{reviewCount}</span>}
          </button>
        ))}
      </div>

      <p className="hidden sm:flex items-center gap-3 text-[11px] pw-meta -mt-2 mb-4 px-1" aria-hidden="true">
        <span><kbd className="fin-kbd">N</kbd> Out</span>
        <span><kbd className="fin-kbd">I</kbd> In</span>
        <span><kbd className="fin-kbd">T</kbd> Move</span>
        <span><kbd className="fin-kbd">S</kbd> Import SMS</span>
        <span><kbd className="fin-kbd">/</kbd> Search</span>
      </p>

      {/* OVERVIEW */}
      {section === "overview" && (
        <div className="space-y-6 mb-8">
          {analytics.accounts.length > 0 && (
            <section className="fin-accounts-grid" aria-label="Account balances">
              {analytics.accounts.map((acct) => (
                <button
                  key={acct.id}
                  type="button"
                  className="fin-acct-card"
                  style={{ "--acct-color": acct.color } as React.CSSProperties}
                  data-active={analytics.selected_account_id === acct.id}
                  onClick={() => navigateParams(analytics.month, analytics.selected_account_id === acct.id ? null : acct.id)}
                >
                  <div className="fin-acct-head">
                    <span className="fin-acct-name">
                      <AccountLogo account={acct} />
                      {acct.name}
                    </span>
                    <span className="pw-meta">{acct.account_type}</span>
                  </div>
                  <p className="fin-acct-bal fin-sensitive">
                    {acct.currency} {formatMaybeHidden(acct.current_balance, hideBalances)}
                  </p>
                  <div className="fin-acct-meta">
                    <span className="text-[var(--fin-in)] fin-sensitive">
                      {hideBalances ? MASKED_AMOUNT : `+${formatMoney(acct.money_in)}`}
                    </span>
                    <span className="fin-sensitive">
                      {hideBalances ? MASKED_AMOUNT : `−${formatMoney(acct.money_out)}`}
                    </span>
                  </div>
                  {acct.gap_count > 0 && (
                    <span className="fin-tag-badge fin-tag-review">
                      {acct.gap_count} gap{acct.gap_count === 1 ? "" : "s"}
                    </span>
                  )}
                </button>
              ))}
            </section>
          )}

          <DailyExpensesOverviewCard
            currency={analytics.currency}
            summary={dailySummary}
            hideBalances={hideBalances}
            onOpenDaily={() => setSection("daily")}
            onQuickAddToday={() => setSection("daily")}
          />

          <PlanningOverviewStrip
            currency={analytics.currency}
            planning={planning}
            missingPlanningSchema={missingPlanningSchema}
            onOpenPlan={() => setSection("plan")}
            onOpenSavings={() => setSection("savings")}
            onNotify={showToast}
            hideBalances={hideBalances}
          />

          <ReceivablesOverviewCard
            currency={analytics.currency}
            summary={receivablesSummary}
            missingReceivablesSchema={missingReceivablesSchema}
            hideBalances={hideBalances}
            onOpenOwed={() => {
              setOwedSubtab("receivables");
              setSection("owed");
            }}
            onNewReceivable={() => setReceivableModal({ open: true, item: null })}
            onAdjustReceivable={(item, mode) => setReceivableAdjustModal({ item, mode })}
            onRemindTelegram={(item) => setTelegramItem(item)}
          />

          <PayablesOverviewCard
            currency={analytics.currency}
            summary={payablesSummary}
            missingUpgradesSchema={missingUpgradesSchema}
            hideBalances={hideBalances}
            onOpenPayables={() => {
              setOwedSubtab("payables");
              setSection("owed");
            }}
            onNewPayable={() => setPayableModal({ open: true, item: null })}
            onAdjustPayable={(item, mode) => setPayableAdjustModal({ item, mode })}
          />

          <div className="pw-card">
            <div className="pw-section-head">
              <h2 className="pw-section-title">Money flow</h2>
              <button type="button" className="fin-link-btn" onClick={() => setSection("flow")}>
                Full flow <FiChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
            <MoneyFlowSankey
              analytics={analytics}
              onFilterCategory={(catSlug) => jumpToLedger({ cat: catSlug })}
              hideBalances={hideBalances}
            />
          </div>

          <div className="pw-grid-2">
            <div className="pw-card">
              <div className="pw-section-head">
                <h2 className="pw-section-title">Categories</h2>
              </div>
              <RankedBarList
                rows={analytics.by_category.slice(0, 8)}
                currency={analytics.currency}
                emptyText="No expenses"
                onSelect={(row) => jumpToLedger({ cat: row.key })}
                hideBalances={hideBalances}
              />
            </div>

            <div className="pw-card">
              <div className="pw-section-head">
                <h2 className="pw-section-title">Top recipients</h2>
              </div>
              <RankedBarList
                rows={analytics.top_people.slice(0, 8)}
                currency={analytics.currency}
                emptyText="No recipients"
                onSelect={(row) => jumpToLedger({ who: row.key })}
                hideBalances={hideBalances}
              />
            </div>
          </div>

          {planning.budgets.length > 0 && (
            <BudgetsCard budgets={planning.budgets} currency={analytics.currency} hideBalances={hideBalances} />
          )}

          {/* Recent transactions preview */}
          <div className="pw-card">
            <div className="pw-section-head">
              <h2 className="pw-section-title">Recent</h2>
              <button type="button" className="fin-link-btn" onClick={() => setSection("ledger")}>
                All ({periodTxs.length}) <FiChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
            {periodTxs.length === 0 ? (
              <p className="pw-empty">No transactions yet</p>
            ) : (
              <div className="space-y-2">
                {periodTxs.slice(0, 6).map((tx) => {
                  const acct = accountMap.get(tx.account_id);
                  const cat = categoryMap.get(effectiveCategorySlug(tx));
                  return (
                    <button key={tx.id} type="button" className="fin-tx-card" onClick={() => setEditingTx(tx)}>
                      <TransactionIcon tx={tx} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-sm">
                          {tx.counterparty || cat?.name || "Transaction"}
                        </p>
                        <p className="mt-0.5 truncate pw-meta">
                          {tx.tx_date} · {acct?.name ?? "Account"} · {cat?.name ?? effectiveCategorySlug(tx)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className={`${tx.direction === "in" ? "fin-amt-in" : "fin-amt-out"} fin-sensitive`}>
                          {tx.amount > 0
                            ? hideBalances
                              ? MASKED_AMOUNT
                              : `${tx.direction === "in" ? "+" : "−"}${formatMoney(tx.amount)}`
                            : "—"}
                        </p>
                        {tx.fee > 0 && (
                          <p className="fin-amt-fee text-xs fin-sensitive">{formatMaybeHidden(tx.fee, hideBalances)}</p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* DAILY EXPENSES */}
      {section === "daily" && (
        <DailyExpensesSection
          currency={analytics.currency}
          summary={dailySummary}
          accounts={accounts}
          categories={categories}
          defaultAccountId={analytics.selected_account_id}
          selectedAccountId={analytics.selected_account_id}
          missingSchema={missingSchema}
          hideBalances={hideBalances}
          onEditTx={setEditingTx}
          onNotify={showToast}
        />
      )}

      {/* FLOW */}
      {section === "flow" && (
        <div className="space-y-6 mb-8">
          <div className="pw-card">
            <div className="pw-section-head">
              <h2 className="pw-section-title">Account map</h2>
            </div>
            <AccountMapChart
              analytics={analytics}
              onSelectAccount={(id) => navigateParams(analytics.month, id)}
              hideBalances={hideBalances}
            />
          </div>

          <div className="pw-card">
            <div className="pw-section-head">
              <h2 className="pw-section-title">Money flow</h2>
            </div>
            <MoneyFlowSankey
              analytics={analytics}
              onFilterCategory={(catSlug) => jumpToLedger({ cat: catSlug })}
              hideBalances={hideBalances}
            />
          </div>

          <div className="pw-grid-2">
            <div className="pw-card">
              <div className="pw-section-head">
                <h2 className="pw-section-title">Categories</h2>
              </div>
              <RankedBarList
                rows={analytics.by_category}
                currency={analytics.currency}
                emptyText="No expenses"
                onSelect={(row) => jumpToLedger({ cat: row.key })}
                hideBalances={hideBalances}
              />
            </div>

            <div className="pw-card">
              <div className="pw-section-head">
                <h2 className="pw-section-title">Top recipients</h2>
              </div>
              <RankedBarList
                rows={analytics.top_people}
                currency={analytics.currency}
                emptyText="No recipients"
                onSelect={(row) => jumpToLedger({ who: row.key })}
                hideBalances={hideBalances}
              />
            </div>
          </div>

          <div className="pw-card">
            <div className="pw-section-head">
              <h2 className="pw-section-title">Daily activity</h2>
            </div>
            <SpendingCalendar
              month={analytics.month}
              dailyOut={analytics.daily_out}
              dailyIn={analytics.daily_in}
              selectedDay={filterDay}
              onSelectDay={(day) => jumpToLedger({ day })}
              hideBalances={hideBalances}
            />
          </div>

          {analytics.accounts.some((a) => a.history.length > 0) && (
            <div className="pw-grid-2">
              {analytics.accounts
                .filter((a) => !analytics.selected_account_id || a.id === analytics.selected_account_id)
                .map((acct) => (
                  <AccountBalanceSparkline key={acct.id} account={acct} month={analytics.month} hideBalances={hideBalances} />
                ))}
            </div>
          )}
        </div>
      )}

      {/* PLAN (Recurring + Future Plans + Forecast + Budgets) */}
      {section === "plan" && (
        <PlanSection
          currency={analytics.currency}
          accounts={accounts}
          categories={categories}
          recurring={recurring}
          plans={plans}
          planning={planning}
          missingPlanningSchema={missingPlanningSchema}
          onNewRecurring={() => setRecurringModal({ open: true, item: null })}
          onEditRecurring={(item) => setRecurringModal({ open: true, item })}
          onNewPlan={() => setPlanModal({ open: true, item: null })}
          onEditPlan={(item) => setPlanModal({ open: true, item })}
          onNewBudget={() => setBudgetModal({ open: true, editing: null })}
          onEditBudget={(editing) => setBudgetModal({ open: true, editing })}
          onNotify={showToast}
          hideBalances={hideBalances}
        />
      )}

      {/* SAVINGS */}
      {section === "savings" && (
        <SavingsSection
          currency={analytics.currency}
          accounts={accounts}
          planning={planning}
          missingPlanningSchema={missingPlanningSchema}
          onNewGoal={() => setGoalModal({ open: true, goal: null })}
          onEditGoal={(goal) => setGoalModal({ open: true, goal })}
          onAdjustGoal={(goal, mode) => setAdjustModal({ goal, mode })}
          hideBalances={hideBalances}
        />
      )}

      {/* TRENDS */}
      {section === "trends" && (
        <FinanceTrendsView
          currency={analytics.currency}
          trends={trends}
          hideBalances={hideBalances}
          onSelectMonth={(m) => {
            navigateParams(m, analytics.selected_account_id);
            setSection("overview");
          }}
        />
      )}

      {/* OWED TO ME / I OWE */}
      {section === "owed" && (
        <div className="space-y-4 mb-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="fin-pills" role="group" aria-label="Owed view">
              <button
                type="button"
                className="fin-pill"
                aria-pressed={owedSubtab === "receivables"}
                onClick={() => setOwedSubtab("receivables")}
              >
                Owed to me ({receivablesSummary.open_count})
              </button>
              <button
                type="button"
                className="fin-pill"
                aria-pressed={owedSubtab === "payables"}
                onClick={() => setOwedSubtab("payables")}
              >
                I owe ({payablesSummary.open_count})
              </button>
            </div>
            <span className="pw-meta fin-sensitive">
              Net owed: {hideBalances ? MASKED_AMOUNT : `${analytics.currency} ${formatMoney(receivablesSummary.owed_total - payablesSummary.owed_by_me_total)}`}
            </span>
          </div>

          {owedSubtab === "receivables" ? (
            <ReceivablesSection
              currency={analytics.currency}
              accounts={accounts}
              summary={receivablesSummary}
              missingReceivablesSchema={missingReceivablesSchema}
              hideBalances={hideBalances}
              onNewReceivable={() => setReceivableModal({ open: true, item: null })}
              onEditReceivable={(item) => setReceivableModal({ open: true, item })}
              onAdjustReceivable={(item, mode) => setReceivableAdjustModal({ item, mode })}
              onRemindTelegram={(item) => setTelegramItem(item)}
              onNotify={showToast}
            />
          ) : (
            <PayablesSection
              currency={analytics.currency}
              accounts={accounts}
              summary={payablesSummary}
              missingUpgradesSchema={missingUpgradesSchema}
              hideBalances={hideBalances}
              onNewPayable={() => setPayableModal({ open: true, item: null })}
              onEditPayable={(item) => setPayableModal({ open: true, item })}
              onAdjustPayable={(item, mode) => setPayableAdjustModal({ item, mode })}
              onNotify={showToast}
            />
          )}
        </div>
      )}

      {/* FEES */}
      {section === "fees" && (
        <section className="mb-8 space-y-5">
          <div className="fin-fee-box">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="fin-fee-total fin-sensitive">
                  {analytics.currency} {formatMaybeHidden(analytics.fees_total, hideBalances)}
                </p>
                {analytics.estimated_fees_total > 0 && (
                  <p className="mt-1 text-xs text-[var(--cd-on-surface-variant)]">
                    Includes <span className="fin-sensitive">{formatMaybeHidden(analytics.estimated_fees_total, hideBalances)}*</span> estimated
                  </p>
                )}
              </div>
              <div className="fin-fee-stats">
                <div><span>Charges</span><strong>{analytics.charged_tx_count}</strong></div>
                <div><span>Per 100</span><strong>{analytics.fee_per_100.toFixed(2)}</strong></div>
                <div>
                  <span>Pace / yr</span>
                  <strong className="fin-sensitive">
                    {hideBalances ? MASKED_AMOUNT : analytics.annualized_fees.toLocaleString("en-US")}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          <div className="pw-grid-2">
            <div className="pw-card">
              <h3 className="mb-3 font-semibold text-sm">By account</h3>
              <RankedBarList rows={analytics.fees_by_account} currency={analytics.currency} emptyText="No fees" hideBalances={hideBalances} />
            </div>
            <div className="pw-card">
              <h3 className="mb-3 font-semibold text-sm">By type</h3>
              <RankedBarList rows={analytics.fees_by_type} currency={analytics.currency} emptyText="No fees" hideBalances={hideBalances} />
            </div>
          </div>

          {analytics.top_fees.length > 0 && (
            <div className="pw-card">
              <h3 className="mb-3 font-semibold text-sm">Largest fees</h3>
              <div className="space-y-2">
                {analytics.top_fees.map((f) => (
                  <div key={f.id} className="flex items-center justify-between gap-3 border-b border-[var(--cd-outline-variant)] pb-2 last:border-0 last:pb-0 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{f.counterparty}</p>
                      <p className="pw-meta">
                        {f.tx_date} · {f.account_name}
                        {f.amount > 0 ? (
                          <> · on <span className="fin-sensitive">{formatMaybeHidden(f.amount, hideBalances)}</span></>
                        ) : ""}
                      </p>
                    </div>
                    <span className="fin-amt-fee fin-sensitive">
                      {formatMaybeHidden(f.fee, hideBalances)}
                      {f.fee_estimated ? "*" : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* REVIEW */}
      {section === "review" && (
        <section className="mb-8 space-y-5">
          <div className="pw-grid-2">
            <div className="pw-card">
              <div className="pw-section-head">
                <h2 className="pw-section-title">Balances</h2>
              </div>
              <table className="fin-balance-table">
                <tbody>
                  {analytics.accounts.map((acct) => (
                    <tr key={acct.id}>
                      <td>
                        <span className="inline-flex items-center gap-2">
                          <AccountLogo account={acct} />
                          <span>{acct.name}</span>
                        </span>
                        {acct.last_balance_date && (
                          <span className="ml-2 text-xs text-[var(--cd-on-surface-variant)]">{acct.last_balance_date}</span>
                        )}
                      </td>
                      <td className="fin-num fin-sensitive">{formatMaybeHidden(acct.current_balance, hideBalances)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td className="font-semibold">Total ({analytics.currency})</td>
                    <td className="fin-num font-semibold fin-sensitive">{formatMaybeHidden(analytics.total_balance, hideBalances)}</td>
                  </tr>
                  {analytics.held_total > 0 && (
                    <tr>
                      <td className="text-[var(--cd-on-surface-variant)]">Held</td>
                      <td className="fin-num text-[var(--fin-held)] fin-sensitive">
                        {hideBalances ? MASKED_AMOUNT : `−${formatMoney(analytics.held_total)}`}
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td className="font-bold">Mine now</td>
                    <td className="fin-num font-bold fin-sensitive">{formatMaybeHidden(analytics.mine_now, hideBalances)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="pw-card">
              <div className="pw-section-head">
                <h2 className="pw-section-title">Balance gaps</h2>
              </div>
              {analytics.gaps.length === 0 ? (
                <p className="text-sm text-[var(--cd-on-surface-variant)]">All balanced</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {analytics.gaps.map((g) => (
                    <li key={`${g.tx_id}-${g.account_id}`} className="fin-alert-row justify-between">
                      <div>
                        <strong>{g.account_name}</strong> · {g.tx_date} {g.tx_time ?? ""}
                        <span className="block text-xs text-[var(--cd-on-surface-variant)] fin-sensitive">
                          {formatMaybeHidden(g.expected_balance, hideBalances)} → {formatMaybeHidden(g.reported_balance, hideBalances)}
                        </span>
                      </div>
                      <span className={`${g.diff > 0 ? "fin-amt-in" : "fin-amt-fee"} fin-sensitive`}>
                        {hideBalances
                          ? MASKED_AMOUNT
                          : `${g.diff > 0 ? "+" : "−"}${formatMoney(Math.abs(g.diff))}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {analytics.client_payments.length > 0 && (
            <div className="pw-card">
              <div className="pw-section-head">
                <h2 className="pw-section-title">Client payments</h2>
                <span className="fin-num font-semibold fin-sensitive">
                  {analytics.currency} {formatMaybeHidden(analytics.client_payments_total, hideBalances)}
                </span>
              </div>
              <table className="fin-balance-table">
                <tbody>
                  {analytics.client_payments.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.counterparty}</strong>
                        <span className="block text-xs text-[var(--cd-on-surface-variant)]">
                          {p.account_name} · {p.tx_date}
                          {p.description ? ` · ${p.description}` : ""}
                        </span>
                      </td>
                      <td className="fin-num fin-amt-in fin-sensitive">{formatMaybeHidden(p.amount, hideBalances)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {reviewQueue.length > 0 && (
            <div className="pw-card">
              <div className="pw-section-head">
                <h2 className="pw-section-title">Unlabeled debits ({reviewQueue.length})</h2>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="pw-btn pw-btn-sm"
                    disabled={missingUpgradesSchema || rules.length === 0}
                    onClick={() => {
                      startTransition(async () => {
                        const res = await applyRulesToUncategorizedAction();
                        showToast(res.error ?? res.message ?? "Done.");
                        router.refresh();
                      });
                    }}
                  >
                    Run auto-rules
                  </button>
                  <button type="button" className="pw-btn pw-btn-sm" onClick={() => setSmsImportOpen(true)}>
                    <FiZap size={13} aria-hidden="true" /> Import SMS
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                {reviewQueue.map((tx) => {
                  const acct = accountMap.get(tx.account_id);
                  const quickPick = (slug: string, extra?: { is_atm_cashout?: boolean; is_internal_transfer?: boolean }) => {
                    startTransition(async () => {
                      const res = await quickCategorizeTransactionAction(tx.id, slug, extra);
                      showToast(res.error ?? res.message ?? "Updated.");
                      router.refresh();
                    });
                  };
                  return (
                    <div key={tx.id} className="fin-alert-row flex-wrap">
                      <label className="flex items-center gap-2 cursor-pointer min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={tx.is_atm_cashout}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            startTransition(async () => {
                              const res = await toggleFinanceAtmAction(tx.id, checked);
                              if (res.error) showToast(res.error);
                              else showToast(res.message ?? "Updated.");
                            });
                          }}
                        />
                        <span className="min-w-0 flex-1 text-sm">
                          <strong>{tx.counterparty || "Debit (no recipient)"}</strong>
                          <span className="block pw-meta">
                            {tx.tx_date} {tx.tx_time ?? ""} · {acct?.name ?? "Account"}
                            {tx.fee > 0 ? (
                              <> · fee <span className="fin-sensitive">{formatMaybeHidden(tx.fee, hideBalances)}</span></>
                            ) : ""}
                          </span>
                        </span>
                      </label>
                      <div className="flex flex-wrap items-center gap-1">
                        <button type="button" className="fin-quick-chip" onClick={() => quickPick("food-dining")}>Food</button>
                        <button type="button" className="fin-quick-chip" onClick={() => quickPick("transport")}>Transport</button>
                        <button type="button" className="fin-quick-chip" onClick={() => quickPick("shop-payment")}>Shop</button>
                        <button type="button" className="fin-quick-chip" onClick={() => quickPick("atm-cash-out", { is_atm_cashout: true })}>ATM</button>
                        <button type="button" className="fin-quick-chip" onClick={() => quickPick("internal-transfer", { is_internal_transfer: true })}>Own move</button>
                      </div>
                      <span className="fin-amt-out fin-sensitive">{formatMaybeHidden(tx.amount, hideBalances)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* TRANSACTIONS LEDGER */}
      {section === "ledger" && (
        <section id="fin-ledger" className="pw-card">
          <div className="pw-section-head">
            <h2 className="pw-section-title">Transactions</h2>
            <span className="pw-meta">
              {filteredTxs.length} ·{" "}
              <span className="fin-sensitive">{hideBalances ? MASKED_AMOUNT : `+${formatMoney(filteredInTotal)}`}</span> ·{" "}
              <span className="fin-sensitive">{hideBalances ? MASKED_AMOUNT : `−${formatMoney(filteredOutTotal)}`}</span>
            </span>
          </div>

          <div className="mb-4 flex flex-wrap items-center gap-2">
            <label className="fin-search">
              <FiSearch size={16} aria-hidden="true" />
              <input
                type="search"
                placeholder="Search…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setTxPage(1);
                }}
                aria-label="Search transactions"
              />
            </label>
            <div className="fin-pills" role="group" aria-label="Direction filter">
              {(["all", "in", "out"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  className="fin-pill"
                  aria-pressed={filterDir === d}
                  onClick={() => {
                    setFilterDir(d);
                    setTxPage(1);
                  }}
                >
                  {d === "all" ? "All" : d === "in" ? "In" : "Out"}
                </button>
              ))}
            </div>
            {activeFilterCount > 0 && (
              <button
                type="button"
                className="pw-btn pw-btn-sm"
                onClick={() => {
                  setSearch("");
                  setFilterCategory(null);
                  setFilterWho(null);
                  setFilterDay(null);
                  setFilterDir("all");
                  setTxPage(1);
                }}
              >
                Clear ({activeFilterCount})
              </button>
            )}
          </div>

          {(filterCategory || filterWho || filterDay) && (
            <div className="mb-4 flex flex-wrap gap-1.5">
              {filterDay && <span className="pw-badge pw-badge-solid">{filterDay}</span>}
              {filterWho && <span className="pw-badge pw-badge-solid">{filterWho}</span>}
              {filterCategory && (
                <span className="pw-badge pw-badge-solid">
                  {filterCategory === "__fees__" ? "Fees" : categoryMap.get(filterCategory)?.name ?? filterCategory}
                </span>
              )}
            </div>
          )}

          {filteredTxs.length === 0 ? (
            <p className="pw-empty">
              {transactions.length === 0 ? "No transactions yet" : "No matches"}
            </p>
          ) : (
            <>
              <div className="fin-mobile-ledger">
                {pagedTxs.map((tx) => {
                  const acct = accountMap.get(tx.account_id);
                  const cat = categoryMap.get(effectiveCategorySlug(tx));
                  return (
                    <button key={tx.id} type="button" className="fin-tx-card" onClick={() => setEditingTx(tx)}>
                      <TransactionIcon tx={tx} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-sm">
                          {tx.counterparty || cat?.name || "Transaction"}
                        </p>
                        <p className="mt-0.5 truncate pw-meta">
                          {tx.tx_date} · {acct?.name ?? "Account"} · {cat?.name ?? effectiveCategorySlug(tx)}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1 empty:hidden">
                          <TransactionTags tx={tx} hideBalances={hideBalances} />
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className={`${tx.direction === "in" ? "fin-amt-in" : "fin-amt-out"} fin-sensitive`}>
                          {tx.amount > 0
                            ? hideBalances
                              ? MASKED_AMOUNT
                              : `${tx.direction === "in" ? "+" : "−"}${formatMoney(tx.amount)}`
                            : "—"}
                        </p>
                        {tx.fee > 0 && (
                          <p className="fin-amt-fee text-xs fin-sensitive">
                            {formatMaybeHidden(tx.fee, hideBalances)}
                            {tx.fee_estimated ? "*" : ""}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
                <div className="fin-ledger-total rounded-xl p-3">
                  <div className="flex justify-between"><span>Amount</span><span className="fin-num fin-sensitive">{ledgerAmount}</span></div>
                  <div className="flex justify-between"><span>Fees</span><span className="fin-num fin-sensitive">{ledgerFees}</span></div>
                  <div className="flex flex-wrap justify-between gap-1 pt-2 font-bold">
                    <span>Net</span><span className="fin-num fin-sensitive">{ledgerNet}</span>
                  </div>
                </div>
              </div>

              <div className="fin-desktop-ledger fin-ledger-wrap">
                <table className="fin-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Details</th>
                      <th>Account</th>
                      <th className="fin-num">Amount</th>
                      <th className="fin-num">Fee</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedTxs.map((tx) => {
                      const acct = accountMap.get(tx.account_id);
                      const cat = categoryMap.get(effectiveCategorySlug(tx));
                      return (
                        <tr key={tx.id} onClick={() => setEditingTx(tx)}>
                          <td className="whitespace-nowrap">
                            <strong>{tx.tx_date}</strong>
                            {tx.tx_time && <span className="block pw-meta">{tx.tx_time}</span>}
                          </td>
                          <td>
                            <div className="fin-tx-details">
                              <TransactionIcon tx={tx} />
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button type="button" className="font-semibold text-left hover:underline">
                                    {tx.counterparty || cat?.name || "Transaction"}
                                  </button>
                                  <TransactionTags tx={tx} hideBalances={hideBalances} />
                                </div>
                                <span className="block pw-meta">
                                  {tx.counterparty ? cat?.name ?? effectiveCategorySlug(tx) : ""}
                                  {tx.description && tx.counterparty ? " · " : ""}{tx.description}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="fin-tx-account">
                              <AccountLogo account={acct} size={16} />
                              {acct?.name ?? "Account"}
                            </span>
                          </td>
                          <td className={`fin-num fin-sensitive ${tx.direction === "in" ? "fin-amt-in" : "fin-amt-out"}`}>
                            {tx.amount > 0
                              ? hideBalances
                                ? MASKED_AMOUNT
                                : `${tx.direction === "in" ? "+" : "−"}${formatMoney(tx.amount)}`
                              : "—"}
                          </td>
                          <td className="fin-num fin-amt-fee fin-sensitive">
                            {tx.fee > 0 ? `${formatMaybeHidden(tx.fee, hideBalances)}${tx.fee_estimated ? "*" : ""}` : ""}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="fin-ledger-total">
                    <tr>
                      <th scope="row" colSpan={3}>Total</th>
                      <td className="fin-num fin-sensitive">{ledgerAmount}</td>
                      <td className="fin-num fin-amt-fee fin-sensitive">{ledgerFees}</td>
                    </tr>
                    <tr>
                      <th scope="row" colSpan={3}>Net</th>
                      <td className="fin-num fin-sensitive" colSpan={2}>{ledgerNet}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {filteredTxs.length > 0 && (
                <nav className="fin-pagination" aria-label="Transactions pagination">
                  <div className="fin-pagination-info">
                    <span>
                      {txPageStart + 1}–{txPageEnd} of {filteredTxs.length}
                    </span>
                    <select
                      className="fin-page-size"
                      aria-label="Rows per page"
                      value={txPageSize}
                      onChange={(e) => {
                        setTxPageSize(Number(e.target.value));
                        setTxPage(1);
                      }}
                    >
                      {[15, 25, 50, 100].map((size) => (
                        <option key={size} value={size}>
                          {size} / page
                        </option>
                      ))}
                    </select>
                  </div>

                  {totalTxPages > 1 && (
                    <div className="fin-pagination-controls">
                      <button
                        type="button"
                        className="fin-page-btn"
                        disabled={currentTxPage <= 1}
                        aria-label="Previous page"
                        onClick={() => goToTxPage(currentTxPage - 1)}
                      >
                        <FiChevronLeft size={16} aria-hidden="true" />
                      </button>
                      {visiblePageNumbers.map((p, idx) =>
                        p === "..." ? (
                          <span key={`gap-${idx}`} className="fin-page-ellipsis" aria-hidden="true">
                            …
                          </span>
                        ) : (
                          <button
                            key={p}
                            type="button"
                            className="fin-page-btn"
                            aria-current={p === currentTxPage ? "page" : undefined}
                            onClick={() => goToTxPage(p)}
                          >
                            {p}
                          </button>
                        ),
                      )}
                      <button
                        type="button"
                        className="fin-page-btn"
                        disabled={currentTxPage >= totalTxPages}
                        aria-label="Next page"
                        onClick={() => goToTxPage(currentTxPage + 1)}
                      >
                        <FiChevronRight size={16} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </nav>
              )}
            </>
          )}
        </section>
      )}

      {/* Mobile Sticky Action Bar */}
      {!missingSchema && (
        <div className="fin-fab-bar" role="group" aria-label="Quick money actions">
          <button type="button" className="fin-fab-btn fin-fab-in" onClick={() => openQuick("in")}>
            <FiArrowDownLeft size={18} aria-hidden="true" /> In
          </button>
          <button type="button" className="fin-fab-btn fin-fab-out" onClick={() => openQuick("out")}>
            <FiArrowUpRight size={18} aria-hidden="true" /> Out
          </button>
          <button
            type="button"
            className="fin-fab-btn fin-fab-move"
            onClick={() => openQuick("transfer")}
            disabled={accounts.length < 2}
          >
            <FiRepeat size={16} aria-hidden="true" /> Move
          </button>
        </div>
      )}

      {/* Dialogs */}
      <QuickEntryModal
        open={quickOpen}
        initialMode={quickMode}
        accounts={accounts}
        categories={categories}
        projects={projects}
        defaultAccountId={analytics.selected_account_id}
        onClose={() => setQuickOpen(false)}
        onSaved={showToast}
      />

      <EditTransactionModal
        tx={editingTx}
        accounts={accounts}
        categories={categories}
        projects={projects}
        notes={notes}
        onClose={() => setEditingTx(null)}
        onSaved={showToast}
      />

      <ManageAccountsModal
        open={accountsOpen}
        accounts={accounts}
        onClose={() => setAccountsOpen(false)}
        onSaved={showToast}
      />

      <RecurringModal
        open={recurringModal.open}
        item={recurringModal.item}
        accounts={accounts}
        categories={categories}
        onClose={() => setRecurringModal({ open: false, item: null })}
        onSaved={showToast}
      />

      <PlanModal
        open={planModal.open}
        item={planModal.item}
        accounts={accounts}
        categories={categories}
        onClose={() => setPlanModal({ open: false, item: null })}
        onSaved={showToast}
      />

      <SavingsGoalModal
        open={goalModal.open}
        goal={goalModal.goal}
        accounts={accounts}
        defaultCurrency={analytics.currency}
        onClose={() => setGoalModal({ open: false, goal: null })}
        onSaved={showToast}
      />

      <SavingsAdjustModal
        goal={adjustModal.goal}
        mode={adjustModal.mode}
        accounts={accounts}
        onClose={() => setAdjustModal({ goal: null, mode: "deposit" })}
        onSaved={showToast}
      />

      <BudgetModal
        open={budgetModal.open}
        editing={budgetModal.editing}
        categories={categories}
        existingSlugs={planning.budgets.map((b) => b.category_slug)}
        onClose={() => setBudgetModal({ open: false, editing: null })}
        onSaved={showToast}
      />

      <ReceivableModal
        open={receivableModal.open}
        item={receivableModal.item}
        accounts={accounts}
        projects={projects}
        defaultCurrency={analytics.currency}
        knownPeople={knownOwedPeople}
        onClose={() => setReceivableModal({ open: false, item: null })}
        onSaved={showToast}
      />

      <ReceivableAdjustModal
        item={receivableAdjustModal.item}
        mode={receivableAdjustModal.mode}
        accounts={accounts}
        onClose={() => setReceivableAdjustModal({ item: null, mode: "repaid" })}
        onSaved={showToast}
      />

      <PayableModal
        open={payableModal.open}
        item={payableModal.item}
        accounts={accounts}
        defaultCurrency={analytics.currency}
        onClose={() => setPayableModal({ open: false, item: null })}
        onSaved={showToast}
      />

      <PayableAdjustModal
        item={payableAdjustModal.item}
        mode={payableAdjustModal.mode}
        accounts={accounts}
        onClose={() => setPayableAdjustModal({ item: null, mode: "paid" })}
        onSaved={showToast}
      />

      <FinanceSmsImportModal
        open={smsImportOpen}
        accounts={accounts}
        categories={categories}
        existingTransactions={transactions}
        rules={rules}
        patterns={smsPatterns}
        hideBalances={hideBalances}
        onClose={() => setSmsImportOpen(false)}
        onImported={showToast}
        onAddPattern={(sample, provider) => {
          setSmsImportOpen(false);
          setSmsSeed({ sample, provider });
          setRulesFxOpen(true);
        }}
      />

      <FinanceRulesFxModal
        open={rulesFxOpen}
        categories={categories}
        rules={rules}
        fxRates={fxRates}
        missingUpgradesSchema={missingUpgradesSchema}
        smsPatterns={smsPatterns}
        missingSmsPatternsSchema={missingSmsPatternsSchema}
        smsSeed={smsSeed}
        onClose={() => {
          setRulesFxOpen(false);
          setSmsSeed(null);
        }}
        onSaved={showToast}
      />

      <FinanceTelegramReminderModal
        item={telegramItem}
        botConfigured={telegramBotConfigured}
        onClose={() => setTelegramItem(null)}
        onNotify={showToast}
      />

      <FinanceReportModal
        open={reportOpen}
        analytics={analytics}
        accounts={accounts}
        categories={categories}
        transactions={periodTxs}
        planning={planning}
        receivables={receivablesSummary}
        payables={payablesSummary}
        trends={trends}
        daily={dailySummary}
        defaultHideBalances={hideBalances}
        onClose={() => setReportOpen(false)}
        onGenerated={showToast}
      />
    </div>
  );
}
