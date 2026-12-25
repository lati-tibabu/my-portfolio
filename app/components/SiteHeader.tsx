"use client";

import { usePathname } from "next/navigation";
import { isSharedNotePath } from "../lib/notesShared";
import { isPersonalPath } from "../lib/personalRoutes";
import PersonalThemeToggle from "../personal/components/PersonalThemeToggle";
import CommandPalette from "./CommandPalette";
import Header from "./Header";
import HeaderBar, { type HeaderLink } from "./HeaderBar";
import ThemeToggle from "./ThemeToggle";

const personalLinks: HeaderLink[] = [
  { name: "Overview", href: "/personal", exact: true },
  { name: "Notes", href: "/notes" },
  { name: "Movies", href: "/personal/movies" },
  { name: "Admin", href: "/admin" },
  { name: "Website", href: "/", exact: true },
];

export default function SiteHeader() {
  const pathname = usePathname();

  if (isPersonalPath(pathname)) {
    const cinema = pathname === "/personal" || pathname.startsWith("/personal/");
    return (
      <HeaderBar
        zone="personal"
        label={{ name: "Personal", href: "/personal" }}
        links={personalLinks}
        actions={cinema ? <PersonalThemeToggle /> : <ThemeToggle />}
      />
    );
  }

  if (isSharedNotePath(pathname)) {
    const cinema = pathname.startsWith("/share/playlist/");
    return (
      <HeaderBar
        id="shared-note-top"
        zone="shared"
        actions={cinema ? <PersonalThemeToggle /> : <ThemeToggle />}
      />
    );
  }

  return (
    <>
      <Header />
      <CommandPalette />
    </>
  );
}
