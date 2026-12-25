"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { IconType } from "react-icons";
import {
  FiAlertTriangle,
  FiArrowUpRight,
  FiBookOpen,
  FiCalendar,
  FiCheckSquare,
  FiChevronsLeft,
  FiFileText,
  FiFilm,
  FiFolder,
  FiGlobe,
  FiGrid,
  FiInbox,
  FiLoader,
  FiMinusCircle,
  FiMusic,
  FiSettings,
  FiSun,
  FiX,
} from "react-icons/fi";
import Logo from "../../components/Logo";

type NavItem = { href: string; label: string; Icon: IconType; exact?: boolean; count?: number };

type PersonalSidebarProps = {
  projects: { id: string; title: string; health: string }[];
  inboxCount: number;
  tasksDueCount: number;
};

export const OPEN_SIDEBAR_EVENT = "personal:open-sidebar";
const STORAGE_KEY = "personal-sidebar";

export default function PersonalSidebar({ projects, inboxCount, tasksDueCount }: PersonalSidebarProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const groups: { title: string; items: NavItem[] }[] = [
    {
      title: "Workspace",
      items: [
        { href: "/personal", label: "Dashboard", Icon: FiGrid, exact: true },
        { href: "/personal/today", label: "Today", Icon: FiSun },
        { href: "/personal/inbox", label: "Inbox", Icon: FiInbox, count: inboxCount },
        { href: "/personal/follow-ups", label: "Tasks & follow-ups", Icon: FiCheckSquare, count: tasksDueCount },
        { href: "/personal/projects", label: "Projects", Icon: FiFolder },
        { href: "/personal/review", label: "Weekly review", Icon: FiCalendar },
      ],
    },
    {
      title: "Library",
      items: [
        { href: "/notes", label: "Notes", Icon: FiFileText },
        { href: "/personal/books", label: "Books", Icon: FiBookOpen },
        { href: "/personal/movies", label: "Movies", Icon: FiFilm },
        { href: "/personal/playlists", label: "Playlists", Icon: FiMusic },
      ],
    },
  ];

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

  const current = ({ href, exact }: Pick<NavItem, "href" | "exact">) =>
    pathname === href || (!exact && pathname.startsWith(`${href}/`)) ? "page" as const : undefined;

  return (
    <>
      {drawerOpen && <div className="pa-backdrop" onClick={() => setDrawerOpen(false)} />}
      <aside id="personal-sidebar" className="pa-sidebar" data-open={drawerOpen || undefined}>
        <div className="pa-sidebar-inner">
          <div className="pa-brand">
            <Link href="/personal" className="pa-brand-link" aria-label="Personal dashboard">
              <Logo />
            </Link>
            <button
              type="button"
              className="pa-icon-button pa-collapse"
              onClick={toggleCollapsed}
              aria-expanded={!collapsed}
              aria-controls="personal-sidebar"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <FiChevronsLeft size={18} aria-hidden="true" />
            </button>
            <button ref={closeRef} type="button" className="pa-icon-button pa-drawer-close" onClick={() => setDrawerOpen(false)} aria-label="Close menu">
              <FiX size={19} aria-hidden="true" />
            </button>
          </div>

          <nav className="pa-nav" aria-label="Personal">
            {groups.map(({ title, items }) => (
              <section key={title} className="pa-nav-group">
                <h2 className="pa-nav-title pw-kicker">{title}</h2>
                <ul>
                  {items.map(({ href, label, Icon, exact, count }) => (
                    <li key={href}>
                      <Link href={href} className="pa-nav-link" aria-current={current({ href, exact })} title={collapsed ? label : undefined}>
                        <NavIcon Icon={Icon} />
                        <span className="pa-label">{label}</span>
                        {count ? <span className="pa-count">{count > 99 ? "99+" : count}</span> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {projects.length > 0 && (
              <section className="pa-nav-group pa-nav-projects">
                <h2 className="pa-nav-title pw-kicker">Active projects</h2>
                <ul>
                  {projects.map((project) => (
                    <li key={project.id}>
                      <Link href={`/personal/projects/${project.id}`} className="pa-project-link" aria-current={current({ href: `/personal/projects/${project.id}` })}>
                        {project.health === "blocked" ? (
                          <FiMinusCircle aria-hidden="true" />
                        ) : project.health === "at_risk" ? (
                          <FiAlertTriangle aria-hidden="true" />
                        ) : (
                          <span className="pa-project-box" aria-hidden="true" />
                        )}
                        <span className="truncate">{project.title}</span>
                        {project.health !== "on_track" && <span className="sr-only">({project.health.replace("_", " ")})</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </nav>

          <div className="pa-sidebar-foot">
            <Link href="/admin" className="pa-nav-link" title={collapsed ? "Website admin" : undefined}>
              <FiSettings size={18} aria-hidden="true" />
              <span className="pa-label">Website admin</span>
            </Link>
            <Link href="/" className="pa-site-link" title={collapsed ? "Visit latitibabu.com" : undefined}>
              <FiGlobe size={18} aria-hidden="true" />
              <span className="pa-label"><small>Visit my website</small>latitibabu.com</span>
              <FiArrowUpRight size={16} className="pa-site-arrow" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </aside>
    </>
  );
}

/* Pages have no loading.tsx on purpose: with that boundary, React sometimes never
   showed the refreshed page after a quick action. The clicked link spins instead. */
function NavIcon({ Icon }: { Icon: IconType }) {
  const { pending } = useLinkStatus();
  return pending ? <FiLoader size={18} className="pa-spin" aria-hidden="true" /> : <Icon size={18} aria-hidden="true" />;
}

function applyCollapsed(collapsed: boolean) {
  if (collapsed) document.documentElement.dataset.personalSidebar = "collapsed";
  else delete document.documentElement.dataset.personalSidebar;
}
