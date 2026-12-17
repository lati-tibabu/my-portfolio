"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isSharedNotePath } from "../lib/notesShared";
import CommandPalette from "./CommandPalette";
import Header from "./Header";
import Logo from "./Logo";

export default function SiteHeader() {
  const pathname = usePathname();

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
