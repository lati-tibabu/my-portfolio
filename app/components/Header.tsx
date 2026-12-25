"use client";

import React, { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { FiSearch } from "react-icons/fi";
import ThemeToggle from "./ThemeToggle";
import HeaderBar, { type HeaderLink } from "./HeaderBar";
import Icon from "./Icon";
import { hasSupabaseBrowserConfig, supabaseBrowser } from "../lib/supabase/browser";

export default function Header() {
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const adminName = useMemo(
    () => (adminEmail ? adminEmail.split("@")[0] : "Admin"),
    [adminEmail],
  );

  const links: HeaderLink[] = isAdminRoute
    ? [
        ...(adminEmail ? [{ name: "Content", href: "/admin", exact: true }] : []),
        ...(isAdmin
          ? [
              { name: "Analytics", href: "/admin/analytics" },
              { name: "Personal", href: "/personal" },
            ]
          : []),
        { name: "Website", href: "/", exact: true },
      ]
    : [
        { name: "Work", href: "/#work" },
        { name: "Products", href: "/marketplace" },
        { name: "About", href: "/about" },
        { name: "Writing", href: "/blog" },
        ...(isAdmin ? [{ name: "Personal", href: "/personal" }] : []),
        ...(adminEmail ? [{ name: "Admin", href: "/admin" }] : []),
      ];

  useEffect(() => {
    let mounted = true;
    const hydrate = async () => {
      if (!supabaseBrowser || !hasSupabaseBrowserConfig()) return;
      const { data } = await supabaseBrowser.auth.getSession();
      if (!mounted) return;
      setAdminEmail(data.session?.user?.email ?? null);
      void checkAdmin(data.session?.user?.id);
    };
    const checkAdmin = async (userId?: string) => {
      if (!userId) {
        if (mounted) setIsAdmin(false);
        return;
      }
      const { data: profile } = await supabaseBrowser
        .from("profiles")
        .select("role")
        .eq("id", userId)
        .maybeSingle();
      if (mounted) setIsAdmin(profile?.role === "admin");
    };
    hydrate();

    if (!supabaseBrowser || !hasSupabaseBrowserConfig()) {
      return () => {
        mounted = false;
      };
    }

    const {
      data: { subscription },
    } = supabaseBrowser.auth.onAuthStateChange((_event, session) => {
      setAdminEmail(session?.user?.email ?? null);
      if (!session?.user) setIsAdmin(false);
      else if (_event === "SIGNED_IN" || _event === "INITIAL_SESSION") {
        void checkAdmin(session.user.id);
      }
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleAdminSignOut = async () => {
    if (supabaseBrowser) {
      await supabaseBrowser.auth.signOut();
    }
    router.refresh();
  };

  const openCommandPalette = () => {
    window.dispatchEvent(new CustomEvent("portfolio:open-command-palette"));
  };

  return (
    <HeaderBar
      zone={isAdminRoute ? "admin" : "site"}
      label={isAdminRoute ? { name: "Studio", href: "/admin" } : undefined}
      links={links}
      showContact={!isAdminRoute}
      actions={
        <>
          <button
            type="button"
            className="hdr-search"
            onClick={openCommandPalette}
            aria-label="Open quick command menu (Ctrl+K or Cmd+K)"
            title="Quick search & commands (⌘K)"
          >
            <FiSearch size={16} aria-hidden />
            <span>Search</span>
            <kbd>⌘K</kbd>
          </button>
          <ThemeToggle />
          {isAdminRoute && adminEmail && (
            <button
              type="button"
              className="hdr-icon-button"
              onClick={handleAdminSignOut}
              aria-label={`Sign out ${adminName}`}
              title="Sign out"
            >
              <Icon name="power" size={16} />
            </button>
          )}
        </>
      }
    />
  );
}
