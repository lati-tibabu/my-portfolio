"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import type { IconType } from "react-icons";
import {
  FiAlertTriangle,
  FiArrowUpRight,
  FiBookOpen,
  FiCalendar,
  FiCheckSquare,
  FiDollarSign,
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
} from "react-icons/fi";
import WorkspaceSidebar from "../../components/WorkspaceSidebar";

type NavItem = { href: string; label: string; Icon: IconType; exact?: boolean; count?: number };

type PersonalSidebarProps = {
  projects: { id: string; title: string; health: string }[];
  inboxCount: number;
  tasksDueCount: number;
};

export default function PersonalSidebar({ projects, inboxCount, tasksDueCount }: PersonalSidebarProps) {
  const pathname = usePathname();
  const groups: { title: string; items: NavItem[] }[] = [
    {
      title: "Workspace",
      items: [
        { href: "/personal", label: "Dashboard", Icon: FiGrid, exact: true },
        { href: "/personal/today", label: "Today", Icon: FiSun },
        { href: "/personal/inbox", label: "Inbox", Icon: FiInbox, count: inboxCount },
        { href: "/personal/follow-ups", label: "Tasks & follow-ups", Icon: FiCheckSquare, count: tasksDueCount },
        { href: "/personal/projects", label: "Projects", Icon: FiFolder },
        { href: "/personal/finance", label: "Finance", Icon: FiDollarSign },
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

  const current = ({ href, exact }: Pick<NavItem, "href" | "exact">) =>
    pathname === href || (!exact && pathname.startsWith(`${href}/`)) ? "page" as const : undefined;

  return (
    <WorkspaceSidebar home="/personal" homeLabel="Personal dashboard">
      {(collapsed) => (
        <>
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
        </>
      )}
    </WorkspaceSidebar>
  );
}

/* Pages have no loading.tsx on purpose: with that boundary, React sometimes never
   showed the refreshed page after a quick action. The clicked link spins instead. */
function NavIcon({ Icon }: { Icon: IconType }) {
  const { pending } = useLinkStatus();
  return pending ? <FiLoader size={18} className="pa-spin" aria-hidden="true" /> : <Icon size={18} aria-hidden="true" />;
}
