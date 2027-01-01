import assert from "node:assert/strict";
import test from "node:test";
import {
  computeFinanceAnalytics,
  markFinanceDuplicates,
  type FinanceAccount,
  type FinanceTransaction,
} from "../app/lib/personal/financeModel";
import {
  advanceDueDate,
  computeFinancePlanningSummary,
  monthlyEquivalent,
  type FinanceBudget,
  type FinancePlan,
  type FinanceRecurring,
  type FinanceSavingsGoal,
} from "../app/lib/personal/financePlanningModel";
import {
  computeFinanceReceivablesSummary,
  type FinanceReceivable,
} from "../app/lib/personal/financeReceivablesModel";
import { computeDailyExpensesSummary } from "../app/lib/personal/financeDailyModel";

const acct = (id: string, name: string, open: number, type: FinanceAccount["account_type"] = "bank"): FinanceAccount => ({
  id,
  slug: name.toLowerCase(),
  name,
  account_type: type,
  currency: "ETB",
  color: "#2a78d6",
  logo_url: null,
  opening_balance: open,
  opening_date: "2026-12-01",
  include_in_total: true,
  is_archived: false,
  notes: "",
  sort_order: 10,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
});

const tx = (partial: Partial<FinanceTransaction> & Pick<FinanceTransaction, "id" | "account_id" | "tx_date" | "direction" | "amount">): FinanceTransaction => ({
  tx_time: "10:00",
  fee: 0,
  fee_estimated: false,
  category_slug: "uncategorized",
  counterparty: "",
  description: "",
  reported_balance: null,
  transfer_pair_id: null,
  transfer_account_id: null,
  is_internal_transfer: false,
  is_held: false,
  held_for: "",
  pass_through_amount: 0,
  pass_through_for: "",
  needs_review: false,
  is_atm_cashout: false,
  tags: [],
  project_id: null,
  external_ref: null,
  source: "manual",
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  ...partial,
});

test("internal transfers are not double-counted, held and pass-through subtract cleanly", () => {
  const cbe = acct("acc-cbe", "CBE", 1000);
  const tb = acct("acc-tb", "telebirr", 500, "wallet");

  const txs: FinanceTransaction[] = [
    // Salary in
    tx({ id: "t1", account_id: cbe.id, tx_date: "2026-12-02", direction: "in", amount: 5000, category_slug: "salary", counterparty: "Employer", reported_balance: 6000 }),
    // Held money from Ifa (should not count as income or mine_now)
    tx({ id: "t2", account_id: cbe.id, tx_date: "2026-12-03", direction: "in", amount: 2000, is_held: true, held_for: "Ifa", category_slug: "held-for-someone", reported_balance: 8000 }),
    // Pass-through: received 1000, 800 is not mine (200 is mine)
    tx({ id: "t3", account_id: cbe.id, tx_date: "2026-12-04", direction: "in", amount: 1000, pass_through_amount: 800, pass_through_for: "Friend", category_slug: "received-from-people", reported_balance: 9000 }),
    // Internal transfer CBE -> telebirr with fee 10
    tx({ id: "t4", account_id: cbe.id, tx_date: "2026-12-05", direction: "out", amount: 1000, fee: 10, is_internal_transfer: true, transfer_account_id: tb.id, category_slug: "internal-transfer", reported_balance: 7990 }),
    tx({ id: "t5", account_id: tb.id, tx_date: "2026-12-05", direction: "in", amount: 1000, is_internal_transfer: true, transfer_account_id: cbe.id, category_slug: "internal-transfer", reported_balance: 1500 }),
    // Spend 200 + 2 fee from telebirr (pass-through 800 cash-out out)
    tx({ id: "t6", account_id: tb.id, tx_date: "2026-12-06", direction: "out", amount: 1000, fee: 5, pass_through_amount: 800, pass_through_for: "Friend", category_slug: "cash-out-agent", reported_balance: 495 }),
    // Unrecorded inflow gap on telebirr (+50)
    tx({ id: "t7", account_id: tb.id, tx_date: "2026-12-07", direction: "out", amount: 45, fee: 0, category_slug: "airtime-data", reported_balance: 500 }),
  ];

  const all = computeFinanceAnalytics({ accounts: [cbe, tb], categories: [], allTransactions: txs, month: "2026-12" });

  // Balances: CBE 7990 + telebirr 500 = 8490
  assert.equal(all.total_balance, 8490);
  // Held: 2000 for Ifa -> mine_now = 6490
  assert.equal(all.held_total, 2000);
  assert.equal(all.mine_now, 6490);
  // Real income: 5000 salary + 200 own share of pass-through = 5200
  assert.equal(all.money_in, 5200);
  // Real spending: 10 transfer fee + 200 own cash-out + 5 fee + 45 airtime = 260
  assert.equal(all.money_out, 260);
  assert.equal(all.fees_total, 15);
  assert.equal(all.pass_through_total, 800);
  // Gap detected on telebirr: expected 450, reported 500 -> +50
  assert.equal(all.gaps.length, 1);
  assert.equal(all.gaps[0].diff, 50);
  // Internal transfer edge recorded
  assert.equal(all.transfer_edges.length, 1);
  assert.equal(all.transfer_edges[0].amount, 1000);

  // Scoped to telebirr: internal transfer IN counts in account view
  const scoped = computeFinanceAnalytics({ accounts: [cbe, tb], categories: [], allTransactions: txs, month: "2026-12", accountId: tb.id });
  assert.equal(scoped.total_balance, 500);
  assert.equal(scoped.money_in, 1000);
  assert.equal(scoped.money_out, 250); // 200 own + 5 fee + 45 airtime
});

