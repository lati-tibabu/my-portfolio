"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FiChevronsLeft, FiX } from "react-icons/fi";
import Logo from "./Logo";

export const OPEN_SIDEBAR_EVENT = "personal:open-sidebar";
export const WORKSPACE_SIDEBAR_ID = "workspace-sidebar";
const STORAGE_KEY = "personal-sidebar";

type WorkspaceSidebarProps = {
  home: string;
  homeLabel: string;
  onHome?: () => void;
  children: (collapsed: boolean, close: () => void) => ReactNode;
};

export default function WorkspaceSidebar({ home, homeLabel, onHome, children }: WorkspaceSidebarProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let saved = false;
    try { saved = localStorage.getItem(STORAGE_KEY) === "collapsed"; } catch { /* Storage can be disabled. */ }
    applyCollapsed(saved);
    setCollapsed(saved);
  }, []);

  useEffect(() => setDrawerOpen(false), [pathname]);

  useEffect(() => {
    const open = () => {
      openerRef.current = document.activeElement as HTMLElement | null;
      setDrawerOpen(true);
    };
    window.addEventListener(OPEN_SIDEBAR_EVENT, open);
    return () => window.removeEventListener(OPEN_SIDEBAR_EVENT, open);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    closeRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    // The drawer only exists on small screens; growing the window ends it.
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => setDrawerOpen(false);
    document.addEventListener("keydown", closeOnEscape);
    desktop.addEventListener("change", closeOnDesktop);
    document.documentElement.dataset.modalOpen = "true";
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      desktop.removeEventListener("change", closeOnDesktop);
      delete document.documentElement.dataset.modalOpen;
      openerRef.current?.focus();
    };
  }, [drawerOpen]);

  function toggleCollapsed() {
    const next = !collapsed;
    applyCollapsed(next);
    setCollapsed(next);
    try { localStorage.setItem(STORAGE_KEY, next ? "collapsed" : "open"); } catch { /* It still works for this visit. */ }
  }

  return (
    <>
      {drawerOpen && <div className="pa-backdrop" onClick={() => setDrawerOpen(false)} />}
      <aside id={WORKSPACE_SIDEBAR_ID} className="pa-sidebar" data-open={drawerOpen || undefined}>
        <div className="pa-sidebar-inner">
          <div className="pa-brand">
            <Link
              href={home}
              className="pa-brand-link"
              aria-label={homeLabel}
              onNavigate={(event) => {
                setDrawerOpen(false);
                if (onHome) {
                  event.preventDefault();
                  onHome();
                }
              }}
            >
              <Logo />
            </Link>
            <button
              type="button"
              className="pa-icon-button pa-collapse"
              onClick={toggleCollapsed}
              aria-expanded={!collapsed}
              aria-controls={WORKSPACE_SIDEBAR_ID}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <FiChevronsLeft size={18} aria-hidden="true" />
            </button>
            <button ref={closeRef} type="button" className="pa-icon-button pa-drawer-close" onClick={() => setDrawerOpen(false)} aria-label="Close menu">
              <FiX size={19} aria-hidden="true" />
            </button>
          </div>

          {children(collapsed, () => setDrawerOpen(false))}
        </div>
      </aside>
    </>
  );
}

function applyCollapsed(collapsed: boolean) {
  if (collapsed) document.documentElement.dataset.personalSidebar = "collapsed";
  else delete document.documentElement.dataset.personalSidebar;
}
