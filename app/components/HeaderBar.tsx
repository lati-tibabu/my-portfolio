"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Icon from "./Icon";
import Logo from "./Logo";
import "./HeaderBar.css";

export type HeaderLink = {
  name: string;
  href: string;
  /** Only match this exact path, for links that are the root of a section. */
  exact?: boolean;
};

type HeaderBarProps = {
  zone: "site" | "admin" | "personal" | "shared";
  /** Names the area next to the logo, e.g. "Studio". */
  label?: { name: string; href: string };
  links?: HeaderLink[];
  actions: ReactNode;
  showContact?: boolean;
  id?: string;
};

export default function HeaderBar({ zone, label, links = [], actions, showContact, id }: HeaderBarProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      menuButtonRef.current?.focus();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  const current = ({ href, exact }: HeaderLink) =>
    pathname === href || (!exact && pathname.startsWith(`${href}/`)) ? "page" as const : undefined;
  const hasMenu = links.length > 0;

  return (
    <header
      id={id}
      data-zone={zone}
      className="site-header print:hidden"
    >
      <div className="hdr-bar">
        <div className="hdr-row">
          <div className="hdr-brand">
            <Link href="/" aria-label="Lati Tibabu home" className="hdr-logo"><Logo /></Link>
            {label && <Link href={label.href} className="hdr-zone">{label.name}</Link>}
          </div>
          {hasMenu && (
            <nav aria-label="Main navigation" className="hdr-nav">
              {links.map((link) => (
                <Link key={link.href} href={link.href} aria-current={current(link)}>{link.name}</Link>
              ))}
            </nav>
          )}
          <div className="hdr-actions">
            {actions}
            {showContact && <Link href="/#contact" className="hdr-contact">Let’s talk</Link>}
            {hasMenu && (
              <button
                ref={menuButtonRef}
                type="button"
                className="hdr-icon-button hdr-menu-button"
                aria-expanded={open}
                aria-controls="mobile-navigation"
                aria-label={open ? "Close menu" : "Open menu"}
                onClick={() => setOpen(!open)}
              >
                <Icon name={open ? "close" : "menu"} size={18} />
              </button>
            )}
          </div>
        </div>
        {open && (
          <nav id="mobile-navigation" aria-label="Mobile navigation" className="hdr-menu">
            {links.map((link) => (
              <Link key={link.href} href={link.href} aria-current={current(link)} onClick={() => setOpen(false)}>{link.name}</Link>
            ))}
            {showContact && <Link href="/#contact" onClick={() => setOpen(false)}>Let’s talk</Link>}
          </nav>
        )}
      </div>
    </header>
  );
}