test("ATM cash-out flag reclassifies debit category", () => {
  const cbe = acct("acc-cbe", "CBE", 5000);
  const txs: FinanceTransaction[] = [
    tx({ id: "a1", account_id: cbe.id, tx_date: "2026-12-10", direction: "out", amount: 1000, category_slug: "debit-unknown-recipient", is_atm_cashout: true, needs_review: false }),
  ];
  const res = computeFinanceAnalytics({ accounts: [cbe], categories: [], allTransactions: txs, month: "2026-12" });
  assert.equal(res.by_category[0].key, "atm-cash-out");
  assert.equal(res.by_category[0].value, 1000);
});

test("same-minute transactions preserve numeric external_ref sequence so no false gaps appear", () => {
  const tb = acct("acc-tb", "telebirr", 1000, "wallet");
  const txs: FinanceTransaction[] = [
    // Intentionally given reversed UUIDs with identical created_at and same minute
    tx({ id: "zzz-1", account_id: tb.id, tx_date: "2026-12-05", tx_time: "07:34", direction: "out", amount: 100, fee: 2, reported_balance: 898, external_ref: "html:2026-12:telebirr:2026-12-05:07:34:out:100:10" }),
    tx({ id: "aaa-2", account_id: tb.id, tx_date: "2026-12-05", tx_time: "07:34", direction: "in", amount: 40, fee: 0, reported_balance: 938, external_ref: "html:2026-12:telebirr:2026-12-05:07:34:in:40:11" }),
  ];
  const res = computeFinanceAnalytics({ accounts: [tb], categories: [], allTransactions: txs, month: "2026-12" });
  assert.equal(res.gaps.length, 0);
  assert.equal(res.total_balance, 938);
});

test("advanceDueDate clamps month-end dates and handles frequencies accurately", () => {
  assert.equal(advanceDueDate("2026-01-31", "monthly"), "2026-02-28");
  assert.equal(advanceDueDate("2028-01-31", "monthly"), "2028-02-29");
  assert.equal(advanceDueDate("2026-12-10", "weekly"), "2026-12-17");
  assert.equal(advanceDueDate("2026-12-10", "biweekly"), "2026-12-24");
  assert.equal(advanceDueDate("2026-11-30", "quarterly"), "2027-02-28");
  assert.equal(advanceDueDate("2024-02-29", "yearly"), "2025-02-28");
  assert.equal(monthlyEquivalent(1200, "yearly"), 100);
  assert.equal(monthlyEquivalent(300, "quarterly"), 100);
  assert.equal(monthlyEquivalent(100, "monthly"), 100);
});

