"use client";

import { useState, useTransition } from "react";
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
        className="portfolio-ui-toggle"
        aria-disabled={pending}
        aria-busy={pending}
        onClick={toggleAppearance}
      >
        <span className="portfolio-ui-to-classic">Classic UI</span>
        <span className="portfolio-ui-to-current">Current UI</span>
      </button>
      {error && (
        <span role="status" className="absolute right-0 top-full mt-2 w-max max-w-48 rounded-md border border-[var(--color-surface-border)] bg-[var(--color-background)] p-2 text-xs shadow-sm">
          Couldn’t switch layouts. Try again.
        </span>
      )}
    </div>
  );
}
