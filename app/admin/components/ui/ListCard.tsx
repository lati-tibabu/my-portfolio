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
      className={`studio-list-card rounded-xl border p-5 transition-colors ${
        selected
          ? "border-[var(--color-electric-blue)] bg-[var(--color-electric-blue)]/5"
          : "border-[var(--color-surface-border)] hover:bg-[var(--color-surface-container-low)]"
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex min-w-0 w-full flex-1 items-center gap-3">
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
          {thumbnail ? <div className="shrink-0">{thumbnail}</div> : null}
          <button
            type="button"
            onClick={onOpen}
            disabled={!onOpen}
            className="min-w-0 flex-1 text-left disabled:cursor-default"
          >
            <h3 className="truncate font-semibold text-[var(--color-on-surface)]">
              {title}
            </h3>
            {meta ? (
              <p className="truncate text-sm text-[var(--color-on-surface-variant)]">
                {meta}
              </p>
            ) : null}
            {pills ? (
              <div className="mt-2 flex flex-wrap gap-2">{pills}</div>
            ) : null}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">{actions}</div>
      </div>
      {children ? (
        <div className="mt-4 border-t border-[var(--color-surface-border)] pt-4">
          {children}
        </div>
      ) : null}
    </article>
  );
}