import type { Metadata } from "next";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import { loadFinanceWorkspace } from "../../lib/personal/financeStore";
import FinanceDashboard from "./components/FinanceDashboard";
import { HIDE_BALANCES_STORAGE_KEY } from "./components/balancePrivacy";
import "./finance.css";

/* Hide balances by default; only unmask before paint when user explicitly opted in. */
const restoreHideBalances = `try{if(localStorage.getItem(${JSON.stringify(HIDE_BALANCES_STORAGE_KEY)})!=="false")document.documentElement.dataset.financeHideBalances="true"}catch{document.documentElement.dataset.financeHideBalances="true"}`;

export const metadata: Metadata = {
  title: "Finance",
  robots: { index: false, follow: false },
};

export const revalidate = 0;
export const dynamic = "force-dynamic";

export default async function PersonalFinancePage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; account?: string }>;
}) {
  const client = await requirePersonalAdmin();
  const params = await searchParams;
  const month = typeof params.month === "string" ? params.month.trim() : undefined;
  const accountId = typeof params.account === "string" && params.account.trim() ? params.account.trim() : null;

  const data = await loadFinanceWorkspace(client, { month, accountId });
  const telegramBotConfigured = Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: restoreHideBalances }} />
      <FinanceDashboard {...data} telegramBotConfigured={telegramBotConfigured} />
    </>
  );
}
