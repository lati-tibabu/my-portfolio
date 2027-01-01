"use client";

import { useEffect, useRef, useState } from "react";
import {
  formatMoney,
  monthBounds,
  type FinanceAccountSummary,
  type FinanceAnalytics,
  type FlowNode,
  type RankedRow,
} from "../../../lib/personal/financeModel";
import { MASKED_AMOUNT, MASKED_SHORT, MASKED_TINY, formatMaybeHidden } from "./balancePrivacy";

type TipState = { x: number; y: number; title: string; lines: string[] } | null;

function useContainerWidth<T extends HTMLElement>(fallback = 680) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0) setWidth(el.clientWidth);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

export function FinanceTooltip({ tip }: { tip: TipState }) {
  if (!tip) return null;
  const maxLeft = typeof window !== "undefined" ? Math.max(8, window.innerWidth - 252) : tip.x;
  const left = Math.max(8, Math.min(tip.x + 12, maxLeft));
  const top = Math.max(8, tip.y - 12);
  return (
    <div className="fin-tip" style={{ left, top, transform: "translateY(-100%)" }} role="status">
      <strong>{tip.title}</strong>
      {tip.lines.map((line, i) => (
        <div key={i}>{line}</div>
      ))}
    </div>
  );
}

/** Interactive SVG showing how accounts connect to each other and to external outflow. */
export function AccountMapChart({
  analytics,
  onSelectAccount,
  hideBalances = false,
}: {
  analytics: FinanceAnalytics;
  onSelectAccount: (accountId: string | null) => void;
  hideBalances?: boolean;
}) {
  const [wrapRef, width] = useContainerWidth<HTMLDivElement>(680);
  const [tip, setTip] = useState<TipState>(null);

  const accounts = analytics.accounts.filter((a) => a.include_in_total || a.id === analytics.selected_account_id);
  if (!accounts.length) {
    return <p className="pw-empty">No accounts yet</p>;
  }

  const height = Math.max(270, accounts.length > 4 ? 320 : 280);
  const boxW = Math.min(138, Math.max(96, width * 0.24));
  const boxH = 52;
  const outPos: [number, number] = [width / 2, height - 38];

  // Position accounts in a clean top arc / hub layout so transfer lines stay crisp.
  const positions = new Map<string, [number, number]>();
  const walletIndex = accounts.findIndex((a) => a.account_type === "wallet");
  const mainHubId = walletIndex >= 0 ? accounts[walletIndex].id : null;
  const topAccounts = mainHubId ? accounts.filter((a) => a.id !== mainHubId) : accounts;

  if (mainHubId) {
    positions.set(mainHubId, [width / 2, height * 0.54]);
  }
  topAccounts.forEach((acct, idx) => {
    const ratio = topAccounts.length === 1 ? 0.5 : (idx + 0.5) / topAccounts.length;
    const x = Math.max(boxW / 2 + 8, Math.min(width - boxW / 2 - 8, width * (0.1 + ratio * 0.8)));
    const y = topAccounts.length > 2 && idx === 1 ? 58 : 48;
    positions.set(acct.id, [x, y]);
  });

  const extMap = new Map(analytics.external_out_by_account.map((e) => [e.account_id, e.amount]));
  const totalOut = analytics.external_out_by_account.reduce((s, e) => s + e.amount, 0);

  return (
    <div ref={wrapRef} className="fin-chart-wrap">
      <svg className="fin-svg" viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-label="Transfers between accounts">
        {/* Internal transfer curves */}
        {analytics.transfer_edges.map((edge) => {
          const from = positions.get(edge.from_account_id);
          const to = positions.get(edge.to_account_id);
          if (!from || !to) return null;
          const mx = (from[0] + to[0]) / 2;
          const my = (from[1] + to[1]) / 2;
          const d = `M${from[0]},${from[1]} Q${mx},${my - 18} ${to[0]},${to[1]}`;
          const strokeW = Math.max(2.5, Math.min(18, Math.sqrt(edge.amount) / 14));
          return (
            <g
              key={`${edge.from_account_id}-${edge.to_account_id}`}
              onPointerMove={(e) =>
                setTip({
                  x: e.clientX,
                  y: e.clientY,
                  title: `${edge.from_name} → ${edge.to_name}`,
                  lines: [
                    `${analytics.currency} ${formatMaybeHidden(edge.amount, hideBalances)}`,
                    `${edge.count} transfer${edge.count === 1 ? "" : "s"}`,
                  ],
                })
              }
              onPointerLeave={() => setTip(null)}
            >
              <path d={d} fill="none" stroke={edge.color} strokeWidth={strokeW} strokeOpacity={0.32} />
              <path d={d} className="fin-flow-dash" stroke={edge.color} strokeWidth={Math.min(strokeW, 3.5)} />
              <text x={mx} y={my - 14} textAnchor="middle" className="fin-muted-svg fin-sensitive">
                {hideBalances ? MASKED_SHORT : formatMoney(edge.amount)}
              </text>
            </g>
          );
        })}

        {/* External outflow curves */}
        {accounts.map((acct, i) => {
          const from = positions.get(acct.id);
          const amt = extMap.get(acct.id) ?? 0;
          if (!from || amt <= 0) return null;
          const curveBias =
            acct.id === mainHubId ? 0 : from[0] < width / 2 ? -Math.min(90, width * 0.16) : from[0] > width / 2 ? Math.min(90, width * 0.16) : (i % 2 === 0 ? -40 : 40);
          const cx = (from[0] + outPos[0]) / 2 + curveBias;
          const cy = (from[1] + outPos[1]) / 2;
          const d = `M${from[0]},${from[1]} Q${cx},${cy} ${outPos[0]},${outPos[1]}`;
          const strokeW = Math.max(2, Math.min(18, Math.sqrt(amt) / 14));
          return (
            <g
              key={`ext-${acct.id}`}
              onPointerMove={(e) =>
                setTip({
                  x: e.clientX,
                  y: e.clientY,
                  title: `${acct.name} → Outside`,
                  lines: [`${analytics.currency} ${formatMaybeHidden(amt, hideBalances)}`],
                })
              }
              onPointerLeave={() => setTip(null)}
            >
              <path d={d} fill="none" stroke={acct.color} strokeWidth={strokeW} strokeOpacity={0.28} />
              <path d={d} className="fin-flow-dash" stroke={acct.color} strokeWidth={Math.min(strokeW, 3)} />
            </g>
          );
        })}

        {/* Account nodes */}
        {accounts.map((acct) => {
          const pos = positions.get(acct.id);
          if (!pos) return null;
          const active = analytics.selected_account_id === acct.id;
          return (
            <g
              key={acct.id}
              transform={`translate(${pos[0] - boxW / 2}, ${pos[1] - boxH / 2})`}
              style={{ cursor: "pointer" }}
              role="button"
              tabIndex={0}
              aria-label={
                hideBalances
                  ? `Focus on ${acct.name}, balance hidden`
                  : `Focus on ${acct.name}, balance ${formatMoney(acct.current_balance)}`
              }
              onClick={() => onSelectAccount(active ? null : acct.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectAccount(active ? null : acct.id);
                }
              }}
            >
              <rect
                width={boxW}
                height={boxH}
                rx={12}
                fill="var(--cd-surface-lowest)"
                stroke={acct.color}
                strokeWidth={active ? 4 : 2}
              />
              <text x={boxW / 2} y={21} textAnchor="middle" fontWeight={700}>
                {acct.name.length > 13 ? `${acct.name.slice(0, 12)}…` : acct.name}
              </text>
              <text x={boxW / 2} y={39} textAnchor="middle" className="fin-muted-svg fin-sensitive">
                {hideBalances ? MASKED_SHORT : formatMoney(acct.current_balance)}
              </text>
            </g>
          );
        })}

        {/* Gone outside node */}
        <g transform={`translate(${outPos[0] - boxW / 2}, ${outPos[1] - 24})`}>
          <rect width={boxW} height={48} rx={12} fill="var(--cd-surface-container)" stroke="var(--cd-outline)" strokeWidth={1.5} strokeDasharray="4 3" />
          <text x={boxW / 2} y={20} textAnchor="middle" fontWeight={600}>
            Gone outside
          </text>
          <text x={boxW / 2} y={37} textAnchor="middle" className="fin-muted-svg fin-sensitive">
            {hideBalances ? MASKED_SHORT : formatMoney(totalOut)}
          </text>
        </g>
      </svg>
      <FinanceTooltip tip={tip} />
    </div>
  );
}

