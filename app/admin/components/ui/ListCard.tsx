"use client";

import type { ReactNode } from "react";

export type ListCardProps = {
  title: ReactNode;
  meta?: ReactNode;
  pills?: ReactNode;
  thumbnail?: ReactNode;
  actions: ReactNode;
  selectable?: boolean;
  selected?: boolean;
  onSelectChange?: (selected: boolean) => void;
  /** Clicking the card body opens the editor. */
  onOpen?: () => void;
  children?: ReactNode;
};

export default function ListCard({
  title,
  meta,
  pills,
  thumbnail,
  actions,
  selectable,
  selected,
  onSelectChange,
  onOpen,
  children,
}: ListCardProps) {
  return (
    <article
      className={`studio-list-card group rounded-xl border p-4 shadow-sm transition-all sm:p-5 ${
        selected
          ? "border-[var(--color-electric-blue)] bg-[var(--color-electric-blue)]/5"
          : "border-[var(--color-surface-border)] hover:shadow-md"
      }`}
    >
      <div
        className={`grid items-center gap-x-4 gap-y-3 ${
          selectable || thumbnail
            ? "grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[auto_minmax(0,1fr)_auto]"
            : "grid-cols-[minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_auto]"
        }`}
      >
        {selectable || thumbnail ? (
          <div className="flex shrink-0 items-center gap-3">
            {selectable ? (
              <input
                type="checkbox"
                checked={!!selected}
                onChange={(event) => onSelectChange?.(event.target.checked)}
                onClick={(event) => event.stopPropagation()}
                className="h-4 w-4 shrink-0 accent-[var(--color-electric-blue)]"
                aria-label="Select row"
              />
            ) : null}
            {thumbnail ? <div className="shrink-0 overflow-hidden">{thumbnail}</div> : null}
          </div>
        ) : null}
        <button
          type="button"
          onClick={onOpen}
          disabled={!onOpen}
          className="block w-full min-w-0 text-left disabled:cursor-default"
        >
          <span className="block truncate text-base font-semibold leading-snug text-[var(--color-on-surface)] group-hover:text-[var(--color-electric-blue)]">
            {title}
          </span>
          {meta ? (
            <span className="mt-0.5 block truncate font-mono text-xs text-[var(--color-on-surface-variant)]">
              {meta}
            </span>
          ) : null}
          {pills ? (
            <span className="mt-2.5 flex flex-wrap items-center gap-1.5">{pills}</span>
          ) : null}
        </button>
        <div
          className={`flex flex-wrap items-center gap-2 border-t border-[var(--color-surface-border)] pt-3 sm:col-span-1 sm:justify-end sm:border-0 sm:pt-0 ${
            selectable || thumbnail ? "col-span-2" : "col-span-1"
          }`}
        >
          {actions}
        </div>
      </div>
      {children ? (
        <div className="mt-4 border-t border-[var(--color-surface-border)] pt-4">
          {children}
        </div>
      ) : null}
    </article>
  );
}
