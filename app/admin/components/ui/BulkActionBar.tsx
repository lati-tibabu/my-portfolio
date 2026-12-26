"use client";

import type { ReactNode } from "react";

export type BulkActionBarProps = {
  selectedCount: number;
  onClear: () => void;
  children?: ReactNode;
};

export default function BulkActionBar({
  selectedCount,
  onClear,
  children,
}: BulkActionBarProps) {
  if (selectedCount <= 0) return null;

  return (
    <div className="studio-bulk-actions">
      <div className="flex items-center gap-3 text-sm text-[var(--color-on-surface)]">
        <span className="font-semibold">{selectedCount} selected</span>
        <button
          type="button"
          onClick={onClear}
          className="text-xs uppercase tracking-[0.12em] text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]"
        >
          Clear selection
        </button>
      </div>
      <div className="flex gap-2">{children}</div>
    </div>
  );
}