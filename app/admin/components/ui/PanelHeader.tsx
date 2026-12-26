"use client";

import type { ReactNode } from "react";

export type PanelHeaderView = { key: string; label: string };

export type PanelHeaderProps = {
  subtitle?: string;
  count?: number | null;
  views?: PanelHeaderView[];
  view?: string;
  onViewChange?: (view: string) => void;
  actions?: ReactNode;
};

export default function PanelHeader({
  subtitle,
  count,
  views,
  view,
  onViewChange,
  actions,
}: PanelHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {count !== undefined && count !== null ? (
          <span className="pw-badge">
            {count}
          </span>
        ) : null}
        {subtitle ? (
          <span className="pw-meta">
            {subtitle}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {views?.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => onViewChange?.(item.key)}
            aria-pressed={view === item.key}
            className={`pw-btn pw-btn-sm ${view === item.key ? "pw-btn-primary" : ""}`}
          >
            {item.label}
          </button>
        ))}
        {actions}
      </div>
    </div>
  );
}