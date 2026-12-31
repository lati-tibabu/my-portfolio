import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

// Point the local app at a disposable Supabase project with the finance migration applied.
const baseURL = process.env.FINANCE_E2E_URL ?? "http://127.0.0.1:3000";
test.use({ baseURL });
test.setTimeout(120_000);

test("signed-out visitors cannot open the finance workspace", async ({ page }) => {
  await page.goto("/personal/finance");
  await expect(page.getByText(/error 404 · page not found/i)).toBeVisible();
  await expect(page.getByRole("button", { name: "Money out", exact: true })).toHaveCount(0);
});

async function openFinanceAsAdmin(page: Page) {
  const email = process.env.FINANCE_E2E_EMAIL;
  const password = process.env.FINANCE_E2E_PASSWORD;
  if (!email || !password) throw new Error("Set FINANCE_E2E_EMAIL and FINANCE_E2E_PASSWORD for a disposable admin.");
  await page.goto("/admin");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeHidden();
  await page.goto("/personal/finance?month=all");
}

test("an admin can record, reload, edit and delete an expense", async ({ page }) => {
  await openFinanceAsAdmin(page);
  const payee = `E2E-${randomUUID()}`;
  await page.getByRole("button", { name: "Money out", exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("More details", { exact: true }).click();
  const balanceInput = dialog.locator('[name="reported_balance"]');
  await expect(balanceInput).toHaveCount(0);
  await dialog.locator('[name="amount"]').fill("125.50");
  await dialog.locator('[name="counterparty"]').fill(payee);
  await dialog.getByRole("button", { name: "Save money out" }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await page.getByRole("tab", { name: "Transactions" }).click();
  await page.getByRole("searchbox", { name: "Search transactions" }).fill(payee);
  const row = page.getByRole("row").filter({ hasText: payee });
  await expect(row).toContainText("−125.50");
  await row.click();
  await expect(dialog.getByText("Balance calculated automatically")).toBeVisible();
  await expect(balanceInput).toHaveCount(0);
  await dialog.getByRole("button", { name: "Edit balance" }).click();
  await balanceInput.fill("0");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await page.getByRole("tab", { name: "Transactions" }).click();
  await page.getByRole("searchbox", { name: "Search transactions" }).fill(payee);
  await row.click();
  await expect(dialog.getByText("Balance override · 0.00")).toBeVisible();
  await expect(balanceInput).toHaveCount(0);
  await dialog.getByRole("button", { name: "Edit balance" }).click();
  await balanceInput.clear();
  await dialog.locator('[name="amount"]').fill("150");
  await dialog.getByRole("button", { name: /save/i }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await page.getByRole("tab", { name: "Transactions" }).click();
  await page.getByRole("searchbox", { name: "Search transactions" }).fill(payee);
  await expect(row).toContainText("−150.00");
  await row.click();
  await expect(dialog.getByText("Balance calculated automatically")).toBeVisible();
  page.once("dialog", confirmation => confirmation.accept());
  await dialog.getByRole("button", { name: "Delete transaction" }).click();
  await expect(row).toHaveCount(0);
  await page.reload();
  await page.getByRole("tab", { name: "Transactions" }).click();
  await page.getByRole("searchbox", { name: "Search transactions" }).fill(payee);
  await expect(row).toHaveCount(0);
});

test("a transfer stays balanced through creation, editing and deletion", async ({ page }) => {
  await openFinanceAsAdmin(page);
  const reference = `Transfer-${randomUUID()}`;
  const balance = page.locator(".fin-hero-amount");
  const before = await balance.innerText();
  await page.getByRole("button", { name: "Transfer", exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('[name="amount"]').fill("35.25");
  await dialog.locator('[name="description"]').fill(reference);
  await dialog.getByRole("button", { name: "Save transfer" }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await page.getByRole("tab", { name: "Transactions" }).click();
  await page.getByRole("searchbox", { name: "Search transactions" }).fill(reference);
  const rows = page.getByRole("table").getByRole("row").filter({ hasText: "Own move" });
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: "+35.25" })).toHaveCount(1);
  await expect(rows.filter({ hasText: "−35.25" })).toHaveCount(1);
  await expect(balance).toHaveText(before);
  await rows.filter({ hasText: "−35.25" }).click();
  await dialog.locator('[name="amount"]').fill("40");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await page.getByRole("tab", { name: "Transactions" }).click();
  await page.getByRole("searchbox", { name: "Search transactions" }).fill(reference);
  await expect(rows.filter({ hasText: "−40.00" })).toHaveCount(1);
  await expect.soft(rows.filter({ hasText: "+40.00" })).toHaveCount(1);
  // A fee-free move between owned accounts must conserve the combined balance.
  await expect.soft(balance).toHaveText(before);
  await rows.first().click();
  page.once("dialog", confirmation => confirmation.accept());
  await dialog.getByRole("button", { name: "Delete transaction" }).click();
  await expect(rows).toHaveCount(0);
});
