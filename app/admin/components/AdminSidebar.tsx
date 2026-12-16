"use client";

import Link from "next/link";
import { useState } from "react";
import {
  FiImage,
  FiBox,
  FiEdit3,
  FiMessageSquare,
  FiLayout,
  FiGitBranch,
  FiAward,
  FiTrendingUp,
  FiUsers,
  FiBarChart2,
  FiArrowUpRight,
  FiGrid,
  FiChevronDown,
  FiTerminal,
  FiFileText,
  FiBookOpen,
} from "react-icons/fi";
import { adminNavItems, isTabAllowedForRole } from "../lib/constants";
import type { AdminRole } from "../lib/constants";
import type { TabKey } from "../lib/types";

const icons = {
  graphics: FiImage,
  marketplace: FiBox,
  blog: FiEdit3,
  testimonials: FiMessageSquare,
  hero: FiLayout,
  "dev-journey": FiGitBranch,
  certifications: FiAward,
  stats: FiTrendingUp,
  users: FiUsers,
  mcp: FiTerminal,
  resume: FiFileText,
  notes: FiBookOpen,
};

type AdminSidebarProps = {
  activeTab: TabKey | "analytics" | "overview";
  onChange?: (tab: TabKey | "overview") => void;
  userEmail?: string | null;
  userRole?: AdminRole;
};

export default function AdminSidebar({
  activeTab,
  onChange,
  userEmail,
  userRole = "admin",
}: AdminSidebarProps) {
  const [expanded, setExpanded] = useState(false);
  const sectionLabel = activeTab === "analytics" ? "Analytics" :
    adminNavItems.find((item) => item.tab === activeTab)?.label ?? "Overview";

  function selectTab(tab: TabKey | "overview") {
    onChange?.(tab);
    setExpanded(false);
  }

  return (
    <aside className="studio-sidebar h-fit lg:sticky lg:top-24">
      <div className="studio-brand">
        <span className="studio-brand-icon">
          <FiGrid size={22} aria-hidden />
        </span>
        <div>
          <p className="text-xs text-[var(--color-on-surface-variant)]">
            Lati Tibabu
          </p>
          <h1 className="font-heading text-xl">Content studio</h1>
        </div>
      </div>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls="studio-collections-nav"
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left lg:hidden"
      >
        <span className="flex items-center gap-3">
          <FiGrid aria-hidden />
          <span className="text-sm">Content studio <span className="text-[var(--color-on-surface-variant)]">/ {sectionLabel}</span></span>
        </span>
        <FiChevronDown aria-hidden className={expanded ? "rotate-180" : undefined} />
      </button>
      <nav
        id="studio-collections-nav"
        className={`${expanded ? "block border-t border-[var(--color-surface-border)]" : "hidden"} p-3 lg:block lg:border-t-0`}
        aria-label="Content collections"
      >
        {onChange ? (
          <button type="button" className="studio-nav-item" aria-current={activeTab === "overview" ? "page" : undefined} onClick={() => selectTab("overview")}>
            <span className="studio-nav-icon"><FiGrid size={18} aria-hidden /></span>
            <span className="text-sm font-medium">Overview</span>
          </button>
        ) : (
          <Link href="/admin" className="studio-nav-item">
            <span className="studio-nav-icon"><FiGrid size={18} aria-hidden /></span>
            <span className="text-sm font-medium">Overview</span>
          </Link>
        )}
        <p className="mt-2 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--color-on-surface-variant)]">
          Manage content
        </p>
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
          {adminNavItems
            .filter((item) => isTabAllowedForRole(item.tab, userRole))
            .map((item) => {
              const MenuIcon = icons[item.tab];
              const content = (
                <>
                  <span className="studio-nav-icon">
                    <MenuIcon size={18} aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">
                      {item.label}
                    </span>
                    <span className="mt-0.5 hidden text-[11px] opacity-70 xl:block">
                      {item.description}
                    </span>
                  </span>
                </>
              );
              return onChange ? (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => selectTab(item.tab)}
                  aria-current={activeTab === item.tab ? "page" : undefined}
                  className="studio-nav-item"
                >
                  {content}
                </button>
              ) : (
                <Link
                  key={item.tab}
                  href={`/admin#${item.tab}`}
                  className="studio-nav-item"
                >
                  {content}
                </Link>
              );
            })}
        </div>
        {userRole === "admin" && (
          <Link
            href="/admin/analytics"
            aria-current={activeTab === "analytics" ? "page" : undefined}
            className="studio-nav-item mt-3"
          >
            <span className="studio-nav-icon">
              <FiBarChart2 size={18} aria-hidden />
            </span>
            <span className="text-sm font-medium">Analytics</span>
            <FiArrowUpRight className="ml-auto" aria-hidden />
          </Link>
        )}
      </nav>
      <div className="hidden border-t border-[var(--color-surface-border)] p-4 lg:block">
        <div className="flex items-center gap-3">
          <span className="studio-avatar">
            {(userEmail || "A").slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs">
              {userEmail || "Authenticated editor"}
            </p>
            <p className="mt-1 text-[11px] capitalize text-[var(--color-on-surface-variant)]">
              {userRole}
            </p>
          </div>
        </div>
        <Link
          href="/"
          className="mt-4 flex items-center justify-between text-xs text-[var(--color-on-surface-variant)]"
        >
          View portfolio <FiArrowUpRight aria-hidden />
        </Link>
      </div>
    </aside>
  );
}
