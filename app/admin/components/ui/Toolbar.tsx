"use client";

import type { ReactNode } from "react";
import { FiSearch, FiX } from "react-icons/fi";
import { inputClass } from "../../lib/constants";

export type ToolbarProps = {
  query: string;
  onQueryChange: (value: string) => void;
  resultCount?: number;
  total?: number;
  children?: ReactNode;
  placeholder?: string;
};

export default function Toolbar({
  query,
  onQueryChange,
  resultCount,
  total,
  children,
  placeholder = "Search records…",
}: ToolbarProps) {
  return (
    <div className="studio-list-toolbar" role="search" aria-label="Search records">
      <div className="studio-list-search">
        <FiSearch size={16} aria-hidden />
        <input
          type="search"
          aria-label="Search records"
          className={inputClass}
          value={query}
          placeholder={placeholder}
          onChange={(event) => onQueryChange(event.target.value)}
        />
        {query && (
          <button type="button" className="pa-icon-button" onClick={() => onQueryChange("")} aria-label="Clear search">
            <FiX size={15} aria-hidden />
          </button>
        )}
      </div>
      <div className="studio-list-filters">
        {children}
        {query.trim() && resultCount !== undefined && total !== undefined && (
          <span className="pw-meta" role="status">{resultCount} of {total} match</span>
        )}
      </div>
    </div>
  );
}
