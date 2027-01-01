import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  bulkImportFinanceTransactions,
  findFinanceDuplicates,
  listFinanceAccounts,
} from "../../../lib/personal/financeStore";
import {
  revokeDeviceToken,
  rotateDeviceToken,
  verifyDeviceToken,
} from "../../../lib/personal/financeDeviceTokens";
import { loadSmsPatterns } from "../../../lib/personal/financeSmsPatternStore";
import {
  parseFinanceSms,
  type SmsProvider,
  type SmsProviderHint,
} from "../../../lib/personal/financeSmsParser";
import { matchFinanceRule } from "../../../lib/personal/financeUpgradesModel";
import { listFinanceRules } from "../../../lib/personal/financeUpgradesStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const singleSmsSchema = z.object({
  sender: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(10_000),
  received_at: z.union([z.string(), z.number()]).optional(),
  provider: z.enum(["auto", "telebirr", "cbe", "siinqee"]).optional().default("auto"),
});

const requestSchema = z.union([
  singleSmsSchema,
  z.object({
    messages: z.array(singleSmsSchema).min(1).max(500),
    // Transactions the user unticked while reviewing.
    exclude_refs: z.array(z.string().max(200)).max(1000).optional(),
  }),
]);

// A separate field name, so a server without preview support rejects the request instead of saving it.
const previewSchema = z.object({
  preview_messages: z.array(singleSmsSchema).min(1).max(500),
});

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

async function authorize(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : header.trim();
  const client = getServiceClient();
  const device = token ? await verifyDeviceToken(client, token) : null;
  return device ? { client, device } : null;
}

const unauthorized = () =>
  NextResponse.json({ ok: false, error: "Sync key missing or expired. Open the app and sign in." }, { status: 401 });

const serverError = (err: unknown) =>
  NextResponse.json({ ok: false, error: err instanceof Error ? err.message : "Server error." }, { status: 500 });

function formatBracketTime(receivedAt?: string | number): string {
  const dt =
    typeof receivedAt === "number"
      ? new Date(receivedAt)
      : typeof receivedAt === "string" && receivedAt.trim()
        ? new Date(receivedAt)
        : new Date();
  const safe = Number.isNaN(dt.getTime()) ? new Date() : dt;
  // Format in Addis Ababa timezone (UTC+3) to match exported SMS transcripts
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Addis_Ababa",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(safe);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("month")} ${get("day")}, ${get("year")}, ${get("hour")}:${get("minute")} ${get("dayPeriod")}`;
}

function normalizeSenderLabel(sender: string, hint: SmsProviderHint): string {
  if (hint === "telebirr") return "Telebirr";
  if (hint === "cbe") return "CBE";
  if (hint === "siinqee") return "SiinqeeBank";
  const s = sender.toLowerCase();
  if (s.includes("telebirr") || s.includes("127")) return "Telebirr";
  if (s.includes("siinqee") || s.includes("8445")) return "SiinqeeBank";
  if (s.includes("cbe")) return "CBE";
  return sender;
}

function parseSiinqeeCompanion(body: string): {
  amount: number;
  to: string;
  ref: string;
  date: string;
} | null {
  const clean = body.replace(/\s+/g, " ").trim();
  const m = clean.match(
    /You have sent\s+([\d,]+\.\d{2})\s+ETB\s+to\s+(\S+)\s+on\s+(\d{2})\/(\d{2})\/(\d{4})\s+\d{2}:\d{2}:\d{2}\s+with a transaction number\s+([A-Z0-9]+)/i,
  );
  if (!m) return null;
  const amount = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(amount)) return null;
  return {
    amount: Math.round(amount * 100) / 100,
    to: m[2].trim(),
    date: `${m[5]}-${m[4]}-${m[3]}`,
    ref: m[6].trim(),
  };
}

function resolveAccountId(
  accounts: { id: string; slug: string; name: string }[],
  provider: SmsProvider,
): string | null {
  const found = accounts.find(
    (a) =>
      a.slug.toLowerCase().includes(provider) ||
      a.name.toLowerCase().includes(provider),
  );
  return found?.id ?? null;
}

