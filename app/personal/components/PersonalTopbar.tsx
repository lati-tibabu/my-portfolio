"use client";

import Form from "next/form";
import { useEffect, useRef } from "react";
import { FiSearch } from "react-icons/fi";
import WorkspaceTopbar from "../../components/WorkspaceTopbar";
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
    <WorkspaceTopbar date={date} actions={<QuickCapture />}>
      <Form action="/notes" className="pa-search" role="search">
        <FiSearch size={18} aria-hidden="true" />
        <input ref={searchRef} type="search" name="q" placeholder="Search notes…" aria-label="Search notes" />
        <kbd>⌘K</kbd>
      </Form>
    </WorkspaceTopbar>
  );
}
