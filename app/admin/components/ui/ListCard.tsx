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
    <article className="studio-list-card" data-selected={selected || undefined}>
      <div className="studio-record-row" data-selectable={selectable || undefined}>
        {selectable && (
          <input
            type="checkbox"
            checked={!!selected}
            onChange={(event) => onSelectChange?.(event.target.checked)}
            className="h-4 w-4 accent-[var(--color-electric-blue)]"
            aria-label={typeof title === "string" ? `Select ${title}` : "Select record"}
          />
        )}
        <div className="studio-record-summary">
          {thumbnail && <div className="studio-record-thumbnail">{thumbnail}</div>}
          <div className="min-w-0">
            {onOpen ? (
              <button type="button" className="studio-record-title" onClick={onOpen}>{title}</button>
            ) : (
              <div className="studio-record-title">{title}</div>
            )}
            {meta && <div className="studio-record-meta">{meta}</div>}
            {pills && <div className="studio-record-pills">{pills}</div>}
          </div>
        </div>
        <div className="studio-record-actions">{actions}</div>
      </div>
      {children && <div className="studio-record-extra">{children}</div>}
    </article>
  );
}
