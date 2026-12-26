"use client";

import { usePathname, useSelectedLayoutSegments } from "next/navigation";
import { isAdminPath, isPersonalPath } from "../lib/personalRoutes";
import CommandPalette from "./CommandPalette";
import Header from "./Header";
import HeaderBar from "./HeaderBar";
import ThemeToggle from "./ThemeToggle";

export default function SiteHeader() {
  const pathname = usePathname();
  // The route, not the address: on the notes subdomain /share is not in the path.
  const [section] = useSelectedLayoutSegments();

  // The personal app brings its own sidebar and top bar.
  if (isPersonalPath(pathname) || isAdminPath(pathname)) return null;

  if (section === "share") {
    return <HeaderBar id="shared-note-top" zone="shared" actions={<ThemeToggle />} />;
  }

  return (
    <>
      <Header />
      <CommandPalette />
    </>
  );
}