/** Sankey flow diagram: left sources -> central pool -> right destinations & closing balances. */
export function MoneyFlowSankey({
  analytics,
  onFilterCategory,
  hideBalances = false,
}: {
  analytics: FinanceAnalytics;
  onFilterCategory: (categorySlug: string) => void;
  hideBalances?: boolean;
}) {
  const [wrapRef, width] = useContainerWidth<HTMLDivElement>(720);
  const [tip, setTip] = useState<TipState>(null);

  const left = analytics.flow_left;
  const right = analytics.flow_right;
  if (!left.length && !right.length) {
    return <p className="pw-empty">No activity in this period</p>;
  }

  const total = analytics.flow_total || 1;
  const scale = 320 / total;
  const slot = (node: FlowNode) => Math.max(node.value * scale, 34) + 7;
  const height = Math.max(left.reduce((s, n) => s + slot(n), 0), right.reduce((s, n) => s + slot(n), 0), 340);
  const compact = width < 520;
  const labW = compact ? Math.min(132, width * 0.36) : Math.min(220, width * 0.34);
  const x1 = labW;
  const x2 = width - labW - 10;
  const mid = (x1 + x2) / 2;
  const th = Math.max(8, total * scale);
  const top = (height - th) / 2;

  const shorten = (label: string) => {
    const maxChars = Math.max(10, Math.floor((labW - 10) / 7.1));
    return label.length > maxChars ? `${label.slice(0, maxChars - 1)}…` : label;
  };

  const renderSide = (nodes: FlowNode[], isLeft: boolean) => {
    const used = nodes.reduce((s, n) => s + slot(n), 0);
    const gap = nodes.length ? (height - used) / nodes.length : 0;
    let y = gap / 2;
    let my = top;

    return nodes.map((node) => {
      const mh = Math.max(1, node.value * scale);
      const h = Math.max(mh, 2);
      const sl = slot(node);
      const ny = y + (sl - h) / 2;
      const cy = y + sl / 2;
      const xa = isLeft ? x1 + 10 : mid + 5;
      const xb = isLeft ? mid - 5 : x2;
      const ya = isLeft ? ny : my;
      const yb = isLeft ? my : ny;
      const ha = isLeft ? h : mh;
      const hb = isLeft ? mh : h;
      const cx = (xa + xb) / 2;
      const tx = isLeft ? x1 - 7 : x2 + 17;
      const anchor = isLeft ? "end" : "start";
      const clickable = !isLeft && Boolean(node.category_slug);

      const areaD = `M${xa},${ya} C${cx},${ya} ${cx},${yb} ${xb},${yb} V${yb + hb} C${cx},${yb + hb} ${cx},${ya + ha} ${xa},${ya + ha} Z`;
      const midD = `M${xa},${ya + ha / 2} C${cx},${ya + ha / 2} ${cx},${yb + hb / 2} ${xb},${yb + hb / 2}`;

      y += sl + gap;
      my += mh;

      return (
        <g
          key={`${isLeft ? "L" : "R"}-${node.key}`}
          style={{ cursor: clickable ? "pointer" : "default" }}
          onClick={clickable && node.category_slug ? () => onFilterCategory(node.category_slug!) : undefined}
          onPointerMove={(e) =>
            setTip({
              x: e.clientX,
              y: e.clientY,
              title: node.label,
              lines: [
                `${analytics.currency} ${formatMaybeHidden(node.value, hideBalances)}`,
                `${((node.value / total) * 100).toFixed(1)}%`,
              ],
            })
          }
          onPointerLeave={() => setTip(null)}
        >
          <path d={areaD} fill={node.color} fillOpacity={0.28} />
          <path d={midD} className="fin-flow-dash" stroke={node.color} strokeWidth={Math.min(3, Math.max(1, mh / 6))} />
          <rect x={isLeft ? x1 : x2} y={ny} width={10} height={h} rx={2.5} fill={node.color} />
          <text x={tx} y={cy - 2} textAnchor={anchor} fontWeight={500}>
            {shorten(node.label)}
          </text>
          <text x={tx} y={cy + 13} textAnchor={anchor} className="fin-muted-svg fin-sensitive">
            {hideBalances ? MASKED_SHORT : formatMoney(node.value)}
          </text>
        </g>
      );
    });
  };

  return (
    <div ref={wrapRef} className="fin-chart-wrap">
      <svg className="fin-svg" viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-label="Money flow diagram">
        {renderSide(left, true)}
        {renderSide(right, false)}
        <rect x={mid - 5} y={top} width={10} height={th} rx={3} fill="var(--cd-on-surface)" />
      </svg>
      <FinanceTooltip tip={tip} />
    </div>
  );
}

