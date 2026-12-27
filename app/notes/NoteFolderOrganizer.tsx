"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, useTransition, type DragEvent, type ReactNode } from "react";
import { FiChevronDown, FiChevronRight, FiEdit2, FiFolder, FiFolderPlus, FiGrid, FiInbox, FiMove, FiTrash2, FiX } from "react-icons/fi";
import { noteFolderEntries, notesLibraryHref, type NoteFolder } from "../lib/notesShared";
import { changeNoteFolder } from "./actions";
import NoteFolderShare from "./NoteFolderShare";
import { NotesFilterLink } from "./NotesNavigation";

type NoteToMove = { id: string; title: string; folderId: string | null };
type FolderDialog = { type: "create"; parentId?: string }
  | { type: "rename"; folder: NoteFolder }
  | { type: "delete"; folder: NoteFolder }
  | { type: "move"; note: NoteToMove };
type MoveControls = {
  pending: boolean;
  openMove: (note: NoteToMove) => void;
  startDrag: (event: DragEvent, note: NoteToMove) => void;
  endDrag: () => void;
};

const MoveContext = createContext<MoveControls | null>(null);

export function NoteMoveButton({ note }: { note: NoteToMove }) {
  const controls = useContext(MoveContext);
  if (!controls) return null;
  return (
    <button type="button" className="notes-move-button" draggable={!controls.pending} disabled={controls.pending}
      aria-label={`Move ${note.title}`} aria-haspopup="dialog" title="Move note or drag to a folder"
      onClick={() => controls.openMove(note)}
      onDragStart={(event) => controls.startDrag(event, note)} onDragEnd={controls.endDrag}>
      <FiMove size={15} aria-hidden="true" />
    </button>
  );
}

