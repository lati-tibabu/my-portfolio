"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isSharedNotePath } from "../lib/notesShared";
import { isMoviesPath, isPersonalPath } from "../lib/personalRoutes";
import CommandPalette from "./CommandPalette";
import Header from "./Header";
import Icon from "./Icon";
import Logo from "./Logo";

export default function SiteHeader() {
  const pathname = usePathname();

  if (isPersonalPath(pathname)) {
    const isPersonalHome = pathname === "/personal";

    return (
      <header className={`site-header sticky top-0 z-50 px-6 print:hidden${isMoviesPath(pathname) ? " movie-site-header" : ""}`}>
        <div className="portfolio-frame mx-auto flex h-20 max-w-[1120px] items-center">
          <Link
            href={isPersonalHome ? "/" : "/personal"}
            aria-label={isPersonalHome ? "Back to Lati Tibabu home" : "Back to Personal"}
            className="inline-flex min-h-11 items-center gap-3 hover:opacity-75"
          >
            <Icon name="arrow-left" size={16} />
            <Logo size="medium" />
          </Link>
        </div>
      </header>
    );
  }

  if (isSharedNotePath(pathname)) {
    return (
      <header id="shared-note-top" className="flex h-16 items-center justify-center px-6 print:hidden">
        <Link href="/" aria-label="Lati Tibabu home" className="inline-flex min-h-11 items-center">
          <Logo size="medium" />
        </Link>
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
