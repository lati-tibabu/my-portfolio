import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  computeFinanceAnalytics,
  financeAccountSchema,
  financeCategorySchema,
  financeDirections,
  financeSlugSchema,
  financeSources,
  financeTransactionPatchSchema,
  nullableFinanceMoney,
} from "../personal/financeModel";
import {
  bulkImportFinanceTransactions,
  deleteFinanceTransaction,
  listAllFinanceTransactions,
  listFinanceAccounts,
  listFinanceCategories,
  listFinanceTransactions,
  recordFinanceTransaction,
  recordFinanceTransfer,
  resolveFinanceAccount,
  updateFinanceTransaction,
  upsertFinanceAccount,
  upsertFinanceCategory,
} from "../personal/financeStore";
import {
  financeBudgetSchema,
  financePlanSchema,
  financeRecurringSchema,
  financeSavingsSchema,
} from "../personal/financePlanningModel";
import {
  adjustFinanceSavings,
  completeFinancePlanAndLog,
  deleteFinanceBudget,
  deleteFinancePlan,
  deleteFinanceRecurring,
  deleteFinanceSavings,
  listFinanceBudgets,
  listFinancePlans,
  listFinanceRecurring,
  listFinanceSavings,
  logAndAdvanceRecurring,
  upsertFinanceBudget,
  upsertFinancePlan,
  upsertFinanceRecurring,
  upsertFinanceSavings,
} from "../personal/financePlanningStore";
import {
  computeFinanceReceivablesSummary,
  financeReceivableSchema,
  financeReceivableStatuses,
} from "../personal/financeReceivablesModel";
import {
  adjustFinanceReceivable,
  deleteFinanceReceivable,
  listFinanceReceivables,
  setFinanceReceivableStatus,
  upsertFinanceReceivable,
} from "../personal/financeReceivablesStore";
import {
  computeFinancePayablesSummary,
  financeFxRateSchema,
  financePayableSchema,
  financePayableStatuses,
  financeRuleSchema,
  matchFinanceRule,
} from "../personal/financeUpgradesModel";
import {
  adjustFinancePayable,
  deleteFinancePayable,
  deleteFinanceRule,
  listFinanceFxRates,
  listFinancePayables,
  listFinanceRules,
  setFinancePayableStatus,
  upsertFinanceFxRate,
  upsertFinancePayable,
  upsertFinanceRule,
} from "../personal/financeUpgradesStore";
import { parseFinanceSms } from "../personal/financeSmsParser";
import { loadSmsPatterns } from "../personal/financeSmsPatternStore";
import { personalDateSchema, personalIdSchema, personalTimeSchema } from "../personal/model";

const readOnly = { readOnlyHint: true };
const write = { destructiveHint: false };
const editing = { destructiveHint: true, idempotentHint: true };
const destructive = { destructiveHint: true };

const moneyAmount = z.coerce.number().finite().min(0).max(1_000_000_000);