/** Proportional horizontal bar list with click-to-filter. */
export function RankedBarList({
  rows,
  currency = "ETB",
  emptyText = "Nothing here yet.",
  onSelect,
  hideBalances = false,
}: {
  rows: RankedRow[];
  currency?: string;
  emptyText?: string;
  onSelect?: (row: RankedRow) => void;
  hideBalances?: boolean;
}) {
  if (!rows.length) return <p className="text-sm text-[var(--cd-on-surface-variant)]">{emptyText}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="fin-bars">
      {rows.map((row) => {
        const inner = (
          <>
            <span className="fin-bar-label">
              <span className="fin-bar-name">
                {row.label}
                <span className="fin-bar-count">
                  {row.count}× · {row.pct.toFixed(1)}%
                </span>
              </span>
              <span className="fin-bar-val fin-sensitive">
                {currency} {formatMaybeHidden(row.value, hideBalances)}
              </span>
            </span>
            <span className="fin-bar-track">
              <span className="fin-bar-fill" style={{ width: `${Math.max(2, (row.value / max) * 100)}%`, background: row.color }} />
            </span>
          </>
        );
        return onSelect ? (
          <button key={row.key} type="button" className="fin-bar-row" onClick={() => onSelect(row)}>
            {inner}
          </button>
        ) : (
          <div key={row.key} className="fin-bar-row fin-bar-row-static">
            {inner}
          </div>
        );
      })}
    </div>
  );
}

