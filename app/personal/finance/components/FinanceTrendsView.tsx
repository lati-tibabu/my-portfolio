"use client";

import { useState } from "react";
import { FiTrendingDown, FiTrendingUp } from "react-icons/fi";
import { formatMoney, formatMonthLabel } from "../../../lib/personal/financeModel";
import type { FinanceTrendsSummary } from "../../../lib/personal/financeUpgradesModel";
import { MASKED_AMOUNT, formatMaybeHidden } from "./balancePrivacy";

export default function FinanceTrendsView({
  currency,
  trends,
  hideBalances,
  onSelectMonth,
}: {
  currency: string;
  trends: FinanceTrendsSummary;
  hideBalances: boolean;
  onSelectMonth: (month: string) => void;
}) {
  const [range, setRange] = useState<6 | 12>(6);
  const points = range === 6 ? trends.points.slice(-6) : trends.points;

  const maxVal = Math.max(
    1,
    ...points.flatMap((p) => [p.money_in, p.money_out]),
  );

  return (
    <section className="space-y-6 mb-8" aria-label="Monthly trends">
      {/* Averages Strip */}
      <div className="pw-grid-stats">
        <div className="pw-card">
          <p className="pw-meta">Avg monthly in</p>
          <p className="pw-stat-value mt-1 fin-sensitive text-[var(--fin-in)]">
            {formatMaybeHidden(trends.avg_in, hideBalances)}
          </p>
        </div>
        <div className="pw-card">
          <p className="pw-meta">Avg monthly out</p>
          <p className="pw-stat-value mt-1 fin-sensitive">
            {formatMaybeHidden(trends.avg_out, hideBalances)}
          </p>
        </div>
        <div className="pw-card">
          <p className="pw-meta">Avg net / month</p>
          <p className="pw-stat-value mt-1 fin-sensitive">
            {hideBalances
              ? MASKED_AMOUNT
              : `${trends.avg_net >= 0 ? "+" : "−"}${formatMoney(Math.abs(trends.avg_net))}`}
          </p>
        </div>
        <div className="pw-card">
          <p className="pw-meta">Avg fees / month</p>
          <p className="pw-stat-value mt-1 fin-sensitive text-[var(--fin-fee)]">
            {formatMaybeHidden(trends.avg_fees, hideBalances)}
          </p>
        </div>
      </div>

      {/* Grouped Bar Chart */}
      <div className="pw-card">
        <div className="pw-section-head">
          <div>
            <h2 className="pw-section-title">Income vs. spending</h2>
            {trends.best_month && (
              <p className="pw-meta mt-0.5">
                Best net: <strong>{formatMonthLabel(trends.best_month)}</strong>
                {trends.highest_spend_month ? ` · Highest spend: ${formatMonthLabel(trends.highest_spend_month)}` : ""}
              </p>
            )}
          </div>
          <div className="fin-pills" role="group" aria-label="Trend window">
            <button type="button" className="fin-pill" aria-pressed={range === 6} onClick={() => setRange(6)}>
              6 mo
            </button>
            <button type="button" className="fin-pill" aria-pressed={range === 12} onClick={() => setRange(12)}>
              12 mo
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs pw-meta mb-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="fin-dot" style={{ background: "#1baf7a" }} /> Money in
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="fin-dot" style={{ background: "#eb6834" }} /> Money out
          </span>
        </div>

        <div className="grid gap-2 items-end" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
          {points.map((p) => {
            const inPct = Math.round((p.money_in / maxVal) * 100);
            const outPct = Math.round((p.money_out / maxVal) * 100);
            return (
              <button
                key={p.month}
                type="button"
                className="group flex flex-col items-center gap-1.5 text-center rounded-lg p-1 hover:bg-[var(--cd-surface-high)] transition"
                onClick={() => onSelectMonth(p.month)}
                title={`${p.full_label}: In ${hideBalances ? MASKED_AMOUNT : formatMoney(p.money_in, currency, true)} · Out ${hideBalances ? MASKED_AMOUNT : formatMoney(p.money_out, currency, true)}`}
              >
                <div className="w-full h-36 flex items-end justify-center gap-1 px-0.5">
                  <span
                    className="w-1/2 max-w-[18px] rounded-t-md transition-all"
                    style={{ height: `${Math.max(p.money_in > 0 ? 4 : 0, inPct)}%`, background: "#1baf7a" }}
                  />
                  <span
                    className="w-1/2 max-w-[18px] rounded-t-md transition-all"
                    style={{ height: `${Math.max(p.money_out > 0 ? 4 : 0, outPct)}%`, background: "#eb6834" }}
                  />
                </div>
                <span className="text-[11px] font-medium pw-meta group-hover:text-[var(--cd-on-surface)]">{p.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Breakdown Table */}
      <div className="pw-card">
        <div className="pw-section-head">
          <h2 className="pw-section-title">Month-by-month breakdown</h2>
          <span className="pw-meta">Click a month to inspect</span>
        </div>
        <div className="overflow-x-auto">
          <table className="fin-ledger-table w-full text-sm">
            <thead>
              <tr>
                <th>Month</th>
                <th className="fin-num">In</th>
                <th className="fin-num">Out</th>
                <th className="fin-num">Net</th>
                <th className="fin-num">Fees</th>
                <th className="fin-num">Savings rate</th>
                <th className="fin-num">Txs</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.month} className="cursor-pointer" onClick={() => onSelectMonth(p.month)}>
                  <td className="font-medium">{p.full_label}</td>
                  <td className="fin-num fin-amt-in fin-sensitive">{formatMaybeHidden(p.money_in, hideBalances)}</td>
                  <td className="fin-num fin-amt-out fin-sensitive">{formatMaybeHidden(p.money_out, hideBalances)}</td>
                  <td className="fin-num fin-sensitive">
                    {hideBalances
                      ? MASKED_AMOUNT
                      : `${p.net >= 0 ? "+" : "−"}${formatMoney(Math.abs(p.net))}`}
                  </td>
                  <td className="fin-num fin-amt-fee fin-sensitive">{formatMaybeHidden(p.fees, hideBalances)}</td>
                  <td className="fin-num">
                    {p.savings_rate === null ? (
                      <span className="pw-meta">—</span>
                    ) : (
                      <span className={`inline-flex items-center gap-1 ${p.savings_rate >= 0 ? "text-[var(--fin-in)]" : "text-[var(--fin-fee)]"}`}>
                        {p.savings_rate >= 0 ? <FiTrendingUp size={13} aria-hidden="true" /> : <FiTrendingDown size={13} aria-hidden="true" />}
                        {p.savings_rate.toFixed(0)}%
                      </span>
                    )}
                  </td>
                  <td className="fin-num pw-meta">{p.tx_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
