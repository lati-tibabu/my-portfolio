"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import NoteEditor from "../../components/NoteEditor";
import WorkspaceHeader from "./WorkspaceHeader";
import AdminNoteWorkspace from "./AdminNoteWorkspace";
import { supabaseBrowser } from "../../lib/supabase/browser";
import { NOTE_COLUMNS, noteFromRow, readingMinutes, type Note } from "../../lib/notesShared";
import { useConfirmDialog } from "../lib/useConfirmDialog";
import { useListState } from "../lib/useListState";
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
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"list" | "edit">("list");
  const [editing, setEditing] = useState<Note | undefined>();
  const { confirm, dialogProps } = useConfirmDialog();

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabaseBrowser
      .from("notes")
      .select(NOTE_COLUMNS)
      .order("is_pinned", { ascending: false })
      .order("updated_at", { ascending: false });
    if (error) {
      setMessage(`Could not load notes: ${error.message}`);
    } else {
      setNotes((data ?? []).map((row) => noteFromRow(row)));
    }
    setLoading(false);
  }, [setMessage]);

  useEffect(() => {
    void load();
  }, [load]);

  const list = useListState<Note>({
    records: notes,
    getId: (item) => item.id,
    match: (item, query) =>
      item.title.toLowerCase().includes(query) ||
      item.content.toLowerCase().includes(query) ||
      item.tags.some((tag) => tag.toLowerCase().includes(query)),
    pageSize: 8,
  });

  const startNew = () => {
    setEditing(undefined);
    setView("edit");
  };

  const remove = (note: Note) => {
    confirm({
      title: "Delete note?",
      message: `"${note.title}" will be permanently removed.`,
      confirmLabel: "Delete",
      onConfirm: async () => {
        const { error } = await supabaseBrowser.from("notes").delete().eq("id", note.id);
        setMessage(error ? `Delete failed: ${error.message}` : "Note deleted.");
        await load();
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
            void load();
          }}
        />
      ) : (
        <div className="space-y-4">
          <WorkspaceHeader
            activeTab="notes"
            count={loading ? undefined : notes.length}
            actions={
              <>
                <Link href="/notes" className="pw-btn">Open notes ↗</Link>
                <Button variant="primary" onClick={startNew}>New note</Button>
              </>
            }
          />
          <Toolbar
            query={list.query}
            onQueryChange={list.setQuery}
            resultCount={list.filtered.length}
            total={notes.length}
            placeholder="Search title, content, or tags..."
          />
          {loading ? (
            <p className="text-sm text-[var(--color-on-surface-variant)]">Loading notes…</p>
          ) : list.filtered.length === 0 ? (
            <EmptyState
              title={notes.length ? "No matches" : "No notes yet"}
              description={notes.length ? "Try a different search." : "Create a Markdown or interactive HTML note."}
            />
          ) : (
            <div className="studio-record-list">
              {list.paged.map((note) => (
                <ListCard
                  key={note.id}
                  title={note.title}
                  meta={note.slug}
                  pills={
                    <>
                      {note.isPinned ? <StatusPill tone="success">Pinned</StatusPill> : null}
                      <StatusPill tone="neutral">{readingMinutes(note.content)} min</StatusPill>
                      {note.tags.map((tag) => (
                        <StatusPill key={tag} tone="neutral">{tag}</StatusPill>
                      ))}
                    </>
                  }
                  onOpen={() => {
                    setEditing(note);
                    setView("edit");
                  }}
                  actions={
                    <>
                      <Button
                        size="sm"
                        onClick={() => {
                          setEditing(note);
                          setView("edit");
                        }}
                      >
                        Edit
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
          <Pagination page={list.page} pageCount={list.pageCount} onPageChange={list.setPage} />
        </div>
      )}
      <ConfirmDialog {...dialogProps} />
    </div>
  );
}
