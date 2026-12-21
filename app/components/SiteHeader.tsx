"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isSharedNotePath } from "../lib/notesShared";
import { isPersonalPath } from "../lib/personalRoutes";
import PersonalThemeToggle from "../personal/components/PersonalThemeToggle";
import CommandPalette from "./CommandPalette";
import Header from "./Header";
import Icon from "./Icon";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";

export default function SiteHeader() {
  const pathname = usePathname();

  if (isPersonalPath(pathname)) {
    const isPersonalHome = pathname === "/personal";
    const isCinemaPersonalSpace = pathname === "/personal" || pathname?.startsWith("/personal/") === true;

    return (
      <header
        className={`site-header sticky top-0 z-50 px-6 print:hidden${
          isCinemaPersonalSpace ? " personal-site-header" : ""
        }`}
      >
        <div className="portfolio-frame mx-auto flex h-20 max-w-[1040px] items-center justify-between gap-4">
          <Link
            href={isPersonalHome ? "/" : "/personal"}
            aria-label={isPersonalHome ? "Back to Lati Tibabu home" : "Back to Personal"}
            className="inline-flex min-h-11 items-center gap-3 hover:opacity-75"
          >
            <Icon name="arrow-left" size={16} />
            <Logo size="medium" />
          </Link>
          {isCinemaPersonalSpace ? <PersonalThemeToggle /> : <ThemeToggle />}
        </div>
      </header>
    );
  }

  if (isSharedNotePath(pathname)) {
    const isSharedPlaylist = pathname?.startsWith("/share/playlist/") === true;

    if (isSharedPlaylist) {
      return (
        <header
          id="shared-note-top"
          className="site-header personal-site-header sticky top-0 z-50 px-6 print:hidden"
        >
          <div className="mx-auto flex h-16 max-w-[1040px] items-center justify-between gap-4">
            <Link href="/" aria-label="Lati Tibabu home" className="inline-flex min-h-11 items-center hover:opacity-75">
              <Logo size="medium" />
            </Link>
            <PersonalThemeToggle />
          </div>
        </header>
      );
    }

    return (
      <header id="shared-note-top" className="site-header sticky top-0 z-50 px-6 print:hidden">
        <div className="mx-auto flex h-16 max-w-[1040px] items-center justify-between gap-4">
          <Link href="/" aria-label="Lati Tibabu home" className="inline-flex min-h-11 items-center hover:opacity-75">
            <Logo size="medium" />
          </Link>
          <ThemeToggle />
        </div>
      </header>
    );
  }

  return (
    <>
      <Header />
      <CommandPalette />
    </>
  );
}
