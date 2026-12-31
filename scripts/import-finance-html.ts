import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  bulkImportFinanceTransactions,
  upsertFinanceAccount,
} from "../app/lib/personal/financeStore";
import { slugifyFinanceKey } from "../app/lib/personal/financeModel";

type RawTx = {
  d: string;
  t?: string;
  a: string;
  dir: "in" | "out";
  amt: number;
  fee?: number;
  cat?: string;
  who?: string;
  bal?: number;
  to?: string;
  frm?: string;
  held?: number;
  est?: number;
  pass?: number;
  pkg?: string;
  awash?: number;
  n?: number;
};

type RawData = {
  tx: RawTx[];
  open: Record<string, number>;
};

const CAT_MAP: Record<string, string> = {
  Salary: "salary",
  "Client payment (Clinic-MS)": "client-payment",
  "Received from people": "received-from-people",
  "Deposit, sender not stated": "deposit-unknown-sender",
  "Small sends to people (150 or less)": "small-sends",
  "Larger sends to people (over 150)": "larger-sends",
  "Bank transfers to people": "bank-transfers-people",
  "To my sister Urge (Awash)": "family-support",
  "Airtime & data": "airtime-data",
  "Packages for Kena": "packages",
  "Shop payment": "shop-payment",
  "Cash out (telebirr agent)": "cash-out-agent",
  "Debit, recipient not stated": "debit-unknown-recipient",
  "Service-fee payment": "service-fee",
  "Card issuance fee": "card-issuance-fee",
  "To my telebirr": "internal-transfer",
  "From my own account": "internal-transfer",
};

const ACCOUNT_DEFAULTS: Record<string, { account_type: "bank" | "wallet" | "cash"; color: string; sort_order: number }> = {
  CBE: { account_type: "bank", color: "#4a3aa7", sort_order: 10 },
  Siinqee: { account_type: "bank", color: "#eb6834", sort_order: 20 },
  telebirr: { account_type: "wallet", color: "#1baf7a", sort_order: 30 },
  Cash: { account_type: "cash", color: "#eda100", sort_order: 40 },
};

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const fileArg = args.find((a) => !a.startsWith("--"));
  if (!fileArg) {
    console.error("Usage: npx tsx scripts/import-finance-html.ts <path-to-money-flow.html> [--dry-run]");
    process.exit(1);
  }

  const filePath = path.resolve(fileArg);
  const html = await fs.readFile(filePath, "utf8");
  const match = html.match(/const D=(\{[^\n]+\});/);
  if (!match) {
    throw new Error("Could not find `const D={...};` data block in HTML file.");
  }

  const raw = JSON.parse(match[1]) as RawData;
  console.log(`Parsed ${raw.tx.length} transactions across accounts: ${Object.keys(raw.open).join(", ")}`);

  if (dryRun) {
    console.log("Dry run complete — no changes written to Supabase.");
    return;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.");
  }
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const accountIds = new Map<string, string>();
  const firstMonth = raw.tx[0]?.d?.slice(0, 7) ?? "2026-12";
  for (const [name, openingBalance] of Object.entries(raw.open)) {
    const meta = ACCOUNT_DEFAULTS[name] ?? { account_type: "bank" as const, color: "#2a78d6", sort_order: 100 };
    const saved = await upsertFinanceAccount(client, {
      slug: slugifyFinanceKey(name),
      name,
      account_type: meta.account_type,
      currency: "ETB",
      color: meta.color,
      opening_balance: openingBalance,
      opening_date: `${firstMonth}-01`,
      include_in_total: true,
      sort_order: meta.sort_order,
    });
    accountIds.set(name, saved.id);
    console.log(`Upserted account ${saved.name} (open: ${openingBalance})`);
  }

  const mapped = raw.tx.map((tx, idx) => {
    const accountId = accountIds.get(tx.a);
    if (!accountId) throw new Error(`Missing account mapping for ${tx.a}`);
    const transferName = tx.to || tx.frm || null;
    const isInternal = Boolean(tx.to || tx.frm);
    const catSlug = CAT_MAP[tx.cat ?? ""] ?? (isInternal ? "internal-transfer" : slugifyFinanceKey(tx.cat || "uncategorized"));
    const extRef = `html:${firstMonth}:${tx.a}:${tx.d}:${tx.t ?? "00:00"}:${tx.dir}:${tx.amt}:${tx.n ?? idx}`;

    return {
      account_id: accountId,
      tx_date: tx.d,
      tx_time: tx.t ?? null,
      direction: tx.dir,
      amount: tx.amt,
      fee: tx.fee ?? 0,
      fee_estimated: Boolean(tx.est),
      category_slug: catSlug,
      counterparty: tx.who ?? "",
      description: tx.pkg ?? "",
      reported_balance: typeof tx.bal === "number" ? tx.bal : null,
      transfer_account_id: transferName ? accountIds.get(transferName) ?? null : null,
      is_internal_transfer: isInternal,
      is_held: Boolean(tx.held),
      held_for: tx.held ? (tx.who ?? "Someone else") : "",
      pass_through_amount: tx.pass ?? 0,
      pass_through_for: tx.pass ? "Pass-through" : "",
      needs_review: catSlug === "debit-unknown-recipient",
      is_atm_cashout: false,
      tags: tx.awash ? ["awash"] : [],
      external_ref: extRef,
      source: "import" as const,
    };
  });

  const result = await bulkImportFinanceTransactions(client, mapped);
  console.log(`Import complete: ${result.imported} imported, ${result.skipped} skipped (already existed).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
