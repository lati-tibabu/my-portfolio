import type { Metadata } from "next";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import { loadFinanceWorkspace } from "../../lib/personal/financeStore";
import FinanceDashboard from "./components/FinanceDashboard";
import "./finance.css";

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

  return <FinanceDashboard {...data} />;
}