/** Connection check. A device key grants no read access to finance data. */
export async function GET(request: Request) {
  try {
    if (!(await authorize(request))) return unauthorized();
    return NextResponse.json({ ok: true, service: "personal-finance-sms-sync" });
  } catch (err) {
    return serverError(err);
  }
}

/** Receive one or more SMS messages from the Android app, parse, deduplicate, and save. */
export async function POST(request: Request) {
  let auth: Awaited<ReturnType<typeof authorize>>;
  try {
    auth = await authorize(request);
  } catch (err) {
    return serverError(err);
  }
  if (!auth) return unauthorized();

  let bodyJson: unknown;
  try {
    bodyJson = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const action = (bodyJson as { action?: unknown } | null)?.action;
  if (action === "rotate" || action === "revoke") {
    try {
      if (action === "revoke") {
        await revokeDeviceToken(auth.client, auth.device);
        return NextResponse.json({ ok: true, message: "Phone disconnected." });
      }
      const rotated = await rotateDeviceToken(auth.client, auth.device);
      return rotated
        ? NextResponse.json({ ok: true, ...rotated })
        : NextResponse.json({ ok: false, error: "Key already renewed." }, { status: 409 });
    } catch (err) {
      return serverError(err);
    }
  }

  const preview = action === "preview";
  const parsedInput = preview ? previewSchema.safeParse(bodyJson) : requestSchema.safeParse(bodyJson);
  if (!parsedInput.success) {
    return NextResponse.json(
      { ok: false, error: parsedInput.error.issues[0]?.message ?? "Invalid payload." },
      { status: 400 },
    );
  }

  const items =
    "preview_messages" in parsedInput.data
      ? parsedInput.data.preview_messages
      : "messages" in parsedInput.data
        ? parsedInput.data.messages
        : [parsedInput.data];

  try {
    const client = auth.client;
    const [accounts, rules, { patterns }] = await Promise.all([
      listFinanceAccounts(client, { includeArchived: true }),
      listFinanceRules(client).catch(() => []),
      loadSmsPatterns(client),
    ]);

    // Build combined transcript so batch companion merging and transfer pairing work automatically
    const transcript = items
      .map((item) => {
        const ts = formatBracketTime(item.received_at);
        const label = normalizeSenderLabel(item.sender, item.provider);
        return `[${ts}] ${label}: ${item.body}`;
      })
      .join("\n");

    const parsed = parseFinanceSms(transcript, "auto", patterns);
    let mergedLive = 0;

    // Live single-message Siinqee Plus companion merging against existing recent DB debit
    // A preview must not change anything.
    for (const item of preview ? [] : items) {
      const comp = parseSiinqeeCompanion(item.body);
      if (!comp) continue;
      const sqAccountId = resolveAccountId(accounts, "siinqee");
      if (!sqAccountId) continue;
      // Only merge live if parser didn't already merge it in this batch
      const alreadyInBatch = parsed.transactions.some(
        (tx) => tx.provider === "siinqee" && tx.description.includes(comp.ref),
      );
      if (alreadyInBatch) continue;

      // Already recorded with this amount and its fee: nothing left to merge.
      const { data: done } = await client
        .from("personal_finance_transactions")
        .select("id")
        .eq("account_id", sqAccountId)
        .eq("direction", "out")
        .eq("tx_date", comp.date)
        .eq("amount", comp.amount)
        .gt("fee", 0)
        .limit(1);
      if (done?.length) continue;

      const { data: candidates } = await client
        .from("personal_finance_transactions")
        .select("id,amount,fee,description,counterparty")
        .eq("account_id", sqAccountId)
        .eq("direction", "out")
        .eq("tx_date", comp.date)
        .gte("amount", comp.amount)
        .eq("fee", 0)
        .order("created_at", { ascending: false })
        .limit(5);

      const target = (candidates ?? []).find(
        (c) => Number(c.amount) >= comp.amount && !String(c.description ?? "").includes(comp.ref),
      );
      if (target) {
        const computedFee = Math.round((Number(target.amount) - comp.amount) * 100) / 100;
        const isToTelebirr = /telebirr/i.test(comp.to);
        await client
          .from("personal_finance_transactions")
          .update({
            amount: comp.amount,
            fee: computedFee >= 0 ? computedFee : 0,
            counterparty: comp.to,
            description: `Sent to ${comp.to} (${comp.ref})`,
            ...(isToTelebirr
              ? {
                  is_internal_transfer: true,
                  transfer_account_id: resolveAccountId(accounts, "telebirr"),
                  category_slug: "internal-transfer",
                  needs_review: false,
                }
              : {}),
          })
          .eq("id", target.id);
        mergedLive += 1;
      }
    }

    const excluded = new Set("exclude_refs" in parsedInput.data ? parsedInput.data.exclude_refs : []);
    const rowsToImport = parsed.transactions
      .filter((tx) => !excluded.has(tx.external_ref))
      .map((tx) => {
        const account_id = resolveAccountId(accounts, tx.provider);
        if (!account_id) return null;
        const rule = matchFinanceRule(tx, rules);
        const transfer_account_id = tx.transfer_target_provider
          ? resolveAccountId(accounts, tx.transfer_target_provider)
          : null;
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

    if (preview) {
      const duplicate = await findFinanceDuplicates(client, rowsToImport);
      return NextResponse.json({
        ok: true,
        status: "preview",
        skipped: parsed.skipped.length,
        transactions: rowsToImport.map((r, i) => ({
          ref: r.external_ref,
          date: r.tx_date,
          time: r.tx_time,
          direction: r.direction,
          amount: r.amount,
          fee: r.fee,
          counterparty: r.counterparty,
          category_slug: r.category_slug,
          bank: accounts.find((a) => a.id === r.account_id)?.name ?? "",
          synced: duplicate[i],
        })),
      });
    }

    if (rowsToImport.length === 0) {
      if (mergedLive > 0) {
        return NextResponse.json({
          ok: true,
          status: "merged",
          imported: 0,
          skipped: 0,
          merged_live: mergedLive,
          reason: "Merged SIINQEE Plus companion info into recent debit.",
        });
      }
      return NextResponse.json({
        ok: true,
        status: "skipped",
        imported: 0,
        skipped: parsed.skipped.length,
        reason: parsed.skipped[0]?.reason ?? "No matching bank transaction found.",
      });
    }

    const result = await bulkImportFinanceTransactions(client, rowsToImport);

    // Cross-message live internal transfer pairing against existing recent DB rows
    for (const row of rowsToImport) {
      if (!row.is_internal_transfer || !row.transfer_account_id) continue;
      const oppositeDir = row.direction === "in" ? "out" : "in";
      const { data: oppRows } = await client
        .from("personal_finance_transactions")
        .select("id,account_id,is_internal_transfer")
        .eq("account_id", row.transfer_account_id)
        .eq("direction", oppositeDir)
        .eq("tx_date", row.tx_date)
        .eq("amount", row.amount)
        .limit(3);
      for (const opp of oppRows ?? []) {
        if (!opp.is_internal_transfer) {
          await client
            .from("personal_finance_transactions")
            .update({
              is_internal_transfer: true,
              transfer_account_id: row.account_id,
              category_slug: "internal-transfer",
              needs_review: false,
            })
            .eq("id", opp.id);
        }
      }
    }

    return NextResponse.json({
      ok: true,
      status: result.imported > 0 ? "imported" : "duplicate",
      imported: result.imported,
      skipped: result.skipped,
      merged_companions: parsed.merged_companions + mergedLive,
      internal_transfer_pairs: parsed.internal_transfer_pairs,
      transactions: rowsToImport.map((r) => ({
        date: r.tx_date,
        time: r.tx_time,
        direction: r.direction,
        amount: r.amount,
        fee: r.fee,
        counterparty: r.counterparty,
        category_slug: r.category_slug,
        external_ref: r.external_ref,
      })),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to sync SMS.";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
