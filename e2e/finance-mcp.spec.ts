import { expect, test } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("MCP calculates cash flow and distinguishes missing balances from zero", async () => {
  const url = process.env.FINANCE_E2E_SUPABASE_URL;
  const key = process.env.FINANCE_E2E_SERVICE_ROLE_KEY;
  test.skip(!url || !key, "Requires a disposable local Supabase instance");
  if (!url || !key || !["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
    throw new Error("Use local Supabase for finance MCP tests.");
  }
  const client = new Client({ name: "finance-e2e", version: "1" });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "tsx", "scripts/mcp-server.ts"],
    env: { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key },
  }));
  async function call(name: string, args: Record<string, unknown>) {
    const result = await client.callTool({ name, arguments: args });
    const [content] = result.content as { text: string }[];
    expect(result.isError, content.text).toBeFalsy();
    return JSON.parse(content.text);
  }

  const ids: string[] = [];
  const account = "cash";
  const summary = () => call("get_finance_summary", { account, month: "all" });
  async function record(fields: Record<string, unknown>) {
    const { transaction } = await call("record_finance_transaction", {
      account, tx_date: new Date().toISOString().slice(0, 10), ...fields,
    });
    ids.push(transaction.id);
    expect(transaction.source).toBe("mcp");
    return transaction;
  }

  try {
    const before = await summary();
    const income = await record({ direction: "in", amount: 200, tx_time: "10:00" });
    expect.soft(income.reported_balance).toBeNull();
    const expense = await record({ direction: "out", amount: 40, fee: 2, tx_time: "11:00" });
    expect.soft(expense.reported_balance).toBeNull();
    expect.soft((await summary()).total_balance).toBeCloseTo(before.total_balance + 158);
    const zero = await call("update_finance_transaction", {
      id: expense.id, changes: { reported_balance: 0 },
    });
    expect.soft(zero.reported_balance).toBe(0);
    const cleared = await call("update_finance_transaction", {
      id: expense.id, changes: { reported_balance: null },
    });
    expect.soft(cleared.reported_balance).toBeNull();
    expect.soft((await summary()).total_balance).toBeCloseTo(before.total_balance + 158);
  } finally {
    try {
      await Promise.all(ids.map(id => call("delete_finance_transaction", { id })));
    } finally {
      await client.close();
    }
  }
});
