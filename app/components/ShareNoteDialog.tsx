"use client";

import { useEffect, useRef, useState } from "react";

type ShareNoteDialogProps = {
  open: boolean;
  /** The note already has a public link, so this only changes how it looks. */
  isShared: boolean;
  showHeader: boolean;
  busy: boolean;
  error: string;
  onClose: () => void;
  onConfirm: (showHeader: boolean) => void;
};

const button = "rounded-full px-5 py-2.5 text-sm font-semibold disabled:opacity-60";

export default function ShareNoteDialog({ open, isShared, showHeader, busy, error, onClose, onConfirm }: ShareNoteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState(showHeader);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setChoice(showHeader);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, showHeader]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="share-note-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--color-surface-border)] bg-[var(--color-surface)] p-0 text-[var(--color-on-surface)] shadow-xl backdrop:bg-black/50"
      onClose={onClose}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <form
        className="p-6"
        onSubmit={(event) => {
          event.preventDefault();
          onConfirm(choice);
        }}
      >
        <h2 id="share-note-title" className="font-heading text-2xl">
          {isShared ? "Share settings" : "Share this note"}
        </h2>
        <p className="mt-2 text-sm text-[var(--color-on-surface-variant)]">Anyone with the link can read it.</p>

        <label className="mt-5 flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-[var(--color-surface-border)] p-4">
          <span className="text-sm font-semibold">
            Show header
            <span className="mt-1 block text-xs font-normal leading-relaxed text-[var(--color-on-surface-variant)]">
              {choice
                ? "Readers see the title, date, tags, cover and download buttons, with the site bar and footer."
                : "Readers see only the note itself: no title section, site bar or footer."}
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            aria-label="Show header"
            className="toggle toggle-sm mt-0.5 shrink-0 checked:bg-[var(--color-electric-blue)]"
            checked={choice}
            disabled={busy}
            onChange={(event) => setChoice(event.target.checked)}
          />
        </label>

        {error ? <p role="alert" className="mt-4 text-xs text-[var(--color-error)]">{error}</p> : null}

        <div className="mt-6 flex justify-end gap-3">
          <button type="button" disabled={busy} onClick={onClose} className={`${button} border border-[var(--color-surface-border)]`}>
            Cancel
          </button>
          <button type="submit" disabled={busy} className={`${button} bg-[var(--color-electric-blue)] text-[var(--color-on-primary)]`}>
            {busy ? "Saving…" : isShared ? "Save" : "Create and copy link"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
