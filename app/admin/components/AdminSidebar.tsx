"use client";

import Link, { useLinkStatus } from "next/link";
import {
  FiArrowUpRight, FiAward, FiBarChart2, FiBookOpen, FiBox, FiEdit3, FiFileText,
  FiGitBranch, FiGlobe, FiGrid, FiImage, FiLayout, FiLoader, FiMessageSquare,
  FiTerminal, FiTrendingUp, FiUsers,
} from "react-icons/fi";
import type { IconType } from "react-icons";
import WorkspaceSidebar from "../../components/WorkspaceSidebar";
import { adminNavItems, isTabAllowedForRole, type AdminRole } from "../lib/constants";
import type { TabKey } from "../lib/types";

const icons = {
  overview: FiGrid,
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

const groups: { title: string; tabs: (TabKey | "overview")[] }[] = [
  { title: "Workspace", tabs: ["overview", "graphics", "marketplace", "blog", "testimonials"] },
  { title: "Website", tabs: ["hero", "dev-journey", "certifications", "stats", "resume"] },
  { title: "Tools", tabs: ["users", "notes", "mcp"] },
];

type AdminSidebarProps = {
  activeTab: TabKey | "analytics" | "overview";
  onChange?: (tab: TabKey | "overview") => void;
  userRole: AdminRole;
};

export default function AdminSidebar({ activeTab, onChange, userRole }: AdminSidebarProps) {
  return (
    <WorkspaceSidebar home="/admin" homeLabel="CMS overview" onHome={onChange ? () => onChange("overview") : undefined}>
      {(collapsed, close) => (
        <>
          <nav className="pa-nav" aria-label="Content studio">
            {groups.map(({ title, tabs }) => {
              const allowed = tabs.filter((tab) => tab === "overview" || isTabAllowedForRole(tab, userRole));
              if (allowed.length === 0) return null;
              return (
                <section key={title} className="pa-nav-group">
                  <h2 className="pa-nav-title pw-kicker">{title}</h2>
                  <ul>
                    {allowed.map((tab) => {
                      const label = tab === "overview" ? "Overview" : adminNavItems.find((item) => item.tab === tab)?.label;
                      const Icon = icons[tab];
                      const current = activeTab === tab ? "page" as const : undefined;
                      return (
                        <li key={tab}>
                          {onChange ? (
                            <button
                              type="button"
                              className="pa-nav-link"
                              aria-current={current}
                              title={collapsed ? label : undefined}
                              onClick={() => { onChange(tab); close(); }}
                            >
                              <Icon size={18} aria-hidden />
                              <span className="pa-label">{label}</span>
                            </button>
                          ) : (
                            <Link
                              href={tab === "overview" ? "/admin" : `/admin#${tab}`}
                              className="pa-nav-link"
                              aria-current={current}
                              title={collapsed ? label : undefined}
                            >
                              <NavIcon Icon={Icon} />
                              <span className="pa-label">{label}</span>
                            </Link>
                          )}
                        </li>
                      );
                    })}
                    {title === "Tools" && userRole === "admin" && (
                      <li>
                        <Link
                          href="/admin/analytics"
                          className="pa-nav-link"
                          aria-current={activeTab === "analytics" ? "page" : undefined}
                          title={collapsed ? "Analytics" : undefined}
                          onClick={activeTab === "analytics" ? close : undefined}
                        >
                          <NavIcon Icon={FiBarChart2} />
                          <span className="pa-label">Analytics</span>
                        </Link>
                      </li>
                    )}
                  </ul>
                </section>
              );
            })}
          </nav>
          <div className="pa-sidebar-foot">
            {userRole === "admin" && (
              <Link href="/personal" className="pa-nav-link" title={collapsed ? "Personal workspace" : undefined}>
                <FiGrid size={18} aria-hidden />
                <span className="pa-label">Personal workspace</span>
              </Link>
            )}
            <Link href="/" className="pa-site-link" title={collapsed ? "Visit latitibabu.com" : undefined}>
              <FiGlobe size={18} aria-hidden />
              <span className="pa-label"><small>Visit my website</small>latitibabu.com</span>
              <FiArrowUpRight size={16} className="pa-site-arrow" aria-hidden />
            </Link>
          </div>
        </>
      )}
    </WorkspaceSidebar>
  );
}

function NavIcon({ Icon }: { Icon: IconType }) {
  const { pending } = useLinkStatus();
  return pending ? <FiLoader size={18} className="pa-spin" aria-hidden /> : <Icon size={18} aria-hidden />;
}
