import { jsPDF } from "jspdf";
import {
  effectiveCategorySlug,
  formatMoney,
  formatMonthLabel,
  type FinanceAccount,
  type FinanceAnalytics,
  type FinanceCategory,
  type FinanceTransaction,
} from "./financeModel";
import type { FinancePlanningSummary } from "./financePlanningModel";
import type { FinanceReceivablesSummary } from "./financeReceivablesModel";
import type { FinancePayablesSummary, FinanceTrendsSummary } from "./financeUpgradesModel";
import type { DailyExpensesSummary } from "./financeDailyModel";

export type FinanceReportSections = {
  summary: boolean;
  accounts: boolean;
  categoriesAndPeople: boolean;
  trends: boolean;
  daily: boolean;
  fees: boolean;
  planningAndGoals: boolean;
  owed: boolean;
  ledger: boolean;
};

export type FinanceReportInput = {
  title: string;
  subtitle?: string;
  analytics: FinanceAnalytics;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  transactions: FinanceTransaction[];
  planning: FinancePlanningSummary;
  receivables: FinanceReceivablesSummary;
  payables: FinancePayablesSummary;
  trends: FinanceTrendsSummary;
  daily: DailyExpensesSummary;
  hideBalances?: boolean;
  sections: FinanceReportSections;
};

type Rgb = [number, number, number];

// A4 dimensions in points (72 pt = 1 inch)
const PW = 595.28;
const PH = 841.89;
const MX = 38;
const MT = 42;
const MB = 42;
const CW = PW - MX * 2;

// Exact Personal Finance palette
const INK: Rgb = [23, 23, 23];
const PANEL: Rgb = [23, 23, 23];
const BODY: Rgb = [52, 52, 52];
const MUTED: Rgb = [118, 118, 118];
const BORDER: Rgb = [224, 224, 224];
const SURFACE_SOFT: Rgb = [247, 247, 248];
const WHITE: Rgb = [255, 255, 255];

const GREEN: Rgb = [27, 175, 122];
const GREEN_TEXT: Rgb = [18, 133, 92];
const ORANGE: Rgb = [235, 104, 52];
const ORANGE_TEXT: Rgb = [196, 77, 29];
const RED: Rgb = [227, 73, 72];
const RED_TEXT: Rgb = [190, 48, 47];
const BLUE: Rgb = [57, 135, 229];
const AMBER: Rgb = [217, 145, 0];
const VIOLET: Rgb = [124, 58, 237];

function hexToRgb(hex: string | undefined, fallback: Rgb = BLUE): Rgb {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return fallback;
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function pdfSafe(value: string): string {
  const replaced = String(value ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, " -- ")
    .replace(/\u2013/g, "-")
    .replace(/\u2212/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u2192\u279C]/g, "->")
    .replace(/\u00B7/g, " · ")
    .replace(/\u00A0/g, " ");
  let out = "";
  for (const ch of replaced) {
    const code = ch.codePointAt(0) ?? 32;
    if ((code >= 32 && code <= 126) || (code >= 160 && code <= 255) || code === 0x2022) {
      out += ch;
    } else {
      out += " ";
    }
  }
  return out.replace(/\s+/g, " ").trim();
}

