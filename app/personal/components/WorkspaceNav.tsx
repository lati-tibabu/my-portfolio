"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FiBookOpen,
  FiCalendar,
  FiCheckSquare,
  FiFileText,
  FiFilm,
  FiFolder,
  FiInbox,
  FiMusic,
  FiSun,
} from "react-icons/fi";

const navItems = [
  { href: "/personal/today", label: "Today", Icon: FiSun },
  { href: "/personal/inbox", label: "Inbox", Icon: FiInbox },
  { href: "/personal/projects", label: "Projects", Icon: FiFolder },
  { href: "/personal/follow-ups", label: "Follow-ups", Icon: FiCheckSquare },
  { href: "/personal/books", label: "Books", Icon: FiBookOpen },
  { href: "/personal/review", label: "Review", Icon: FiCalendar },
  { href: "/notes", label: "Notes", Icon: FiFileText },
  { href: "/personal/movies", label: "Movies", Icon: FiFilm },
  { href: "/personal/playlists", label: "Playlists", Icon: FiMusic },
];

export default function WorkspaceNav() {
  const pathname = usePathname();

  return (
    <nav className="pw-nav" aria-label="Personal workspace navigation">
      {navItems.map(({ href, label, Icon }) => {
        const active = pathname === href || pathname?.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className="pw-nav-link"
          >
            <Icon size={15} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
