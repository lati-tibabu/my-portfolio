"use client";

import { useEffect, useRef } from "react";

type ProductChromeDialogProps = {
  current: boolean;
  onChoose: (showSiteChrome: boolean) => void;
  onCancel: () => void;
};

const OPTIONS = [
  {
    showSiteChrome: true,
    label: "Keep site header & footer",
    hint: "Shows your product between the portfolio header and footer so visitors can navigate back and use the theme toggle.",
  },
  {
    showSiteChrome: false,
    label: "Hide site header & footer",
    hint: "Displays the product page on its own edge-to-edge with no portfolio header, footer, or grain overlay.",
  },
] as const;

/** Asks whether to keep or hide the site header and footer when publishing a product page. */
export default function ProductChromeDialog({
  current,
  onChoose,
  onCancel,
}: ProductChromeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="product-chrome-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--color-surface-border)] bg-[var(--color-surface)] p-0 text-[var(--color-on-surface)] shadow-xl backdrop:bg-black/50"
      onClose={onCancel}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div className="p-6">
        <h2 id="product-chrome-title" className="font-heading text-2xl">
          Publish page layout
        </h2>
        <p className="mt-2 text-sm text-[var(--color-on-surface-variant)]">
          Choose whether to keep the site header and footer on this product page.
        </p>
        <div className="mt-5 space-y-3">
          {OPTIONS.map(({ showSiteChrome, label, hint }) => (
            <button
              key={label}
              type="button"
              onClick={() => onChoose(showSiteChrome)}
              className={`block w-full rounded-xl border p-4 text-left text-sm font-semibold transition hover:border-[var(--color-electric-blue)] hover:bg-[var(--color-surface-container-low)] ${
                current === showSiteChrome
                  ? "border-[var(--color-on-surface)] bg-[var(--color-surface-container-low)]"
                  : "border-[var(--color-surface-border)]"
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                {label}
                {current === showSiteChrome && (
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-on-surface-variant)]">
                    Current
                  </span>
                )}
              </span>
              <span className="mt-1 block text-xs font-normal leading-relaxed text-[var(--color-on-surface-variant)]">
                {hint}
              </span>
            </button>
          ))}
        </div>
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full border border-[var(--color-surface-border)] px-5 py-2.5 text-sm font-semibold"
          >
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  );
}
