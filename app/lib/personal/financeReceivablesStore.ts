import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isFinanceReceivablesSchemaMissing,
  normalizeFinanceReceivable,
  type FinanceReceivable,
  type FinanceReceivableStatus,
} from "./financeReceivablesModel";
import { recordFinanceTransaction } from "./financeStore";

const RECEIVABLES_TABLE = "personal_finance_receivables";

export const FINANCE_RECEIVABLES_MIGRATION_HINT =
  "Receivables table is not set up yet. Apply supabase/migrations/20270101_personal_finance_receivables.sql in Supabase first.";

function wrapReceivablesError(error: unknown): never {
  if (isFinanceReceivablesSchemaMissing(error)) {
    throw new Error(FINANCE_RECEIVABLES_MIGRATION_HINT);
  }
  throw error;
}

export async function listFinanceReceivables(client: SupabaseClient): Promise<FinanceReceivable[]> {
  const { data, error } = await client
    .from(RECEIVABLES_TABLE)
    .select("*")
    .order("status", { ascending: true })
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("lent_date", { ascending: false })
    .order("person", { ascending: true });
  if (error) wrapReceivablesError(error);
  return (data ?? []).map((r) => normalizeFinanceReceivable(r as Record<string, unknown>));
}

export async function upsertFinanceReceivable(
  client: SupabaseClient,
  input: {
    id?: string;
    person: string;
    reason?: string;
    amount: number;
    amount_repaid?: number;
    currency?: string;
    lent_date: string;
    due_date?: string | null;
    account_id?: string | null;
    project_id?: string | null;
    telegram_handle?: string | null;
    telegram_chat_id?: string | null;
    status?: FinanceReceivableStatus;
    notes?: string;
    recordTx?: boolean;
  },
): Promise<FinanceReceivable> {
  const amount = Math.round(input.amount * 100) / 100;
  const amountRepaid = Math.min(amount, Math.max(0, Math.round((input.amount_repaid ?? 0) * 100) / 100));
  const status: FinanceReceivableStatus =
    input.status === "forgiven"
      ? "forgiven"
      : input.status === "settled" || amountRepaid >= amount
        ? "settled"
        : "open";
  const finalRepaid = status === "settled" ? amount : amountRepaid;

  const basePayload = {
    person: input.person.trim(),
    reason: input.reason?.trim() ?? "",
    amount,
    amount_repaid: finalRepaid,
    currency: (input.currency || "ETB").toUpperCase(),
    lent_date: input.lent_date,
    due_date: input.due_date ?? null,
    account_id: input.account_id ?? null,
    status,
    notes: input.notes?.trim() ?? "",
  };
  const payload = {
    ...basePayload,
    ...(input.project_id !== undefined ? { project_id: input.project_id } : {}),
    ...(input.telegram_handle !== undefined ? { telegram_handle: input.telegram_handle } : {}),
    ...(input.telegram_chat_id !== undefined ? { telegram_chat_id: input.telegram_chat_id } : {}),
  };

  if (input.id) {
    let { data, error } = await client
      .from(RECEIVABLES_TABLE)
      .update(payload)
      .eq("id", input.id)
      .select("*")
      .maybeSingle();
    if (error && (error.code === "42703" || /project_id|telegram_/i.test(error.message ?? ""))) {
      ({ data, error } = await client
        .from(RECEIVABLES_TABLE)
        .update(basePayload)
        .eq("id", input.id)
        .select("*")
        .maybeSingle());
    }
    if (error) wrapReceivablesError(error);
    if (!data) throw new Error("Entry not found.");
    return normalizeFinanceReceivable(data as Record<string, unknown>);
  }

  let { data, error } = await client.from(RECEIVABLES_TABLE).insert(payload).select("*").single();
  if (error && (error.code === "42703" || /project_id|telegram_/i.test(error.message ?? ""))) {
    ({ data, error } = await client.from(RECEIVABLES_TABLE).insert(basePayload).select("*").single());
  }
  if (error) wrapReceivablesError(error);
  const created = normalizeFinanceReceivable(data as Record<string, unknown>);

  if (input.recordTx && input.account_id) {
    await recordFinanceTransaction(client, {
      account_id: input.account_id,
      tx_date: input.lent_date,
      direction: "out",
      amount,
      category_slug: "lent-to-people",
      counterparty: created.person,
      description: created.reason ? `Lent: ${created.reason}` : `Lent to ${created.person}`,
      tags: ["owed", "receivable"],
      source: "manual",
    });
  }

  return created;
}