function truncate(doc: jsPDF, text: string, maxWidth: number): string {
  const clean = pdfSafe(text);
  if (doc.getTextWidth(clean) <= maxWidth) return clean;
  let lo = 0;
  let hi = clean.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (doc.getTextWidth(`${clean.slice(0, mid)}...`) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? `${clean.slice(0, lo)}...` : "";
}

function moneyText(amount: number, hidden: boolean, currency = "", signed = false): string {
  if (hidden) return currency ? `${currency} ******` : "******";
  const prefix = signed ? (amount >= 0 ? "+" : "-") : "";
  const body = formatMoney(signed ? Math.abs(amount) : amount);
  return currency ? `${prefix}${currency} ${body}` : `${prefix}${body}`;
}

export function buildFinanceReportPdf(input: FinanceReportInput): jsPDF {
  const {
    analytics,
    accounts,
    categories,
    transactions,
    planning,
    receivables,
    payables,
    trends,
    daily,
    sections,
  } = input;
  const hidden = Boolean(input.hideBalances);
  const currency = analytics.currency || "ETB";
  const periodLabel = formatMonthLabel(analytics.month);
  const selectedAcct = analytics.selected_account_id
    ? accounts.find((a) => a.id === analytics.selected_account_id)
    : null;
  const scopeLabel = selectedAcct ? selectedAcct.name : "All accounts";
  const generatedLabel = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
    compress: true,
  });

  const acctMap = new Map(accounts.map((a) => [a.id, a]));
  const catMap = new Map(categories.map((c) => [c.slug, c]));

  let y = MT;
  let isFirstPage = true;

  const setFill = (c: Rgb) => doc.setFillColor(c[0], c[1], c[2]);
  const setStroke = (c: Rgb) => doc.setDrawColor(c[0], c[1], c[2]);
  const setText = (c: Rgb) => doc.setTextColor(c[0], c[1], c[2]);

  const drawRunningHeader = () => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    setText(INK);
    doc.text(pdfSafe(input.title), MX, 26);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    setText(MUTED);
    doc.text(pdfSafe(`${periodLabel} · ${scopeLabel}`), PW - MX, 26, { align: "right" });

    setStroke(BORDER);
    doc.setLineWidth(0.5);
    doc.line(MX, 33, PW - MX, 33);
  };

  const addPage = () => {
    doc.addPage("a4", "portrait");
    isFirstPage = false;
    drawRunningHeader();
    y = MT + 6;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > PH - MB) {
      addPage();
    }
  };

  const sectionHeading = (kicker: string, title: string, rightText?: string) => {
    ensureSpace(34);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    setText(MUTED);
    doc.text(pdfSafe(kicker.toUpperCase()), MX, y + 6);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12.5);
    setText(INK);
    doc.text(pdfSafe(title), MX, y + 20);

    if (rightText) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      setText(MUTED);
      doc.text(pdfSafe(rightText), PW - MX, y + 20, { align: "right" });
    }
    setStroke(BORDER);
    doc.setLineWidth(0.6);
    doc.line(MX, y + 25, PW - MX, y + 25);
    y += 34;
  };

  // =========================================================================
  // 1. EXECUTIVE HERO BANNER
  // =========================================================================
  if (sections.summary) {
    const heroH = 186;
    setFill(PANEL);
    doc.roundedRect(MX, y, CW, heroH, 14, 14, "F");

    // Decorative subtle accent dot in top right
    setFill(GREEN);
    doc.circle(PW - MX - 22, y + 24, 3.5, "F");
    setFill([43, 196, 138]);
    doc.setFont("courier", "bold");
    doc.setFontSize(7.5);
    setText([190, 190, 190]);
    doc.text("PERSONAL FINANCE  ·  A4 REPORT", MX + 22, y + 26);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    setText(WHITE);
    doc.text(truncate(doc, input.title, CW - 120), MX + 22, y + 50);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    setText([185, 185, 185]);
    const sub = input.subtitle || `${periodLabel}  ·  ${scopeLabel}  ·  Generated ${generatedLabel}`;
    doc.text(pdfSafe(sub), MX + 22, y + 64);

    // Hero Available Balance
    doc.setFont("courier", "normal");
    doc.setFontSize(7.5);
    setText([165, 165, 165]);
    doc.text("AVAILABLE CASH", MX + 22, y + 84);

    doc.setFont("courier", "bold");
    doc.setFontSize(26);
    setText(WHITE);
    doc.text(moneyText(analytics.mine_now, hidden, currency), MX + 22, y + 109);

    // Net Worth pill on right of Hero
    const netWorth = Math.round((analytics.mine_now + receivables.owed_total - payables.owed_by_me_total) * 100) / 100;
    const nwBoxW = 166;
    setFill([38, 38, 38]);
    doc.roundedRect(PW - MX - 22 - nwBoxW, y + 74, nwBoxW, 42, 8, 8, "F");
    doc.setFont("courier", "normal");
    doc.setFontSize(6.8);
    setText([175, 175, 175]);
    doc.text("NET WORTH (CASH + OWED - I OWE)", PW - MX - 32, y + 88, { align: "right" });
    doc.setFont("courier", "bold");
    doc.setFontSize(12);
    setText(WHITE);
    doc.text(moneyText(netWorth, hidden, currency), PW - MX - 32, y + 105, { align: "right" });

    // Hairline divider
    setStroke([62, 62, 62]);
    doc.setLineWidth(0.6);
    doc.line(MX + 22, y + 124, PW - MX - 22, y + 124);

    // 4-Column KPI Strip with signature 24x3pt colored bars
    const kpis: { label: string; value: string; color: Rgb; note: string }[] = [
      {
        label: "Money In",
        value: moneyText(analytics.money_in, hidden),
        color: GREEN,
        note: trends.mom?.money_in_pct != null ? `${trends.mom.money_in_pct >= 0 ? "+" : ""}${trends.mom.money_in_pct.toFixed(0)}% vs prev mo` : `${currency}`,
      },
      {
        label: "Money Out",
        value: moneyText(analytics.money_out, hidden),
        color: ORANGE,
        note: trends.mom?.money_out_pct != null ? `${trends.mom.money_out_pct >= 0 ? "+" : ""}${trends.mom.money_out_pct.toFixed(0)}% vs prev mo` : `${currency}`,
      },
      {
        label: "Net Cashflow",
        value: moneyText(analytics.net_change, hidden, "", true),
        color: analytics.net_change >= 0 ? BLUE : RED,
        note: planning.savings_rate != null ? `Savings rate ${planning.savings_rate.toFixed(1)}%` : currency,
      },
      {
        label: "Fees & Charges",
        value: moneyText(analytics.fees_total, hidden),
        color: RED,
        note: `${analytics.charged_tx_count}x · ${analytics.fee_per_100.toFixed(2)}%`,
      },
    ];

    const kpiColW = (CW - 44) / 4;
    kpis.forEach((k, idx) => {
      const kx = MX + 22 + idx * kpiColW;
      if (idx > 0) {
        setStroke([55, 55, 55]);
        doc.setLineWidth(0.5);
        doc.line(kx - 8, y + 134, kx - 8, y + 174);
      }
      setFill(k.color);
      doc.roundedRect(kx, y + 136, 22, 3, 1.5, 1.5, "F");

      doc.setFont("courier", "bold");
      doc.setFontSize(12);
      setText(WHITE);
      doc.text(truncate(doc, k.value, kpiColW - 14), kx, y + 154);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      setText([195, 195, 195]);
      doc.text(k.label, kx, y + 165);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      setText([145, 145, 145]);
      doc.text(pdfSafe(k.note), kx, y + 174);
    });

    y += heroH + 14;

    // Secondary pill strip (Safe to Spend, Held, Owed to me, I owe)
    const pills: { label: string; value: string; accent: Rgb }[] = [
      { label: "Safe to Spend (30d)", value: moneyText(planning.safe_to_spend, hidden, currency), accent: BLUE },
      { label: "Held Funds", value: moneyText(analytics.held_total, hidden, currency), accent: AMBER },
      { label: "Owed to Me", value: moneyText(receivables.owed_total, hidden, currency), accent: VIOLET },
      { label: "Money I Owe", value: moneyText(payables.owed_by_me_total, hidden, currency), accent: RED },
    ];
    const pillGap = 8;
    const pillW = (CW - pillGap * 3) / 4;
    pills.forEach((p, idx) => {
      const px = MX + idx * (pillW + pillGap);
      setFill(SURFACE_SOFT);
      setStroke(BORDER);
      doc.setLineWidth(0.5);
      doc.roundedRect(px, y, pillW, 38, 7, 7, "FD");
      setFill(p.accent);
      doc.roundedRect(px + 9, y + 9, 3, 20, 1.5, 1.5, "F");

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      setText(MUTED);
      doc.text(p.label, px + 17, y + 15);

      doc.setFont("courier", "bold");
      doc.setFontSize(9.5);
      setText(INK);
      doc.text(truncate(doc, p.value, pillW - 22), px + 17, y + 29);
    });

    y += 56;
  } else {
    // Simple header if hero summary is turned off
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    setText(INK);
    doc.text(pdfSafe(input.title), MX, y + 16);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    setText(MUTED);
    doc.text(pdfSafe(`${periodLabel} · ${scopeLabel} · Generated ${generatedLabel}`), MX, y + 30);
    y += 46;
  }

  // =========================================================================
  // 2. ACCOUNTS GRID
  // =========================================================================
  if (sections.accounts && analytics.accounts.length > 0) {
    sectionHeading("01 / Balances", "Accounts", `${analytics.accounts.length} active`);
    const cols = Math.min(3, Math.max(2, analytics.accounts.length));
    const gap = 10;
    const cardW = (CW - gap * (cols - 1)) / cols;
    const cardH = 58;

    analytics.accounts.forEach((acct, idx) => {
      const col = idx % cols;
      if (col === 0 && idx > 0) y += cardH + gap;
      if (col === 0) ensureSpace(cardH + 6);
      const ax = MX + col * (cardW + gap);

      setFill(WHITE);
      setStroke(BORDER);
      doc.setLineWidth(0.6);
      doc.roundedRect(ax, y, cardW, cardH, 8, 8, "FD");

      // Colored account bar on top
      setFill(hexToRgb(acct.color, BLUE));
      doc.roundedRect(ax, y, cardW, 3.5, 2, 2, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      setText(INK);
      doc.text(truncate(doc, acct.name, cardW - 55), ax + 10, y + 18);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      setText(MUTED);
      doc.text(pdfSafe(acct.account_type.toUpperCase()), ax + cardW - 10, y + 18, { align: "right" });

      doc.setFont("courier", "bold");
      doc.setFontSize(12);
      setText(INK);
      doc.text(moneyText(acct.current_balance, hidden, acct.currency), ax + 10, y + 35);

      doc.setFont("courier", "normal");
      doc.setFontSize(7.2);
      setText(GREEN_TEXT);
      doc.text(`+${moneyText(acct.money_in, hidden)}`, ax + 10, y + 48);
      setText(ORANGE_TEXT);
      doc.text(`-${moneyText(acct.money_out, hidden)}`, ax + cardW - 10, y + 48, { align: "right" });
    });

    y += cardH + 20;
  }

  // =========================================================================
  // 3. CATEGORIES & TOP RECIPIENTS (SIDE-BY-SIDE VISUAL BARS)
  // =========================================================================
  if (sections.categoriesAndPeople && (analytics.by_category.length > 0 || analytics.top_people.length > 0)) {
    const colGap = 18;
    const halfW = (CW - colGap) / 2;
    const catRows = analytics.by_category.slice(0, 8);
    const peopleRows = analytics.top_people.slice(0, 8);
    const blockH = Math.max(catRows.length, peopleRows.length, 1) * 23 + 38;
    ensureSpace(blockH);

    sectionHeading("02 / Breakdown", "Where Money Went", `${currency}`);
    const startY = y;

    const drawRankedColumn = (
      x: number,
      title: string,
      rows: typeof catRows,
      fallbackColor: Rgb,
    ) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      setText(INK);
      doc.text(title, x, startY + 2);

      let ry = startY + 14;
      if (rows.length === 0) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        setText(MUTED);
        doc.text("No entries for this period.", x, ry + 10);
        return;
      }
      const maxVal = Math.max(...rows.map((r) => r.value), 1);
      for (const row of rows) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.8);
        setText(BODY);
        doc.text(truncate(doc, row.label, halfW - 92), x, ry + 8);

        doc.setFont("courier", "bold");
        doc.setFontSize(7.5);
        setText(INK);
        doc.text(
          `${moneyText(row.value, hidden)} (${row.pct.toFixed(0)}%)`,
          x + halfW,
          ry + 8,
          { align: "right" },
        );

        // Bar track
        setFill(SURFACE_SOFT);
        doc.roundedRect(x, ry + 12, halfW, 5, 2.5, 2.5, "F");
        // Bar fill
        const fillW = Math.max(3, (row.value / maxVal) * halfW);
        setFill(hexToRgb(row.color, fallbackColor));
        doc.roundedRect(x, ry + 12, fillW, 5, 2.5, 2.5, "F");

        ry += 23;
      }
    };

    drawRankedColumn(MX, "Spending by Category", catRows, ORANGE);
    drawRankedColumn(MX + halfW + colGap, "Top Recipients", peopleRows, BLUE);

    y = startY + Math.max(catRows.length, peopleRows.length, 1) * 23 + 26;
  }

  // =========================================================================
  // 4. MULTI-MONTH TRENDS (VECTOR GROUPED BAR CHART)
  // =========================================================================
  if (sections.trends && trends.points.length > 0) {
    const pts = trends.points.slice(-6);
    const chartH = 120;
    ensureSpace(chartH + 84);
    sectionHeading(
      "03 / Trends",
      "Income vs. Spending (Last 6 Months)",
      `Avg In ${moneyText(trends.avg_in, hidden)} · Avg Out ${moneyText(trends.avg_out, hidden)}`,
    );

    // Chart card
    setFill(WHITE);
    setStroke(BORDER);
    doc.setLineWidth(0.6);
    doc.roundedRect(MX, y, CW, chartH + 40, 10, 10, "FD");

    // Legend
    setFill(GREEN);
    doc.roundedRect(MX + 14, y + 12, 8, 8, 2, 2, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    setText(BODY);
    doc.text("Money In", MX + 26, y + 19);

    setFill(ORANGE);
    doc.roundedRect(MX + 78, y + 12, 8, 8, 2, 2, "F");
    doc.text("Money Out", MX + 90, y + 19);

    if (trends.best_month) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      setText(MUTED);
      doc.text(`Best net: ${formatMonthLabel(trends.best_month)}`, PW - MX - 14, y + 19, { align: "right" });
    }

    const plotX = MX + 18;
    const plotY = y + 32;
    const plotW = CW - 36;
    const plotH = chartH - 18;
    const maxVal = Math.max(...pts.flatMap((p) => [p.money_in, p.money_out]), 1);

    // Horizontal gridlines
    setStroke([238, 238, 238]);
    doc.setLineWidth(0.5);
    for (let i = 0; i <= 3; i += 1) {
      const gy = plotY + (plotH / 3) * i;
      doc.line(plotX, gy, plotX + plotW, gy);
    }

    const slotW = plotW / pts.length;
    const barW = Math.min(22, slotW * 0.28);
    pts.forEach((p, idx) => {
      const cx = plotX + idx * slotW + slotW / 2;
      const inH = Math.max(p.money_in > 0 ? 2 : 0, (p.money_in / maxVal) * plotH);
      const outH = Math.max(p.money_out > 0 ? 2 : 0, (p.money_out / maxVal) * plotH);

      setFill(GREEN);
      if (inH > 0) doc.roundedRect(cx - barW - 2, plotY + plotH - inH, barW, inH, 2.5, 2.5, "F");
      setFill(ORANGE);
      if (outH > 0) doc.roundedRect(cx + 2, plotY + plotH - outH, barW, outH, 2.5, 2.5, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      setText(INK);
      doc.text(pdfSafe(p.label), cx, plotY + plotH + 13, { align: "center" });

      if (p.savings_rate != null) {
        doc.setFont("courier", "normal");
        doc.setFontSize(6.5);
        setText(p.savings_rate >= 0 ? GREEN_TEXT : RED_TEXT);
        doc.text(`${p.savings_rate >= 0 ? "+" : ""}${p.savings_rate.toFixed(0)}%`, cx, plotY + plotH + 22, { align: "center" });
      }
    });

    y += chartH + 56;
  }

  // =========================================================================
  // 5. DAILY SPENDING CHART
  // =========================================================================
  if (sections.daily && daily.month_bars.length > 0) {
    ensureSpace(140);
    sectionHeading(
      "04 / Rhythm",
      "Daily Spending",
      `Avg/day ${moneyText(daily.daily_avg_elapsed, hidden)} · ${daily.active_days_count} active day(s)`,
    );

    const cardH = 92;
    setFill(WHITE);
    setStroke(BORDER);
    doc.roundedRect(MX, y, CW, cardH, 10, 10, "FD");

    const plotX = MX + 16;
    const plotY = y + 16;
    const plotW = CW - 32;
    const plotH = 52;
    const maxDay = Math.max(...daily.month_bars.map((b) => b.total), 1);
    const slotW = plotW / daily.month_bars.length;
    const bw = Math.max(3, slotW * 0.65);

    // Average line
    if (daily.daily_avg_elapsed > 0) {
      const avgY = plotY + plotH - (daily.daily_avg_elapsed / maxDay) * plotH;
      setStroke([180, 180, 180]);
      doc.setLineDashPattern([3, 3], 0);
      doc.setLineWidth(0.6);
      doc.line(plotX, avgY, plotX + plotW, avgY);
      doc.setLineDashPattern([], 0);
    }

    daily.month_bars.forEach((b, idx) => {
      const h = b.total > 0 ? Math.max(2, (b.total / maxDay) * plotH) : 1.5;
      setFill(b.total > 0 ? ORANGE : [230, 230, 230]);
      doc.roundedRect(plotX + idx * slotW + (slotW - bw) / 2, plotY + plotH - h, bw, h, 1.5, 1.5, "F");
      if (idx === 0 || (idx + 1) % 5 === 0 || idx === daily.month_bars.length - 1) {
        doc.setFont("courier", "normal");
        doc.setFontSize(6.2);
        setText(MUTED);
        doc.text(String(b.day), plotX + idx * slotW + slotW / 2, plotY + plotH + 11, { align: "center" });
      }
    });

    if (daily.highest_day) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      setText(MUTED);
      doc.text(
        pdfSafe(`Highest day: ${daily.highest_day.date} (${moneyText(daily.highest_day.total, hidden, currency)})`),
        PW - MX - 14,
        y + cardH - 8,
        { align: "right" },
      );
    }

    y += cardH + 18;
  }

  // =========================================================================
  // 6. FEES ANALYSIS
  // =========================================================================
  if (sections.fees && analytics.fees_total > 0) {
    ensureSpace(110);
    sectionHeading(
      "05 / Costs",
      "Fees & Charges",
      `Total ${moneyText(analytics.fees_total, hidden, currency)} · Annualized pace ${moneyText(analytics.annualized_fees, hidden)}/yr`,
    );

    const colGap = 18;
    const halfW = (CW - colGap) / 2;
    const byAcct = analytics.fees_by_account.slice(0, 5);
    const byType = analytics.fees_by_type.slice(0, 5);
    const startY = y;

    const drawMiniFees = (x: number, title: string, rows: typeof byAcct) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      setText(INK);
      doc.text(title, x, startY + 2);
      const maxV = Math.max(...rows.map((r) => r.value), 1);
      let fy = startY + 13;
      for (const r of rows) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        setText(BODY);
        doc.text(truncate(doc, r.label, halfW - 70), x, fy + 7);
        doc.setFont("courier", "bold");
        doc.setFontSize(7.3);
        setText(RED_TEXT);
        doc.text(moneyText(r.value, hidden), x + halfW, fy + 7, { align: "right" });
        setFill(SURFACE_SOFT);
        doc.roundedRect(x, fy + 10, halfW, 4, 2, 2, "F");
        setFill(RED);
        doc.roundedRect(x, fy + 10, Math.max(2, (r.value / maxV) * halfW), 4, 2, 2, "F");
        fy += 19;
      }
    };

    drawMiniFees(MX, "By Account", byAcct);
    drawMiniFees(MX + halfW + colGap, "By Charge Type", byType);
    y = startY + Math.max(byAcct.length, byType.length, 1) * 19 + 24;
  }

  // =========================================================================
  // 7. BUDGETS & SAVINGS GOALS
  // =========================================================================
  if (sections.planningAndGoals && (planning.budgets.length > 0 || planning.savings_goals.length > 0)) {
    ensureSpace(80);
    sectionHeading("06 / Planning", "Budgets & Savings Goals");

    if (planning.budgets.length > 0) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      setText(INK);
      doc.text("Monthly Category Budgets", MX, y + 2);
      y += 12;
      for (const b of planning.budgets.slice(0, 8)) {
        ensureSpace(22);
        const bc: Rgb = b.status === "over" ? RED : b.status === "warn" ? AMBER : GREEN;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.8);
        setText(BODY);
        doc.text(truncate(doc, b.name, 190), MX, y + 8);
        doc.setFont("courier", "normal");
        doc.setFontSize(7.3);
        setText(MUTED);
        doc.text(
          `${moneyText(b.spent, hidden)} / ${moneyText(b.monthly_limit, hidden)} (${b.pct.toFixed(0)}%)`,
          PW - MX,
          y + 8,
          { align: "right" },
        );
        setFill(SURFACE_SOFT);
        doc.roundedRect(MX, y + 11, CW, 4.5, 2, 2, "F");
        setFill(bc);
        doc.roundedRect(MX, y + 11, Math.min(CW, Math.max(3, (b.pct / 100) * CW)), 4.5, 2, 2, "F");
        y += 21;
      }
      y += 6;
    }

    if (planning.savings_goals.length > 0) {
      ensureSpace(36);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      setText(INK);
      doc.text("Savings Goals", MX, y + 2);
      y += 12;
      for (const g of planning.savings_goals.slice(0, 6)) {
        ensureSpace(22);
        const gc = hexToRgb(g.color, GREEN);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.8);
        setText(BODY);
        doc.text(truncate(doc, g.name, 190), MX, y + 8);
        doc.setFont("courier", "normal");
        doc.setFontSize(7.3);
        setText(MUTED);
        doc.text(
          `${moneyText(g.effective_amount, hidden, g.currency)} / ${moneyText(g.target_amount, hidden)} (${g.pct.toFixed(0)}%)`,
          PW - MX,
          y + 8,
          { align: "right" },
        );
        setFill(SURFACE_SOFT);
        doc.roundedRect(MX, y + 11, CW, 4.5, 2, 2, "F");
        setFill(gc);
        doc.roundedRect(MX, y + 11, Math.min(CW, Math.max(3, (g.pct / 100) * CW)), 4.5, 2, 2, "F");
        y += 21;
      }
      y += 8;
    }
  }

  // =========================================================================
  // 8. OWED TO ME & MONEY I OWE
  // =========================================================================
  const openRec = receivables.items.filter((i) => i.status === "open" && i.remaining > 0);
  const openPay = payables.items.filter((i) => i.status === "open" && i.remaining > 0);
  if (sections.owed && (openRec.length > 0 || openPay.length > 0)) {
    ensureSpace(80);
    sectionHeading(
      "07 / Balances with People",
      "Owed to Me & Money I Owe",
      `Net owed ${moneyText(receivables.owed_total - payables.owed_by_me_total, hidden, currency, true)}`,
    );

    const colGap = 16;
    const halfW = (CW - colGap) / 2;
    const startY = y;

    const drawOwedList = (
      x: number,
      title: string,
      total: number,
      accent: Rgb,
      rows: { person: string; sub: string; amt: number; cur: string; overdue: boolean }[],
    ) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      setText(INK);
      doc.text(title, x, startY + 2);
      doc.setFont("courier", "bold");
      doc.setFontSize(8.5);
      setText(accent);
      doc.text(moneyText(total, hidden, currency), x + halfW, startY + 2, { align: "right" });

      let oy = startY + 11;
      if (rows.length === 0) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        setText(MUTED);
        doc.text("None open.", x, oy + 10);
        return;
      }
      for (const r of rows.slice(0, 8)) {
        setFill(SURFACE_SOFT);
        doc.roundedRect(x, oy, halfW, 24, 5, 5, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.6);
        setText(INK);
        doc.text(truncate(doc, r.person, halfW - 82), x + 8, oy + 10);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.6);
        setText(r.overdue ? RED_TEXT : MUTED);
        doc.text(truncate(doc, r.overdue ? `OVERDUE · ${r.sub}` : r.sub, halfW - 82), x + 8, oy + 19);

        doc.setFont("courier", "bold");
        doc.setFontSize(7.8);
        setText(INK);
        doc.text(moneyText(r.amt, hidden, r.cur), x + halfW - 8, oy + 15, { align: "right" });
        oy += 28;
      }
    };

    drawOwedList(
      MX,
      "Owed to Me",
      receivables.owed_total,
      VIOLET,
      openRec.map((r) => ({
        person: r.person,
        sub: r.reason || r.due_date || r.lent_date,
        amt: r.remaining,
        cur: r.currency,
        overdue: r.is_overdue,
      })),
    );
    drawOwedList(
      MX + halfW + colGap,
      "Money I Owe",
      payables.owed_by_me_total,
      RED,
      openPay.map((p) => ({
        person: p.person,
        sub: p.reason || p.due_date || p.borrowed_date,
        amt: p.remaining,
        cur: p.currency,
        overdue: p.is_overdue,
      })),
    );

    y = startY + Math.max(openRec.slice(0, 8).length, openPay.slice(0, 8).length, 1) * 28 + 24;
  }

  // =========================================================================
  // 9. FULL TRANSACTION LEDGER (PAGINATED)
  // =========================================================================
  if (sections.ledger && transactions.length > 0) {
    if (y > PH - 200) addPage();
    sectionHeading(
      "08 / Statement",
      "Transaction Ledger",
      `${transactions.length} entr${transactions.length === 1 ? "y" : "ies"}`,
    );

    // Column offsets
    const cDate = MX + 6;
    const cAcct = MX + 68;
    const cParty = MX + 126;
    const cCat = MX + 310;
    const cAmt = PW - MX - 58;
    const cFee = PW - MX - 6;

    const drawTableHeader = () => {
      setFill(PANEL);
      doc.roundedRect(MX, y, CW, 19, 4, 4, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      setText(WHITE);
      doc.text("DATE", cDate, y + 12.5);
      doc.text("ACCOUNT", cAcct, y + 12.5);
      doc.text("COUNTERPARTY / DESCRIPTION", cParty, y + 12.5);
      doc.text("CATEGORY", cCat, y + 12.5);
      doc.text("AMOUNT", cAmt, y + 12.5, { align: "right" });
      doc.text("FEE", cFee, y + 12.5, { align: "right" });
      y += 22;
    };

    drawTableHeader();

    let totalIn = 0;
    let totalOut = 0;
    let totalFees = 0;

    transactions.forEach((tx, idx) => {
      if (y + 17 > PH - MB - 22) {
        addPage();
        drawTableHeader();
      }

      if (idx % 2 === 1) {
        setFill(SURFACE_SOFT);
        doc.rect(MX, y - 1, CW, 15.5, "F");
      }

      const acctName = acctMap.get(tx.account_id)?.name ?? "Account";
      const catSlug = effectiveCategorySlug(tx);
      const catName = catMap.get(catSlug)?.name ?? catSlug;
      const party = tx.counterparty || tx.description || catName;

      doc.setFont("courier", "normal");
      doc.setFontSize(6.8);
      setText(MUTED);
      doc.text(tx.tx_date, cDate, y + 9.5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      setText(BODY);
      doc.text(truncate(doc, acctName, 54), cAcct, y + 9.5);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      setText(INK);
      doc.text(truncate(doc, party, 178), cParty, y + 9.5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.8);
      setText(MUTED);
      doc.text(truncate(doc, catName, 92), cCat, y + 9.5);

      doc.setFont("courier", "bold");
      doc.setFontSize(7.2);
      const amtColor: Rgb = tx.is_internal_transfer ? MUTED : tx.direction === "in" ? GREEN_TEXT : INK;
      setText(amtColor);
      const signedVal = tx.direction === "in" ? tx.amount : -tx.amount;
      doc.text(moneyText(signedVal, hidden, "", true), cAmt, y + 9.5, { align: "right" });

      doc.setFont("courier", "normal");
      doc.setFontSize(6.8);
      setText(tx.fee > 0 ? RED_TEXT : MUTED);
      doc.text(tx.fee > 0 ? moneyText(tx.fee, hidden) : "-", cFee, y + 9.5, { align: "right" });

      if (!tx.is_internal_transfer) {
        if (tx.direction === "in" && !tx.is_held) totalIn += tx.amount;
        else if (tx.direction === "out") totalOut += tx.amount;
      }
      totalFees += tx.fee;
      y += 15.5;
    });

    // Totals row
    ensureSpace(26);
    setStroke(INK);
    doc.setLineWidth(0.9);
    doc.line(MX, y + 2, PW - MX, y + 2);
    y += 14;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    setText(INK);
    doc.text(
      `Totals (${transactions.length} txs · excl. internal transfers):  In ${moneyText(totalIn, hidden, currency)}   Out ${moneyText(totalOut, hidden, currency)}`,
      cDate,
      y,
    );
    doc.setFont("courier", "bold");
    doc.setFontSize(7.8);
    setText(RED_TEXT);
    doc.text(moneyText(totalFees, hidden), cFee, y, { align: "right" });
  }

  // =========================================================================
  // RUNNING FOOTERS (Page X of Y)
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    setStroke(BORDER);
    doc.setLineWidth(0.5);
    doc.line(MX, PH - 28, PW - MX, PH - 28);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    setText(MUTED);
    doc.text("Lati Tibabu · Personal Finance Statement · Private", MX, PH - 16);
    doc.text(`Page ${p} of ${totalPages}`, PW - MX, PH - 16, { align: "right" });
  }

  // Prevent unused lint warning for tracking variable
  void isFirstPage;

  return doc;
}