test("computeFinancePlanningSummary computes safe to spend, forecast, savings pace, and budget status", () => {
  const savAcct = acct("acc-sav", "Savings", 12000, "savings");
  const analytics = computeFinanceAnalytics({ accounts: [savAcct], categories: [], allTransactions: [], month: "2026-12" });

  const recurring: FinanceRecurring[] = [
    {
      id: "r1",
      title: "Internet",
      direction: "out",
      amount: 1000,
      fee: 10,
      account_id: savAcct.id,
      category_slug: "bills-utilities",
      counterparty: "ISP",
      frequency: "monthly",
      next_due_date: "2027-01-05",
      end_date: null,
      is_active: true,
      last_paid_date: null,
      notes: "",
      created_at: "",
      updated_at: "",
    },
    {
      id: "r2",
      title: "Retainer",
      direction: "in",
      amount: 5000,
      fee: 0,
      account_id: savAcct.id,
      category_slug: "client-payment",
      counterparty: "Client",
      frequency: "monthly",
      next_due_date: "2027-01-10",
      end_date: null,
      is_active: true,
      last_paid_date: null,
      notes: "",
      created_at: "",
      updated_at: "",
    },
  ];

  const plans: FinancePlan[] = [
    {
      id: "p1",
      title: "Headphones",
      direction: "out",
      amount: 2000,
      target_date: "2027-01-15",
      priority: "high",
      status: "planned",
      account_id: savAcct.id,
      category_slug: "shop-payment",
      counterparty: "",
      notes: "",
      linked_tx_id: null,
      created_at: "",
      updated_at: "",
    },
    {
      id: "p2",
      title: "Someday trip",
      direction: "out",
      amount: 8000,
      target_date: null,
      priority: "low",
      status: "planned",
      account_id: null,
      category_slug: "transport",
      counterparty: "",
      notes: "",
      linked_tx_id: null,
      created_at: "",
      updated_at: "",
    },
  ];

  const savings: FinanceSavingsGoal[] = [
    {
      id: "s1",
      name: "Emergency Fund",
      target_amount: 20000,
      current_amount: 0,
      currency: "ETB",
      target_date: "2027-05-01",
      monthly_contribution: 0,
      account_id: savAcct.id,
      sync_with_account: true,
      color: "#1baf7a",
      status: "active",
      notes: "",
      created_at: "",
      updated_at: "",
    },
  ];

  const budgets: FinanceBudget[] = [
    { id: "b1", category_slug: "food-dining", monthly_limit: 3000, created_at: "", updated_at: "" },
  ];

  const summary = computeFinancePlanningSummary({
    mineNow: 12000,
    moneyIn: 10000,
    moneyOut: 6000,
    accounts: analytics.accounts,
    categories: [],
    byCategory: [{ key: "food-dining", label: "Food & dining", value: 3300, count: 5, color: "#d95926", pct: 55 }],
    recurring,
    plans,
    savings,
    budgets,
    today: "2026-12-31",
  });

  // 12000 - (1010 recurring out + 2000 dated plan out) = 8990
  assert.equal(summary.safe_to_spend, 8990);
  // 8990 + 5000 recurring in = 13990
  assert.equal(summary.projected_30d_balance, 13990);
  // Total active planned out includes unscheduled trip
  assert.equal(summary.planned_active_out, 10000);
  assert.equal(summary.savings_rate, 40);
  // Synced savings goal reads live account balance (12000 / 20000 = 60%)
  assert.equal(summary.savings_goals[0].effective_amount, 12000);
  assert.equal(summary.savings_goals[0].remaining, 8000);
  assert.equal(summary.savings_goals[0].pct, 60);
  assert.equal(summary.savings_goals[0].months_left, 4);
  assert.equal(summary.savings_goals[0].monthly_needed, 2000);
  // Budget exceeded
  assert.equal(summary.budgets[0].status, "over");
  assert.equal(summary.budgets[0].pct, 110);
});

test("computeFinanceReceivablesSummary groups by person, tracks overdue, and keeps currencies separate", () => {
  const receivables: FinanceReceivable[] = [
    {
      id: "o1",
      person: "Abebe",
      reason: "Laptop repair",
      amount: 3000,
      amount_repaid: 1000,
      currency: "ETB",
      lent_date: "2026-12-01",
      due_date: "2026-12-20",
      account_id: null,
      status: "open",
      notes: "",
      created_at: "",
      updated_at: "",
    },
    {
      id: "o2",
      person: "abebe",
      reason: "Dinner",
      amount: 500,
      amount_repaid: 0,
      currency: "ETB",
      lent_date: "2026-12-28",
      due_date: "2027-01-10",
      account_id: null,
      status: "open",
      notes: "",
      created_at: "",
      updated_at: "",
    },
    {
      id: "o3",
      person: "Sara",
      reason: "Ticket",
      amount: 1200,
      amount_repaid: 1200,
      currency: "ETB",
      lent_date: "2026-11-15",
      due_date: null,
      account_id: null,
      status: "settled",
      notes: "",
      created_at: "",
      updated_at: "",
    },
    {
      id: "o4",
      person: "John",
      reason: "USD loan",
      amount: 50,
      amount_repaid: 0,
      currency: "USD",
      lent_date: "2026-12-10",
      due_date: null,
      account_id: null,
      status: "open",
      notes: "",
      created_at: "",
      updated_at: "",
    },
    {
      id: "o5",
      person: "Mark",
      reason: "Old debt",
      amount: 400,
      amount_repaid: 100,
      currency: "ETB",
      lent_date: "2026-10-01",
      due_date: null,
      account_id: null,
      status: "forgiven",
      notes: "",
      created_at: "",
      updated_at: "",
    },
  ];

  const summary = computeFinanceReceivablesSummary({
    receivables,
    currency: "ETB",
    today: "2027-01-01",
  });

  // Only open ETB remaining counts toward owed_total: (3000-1000) + 500 = 2500
  assert.equal(summary.owed_total, 2500);
  // Collected counts non-forgiven ETB repayments: 1000 (Abebe) + 1200 (Sara) = 2200
  assert.equal(summary.repaid_total, 2200);
  assert.equal(summary.open_count, 3);
  assert.equal(summary.overdue_count, 1);
  assert.equal(summary.other_currency_count, 1);
  assert.equal(summary.people_count, 2);

  // Grouped by case-insensitive person + currency
  const abebe = summary.by_person.find((p) => p.person.toLowerCase() === "abebe");
  assert.ok(abebe);
  assert.equal(abebe.total_owed, 3500);
  assert.equal(abebe.total_repaid, 1000);
  assert.equal(abebe.remaining, 2500);
  assert.equal(abebe.open_count, 2);
  assert.equal(abebe.earliest_due_date, "2026-12-20");
  assert.equal(abebe.has_overdue, true);

  // Verify available cash analytics are untouched
  const bank = acct("acc-1", "CBE", 5000);
  const analytics = computeFinanceAnalytics({ accounts: [bank], categories: [], allTransactions: [], month: "2027-01" });
  assert.equal(analytics.mine_now, 5000);
  assert.equal(analytics.total_balance, 5000);
});