export function registerFinanceTools(
  server: McpServer,
  getClient: () => SupabaseClient,
  siteUrl: () => string,
) {
  const respond = async (operation: (client: SupabaseClient) => Promise<unknown>) => {
    try {
      const result = await operation(getClient());
      return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      const message = error && typeof error === "object" && "message" in error ? String(error.message) : String(error);
      return { content: [{ type: "text" as const, text: `Error: ${message}` }], isError: true };
    }
  };

  server.registerTool(
    "list_finance_accounts",
    {
      title: "List finance accounts",
      description:
        "List personal finance accounts (e.g. CBE, Siinqee, telebirr, Cash) with their current calculated/reported balance, held funds, fees, transaction counts, and reconciliation gap counts.",
      inputSchema: {
        include_archived: z.boolean().optional().default(false),
        month: z.string().regex(/^(all|\d{4}-\d{2})$/).optional().default("all"),
      },
      annotations: readOnly,
    },
    ({ include_archived, month }) =>
      respond(async (client) => {
        const [accounts, categories, allTransactions] = await Promise.all([
          listFinanceAccounts(client, { includeArchived: include_archived }),
          listFinanceCategories(client),
          listAllFinanceTransactions(client),
        ]);
        const analytics = computeFinanceAnalytics({ accounts, categories, allTransactions, month });
        return {
          currency: analytics.currency,
          total_balance: analytics.total_balance,
          held_total: analytics.held_total,
          mine_now: analytics.mine_now,
          accounts: analytics.accounts.map(({ history: _history, ...rest }) => {
            void _history;
            return rest;
          }),
          url: `${siteUrl()}/personal/finance`,
        };
      }),
  );

  server.registerTool(
    "upsert_finance_account",
    {
      title: "Create or update finance account",
      description:
        "Create a new finance account or update an existing one by id or slug (e.g. opening balance, color, currency, account_type, include_in_total, archive).",
      inputSchema: financeAccountSchema.extend({
        id: personalIdSchema.optional(),
      }),
      annotations: editing,
    },
    (input) =>
      respond(async (client) => {
        const account = await upsertFinanceAccount(client, input);
        return { account, url: `${siteUrl()}/personal/finance` };
      }),
  );

  server.registerTool(
    "list_finance_categories",
    {
      title: "List finance categories",
      description: "List money-in and money-out categories with their slugs, direction hints, kinds, and colors.",
      annotations: readOnly,
    },
    () => respond(async (client) => ({ categories: await listFinanceCategories(client) })),
  );

  server.registerTool(
    "upsert_finance_category",
    {
      title: "Create or update finance category",
      description: "Create or update a finance category by slug (income, expense, transfer, fee, or cash_out).",
      inputSchema: financeCategorySchema,
      annotations: editing,
    },
    (input) => respond(async (client) => ({ category: await upsertFinanceCategory(client, input) })),
  );

  server.registerTool(
    "record_finance_transaction",
    {
      title: "Record debit, credit, or transfer",
      description:
        "Balances are calculated automatically. To explicitly override a balance, update the saved transaction. Record a single money-in (credit), money-out (debit), or internal transfer between two owned accounts. Pass account as UUID, slug (e.g. 'cbe', 'siinqee', 'telebirr', 'cash'), or name. Pass transfer_to_account to automatically create a linked outgoing+incoming transfer pair that is not double-counted as spending.",
      inputSchema: {
        account: z.string().trim().min(1).max(120).describe("Account UUID, slug, or name (e.g. cbe, siinqee, telebirr, cash)."),
        direction: z.enum(financeDirections).describe("'in' for credit/income, 'out' for debit/expense/transfer."),
        amount: moneyAmount.describe("Principal amount (0 is allowed for fee-only charges)."),
        fee: moneyAmount.optional().default(0),
        fee_estimated: z.boolean().optional().default(false),
        tx_date: personalDateSchema.describe("YYYY-MM-DD"),
        tx_time: personalTimeSchema.nullable().optional().default(null),
        category_slug: financeSlugSchema.optional().default("uncategorized"),
        counterparty: z.string().trim().max(200).optional().default("").describe("Sender, recipient, merchant, or package name."),
        description: z.string().trim().max(2000).optional().default(""),
        transfer_to_account: z.string().trim().min(1).max(120).optional().describe("Destination owned account (slug/name/UUID) for an internal transfer."),
        is_held: z.boolean().optional().default(false).describe("True if holding this money for someone else."),
        held_for: z.string().trim().max(160).optional().default(""),
        pass_through_amount: moneyAmount.optional().default(0).describe("Portion received/sent purely on someone else's behalf."),
        pass_through_for: z.string().trim().max(160).optional().default(""),
        needs_review: z.boolean().optional().default(false),
        is_atm_cashout: z.boolean().optional().default(false),
        tags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
        project_id: personalIdSchema.nullable().optional().default(null),
        external_ref: z.string().trim().min(1).max(200).nullable().optional().default(null).describe("Optional unique key to prevent duplicate imports."),
        source: z.enum(financeSources).optional().default("mcp"),
      },
      annotations: write,
    },
    (input) =>
      respond(async (client) => {
        const account = await resolveFinanceAccount(client, input.account);
        if (input.transfer_to_account) {
          const toAccount = await resolveFinanceAccount(client, input.transfer_to_account);
          const pair = await recordFinanceTransfer(client, {
            from_account_id: account.id,
            to_account_id: toAccount.id,
            tx_date: input.tx_date,
            tx_time: input.tx_time,
            amount: input.amount,
            fee: input.fee,
            fee_estimated: input.fee_estimated,
            description: input.description || input.counterparty,
            pass_through_amount: input.pass_through_amount,
            pass_through_for: input.pass_through_for,
            external_ref: input.external_ref,
            source: input.source,
          });
          return {
            type: "transfer",
            ...pair,
            url: `${siteUrl()}/personal/finance?month=${input.tx_date.slice(0, 7)}`,
          };
        }

        const tx = await recordFinanceTransaction(client, {
          account_id: account.id,
          tx_date: input.tx_date,
          tx_time: input.tx_time,
          direction: input.direction,
          amount: input.amount,
          fee: input.fee,
          fee_estimated: input.fee_estimated,
          category_slug: input.category_slug,
          counterparty: input.counterparty,
          description: input.description,
          is_held: input.is_held,
          held_for: input.held_for,
          pass_through_amount: input.pass_through_amount,
          pass_through_for: input.pass_through_for,
          needs_review: input.needs_review,
          is_atm_cashout: input.is_atm_cashout,
          tags: input.tags,
          project_id: input.project_id,
          external_ref: input.external_ref,
          source: input.source,
        });
        return {
          type: "transaction",
          transaction: tx,
          account_name: account.name,
          url: `${siteUrl()}/personal/finance?month=${input.tx_date.slice(0, 7)}`,
        };
      }),
  );

  server.registerTool(
    "bulk_import_finance_transactions",
    {
      title: "Bulk import finance transactions",
      description:
        "Batch import transactions (e.g. parsed from CBE, Siinqee, or telebirr SMS messages). Provide external_ref on each item so re-importing the same batch safely skips duplicates.",
      inputSchema: {
        transactions: z
          .array(
            z.object({
              account: z.string().trim().min(1).max(120),
              direction: z.enum(financeDirections),
              amount: moneyAmount,
              fee: moneyAmount.optional().default(0),
              fee_estimated: z.boolean().optional().default(false),
              tx_date: personalDateSchema,
              tx_time: personalTimeSchema.nullable().optional().default(null),
              category_slug: financeSlugSchema.optional().default("uncategorized"),
              counterparty: z.string().trim().max(200).optional().default(""),
              description: z.string().trim().max(2000).optional().default(""),
              reported_balance: nullableFinanceMoney.optional().default(null),
              is_internal_transfer: z.boolean().optional().default(false),
              transfer_account: z.string().trim().min(1).max(120).optional(),
              is_held: z.boolean().optional().default(false),
              held_for: z.string().trim().max(160).optional().default(""),
              pass_through_amount: moneyAmount.optional().default(0),
              pass_through_for: z.string().trim().max(160).optional().default(""),
              needs_review: z.boolean().optional().default(false),
              is_atm_cashout: z.boolean().optional().default(false),
              tags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
              external_ref: z.string().trim().min(1).max(200).nullable().optional().default(null),
            }),
          )
          .min(1)
          .max(500),
      },
      annotations: write,
    },
    ({ transactions }) =>
      respond(async (client) => {
        const accounts = await listFinanceAccounts(client, { includeArchived: true });
        const byKey = new Map<string, string>();
        for (const acct of accounts) {
          byKey.set(acct.id.toLowerCase(), acct.id);
          byKey.set(acct.slug.toLowerCase(), acct.id);
          byKey.set(acct.name.toLowerCase(), acct.id);
        }
        const resolveId = (key: string) => {
          const found = byKey.get(key.trim().toLowerCase());
          if (!found) throw new Error(`Finance account not found (${key}). Create it with upsert_finance_account first.`);
          return found;
        };
        const mapped = transactions.map((item) => ({
          account_id: resolveId(item.account),
          tx_date: item.tx_date,
          tx_time: item.tx_time,
          direction: item.direction,
          amount: item.amount,
          fee: item.fee,
          fee_estimated: item.fee_estimated,
          category_slug: item.category_slug,
          counterparty: item.counterparty,
          description: item.description,
          reported_balance: item.reported_balance,
          is_internal_transfer: item.is_internal_transfer,
          transfer_account_id: item.transfer_account ? resolveId(item.transfer_account) : null,
          is_held: item.is_held,
          held_for: item.held_for,
          pass_through_amount: item.pass_through_amount,
          pass_through_for: item.pass_through_for,
          needs_review: item.needs_review,
          is_atm_cashout: item.is_atm_cashout,
          tags: item.tags,
          external_ref: item.external_ref,
          source: "import" as const,
        }));
        const result = await bulkImportFinanceTransactions(client, mapped);
        return { ...result, url: `${siteUrl()}/personal/finance` };
      }),
  );

  server.registerTool(
    "list_finance_transactions",
    {
      title: "List finance transactions",
      description:
        "Search and filter debits and credits by month (YYYY-MM), date range, account, direction, category, counterparty, needs_review, is_held, or keyword query.",
      inputSchema: {
        month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
        from_date: personalDateSchema.optional(),
        to_date: personalDateSchema.optional(),
        account: z.string().trim().min(1).max(120).optional(),
        direction: z.enum(financeDirections).optional(),
        category_slug: financeSlugSchema.optional(),
        counterparty: z.string().trim().max(120).optional(),
        needs_review: z.boolean().optional(),
        is_held: z.boolean().optional(),
        query: z.string().trim().max(120).optional(),
        limit: z.number().int().min(1).max(200).optional().default(50),
        offset: z.number().int().min(0).optional().default(0),
      },
      annotations: readOnly,
    },
    (input) =>
      respond(async (client) => {
        const account_id = input.account ? (await resolveFinanceAccount(client, input.account)).id : undefined;
        const { transactions, total } = await listFinanceTransactions(client, {
          month: input.month,
          from_date: input.from_date,
          to_date: input.to_date,
          account_id,
          direction: input.direction,
          category_slug: input.category_slug,
          counterparty: input.counterparty,
          needs_review: input.needs_review,
          is_held: input.is_held,
          query: input.query,
          limit: input.limit,
          offset: input.offset,
        });
        return { total, transactions };
      }),
  );

  server.registerTool(
    "update_finance_transaction",
    {
      title: "Update finance transaction",
      description:
        "Edit any field on a transaction: category, counterparty, fee, description, ATM cash-out flag, held/pass-through flags, needs_review, reported_balance, tags, or linked project.",
      inputSchema: {
        id: personalIdSchema,
        changes: financeTransactionPatchSchema.refine((v) => Object.keys(v).length > 0, "Provide at least one field to update."),
      },
      annotations: editing,
    },
    ({ id, changes }) => respond((client) => updateFinanceTransaction(client, id, changes)),
  );

  server.registerTool(
    "delete_finance_transaction",
    {
      title: "Delete finance transaction",
      description: "Delete a finance transaction by ID. For linked internal transfers, deletes both legs by default.",
      inputSchema: {
        id: personalIdSchema,
        delete_pair: z.boolean().optional().default(true),
      },
      annotations: destructive,
    },
    ({ id, delete_pair }) => respond((client) => deleteFinanceTransaction(client, id, { deletePair: delete_pair })),
  );

  server.registerTool(
    "get_finance_summary",
    {
      title: "Get money flow summary",
      description:
        "Get a full money-flow summary for a month (YYYY-MM) or 'all': total balance, held money, mine_now spendable balance, money in/out, fee breakdown & annualized pace, category totals, top people, account-to-account transfer matrix, client payments, daily spending, and reconciliation gaps.",
      inputSchema: {
        month: z.string().regex(/^(all|\d{4}-\d{2})$/).optional().default("all"),
        account: z.string().trim().min(1).max(120).optional(),
      },
      annotations: readOnly,
    },
    ({ month, account }) =>
      respond(async (client) => {
        const [accounts, categories, allTransactions] = await Promise.all([
          listFinanceAccounts(client, { includeArchived: true }),
          listFinanceCategories(client),
          listAllFinanceTransactions(client),
        ]);
        const accountId = account ? (await resolveFinanceAccount(client, account)).id : null;
        const analytics = computeFinanceAnalytics({ accounts, categories, allTransactions, month, accountId });
        return {
          ...analytics,
          accounts: analytics.accounts.map(({ history: _history, ...rest }) => {
            void _history;
            return rest;
          }),
          url: `${siteUrl()}/personal/finance?month=${analytics.month}`,
        };
      }),
  );

  server.registerTool(
    "get_finance_reconciliation",
    {
      title: "Check finance reconciliation and gaps",
      description:
        "Compare expected running balances against reported SMS/bank balances to find missing messages or discrepancies, and list transactions flagged as needs_review (e.g. debit with no recipient stated).",
      inputSchema: {
        month: z.string().regex(/^(all|\d{4}-\d{2})$/).optional().default("all"),
        account: z.string().trim().min(1).max(120).optional(),
      },
      annotations: readOnly,
    },
    ({ month, account }) =>
      respond(async (client) => {
        const [accounts, categories, allTransactions] = await Promise.all([
          listFinanceAccounts(client, { includeArchived: true }),
          listFinanceCategories(client),
          listAllFinanceTransactions(client),
        ]);
        const accountId = account ? (await resolveFinanceAccount(client, account)).id : null;
        const analytics = computeFinanceAnalytics({ accounts, categories, allTransactions, month, accountId });
        const { transactions: reviewItems } = await listFinanceTransactions(client, {
          month: month === "all" ? undefined : month,
          account_id: accountId ?? undefined,
          needs_review: true,
          limit: 100,
        });
        return {
          month: analytics.month,
          gap_count: analytics.gaps.length,
          gaps: analytics.gaps,
          needs_review_count: reviewItems.length,
          needs_review_transactions: reviewItems,
          held_total: analytics.held_total,
          held_items: analytics.held_items,
        };
      }),
  );

  // -------------------------------------------------------------------------
  // Planning: Recurring Payments, Future Plans, Savings Goals, Budgets
  // -------------------------------------------------------------------------

  server.registerTool(
    "list_finance_recurring",
    {
      title: "List recurring payments and income",
      description: "List scheduled recurring bills, subscriptions, rent, salary, and other repeating cashflows.",
      inputSchema: { active_only: z.boolean().optional().default(false) },
      annotations: readOnly,
    },
    ({ active_only }) => respond(async (client) => ({ recurring: await listFinanceRecurring(client, { activeOnly: active_only }) })),
  );

  server.registerTool(
    "upsert_finance_recurring",
    {
      title: "Create or update recurring payment",
      description: "Create or update a recurring payment or income item by optional id.",
      inputSchema: financeRecurringSchema.extend({ id: personalIdSchema.optional() }),
      annotations: editing,
    },
    (input) => respond(async (client) => ({ recurring: await upsertFinanceRecurring(client, input) })),
  );

  server.registerTool(
    "log_finance_recurring",
    {
      title: "Log and advance recurring item",
      description: "Record the recurring payment/income as a real transaction and advance next_due_date. Set skip=true to advance without logging.",
      inputSchema: {
        id: personalIdSchema,
        account_id: personalIdSchema.nullable().optional(),
        paid_date: personalDateSchema.optional(),
        skip: z.boolean().optional().default(false),
      },
      annotations: write,
    },
    ({ id, account_id, paid_date, skip }) =>
      respond((client) => logAndAdvanceRecurring(client, id, { accountId: account_id, paidDate: paid_date, skip })),
  );

  server.registerTool(
    "delete_finance_recurring",
    {
      title: "Delete recurring item",
      description: "Delete a recurring payment or income rule by ID.",
      inputSchema: { id: personalIdSchema },
      annotations: destructive,
    },
    ({ id }) => respond(async (client) => { await deleteFinanceRecurring(client, id); return { deleted: id }; }),
  );

  server.registerTool(
    "list_finance_plans",
    {
      title: "List future plans",
      description: "List planned future expenses or expected future inflows with target dates, priorities, and statuses.",
      annotations: readOnly,
    },
    () => respond(async (client) => ({ plans: await listFinancePlans(client) })),
  );

  server.registerTool(
    "upsert_finance_plan",
    {
      title: "Create or update future plan",
      description: "Create or update a planned future purchase, expense, or expected income item.",
      inputSchema: financePlanSchema.extend({ id: personalIdSchema.optional() }),
      annotations: editing,
    },
    (input) => respond(async (client) => ({ plan: await upsertFinancePlan(client, input) })),
  );

  server.registerTool(
    "complete_finance_plan",
    {
      title: "Complete and log future plan",
      description: "Mark a future plan as done and record its transaction in the ledger.",
      inputSchema: {
        id: personalIdSchema,
        account_id: personalIdSchema.nullable().optional(),
        tx_date: personalDateSchema.optional(),
      },
      annotations: write,
    },
    ({ id, account_id, tx_date }) =>
      respond((client) => completeFinancePlanAndLog(client, id, { accountId: account_id, txDate: tx_date })),
  );

  server.registerTool(
    "delete_finance_plan",
    {
      title: "Delete future plan",
      description: "Delete a future plan item by ID.",
      inputSchema: { id: personalIdSchema },
      annotations: destructive,
    },
    ({ id }) => respond(async (client) => { await deleteFinancePlan(client, id); return { deleted: id }; }),
  );

  server.registerTool(
    "list_finance_savings",
    {
      title: "List savings goals",
      description: "List savings goals with targets, current balances, monthly contributions, and optional linked accounts.",
      annotations: readOnly,
    },
    () => respond(async (client) => ({ savings: await listFinanceSavings(client) })),
  );

  server.registerTool(
    "upsert_finance_savings",
    {
      title: "Create or update savings goal",
      description: "Create or update a savings goal target.",
      inputSchema: financeSavingsSchema.extend({ id: personalIdSchema.optional() }),
      annotations: editing,
    },
    (input) => respond(async (client) => ({ goal: await upsertFinanceSavings(client, input) })),
  );

  server.registerTool(
    "adjust_finance_savings",
    {
      title: "Deposit or withdraw from savings goal",
      description: "Adjust a savings goal by positive (deposit) or negative (withdraw) delta. Optionally creates a paired transfer if from_account_id and goal.account_id are set.",
      inputSchema: {
        id: personalIdSchema,
        delta: z.coerce.number().finite().refine((v) => v !== 0, "Delta must be non-zero."),
        from_account_id: personalIdSchema.nullable().optional(),
        tx_date: personalDateSchema.optional(),
      },
      annotations: write,
    },
    ({ id, delta, from_account_id, tx_date }) =>
      respond((client) => adjustFinanceSavings(client, id, { delta, fromAccountId: from_account_id, txDate: tx_date })),
  );

  server.registerTool(
    "delete_finance_savings",
    {
      title: "Delete savings goal",
      description: "Delete a savings goal by ID.",
      inputSchema: { id: personalIdSchema },
      annotations: destructive,
    },
    ({ id }) => respond(async (client) => { await deleteFinanceSavings(client, id); return { deleted: id }; }),
  );

  server.registerTool(
    "list_finance_budgets",
    {
      title: "List monthly category budgets",
      description: "List configured monthly spending limits per category.",
      annotations: readOnly,
    },
    () => respond(async (client) => ({ budgets: await listFinanceBudgets(client) })),
  );

  server.registerTool(
    "upsert_finance_budget",
    {
      title: "Set monthly category budget",
      description: "Create or update the monthly spending limit for a category slug.",
      inputSchema: financeBudgetSchema,
      annotations: editing,
    },
    (input) => respond(async (client) => ({ budget: await upsertFinanceBudget(client, input) })),
  );

  server.registerTool(
    "delete_finance_budget",
    {
      title: "Delete category budget",
      description: "Remove a monthly budget limit by ID.",
      inputSchema: { id: personalIdSchema },
      annotations: destructive,
    },
    ({ id }) => respond(async (client) => { await deleteFinanceBudget(client, id); return { deleted: id }; }),
  );

  // -------------------------------------------------------------------------
  // Receivables ("Owed to me")
  // -------------------------------------------------------------------------

  server.registerTool(
    "list_finance_receivables",
    {
      title: "List money owed to me (receivables)",
      description: "List receivables (loans/unpaid client amounts owed to you), grouped by person and overdue status.",
      annotations: readOnly,
    },
    () =>
      respond(async (client) => {
        const receivables = await listFinanceReceivables(client);
        return computeFinanceReceivablesSummary({ receivables });
      }),
  );

  server.registerTool(
    "upsert_finance_receivable",
    {
      title: "Create or update receivable",
      description: "Record money someone owes you (optionally linked to a project_id). Set record_tx=true when creating to also log the outflow transaction.",
      inputSchema: financeReceivableSchema.extend({
        id: personalIdSchema.optional(),
        record_tx: z.boolean().optional().default(false),
      }),
      annotations: editing,
    },
    ({ record_tx, ...input }) =>
      respond(async (client) => ({ receivable: await upsertFinanceReceivable(client, { ...input, recordTx: record_tx }) })),
  );

  server.registerTool(
    "adjust_finance_receivable",
    {
      title: "Record repayment or lend more",
      description: "Record a partial/full repayment or lend more on an existing receivable. Optionally pass account_id to log the cash transaction.",
      inputSchema: {
        id: personalIdSchema,
        amount: z.coerce.number().finite().positive(),
        mode: z.enum(["repaid", "lent_more"]).default("repaid"),
        account_id: personalIdSchema.nullable().optional(),
        tx_date: personalDateSchema.optional(),
      },
      annotations: write,
    },
    ({ id, amount, mode, account_id, tx_date }) =>
      respond((client) => adjustFinanceReceivable(client, id, { amount, mode, accountId: account_id, txDate: tx_date })),
  );

  server.registerTool(
    "set_finance_receivable_status",
    {
      title: "Set receivable status",
      description: "Mark a receivable as open, settled, or forgiven.",
      inputSchema: {
        id: personalIdSchema,
        status: z.enum(financeReceivableStatuses),
      },
      annotations: editing,
    },
    ({ id, status }) => respond((client) => setFinanceReceivableStatus(client, id, status)),
  );

  server.registerTool(
    "delete_finance_receivable",
    {
      title: "Delete receivable",
      description: "Delete a receivable record by ID.",
      inputSchema: { id: personalIdSchema },
      annotations: destructive,
    },
    ({ id }) => respond(async (client) => { await deleteFinanceReceivable(client, id); return { deleted: id }; }),
  );

  // -------------------------------------------------------------------------
  // Payables ("Money I owe")
  // -------------------------------------------------------------------------

  server.registerTool(
    "list_finance_payables",
    {
      title: "List money I owe (payables)",
      description: "List payables/debts you owe others, grouped by person and overdue status.",
      annotations: readOnly,
    },
    () =>
      respond(async (client) => {
        const [payables, fxRates] = await Promise.all([
          listFinancePayables(client),
          listFinanceFxRates(client).catch(() => []),
        ]);
        return computeFinancePayablesSummary({ payables, fxRates });
      }),
  );

  server.registerTool(
    "upsert_finance_payable",
    {
      title: "Create or update payable",
      description: "Record money you owe someone (debt, bill, loan). Set record_tx=true when creating to also log the inflow.",
      inputSchema: financePayableSchema.extend({
        id: personalIdSchema.optional(),
        record_tx: z.boolean().optional().default(false),
      }),
      annotations: editing,
    },
    ({ record_tx, ...input }) =>
      respond(async (client) => ({ payable: await upsertFinancePayable(client, { ...input, recordTx: record_tx }) })),
  );

  server.registerTool(
    "adjust_finance_payable",
    {
      title: "Record debt payment or borrow more",
      description: "Record a partial/full payment or add to what you owe. Optionally pass account_id to log the transaction.",
      inputSchema: {
        id: personalIdSchema,
        amount: z.coerce.number().finite().positive(),
        mode: z.enum(["paid", "borrowed_more"]).default("paid"),
        account_id: personalIdSchema.nullable().optional(),
        tx_date: personalDateSchema.optional(),
      },
      annotations: write,
    },
    ({ id, amount, mode, account_id, tx_date }) =>
      respond((client) => adjustFinancePayable(client, id, { amount, mode, accountId: account_id, txDate: tx_date })),
  );

  server.registerTool(
    "set_finance_payable_status",
    {
      title: "Set payable status",
      description: "Mark a payable as open, settled, or forgiven.",
      inputSchema: {
        id: personalIdSchema,
        status: z.enum(financePayableStatuses),
      },
      annotations: editing,
    },
    ({ id, status }) => respond((client) => setFinancePayableStatus(client, id, status)),
  );

  server.registerTool(
    "delete_finance_payable",
    {
      title: "Delete payable",
      description: "Delete a payable record by ID.",
      inputSchema: { id: personalIdSchema },
      annotations: destructive,
    },
    ({ id }) => respond(async (client) => { await deleteFinancePayable(client, id); return { deleted: id }; }),
  );

  // -------------------------------------------------------------------------
  // Counterparty Rules, FX Rates & SMS Parser
  // -------------------------------------------------------------------------

  server.registerTool(
    "list_finance_rules",
    {
      title: "List auto-categorization rules",
      description: "List saved counterparty/description rules used to auto-categorize transactions.",
      annotations: readOnly,
    },
    () => respond(async (client) => ({ rules: await listFinanceRules(client) })),
  );

  server.registerTool(
    "upsert_finance_rule",
    {
      title: "Create or update auto-categorization rule",
      description: "Create or update a counterparty auto-categorization rule.",
      inputSchema: financeRuleSchema.extend({ id: personalIdSchema.optional() }),
      annotations: editing,
    },
    (input) => respond(async (client) => ({ rule: await upsertFinanceRule(client, input) })),
  );

  server.registerTool(
    "delete_finance_rule",
    {
      title: "Delete auto-categorization rule",
      description: "Delete a counterparty rule by ID.",
      inputSchema: { id: personalIdSchema },
      annotations: destructive,
    },
    ({ id }) => respond(async (client) => { await deleteFinanceRule(client, id); return { deleted: id }; }),
  );

  server.registerTool(
    "list_finance_fx_rates",
    {
      title: "List FX exchange rates",
      description: "List currency exchange rates relative to base currency (ETB).",
      annotations: readOnly,
    },
    () => respond(async (client) => ({ rates: await listFinanceFxRates(client) })),
  );

  server.registerTool(
    "upsert_finance_fx_rate",
    {
      title: "Set FX exchange rate",
      description: "Set the manual conversion rate of a currency to ETB (e.g. USD = 125).",
      inputSchema: financeFxRateSchema,
      annotations: editing,
    },
    (input) => respond(async (client) => ({ rate: await upsertFinanceFxRate(client, input) })),
  );

  server.registerTool(
    "parse_finance_sms",
    {
      title: "Parse Ethiopian bank/wallet SMS messages",
      description:
        "Parse raw or exported SMS messages for Telebirr (English & Afaan Oromo), CBE, and Siinqee Bank (merging SIINQEE Plus companions and detecting cross-account internal transfers). Set import_now=true to immediately insert deduplicated transactions using matching accounts and active rules.",
      inputSchema: {
        text: z.string().trim().min(10).max(500_000),
        provider: z.enum(["auto", "telebirr", "cbe", "siinqee"]).optional().default("auto"),
        import_now: z.boolean().optional().default(false),
      },
      annotations: write,
    },
    ({ text, provider, import_now }) =>
      respond(async (client) => {
        const parsed = parseFinanceSms(text, provider, (await loadSmsPatterns(client)).patterns);
        if (!import_now) return parsed;
        const [accounts, rules] = await Promise.all([
          listFinanceAccounts(client, { includeArchived: true }),
          listFinanceRules(client).catch(() => []),
        ]);
        const acctByProvider = (prov: string) =>
          accounts.find((a) => a.slug.toLowerCase().includes(prov) || a.name.toLowerCase().includes(prov))?.id;
        const rows = parsed.transactions
          .map((tx) => {
            const account_id = acctByProvider(tx.provider);
            if (!account_id) return null;
            const rule = matchFinanceRule(tx, rules);
            const transfer_account_id = tx.transfer_target_provider ? acctByProvider(tx.transfer_target_provider) ?? null : null;
            return {
              account_id,
              tx_date: tx.tx_date,
              tx_time: tx.tx_time,
              direction: tx.direction,
              amount: tx.amount,
              fee: tx.fee,
              fee_estimated: tx.fee_estimated,
              category_slug: rule?.category_slug ?? tx.category_slug,
              counterparty: tx.counterparty,
              description: tx.description,
              reported_balance: tx.reported_balance,
              is_internal_transfer: rule?.is_internal_transfer || tx.is_internal_transfer,
              transfer_account_id,
              needs_review: rule ? false : tx.needs_review,
              is_atm_cashout: rule?.is_atm_cashout || tx.is_atm_cashout,
              tags: [...new Set([...tx.tags, ...(rule?.tags ?? [])])],
              external_ref: tx.external_ref,
              source: "sms" as const,
            };
          })
          .filter((r): r is NonNullable<typeof r> => r !== null);
        const result = await bulkImportFinanceTransactions(client, rows);
        return {
          ...result,
          parsed_count: parsed.transactions.length,
          skipped_notices: parsed.skipped.length,
          internal_transfer_pairs: parsed.internal_transfer_pairs,
          merged_companions: parsed.merged_companions,
        };
      }),
  );
}
