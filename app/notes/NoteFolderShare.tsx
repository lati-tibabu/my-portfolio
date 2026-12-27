"use client";

import { useId, useRef, useState, useTransition } from "react";
import { FiShare2, FiX } from "react-icons/fi";
import type { NoteFolder } from "../lib/notesShared";
import { manageNoteFolderShare } from "./actions";
import "../components/ShareNoteDialog.css";

export default function NoteFolderShare({ folder }: { folder: NoteFolder }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const heading = useId();
  const [url, setUrl] = useState<string | null>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setMessage("Link copied.");
    } catch {
      input.current?.select();
      setMessage("Copy the link from the field.");
    }
  }

  function change(operation: Parameters<typeof manageNoteFolderShare>[1]) {
    setError("");
    setMessage("");
    startTransition(async () => {
      try {
        const result = await manageNoteFolderShare(folder.id, operation);
        if ("error" in result) {
          setError(result.error);
          return;
        }
        setUrl(result.url);
        if (operation === "enable") setMessage("Link created.");
        if (operation === "disable") setMessage("Folder link revoked.");
      } catch {
        setError("Could not update folder sharing. Try again.");
      }
    });
  }

  return (
    <>
      <button type="button" className="pa-icon-button" title="Share folder" aria-label={`Share folder ${folder.name}`}
        aria-haspopup="dialog" onClick={() => {
          setUrl(undefined);
          dialog.current?.showModal();
          change("status");
        }}>
        <FiShare2 size={16} aria-hidden="true" />
      </button>
      <dialog ref={dialog} className="share-note-drawer" aria-labelledby={heading}
        onCancel={(event) => { if (pending) event.preventDefault(); }}
        onClick={(event) => { if (!pending && event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div className="share-note-drawer-form">
          <header className="share-note-drawer-header">
            <div>
              <h2 className="pw-section-title" id={heading}>Share folder</h2>
              <p className="pw-meta mt-2">{folder.name}</p>
            </div>
            <button type="button" className="share-note-drawer-close" aria-label="Close folder sharing" disabled={pending}
              onClick={() => dialog.current?.close()}><FiX size={20} aria-hidden="true" /></button>
          </header>
          <div className="share-note-drawer-body space-y-4">
            <p className="pw-meta">Anyone with the link can read the notes in this folder and its subfolders, including notes added later.</p>
            {url && (
              <label className="pw-label">
                Public folder link
                <input ref={input} readOnly className="pw-input" value={url} onFocus={(event) => event.currentTarget.select()} />
              </label>
            )}
            {error && <p className="pw-meta" role="alert">{error}</p>}
            {(pending || message) && <p className="pw-meta" role="status">{pending ? "Updating folder sharing…" : message}</p>}
          </div>
          <footer className="share-note-drawer-footer">
            <div className="flex flex-wrap justify-end gap-2">
              {url ? (
                <>
                  <button type="button" className="pw-btn" disabled={pending} onClick={() => change("disable")}>Stop sharing</button>
                  <button type="button" className="pw-btn pw-btn-primary" disabled={pending} onClick={() => void copy(url)}>Copy link</button>
                </>
              ) : url === null ? (
                <button type="button" className="pw-btn pw-btn-primary" disabled={pending} onClick={() => change("enable")}>Create public link</button>
              ) : error ? (
                <button type="button" className="pw-btn" disabled={pending} onClick={() => change("status")}>Try again</button>
              ) : null}
            </div>
          </footer>
        </div>
      </dialog>
    </>
  );
}
