import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  deleteFinanceTransaction,
  loadFinanceWorkspace,
  recordFinanceTransaction,
  recordFinanceTransfer,
  updateFinanceTransaction,
} from "../../../lib/personal/financeStore";
import {
  adjustFinanceSavings,
  logAndAdvanceRecurring,
} from "../../../lib/personal/financePlanningStore";
import {
  adjustFinanceReceivable,
  setFinanceReceivableStatus,
  upsertFinanceReceivable,
} from "../../../lib/personal/financeReceivablesStore";
import {
  adjustFinancePayable,
  setFinancePayableStatus,
  upsertFinancePayable,
} from "../../../lib/personal/financeUpgradesStore";
import { issueDeviceToken } from "../../../lib/personal/financeDeviceTokens";
import { personalIdSchema } from "../../../lib/personal/model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getServiceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getAnonClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function authorizeMobile(
  request: Request,
): Promise<{ ok: true; client: SupabaseClient; userId: string; email?: string } | { ok: false; status: number; error: string }> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : header.trim();
  if (!token) {
    return { ok: false, status: 401, error: "Sign in required." };
  }

  // Only a signed-in admin: device sync keys are limited to /api/finance/sms-sync.
  try {
    const anon = getAnonClient();
    const { data: userRes, error } = await anon.auth.getUser(token);
    if (error || !userRes.user) {
      return { ok: false, status: 401, error: "Session expired — please sign in again." };
    }
    const service = getServiceClient();
    const { data: profile } = await service
      .from("profiles")
      .select("role")
      .eq("id", userRes.user.id)
      .maybeSingle();
    if (profile?.role !== "admin") {
      return { ok: false, status: 403, error: "Admin access required." };
    }
    return { ok: true, client: service, userId: userRes.user.id, email: userRes.user.email ?? undefined };
  } catch (err) {
    return { ok: false, status: 500, error: err instanceof Error ? err.message : "Auth error" };
  }
}