/** Mon–Sun spending intensity heatmap for the active month. */
export function SpendingCalendar({
  month,
  dailyOut,
  dailyIn,
  selectedDay,
  onSelectDay,
  hideBalances = false,
}: {
  month: string;
  dailyOut: Record<string, number>;
  dailyIn: Record<string, number>;
  selectedDay: string | null;
  onSelectDay: (day: string | null) => void;
  hideBalances?: boolean;
}) {
  if (month === "all" || !/^\d{4}-\d{2}$/.test(month)) {
    return <p className="text-sm text-[var(--cd-on-surface-variant)]">Select a month</p>;
  }

  const { days } = monthBounds(month);
  const [year, mon] = month.split("-").map(Number);
  const firstWeekday = (new Date(Date.UTC(year, mon - 1, 1)).getUTCDay() + 6) % 7; // Mon=0
  const max = Math.max(1, ...Object.values(dailyOut));
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  const compact = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v)));

  return (
    <div className="fin-cal-grid">
      {weekdays.map((d) => (
        <span key={d} className="fin-cal-head">
          {d}
        </span>
      ))}
      {Array.from({ length: firstWeekday }).map((_, i) => (
        <span key={`pad-${i}`} aria-hidden="true" />
      ))}
      {Array.from({ length: days }).map((_, idx) => {
        const dayNum = idx + 1;
        const iso = `${month}-${String(dayNum).padStart(2, "0")}`;
        const out = dailyOut[iso] ?? 0;
        const inc = dailyIn[iso] ?? 0;
        const heat = out > 0 ? Math.min(58, Math.round(10 + Math.sqrt(out / max) * 48)) : 0;
        const active = selectedDay === iso;
        return (
          <button
            key={iso}
            type="button"
            className="fin-cal-day"
            style={{ "--heat": `${heat}%` } as React.CSSProperties}
            aria-pressed={active}
            aria-label={
              hideBalances
                ? `${iso}: amounts hidden`
                : `${iso}: out ${formatMoney(out)}, in ${formatMoney(inc)}`
            }
            onClick={() => onSelectDay(active ? null : iso)}
          >
            <span className="fin-cal-num">{dayNum}</span>
            <span className="fin-cal-amt fin-sensitive">
              {out > 0 ? (hideBalances ? MASKED_TINY : compact(out)) : inc > 0 ? (hideBalances ? `+${MASKED_TINY}` : `+${compact(inc)}`) : "·"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Step-line balance chart per account with hover/tap tooltip. */
export function AccountBalanceSparkline({
  account,
  month,
  hideBalances = false,
}: {
  account: FinanceAccountSummary;
  month: string;
  hideBalances?: boolean;
}) {
  const [wrapRef, width] = useContainerWidth<HTMLDivElement>(640);
  const [tip, setTip] = useState<TipState>(null);

  const height = 132;
  const pts = account.history;
  const maxVal = Math.max(1, account.period_opening, ...pts.map((p) => p.balance));
  const minVal = Math.min(0, account.period_opening, ...pts.map((p) => p.balance));
  const range = Math.max(1, maxVal - minVal);
  const padTop = 18;
  const padBot = 24;
  const plotH = height - padTop - padBot;

  const isMonth = /^\d{4}-\d{2}$/.test(month);
  const totalDays = isMonth ? monthBounds(month).days : Math.max(1, pts.length);

  const xOf = (idx: number, dateStr: string, timeStr: string | null) => {
    if (isMonth) {
      const day = Number(dateStr.slice(8, 10)) - 1;
      const hour = timeStr ? Number(timeStr.slice(0, 2)) : 12;
      return Math.max(0, Math.min(width, ((day + hour / 24) / totalDays) * width));
    }
    return ((idx + 1) / (totalDays + 1)) * width;
  };
  const yOf = (val: number) => padTop + plotH - ((val - minVal) / range) * plotH;

  let path = `M0,${yOf(account.period_opening)}`;
  pts.forEach((p, idx) => {
    const x = xOf(idx, p.tx_date, p.tx_time);
    path += ` H${x} V${yOf(p.balance)}`;
  });
  path += ` H${width}`;
  const area = `${path} V${padTop + plotH} H0 Z`;

  return (
    <div className="pw-card">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="fin-dot" style={{ background: account.color }} />
          <h3 className="font-semibold text-[0.96rem]">{account.name}</h3>
        </div>
        <p className="pw-meta">
          <span className="fin-sensitive">{formatMaybeHidden(account.period_opening, hideBalances)}</span> →{" "}
          <strong className="fin-sensitive">{formatMaybeHidden(account.current_balance, hideBalances)}</strong>{" "}
          {account.last_balance_date ? `· as of ${account.last_balance_date}` : ""}
        </p>
      </div>
      <div ref={wrapRef} className="fin-chart-wrap">
        <svg className="fin-svg" viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-label={`${account.name} balance history`}>
          <path d={area} fill={account.color} fillOpacity={0.12} />
          <path d={path} fill="none" stroke={account.color} strokeWidth={2.2} />
          {pts.map((p, idx) => {
            const x = xOf(idx, p.tx_date, p.tx_time);
            const y = yOf(p.balance);
            return (
              <circle
                key={p.tx_id}
                cx={x}
                cy={y}
                r={8}
                fill="transparent"
                onPointerMove={(e) =>
                  setTip({
                    x: e.clientX,
                    y: e.clientY,
                    title: `${p.tx_date}${p.tx_time ? ` ${p.tx_time}` : ""}`,
                    lines: [
                      p.counterparty,
                      hideBalances
                        ? MASKED_AMOUNT
                        : `${p.delta >= 0 ? "+" : "−"}${formatMoney(Math.abs(p.delta))}`,
                      `Balance: ${formatMaybeHidden(p.balance, hideBalances)}${p.reported ? " (reported)" : ""}`,
                    ],
                  })
                }
                onPointerLeave={() => setTip(null)}
              />
            );
          })}
          <text x={width} y={12} textAnchor="end" className="fin-muted-svg fin-sensitive">
            peak {hideBalances ? MASKED_SHORT : formatMoney(maxVal)}
          </text>
          {isMonth &&
            [1, 8, 15, 22, Math.min(29, totalDays)].map((d) => (
              <text key={d} x={((d - 1) / totalDays) * width} y={height - 6} className="fin-muted-svg">
                {d}
              </text>
            ))}
        </svg>
        <FinanceTooltip tip={tip} />
      </div>
    </div>
  );
}
