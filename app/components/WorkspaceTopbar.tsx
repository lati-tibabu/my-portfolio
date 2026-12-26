"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { FiArrowUpRight, FiMenu } from "react-icons/fi";
import ThemeToggle from "./ThemeToggle";
import { OPEN_SIDEBAR_EVENT, WORKSPACE_SIDEBAR_ID } from "./WorkspaceSidebar";

type WorkspaceTopbarProps = {
  date: string;
  children: ReactNode;
  actions?: ReactNode;
  hasSidebar?: boolean;
};

export default function WorkspaceTopbar({ date, children, actions, hasSidebar = true }: WorkspaceTopbarProps) {
  return (
    <div className="pa-topbar">
      {hasSidebar && (
        <button
          type="button"
          className="pa-icon-button pa-menu-button"
          aria-label="Open menu"
          aria-controls={WORKSPACE_SIDEBAR_ID}
          onClick={() => window.dispatchEvent(new Event(OPEN_SIDEBAR_EVENT))}
        >
          <FiMenu size={20} aria-hidden="true" />
        </button>
      )}
      {children}
      <span className="pa-date">{date}</span>
      <Link href="/" className="pa-topbar-link">Website <FiArrowUpRight size={14} aria-hidden="true" /></Link>
      <ThemeToggle />
      {actions}
    </div>
  );
}