export default function NoteFolderOrganizer({ folders, folder, query, tag, children }: {
  folders: NoteFolder[]; folder?: string; query: string; tag: string; children: ReactNode;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [dialog, setDialog] = useState<FolderDialog | null>(null);
  const [dragged, setDragged] = useState<NoteToMove | null>(null);
  const [dropTarget, setDropTarget] = useState<string>();
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const active = folders.find(({ id }) => id === folder);
  const entries = useMemo(() => noteFolderEntries(folders), [folders]);
  const error = feedback?.type === "error" ? feedback.text : "";
  const status = pending && !dialog ? "Updating folders…" : feedback?.type === "success" ? feedback.text : "";
  const title = dialog?.type === "move" ? "Move note" : dialog?.type === "rename" ? "Rename folder"
    : dialog?.type === "delete" ? "Delete folder" : "New folder";

  useEffect(() => {
    if (dialog && !dialogRef.current?.open) dialogRef.current?.showModal();
  }, [dialog]);

  function openDialog(next: FolderDialog) {
    setFeedback(null);
    setDialog(next);
  }

  function endDrag() {
    setDragged(null);
    setDropTarget(undefined);
  }

  function save(change: Parameters<typeof changeNoteFolder>[0], success: string) {
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await changeNoteFolder(change);
        if (result.error) {
          setFeedback({ type: "error", text: result.error });
          return;
        }
        dialogRef.current?.close();
        setFeedback({ type: "success", text: success });
        if (change.type === "create" && change.parentId) {
          setCollapsed((current) => current.filter((id) => id !== change.parentId));
        }
        if (change.type === "delete" && folder === change.id) router.replace(notesLibraryHref({ query, tag }));
      } catch {
        setFeedback({ type: "error", text: "Could not save the folder change. Try again." });
      }
    });
  }

  function move(note: NoteToMove, target: string | null) {
    if (note.folderId === target) {
      dialogRef.current?.close();
      return;
    }
    const destination = entries.find(({ folder }) => folder.id === target)?.path.join(" / ") ?? "Unfiled";
    save({ type: "move", id: note.id, folderId: target }, `Moved to ${destination}.`);
  }

  const destinations = [
    { id: undefined, name: "All notes", icon: FiGrid, ancestors: [], hasChildren: false, path: ["All notes"] },
    { id: "unfiled", name: "Unfiled", icon: FiInbox, ancestors: [], hasChildren: false, path: ["Unfiled"] },
    ...entries.filter(({ ancestors }) => !ancestors.some((id) => collapsed.includes(id)))
      .map(({ folder, ancestors, hasChildren, path }) => ({ ...folder, icon: FiFolder, ancestors, hasChildren, path })),
  ];

  return (
    <MoveContext.Provider value={folders.length ? {
      pending,
      openMove: (note) => openDialog({ type: "move", note }),
      startDrag: (event, note) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("application/x-portfolio-note", note.id);
        setDragged(note);
      },
      endDrag,
    } : null}>
      <div className="notes-library-layout">
        <aside className="notes-folder-sidebar" aria-labelledby="note-folders-title">
          <div className="notes-folder-heading">
            <h2 id="note-folders-title" className="pw-kicker">Folders</h2>
            <button type="button" className="pa-icon-button" title="New folder" aria-label="New folder"
              aria-haspopup="dialog" disabled={pending} onClick={() => openDialog({ type: "create" })}>
              <FiFolderPlus size={17} aria-hidden="true" />
            </button>
          </div>
          <nav className="notes-folder-nav" aria-label="Note folders">
            {destinations.map(({ id, name, icon: Icon, ancestors, hasChildren, path }) => {
              const target = id === "unfiled" ? null : id;
              const canDrop = Boolean(dragged && id && dragged.folderId !== target && !pending);
              const expanded = Boolean(id && !collapsed.includes(id));
              const Chevron = expanded ? FiChevronDown : FiChevronRight;
              return (
                <div key={id ?? "all"} className="notes-folder-row" style={{ paddingInlineStart: Math.min(ancestors.length, 4) * 12 }}>
                  <NotesFilterLink href={notesLibraryHref({ folder: id, query, tag })}
                    title={path.join(" / ")}
                    className="notes-folder-link" aria-current={folder === id ? "page" : undefined}
                    data-drop-target={canDrop && dropTarget === id ? "" : undefined}
                    onDragOver={(event) => {
                      if (!canDrop) return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "move";
                      setDropTarget(id);
                    }}
                    onDragLeave={(event) => {
                      if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) {
                        setDropTarget((current) => current === id ? undefined : current);
                      }
                    }}
                    onDrop={(event) => {
                      if (!canDrop || !dragged || target === undefined) return;
                      event.preventDefault();
                      endDrag();
                      if (event.dataTransfer.getData("application/x-portfolio-note") === dragged.id) move(dragged, target);
                    }}>
                    <Icon size={16} aria-hidden="true" /> {name}
                  </NotesFilterLink>
                  {id && hasChildren && (
                    <button type="button" className="pa-icon-button notes-folder-expand" aria-expanded={expanded}
                      aria-label={`${expanded ? "Collapse" : "Expand"} ${path.join(" / ")}`}
                      onClick={() => setCollapsed((current) => expanded ? [...current, id] : current.filter((item) => item !== id))}>
                      <Chevron size={16} aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </nav>
          {active && (
            <div className="notes-folder-actions">
              <NoteFolderShare key={active.id} folder={active} />
              <button type="button" className="pa-icon-button" title="New subfolder" aria-label={`New subfolder in ${active.name}`}
                aria-haspopup="dialog" disabled={pending} onClick={() => openDialog({ type: "create", parentId: active.id })}>
                <FiFolderPlus size={16} aria-hidden="true" />
              </button>
              <button type="button" className="pa-icon-button" title="Rename folder" aria-label={`Rename folder ${active.name}`}
                aria-haspopup="dialog" disabled={pending} onClick={() => openDialog({ type: "rename", folder: active })}>
                <FiEdit2 size={16} aria-hidden="true" />
              </button>
              <button type="button" className="pa-icon-button" title="Delete folder" aria-label={`Delete folder ${active.name}`}
                aria-haspopup="dialog" disabled={pending} onClick={() => openDialog({ type: "delete", folder: active })}>
                <FiTrash2 size={16} aria-hidden="true" />
              </button>
            </div>
          )}
          <p className="pw-meta notes-folder-status" role="status">{status}</p>
          {!dialog && error && <p className="pw-meta" role="alert">{error}</p>}
        </aside>
        {children}
      </div>

      <dialog ref={dialogRef} className="pa-dialog notes-folder-dialog" aria-labelledby="notes-folder-dialog-title"
        onClose={() => { setDialog(null); setFeedback((current) => current?.type === "error" ? null : current); }}
        onCancel={(event) => { if (pending) event.preventDefault(); }}
        onClick={(event) => { if (!pending && event.target === event.currentTarget) event.currentTarget.close(); }}>
        {dialog && (
          <form className="pa-dialog-body" onSubmit={(event) => {
            event.preventDefault();
            if (pending) return;
            const form = new FormData(event.currentTarget);
            const name = String(form.get("name") ?? "");
            if (dialog.type === "create") save({ type: "create", name, parentId: String(form.get("parent") || "") || null }, "Folder created.");
            else if (dialog.type === "rename") save({ type: "rename", id: dialog.folder.id, name }, "Folder renamed.");
            else if (dialog.type === "delete") save({ type: "delete", id: dialog.folder.id }, "Folder deleted. Its notes are in Unfiled.");
            else move(dialog.note, String(form.get("folder") || "") || null);
          }}>
            <div className="pw-section-head">
              <h2 className="pw-section-title" id="notes-folder-dialog-title">{title}</h2>
              <button type="button" className="pa-icon-button" aria-label="Close" disabled={pending}
                onClick={() => dialogRef.current?.close()}><FiX size={18} aria-hidden="true" /></button>
            </div>
            {dialog.type === "delete" ? (
              <p className="pw-meta">{folders.some(({ parent_id }) => parent_id === dialog.folder.id)
                ? "Delete this folder’s subfolders first."
                : `Delete “${dialog.folder.name}”? Its notes will move to Unfiled.`}</p>
            ) : dialog.type === "move" ? (
              <label className="pw-label">
                Move “{dialog.note.title}” to
                <select className="pw-select" name="folder" defaultValue={dialog.note.folderId ?? ""} disabled={pending}>
                  <option value="">Unfiled</option>
                  {entries.map(({ folder, path }) => <option key={folder.id} value={folder.id}>{path.join(" / ")}</option>)}
                </select>
              </label>
            ) : (
              <label className="pw-label">
                Folder name
                <input className="pw-input" name="name" defaultValue={dialog.type === "rename" ? dialog.folder.name : ""}
                  maxLength={80} required disabled={pending} />
              </label>
            )}
            {dialog.type === "create" && folders.length > 0 && (
              <label className="pw-label mt-3">
                Parent folder
                <select className="pw-select" name="parent" defaultValue={dialog.parentId ?? ""} disabled={pending}>
                  <option value="">Top level</option>
                  {entries.map(({ folder, path }) => <option key={folder.id} value={folder.id}>{path.join(" / ")}</option>)}
                </select>
              </label>
            )}
            {error && <p className="pw-meta mt-3" role="alert">{error}</p>}
            <div className="notes-folder-dialog-actions">
              <button type="button" className="pw-btn" disabled={pending} onClick={() => dialogRef.current?.close()}>Cancel</button>
              <button type="submit" className="pw-btn pw-btn-primary"
                disabled={pending || dialog.type === "delete" && folders.some(({ parent_id }) => parent_id === dialog.folder.id)}>
                {pending ? "Saving…" : dialog.type === "move" ? "Move note" : dialog.type === "delete" ? "Delete folder" : "Save folder"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </MoveContext.Provider>
  );
}