export async function GET(request: Request) {
  const auth = await authorizeMobile(request);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  try {
    const url = new URL(request.url);
    const month = url.searchParams.get("month")?.trim() || undefined;
    const accountId = url.searchParams.get("account")?.trim() || null;

    const data = await loadFinanceWorkspace(auth.client, { month, accountId });
    const netWorth = Math.round(
      (data.analytics.mine_now + data.receivablesSummary.owed_total - data.payablesSummary.owed_by_me_total) * 100,
    ) / 100;

    return NextResponse.json({
      ok: true,
      email: auth.email ?? null,
      currency: data.analytics.currency,
      month: data.analytics.month,
      available_months: data.availableMonths,
      selected_account_id: data.analytics.selected_account_id,
      analytics: {
        ...data.analytics,
        net_worth: netWorth,
        accounts: data.analytics.accounts.map(({ history: _h, ...rest }) => {
          void _h;
          return rest;
        }),
      },
      categories: data.categories.map((c) => ({
        slug: c.slug,
        name: c.name,
        direction: c.direction,
        kind: c.kind,
        color: c.color,
      })),
      transactions: data.transactions
        .filter((t) => data.analytics.month === "all" || t.tx_date.startsWith(`${data.analytics.month}-`))
        .filter((t) => !data.analytics.selected_account_id || t.account_id === data.analytics.selected_account_id)
        .sort((a, b) => `${b.tx_date}T${b.tx_time ?? "00:00"}`.localeCompare(`${a.tx_date}T${a.tx_time ?? "00:00"}`))
        .slice(0, 250),
      planning: data.planning,
      recurring: data.recurring,
      plans: data.plans,
      savings: data.planning.savings_goals,
      budgets: data.planning.budgets,
      receivables: data.receivablesSummary,
      payables: data.payablesSummary,
      trends: data.trends,
      fx_rates: data.fxRates,
      rules_count: data.rules.length,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Could not load finance data." },
      { status: 500 },
    );
  }
}

const loginSchema = z.object({
  action: z.literal("login"),
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  action: z.literal("refresh"),
  refresh_token: z.string().min(1),
});

const deviceSchema = z.object({
  device_id: z.string().trim().min(8).max(80),
  device_name: z.string().trim().max(120).default(""),
});

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
  }

  const action = String(body.action ?? "");

  // Public auth actions: login & refresh
  if (action === "login") {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Enter a valid email and password." }, { status: 400 });
    }
    try {
      const anon = getAnonClient();
      const { data, error } = await anon.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (error || !data.session || !data.user) {
        return NextResponse.json({ ok: false, error: error?.message || "Invalid credentials." }, { status: 401 });
      }
      const service = getServiceClient();
      const { data: profile } = await service
        .from("profiles")
        .select("role,display_name")
        .eq("id", data.user.id)
        .maybeSingle();
      if (profile?.role !== "admin") {
        return NextResponse.json({ ok: false, error: "This account is not an admin." }, { status: 403 });
      }
      return NextResponse.json({
        ok: true,
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_at: data.session.expires_at ?? Math.floor(Date.now() / 1000) + 3600,
        email: data.user.email ?? parsed.data.email,
        display_name: profile?.display_name ?? data.user.email?.split("@")[0] ?? "Admin",
      });
    } catch (err) {
      return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : "Login failed." }, { status: 500 });
    }
  }

  if (action === "refresh") {
    const parsed = refreshSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Missing refresh_token." }, { status: 400 });
    }
    try {
      const anon = getAnonClient();
      const { data, error } = await anon.auth.refreshSession({ refresh_token: parsed.data.refresh_token });
      if (error || !data.session) {
        return NextResponse.json({ ok: false, error: "Refresh failed — please sign in again." }, { status: 401 });
      }
      return NextResponse.json({
        ok: true,
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_at: data.session.expires_at ?? Math.floor(Date.now() / 1000) + 3600,
        email: data.user?.email ?? null,
      });
    } catch (err) {
      return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : "Refresh error." }, { status: 500 });
    }
  }

  // Everything else requires a valid admin session
  const auth = await authorizeMobile(request);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  try {
    const client = auth.client;
    switch (action) {
      case "issue_sync_token": {
        const device = deviceSchema.safeParse(body);
        if (!device.success) {
          return NextResponse.json({ ok: false, error: "Missing device_id." }, { status: 400 });
        }
        const issued = await issueDeviceToken(client, {
          userId: auth.userId,
          deviceId: device.data.device_id,
          deviceName: device.data.device_name,
        });
        return NextResponse.json({ ok: true, message: "Phone connected.", ...issued });
      }
      case "add_tx": {
        const tx = await recordFinanceTransaction(client, {
          account_id: personalIdSchema.parse(body.account_id),
          tx_date: String(body.tx_date),
          tx_time: body.tx_time ? String(body.tx_time) : null,
          direction: body.direction === "in" ? "in" : "out",
          amount: Number(body.amount ?? 0),
          fee: Number(body.fee ?? 0),
          category_slug: String(body.category_slug || "uncategorized"),
          counterparty: String(body.counterparty ?? ""),
          description: String(body.description ?? ""),
          is_held: Boolean(body.is_held),
          held_for: String(body.held_for ?? ""),
          is_atm_cashout: Boolean(body.is_atm_cashout),
          needs_review: Boolean(body.needs_review),
          source: "manual",
        });
        return NextResponse.json({ ok: true, message: "Transaction recorded.", transaction: tx });
      }
      case "add_transfer": {
        const pair = await recordFinanceTransfer(client, {
          from_account_id: personalIdSchema.parse(body.from_account_id),
          to_account_id: personalIdSchema.parse(body.to_account_id),
          tx_date: String(body.tx_date),
          tx_time: body.tx_time ? String(body.tx_time) : null,
          amount: Number(body.amount),
          fee: Number(body.fee ?? 0),
          description: String(body.description ?? ""),
          source: "manual",
        });
        return NextResponse.json({ ok: true, message: "Transfer recorded.", pair });
      }
      case "update_tx": {
        const id = personalIdSchema.parse(body.id);
        await updateFinanceTransaction(client, id, {
          ...(body.category_slug !== undefined ? { category_slug: String(body.category_slug) } : {}),
          ...(body.counterparty !== undefined ? { counterparty: String(body.counterparty) } : {}),
          ...(body.description !== undefined ? { description: String(body.description) } : {}),
          ...(body.amount !== undefined ? { amount: Number(body.amount) } : {}),
          ...(body.fee !== undefined ? { fee: Number(body.fee) } : {}),
          ...(body.is_held !== undefined ? { is_held: Boolean(body.is_held) } : {}),
          ...(body.is_atm_cashout !== undefined ? { is_atm_cashout: Boolean(body.is_atm_cashout) } : {}),
          ...(body.needs_review !== undefined ? { needs_review: Boolean(body.needs_review) } : {}),
        });
        return NextResponse.json({ ok: true, message: "Updated." });
      }
      case "delete_tx": {
        await deleteFinanceTransaction(client, personalIdSchema.parse(body.id), { deletePair: true });
        return NextResponse.json({ ok: true, message: "Deleted." });
      }
      case "log_recurring": {
        await logAndAdvanceRecurring(client, personalIdSchema.parse(body.id), {
          accountId: body.account_id ? String(body.account_id) : null,
          skip: Boolean(body.skip),
        });
        return NextResponse.json({ ok: true, message: body.skip ? "Skipped to next due date." : "Logged & advanced." });
      }
      case "adjust_savings": {
        await adjustFinanceSavings(client, personalIdSchema.parse(body.id), {
          delta: Number(body.delta),
          fromAccountId: body.from_account_id ? String(body.from_account_id) : null,
        });
        return NextResponse.json({ ok: true, message: "Savings updated." });
      }
      case "upsert_receivable": {
        const rec = await upsertFinanceReceivable(client, {
          id: body.id ? String(body.id) : undefined,
          person: String(body.person),
          reason: String(body.reason ?? ""),
          amount: Number(body.amount),
          currency: String(body.currency || "ETB"),
          lent_date: String(body.lent_date || new Date().toISOString().slice(0, 10)),
          due_date: body.due_date ? String(body.due_date) : null,
          account_id: body.account_id ? String(body.account_id) : null,
          telegram_handle: body.telegram_handle ? String(body.telegram_handle) : null,
          notes: String(body.notes ?? ""),
          recordTx: Boolean(body.record_tx),
        });
        return NextResponse.json({ ok: true, message: "Saved.", receivable: rec });
      }
      case "adjust_receivable": {
        await adjustFinanceReceivable(client, personalIdSchema.parse(body.id), {
          amount: Number(body.amount),
          mode: body.mode === "lent_more" ? "lent_more" : "repaid",
          accountId: body.account_id ? String(body.account_id) : null,
        });
        return NextResponse.json({ ok: true, message: "Updated." });
      }
      case "set_receivable_status": {
        const status = body.status === "settled" || body.status === "forgiven" ? body.status : "open";
        await setFinanceReceivableStatus(client, personalIdSchema.parse(body.id), status);
        return NextResponse.json({ ok: true, message: `Marked ${status}.` });
      }
      case "upsert_payable": {
        const pay = await upsertFinancePayable(client, {
          id: body.id ? String(body.id) : undefined,
          person: String(body.person),
          reason: String(body.reason ?? ""),
          amount: Number(body.amount),
          currency: String(body.currency || "ETB"),
          borrowed_date: String(body.borrowed_date || new Date().toISOString().slice(0, 10)),
          due_date: body.due_date ? String(body.due_date) : null,
          account_id: body.account_id ? String(body.account_id) : null,
          notes: String(body.notes ?? ""),
          recordTx: Boolean(body.record_tx),
        });
        return NextResponse.json({ ok: true, message: "Saved.", payable: pay });
      }
      case "adjust_payable": {
        await adjustFinancePayable(client, personalIdSchema.parse(body.id), {
          amount: Number(body.amount),
          mode: body.mode === "borrowed_more" ? "borrowed_more" : "paid",
          accountId: body.account_id ? String(body.account_id) : null,
        });
        return NextResponse.json({ ok: true, message: "Updated." });
      }
      case "set_payable_status": {
        const status = body.status === "settled" || body.status === "forgiven" ? body.status : "open";
        await setFinancePayableStatus(client, personalIdSchema.parse(body.id), status);
        return NextResponse.json({ ok: true, message: `Marked ${status}.` });
      }
      default:
        return NextResponse.json({ ok: false, error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Action failed." },
      { status: 400 },
    );
  }
}
