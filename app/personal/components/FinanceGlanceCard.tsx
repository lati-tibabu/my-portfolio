"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FiArrowUpRight, FiEye, FiEyeOff } from "react-icons/fi";
import { formatMoney } from "../../lib/personal/financeModel";
import {
  HIDE_BALANCES_STORAGE_KEY,
  MASKED_AMOUNT,
  formatMaybeHidden,
} from "../finance/components/balancePrivacy";

export function MaskedAmount({
  value,
  currency = "",
  signed = false,
  className = "",
}: {
  value: number;
  currency?: string;
  signed?: boolean;
  className?: string;
}) {
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    try {
      setHidden(localStorage.getItem(HIDE_BALANCES_STORAGE_KEY) !== "false");
    } catch {
      setHidden(true);
    }
    const sync = () => {
      try {
        setHidden(localStorage.getItem(HIDE_BALANCES_STORAGE_KEY) !== "false");
      } catch {
        setHidden(true);
      }
    };
    window.addEventListener("storage", sync);
    window.addEventListener("fin-privacy-change", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("fin-privacy-change", sync);
    };
  }, []);

  if (hidden) return <span className={className}>{currency ? `${currency} ${MASKED_AMOUNT}` : MASKED_AMOUNT}</span>;
  const formatted = formatMaybeHidden(Math.abs(value), false, currency, Boolean(currency));
  return (
    <span className={className}>
      {signed ? `${value >= 0 ? "+" : "−"}${currency ? `${currency} ` : ""}${formatMoney(Math.abs(value))}` : formatted}
    </span>
  );
}

export function FinancePrivacyToggleButton() {
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    try {
      setHidden(localStorage.getItem(HIDE_BALANCES_STORAGE_KEY) !== "false");
    } catch {
      setHidden(true);
    }
  }, []);

  const toggle = () => {
    const next = !hidden;
    setHidden(next);
    try {
      localStorage.setItem(HIDE_BALANCES_STORAGE_KEY, String(next));
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new Event("fin-privacy-change"));
  };

  return (
    <button
      type="button"
      className="pw-btn pw-btn-sm"
      onClick={toggle}
      aria-label={hidden ? "Show finance amounts" : "Hide finance amounts"}
    >
      {hidden ? <FiEye size={14} aria-hidden="true" /> : <FiEyeOff size={14} aria-hidden="true" />}
    </button>
  );
}

export function FinanceGlanceCard({
  currency,
  safeToSpend,
  netWorth,
  dueSoonCount,
  overdueOwedCount,
  needsReviewCount,
}: {
  currency: string;
  safeToSpend: number;
  netWorth: number;
  dueSoonCount: number;
  overdueOwedCount: number;
  needsReviewCount: number;
}) {
  return (
    <section className="pw-card mt-6" aria-labelledby="dash-finance-heading">
      <div className="pw-section-head">
        <div>
          <p className="pw-kicker">05 / Money</p>
          <h2 id="dash-finance-heading" className="pw-section-title">Finance glance</h2>
        </div>
        <div className="flex items-center gap-2">
          <FinancePrivacyToggleButton />
          <Link href="/personal/finance" className="pa-more">
            Open Finance <FiArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div>
          <p className="pw-meta">Safe to spend (30d)</p>
          <p className="text-xl font-bold mt-0.5">
            <MaskedAmount value={safeToSpend} currency={currency} />
          </p>
        </div>
        <div>
          <p className="pw-meta">Net worth</p>
          <p className="text-xl font-bold mt-0.5">
            <MaskedAmount value={netWorth} currency={currency} />
          </p>
        </div>
        <div>
          <p className="pw-meta">Bills / plans soon</p>
          <p className="text-xl font-bold mt-0.5">{dueSoonCount}</p>
        </div>
        <div>
          <p className="pw-meta">Overdue owed · Review</p>
          <p className="text-xl font-bold mt-0.5">
            {overdueOwedCount} <span className="pw-meta font-normal">· {needsReviewCount}</span>
          </p>
        </div>
      </div>
    </section>
  );
}
