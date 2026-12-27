"use client";

import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useOptimistic, useRef, useTransition, type ComponentProps, type ReactNode } from "react";
import { FiLoader, FiSearch } from "react-icons/fi";
import { notesLibraryHref } from "../lib/notesShared";
import { NotesResultsSkeleton } from "./NotesSkeleton";

type Navigation = {
  pendingHref: string | null;
  navigate: (href: string, scroll?: boolean) => void;
};

const NavigationContext = createContext<Navigation | null>(null);

export function NotesNavigation({ currentHref, children }: { currentHref: string; children: ReactNode }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [pendingHref, setPendingHref] = useOptimistic<string | null, string>(null, (_, href) => href);

  function navigate(href: string, scroll = false) {
    if (href === (pendingHref ?? currentHref)) return;
    startTransition(() => {
      setPendingHref(href);
      router.push(href, { scroll });
    });
  }

  return <NavigationContext.Provider value={{ pendingHref, navigate }}>{children}</NavigationContext.Provider>;
}

export function NotesFilterLink({ href, scroll, ...props }: Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string }) {
  const navigation = useContext(NavigationContext);
  return (
    <Link
      {...props}
      href={href}
      scroll={scroll ?? false}
      data-pending={navigation?.pendingHref === href ? "" : undefined}
      onNavigate={(event) => {
        if (!navigation) return;
        event.preventDefault();
        navigation.navigate(href, scroll);
      }}
    />
  );
}

export function NotesSearch({ query, tag, folder }: { query: string; tag: string; folder?: string }) {
  const navigation = useContext(NavigationContext);
  const input = useRef<HTMLInputElement>(null);
  const submitted = useRef<string | null>(null);
  const pending = navigation?.pendingHref != null;

  useEffect(() => {
    const field = input.current;
    if (field && (submitted.current !== query || field.value.trim() === query)) field.value = query;
    submitted.current = null;
  }, [query]);

  return (
    <div className="notes-toolbar">
      <form action="/notes" className="notes-search" role="search" onSubmit={(event) => {
        if (!navigation) return;
        event.preventDefault();
        const value = input.current?.value.trim() ?? "";
        submitted.current = value;
        navigation.navigate(notesLibraryHref({ query: value, tag, folder }));
      }}>
        <div className="notes-search-field">
          <FiSearch size={16} aria-hidden="true" />
          <input ref={input} name="q" type="search" defaultValue={query} placeholder="Search notes" aria-label="Search notes" className="pw-input" />
        </div>
        {tag && <input type="hidden" name="tag" value={tag} />}
        {folder && <input type="hidden" name="folder" value={folder} />}
        <button type="submit" className="pw-btn">Search</button>
      </form>
      {(query || tag) && <NotesFilterLink href={notesLibraryHref({ folder })} className="notes-reset">Clear filters</NotesFilterLink>}
      <span className="sr-only" role="status">{pending ? "Loading notes…" : ""}</span>
    </div>
  );
}

export function NotesResultsRegion({ children }: { children: ReactNode }) {
  const navigation = useContext(NavigationContext);
  const pending = navigation?.pendingHref != null;
  return (
    <div id="notes-results" className="notes-results-region" aria-busy={pending}>
      {pending && <NotesResultsSkeleton announce={false} />}
      <div hidden={pending}>{children}</div>
    </div>
  );
}

export function NoteLinkIcon({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return pending ? <FiLoader className="notes-link-spinner" aria-hidden="true" /> : children;
}
