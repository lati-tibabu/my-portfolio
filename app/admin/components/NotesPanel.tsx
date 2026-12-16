"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import NoteEditor from "../../components/NoteEditor";
import { supabaseBrowser } from "../../lib/supabase/browser";
import { NOTE_COLUMNS, noteFromRow, readingMinutes, type Note } from "../../lib/notesShared";
import { useConfirmDialog } from "../lib/useConfirmDialog";
import { useListState } from "../lib/useListState";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ListCard,
  PanelHeader,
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
      <PanelHeader
        title="Notes"
        subtitle="Private markdown"
        count={notes.length}
        views={[
          { key: "list", label: "List" },
          { key: "edit", label: "New" },
        ]}
        view={view}
        onViewChange={(next) => (next === "edit" ? startNew() : setView("list"))}
        actions={
          <Link
            href="/notes"
            className="rounded-lg border border-[var(--color-surface-border)] px-3 py-2 text-xs font-semibold hover:bg-[var(--color-surface-container-low)]"
          >
            Open notes ↗
          </Link>
        }
      />

      {view === "edit" ? (
        <NoteEditor
          key={editing?.id ?? "new"}
          note={editing}
          onCancel={() => setView("list")}
          onSaved={() => {
            setMessage("Note saved.");
            setView("list");
            void load();
          }}
        />
      ) : (
        <div className="space-y-4">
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
              description={notes.length ? "Try a different search." : "Capture thoughts, plans and diagrams in markdown."}
              action={notes.length ? undefined : <Button variant="primary" onClick={startNew}>New note</Button>}
            />
          ) : (
            <div className="space-y-3">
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
                      <Link
                        href={`/notes/${note.slug}`}
                        className="rounded-lg border border-[var(--color-surface-border)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--color-surface-container-low)]"
                      >
                        View
                      </Link>
                      <Button
                        size="sm"
                        onClick={() => {
                          setEditing(note);
                          setView("edit");
                        }}
                      >
                        Edit
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => remove(note)}>
                        Delete
                      </Button>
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