test("computeDailyExpensesSummary aggregates daily totals, averages, peak day, and excludes internal transfers", () => {
  const txs: FinanceTransaction[] = [
    tx({ id: "t1", account_id: "a1", tx_date: "2027-01-01", direction: "out", amount: 250, fee: 5, category_slug: "food-dining" }),
    tx({ id: "t2", account_id: "a1", tx_date: "2027-01-01", direction: "out", amount: 100, category_slug: "transport" }),
    tx({ id: "t3", account_id: "a1", tx_date: "2027-01-03", direction: "out", amount: 600, pass_through_amount: 200, category_slug: "shop-payment" }),
    // Internal transfer should be excluded from all-accounts daily expense total (fee still counts)
    tx({ id: "t4", account_id: "a1", tx_date: "2027-01-03", direction: "out", amount: 1000, fee: 10, is_internal_transfer: true, category_slug: "internal-transfer" }),
    // Income counts as income, not expense
    tx({ id: "t5", account_id: "a1", tx_date: "2027-01-01", direction: "in", amount: 5000, category_slug: "salary" }),
  ];

  const summary = computeDailyExpensesSummary({
    transactions: txs,
    month: "2027-01",
    selectedAccountId: null,
    today: "2027-01-04",
  });

  // Day 1: 250 + 5 + 100 = 355; Day 3: (600-200) + 10 = 410; Total = 765
  assert.equal(summary.month_total, 765);
  assert.equal(summary.month_tx_count, 4);
  assert.equal(summary.active_days_count, 2);
  assert.equal(summary.elapsed_days, 4);
  assert.equal(summary.daily_avg_elapsed, 191.25);
  assert.equal(summary.daily_avg_active, 382.5);
  assert.equal(summary.highest_day?.date, "2027-01-03");
  assert.equal(summary.highest_day?.total, 410);
  assert.equal(summary.all_days_map["2027-01-01"].income, 5000);
  assert.equal(summary.all_days_map["2027-01-01"].by_category[0].slug, "food-dining");
  assert.equal(summary.month_bars.length, 31);
});

test("the same bank message under another reference is a duplicate", () => {
  const row = { account_id: "tb", tx_date: "2026-12-05", tx_time: "07:34", direction: "out", amount: 100, fee: 2, reported_balance: 898 };
  const existing = [{ ...row, external_ref: "html:1" }];
  const check = (change: object) => markFinanceDuplicates([{ ...row, external_ref: "tb:A", ...change }], existing)[0];
  assert.equal(check({}), true);
  assert.equal(check({ tx_time: "07:33" }), true);
  assert.equal(check({ amount: 102, fee: 0 }), true); // fee reported inside the amount
  assert.equal(check({ reported_balance: 796 }), false);
  assert.equal(check({ tx_time: "09:00" }), false); // money came back, then the same payment again
  assert.equal(check({ account_id: "cbe" }), false);
  // One recorded row cannot absorb two payments, and a repeated reference is saved once.
  assert.deepEqual(markFinanceDuplicates([{ ...row, external_ref: "tb:A" }, { ...row, external_ref: "tb:B" }], existing), [true, false]);
  assert.deepEqual(markFinanceDuplicates([{ ...row, external_ref: "tb:C" }, { ...row, external_ref: "tb:C" }], []), [false, true]);
});
