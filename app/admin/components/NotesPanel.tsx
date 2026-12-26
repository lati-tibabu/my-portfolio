"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import NoteEditor from "../../components/NoteEditor";
import WorkspaceHeader from "./WorkspaceHeader";
import AdminNoteWorkspace from "./AdminNoteWorkspace";
import { supabaseBrowser } from "../../lib/supabase/browser";
import { NOTE_COLUMNS, noteFromRow, type Note } from "../../lib/notesShared";
import { useConfirmDialog } from "../lib/useConfirmDialog";
import { ADMIN_NOTES_PAGE_SIZE, loadAdminNotesPage, searchAdminNotes, type AdminNoteSummary } from "../lib/notes";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ListCard,
  RowMenu,
  Pagination,
  StatusPill,
  Toolbar,
} from "./ui";

export default function NotesPanel({ setMessage }: { setMessage: (value: string) => void }) {
  const [notes, setNotes] = useState<AdminNoteSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [view, setView] = useState<"list" | "edit">("list");
  const [editing, setEditing] = useState<Note | undefined>();
  const [openingId, setOpeningId] = useState<string>();
  const openRequest = useRef<AbortController | null>(null);
  const { confirm, dialogProps } = useConfirmDialog();
  const normalizedQuery = query.trim().toLowerCase();
  const requestPage = search ? 1 : page;

  useEffect(() => {
    if (normalizedQuery === search) return;
    const timer = window.setTimeout(() => {
      setPage(1);
      setSearch(normalizedQuery);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [normalizedQuery, search]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");

    async function load() {
      try {
        const result = search
          ? await searchAdminNotes(search, controller.signal)
          : await loadAdminNotesPage(requestPage, controller.signal);
        if (controller.signal.aborted) return;
        const lastPage = Math.max(1, Math.ceil(result.total / ADMIN_NOTES_PAGE_SIZE));
        if (!search && requestPage > lastPage) {
          setPage(lastPage);
          return;
        }
        setNotes(result.rows);
        setTotal(result.total);
        setLoading(false);
      } catch (error) {
        if (controller.signal.aborted) return;
        setLoadError(error instanceof Error ? error.message : "Could not load notes.");
        setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [search, requestPage, refresh]);

  useEffect(() => () => openRequest.current?.abort(), []);

  const resultCount = search ? notes.length : total;
  const pageCount = Math.max(1, Math.ceil(resultCount / ADMIN_NOTES_PAGE_SIZE));
  const visiblePage = Math.min(page, pageCount);
  const visibleNotes = search
    ? notes.slice((visiblePage - 1) * ADMIN_NOTES_PAGE_SIZE, visiblePage * ADMIN_NOTES_PAGE_SIZE)
    : notes;

  const startNew = () => {
    openRequest.current?.abort();
    setOpeningId(undefined);
    setEditing(undefined);
    setView("edit");
  };

  async function openNote(id: string) {
    openRequest.current?.abort();
    const controller = new AbortController();
    openRequest.current = controller;
    setOpeningId(id);
    setMessage("");
    try {
      const { data, error } = await supabaseBrowser.from("notes")
        .select(NOTE_COLUMNS)
        .eq("id", id)
        .abortSignal(controller.signal)
        .maybeSingle();
      if (controller.signal.aborted) return;
      if (error) throw new Error(error.message);
      if (!data) throw new Error("This note no longer exists.");
      setEditing(noteFromRow(data));
      setView("edit");
    } catch (error) {
      if (!controller.signal.aborted) {
        setMessage(error instanceof Error ? error.message : "Could not open this note.");
      }
    } finally {
      if (!controller.signal.aborted) setOpeningId(undefined);
    }
  }

  const remove = (note: AdminNoteSummary) => {
    confirm({
      title: "Delete note?",
      message: `"${note.title}" will be permanently removed.`,
      confirmLabel: "Delete",
      onConfirm: async () => {
        const { error } = await supabaseBrowser.from("notes").delete().eq("id", note.id);
        setMessage(error ? `Delete failed: ${error.message}` : "Note deleted.");
        setRefresh((current) => current + 1);
      },
    });
  };

  return (
    <div className="min-w-0 space-y-4">
      {view === "edit" ? (
        <NoteEditor
          key={editing?.id ?? "new"}
          note={editing}
          renderWorkspace={(slots) => (
            <AdminNoteWorkspace editing={Boolean(editing)} slots={slots} />
          )}
          onCancel={() => setView("list")}
          onSaved={() => {
            setMessage("Note saved.");
            setView("list");
            setPage(1);
            setRefresh((current) => current + 1);
          }}
        />
      ) : (
        <div className="space-y-4">
          <WorkspaceHeader
            activeTab="notes"
            count={loading ? undefined : total}
            actions={
              <>
                <Link href="/notes" className="pw-btn">Open notes ↗</Link>
                <Button variant="primary" onClick={startNew}>New note</Button>
              </>
            }
          />
          <Toolbar
            query={query}
            onQueryChange={setQuery}
            resultCount={!loading && !loadError && search === normalizedQuery ? resultCount : undefined}
            total={total}
            placeholder="Search title, content, or tags..."
          />
          {loading ? (
            <p role="status" className="pw-meta">Loading notes…</p>
          ) : loadError ? (
            <div className="space-y-3">
              <p role="alert" className="pw-error">Could not load notes. {loadError}</p>
              <Button onClick={() => setRefresh((current) => current + 1)}>Retry</Button>
            </div>
          ) : visibleNotes.length === 0 ? (
            <EmptyState
              title={search ? "No matches" : "No notes yet"}
              description={search ? "Try a different search." : "Create a Markdown or interactive HTML note."}
            />
          ) : (
            <div className="studio-record-list">
              {visibleNotes.map((note) => (
                <ListCard
                  key={note.id}
                  title={note.title}
                  meta={note.slug}
                  pills={
                    <>
                      {note.is_pinned ? <StatusPill tone="success">Pinned</StatusPill> : null}
                      {note.tags.map((tag) => (
                        <StatusPill key={tag} tone="neutral">{tag}</StatusPill>
                      ))}
                    </>
                  }
                  onOpen={() => void openNote(note.id)}
                  actions={
                    <>
                      <Button size="sm" onClick={() => void openNote(note.id)} disabled={openingId === note.id}>
                        {openingId === note.id ? "Opening…" : "Edit"}
                      </Button>
                      <RowMenu label={note.title}>
                        <Link href={`/notes/${note.slug}`}>View note ↗</Link>
                        <Button size="sm" variant="danger" onClick={() => remove(note)}>Delete</Button>
                      </RowMenu>
                    </>
                  }
                />
              ))}
            </div>
          )}
          {!loading && !loadError && <Pagination page={visiblePage} pageCount={pageCount} onPageChange={setPage} />}
        </div>
      )}
      <ConfirmDialog {...dialogProps} />
    </div>
  );
}
