"use client";

import type { ReactNode } from "react";
import { adminNavItems } from "../lib/constants";
import type { TabKey } from "../lib/types";
import { useAdminStatus } from "./AdminWorkspace";

type WorkspaceHeaderProps = {
  activeTab: TabKey | "overview" | "analytics";
  title?: string;
  count?: number;
  actions?: ReactNode;
};

export default function WorkspaceHeader({ activeTab, title, count, actions }: WorkspaceHeaderProps) {
  const message = useAdminStatus();
  const section = activeTab === "overview" ? "Portfolio overview" :
    activeTab === "analytics" ? "Analytics" :
      adminNavItems.find((item) => item.tab === activeTab)?.label;

  return (
    <header className="pw-head studio-page-head">
      <div>
        <p className="pw-kicker">{title ? section : "Content studio"}</p>
        <div className="studio-page-title">
          <h1 className="pw-title">{title ?? section}</h1>
          {count !== undefined && (
            <span className="pw-badge" aria-label={`${count} records`}>{count}</span>
          )}
        </div>
      </div>
      {actions && <div className="studio-page-actions">{actions}</div>}
      <p role="status" className="studio-page-status pw-meta">{message}</p>
    </header>
  );
}
