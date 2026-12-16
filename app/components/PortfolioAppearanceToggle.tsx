"use client";

import { useState, useTransition } from "react";
import { FiClock, FiLayout } from "react-icons/fi";
import { setPortfolioAppearance } from "../portfolioAppearanceAction";

export default function PortfolioAppearanceToggle() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);

  function toggleAppearance() {
    if (pending) return;
    const classic = document.documentElement.dataset.portfolioUi === "classic";
    setError(false);
    startTransition(async () => {
      try {
        await setPortfolioAppearance(!classic);
      } catch {
        setError(true);
      }
    });
  }

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        className="portfolio-ui-toggle group"
        aria-disabled={pending}
        aria-busy={pending}
        onClick={toggleAppearance}
      >
        <span className="portfolio-ui-to-classic">
          <FiClock aria-hidden />
          <span className="portfolio-ui-tip">Switch to Classic UI</span>
          <span className="sr-only">Switch to Classic UI</span>
        </span>
        <span className="portfolio-ui-to-current">
          <FiLayout aria-hidden />
          <span className="portfolio-ui-tip">Switch to Current UI</span>
          <span className="sr-only">Switch to Current UI</span>
        </span>
      </button>
      {error && (
        <span role="status" className="absolute right-0 top-full mt-2 w-max max-w-48 rounded-md border border-[var(--color-surface-border)] bg-[var(--color-background)] p-2 text-xs shadow-sm">
          Couldn’t switch layouts. Try again.
        </span>
      )}
    </div>
  );
}
