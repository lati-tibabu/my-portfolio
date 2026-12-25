"use client";

import Form from "next/form";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { FiArrowUpRight, FiMenu, FiSearch } from "react-icons/fi";
import ThemeToggle from "../../components/ThemeToggle";
import { OPEN_SIDEBAR_EVENT } from "./PersonalSidebar";
import QuickCapture from "./QuickCapture";

export default function PersonalTopbar({ date }: { date: string }) {
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      searchRef.current?.focus();
      searchRef.current?.select();
    };
    document.addEventListener("keydown", focusSearch);
    return () => document.removeEventListener("keydown", focusSearch);
  }, []);

  return (
    <div className="pa-topbar">
      <button
        type="button"
        className="pa-icon-button pa-menu-button"
        aria-label="Open menu"
        aria-controls="personal-sidebar"
        onClick={() => window.dispatchEvent(new Event(OPEN_SIDEBAR_EVENT))}
      >
        <FiMenu size={20} aria-hidden="true" />
      </button>
      <Form action="/notes" className="pa-search" role="search">
        <FiSearch size={18} aria-hidden="true" />
        <input ref={searchRef} type="search" name="q" placeholder="Search notes…" aria-label="Search notes" />
        <kbd>⌘K</kbd>
      </Form>
      <span className="pa-date">{date}</span>
      <Link href="/" className="pa-topbar-link">Website <FiArrowUpRight size={14} aria-hidden="true" /></Link>
      <ThemeToggle />
      <QuickCapture />
    </div>
  );
}