export async function adjustFinanceReceivable(
  client: SupabaseClient,
  id: string,
  {
    amount,
    mode,
    accountId,
    txDate,
  }: {
    amount: number;
    mode: "repaid" | "lent_more";
    accountId?: string | null;
    txDate?: string;
  },
): Promise<FinanceReceivable> {
  const { data: row, error } = await client
    .from(RECEIVABLES_TABLE)
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) wrapReceivablesError(error);
  if (!row) throw new Error("Entry not found.");
  const item = normalizeFinanceReceivable(row as Record<string, unknown>);

  const delta = Math.round(amount * 100) / 100;
  if (!Number.isFinite(delta) || delta <= 0) {
    throw new Error("Enter an amount greater than 0.");
  }

  const effectiveDate = txDate || new Date().toISOString().slice(0, 10);
  let nextAmount = item.amount;
  let nextRepaid = item.amount_repaid;
  let nextStatus: FinanceReceivableStatus = item.status;

  if (mode === "repaid") {
    nextRepaid = Math.min(item.amount, Math.round((item.amount_repaid + delta) * 100) / 100);
    if (nextRepaid >= item.amount) nextStatus = "settled";
    else nextStatus = "open";
  } else {
    nextAmount = Math.round((item.amount + delta) * 100) / 100;
    nextStatus = "open";
  }

  const { data: updated, error: updateError } = await client
    .from(RECEIVABLES_TABLE)
    .update({
      amount: nextAmount,
      amount_repaid: nextRepaid,
      status: nextStatus,
    })
    .eq("id", id)
    .select("*")
    .single();
  if (updateError) wrapReceivablesError(updateError);

  if (accountId) {
    const txAmount =
      mode === "repaid"
        ? Math.round((nextRepaid - item.amount_repaid) * 100) / 100
        : delta;
    if (txAmount > 0) {
      await recordFinanceTransaction(client, {
        account_id: accountId,
        tx_date: effectiveDate,
        direction: mode === "repaid" ? "in" : "out",
        amount: txAmount,
        category_slug: mode === "repaid" ? "received-from-people" : "lent-to-people",
        counterparty: item.person,
        description:
          mode === "repaid"
            ? item.reason
              ? `Repayment: ${item.reason}`
              : `Repayment from ${item.person}`
            : item.reason
              ? `Lent more: ${item.reason}`
              : `Lent more to ${item.person}`,
        tags: ["owed", mode === "repaid" ? "repayment" : "receivable"],
        source: "manual",
      });
    }
  }

  return normalizeFinanceReceivable(updated as Record<string, unknown>);
}

export async function setFinanceReceivableStatus(
  client: SupabaseClient,
  id: string,
  status: FinanceReceivableStatus,
): Promise<FinanceReceivable> {
  const { data: row, error } = await client
    .from(RECEIVABLES_TABLE)
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) wrapReceivablesError(error);
  if (!row) throw new Error("Entry not found.");
  const item = normalizeFinanceReceivable(row as Record<string, unknown>);

  const nextRepaid =
    status === "settled"
      ? item.amount
      : status === "open" && item.amount_repaid >= item.amount
        ? 0
        : item.amount_repaid;

  const { data: updated, error: updateError } = await client
    .from(RECEIVABLES_TABLE)
    .update({ status, amount_repaid: nextRepaid })
    .eq("id", id)
    .select("*")
    .single();
  if (updateError) wrapReceivablesError(updateError);
  return normalizeFinanceReceivable(updated as Record<string, unknown>);
}

export async function deleteFinanceReceivable(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from(RECEIVABLES_TABLE).delete().eq("id", id);
  if (error) wrapReceivablesError(error);
}

export async function loadFinanceReceivablesData(client: SupabaseClient): Promise<{
  missingReceivablesSchema: boolean;
  receivables: FinanceReceivable[];
}> {
  try {
    const receivables = await listFinanceReceivables(client);
    return { missingReceivablesSchema: false, receivables };
  } catch (error) {
    if (
      isFinanceReceivablesSchemaMissing(error) ||
      (error instanceof Error && error.message === FINANCE_RECEIVABLES_MIGRATION_HINT)
    ) {
      return { missingReceivablesSchema: true, receivables: [] };
    }
    throw error;
  }
}
