"use client";

import { useEffect, useRef, useState } from "react";
import { NOTES_URL, shareNameProblem } from "../lib/noteLinks";

export type ShareOptions = {
  showHeader: boolean;
  /** Readable link name, or null for a private link with a random code. */
  shareName: string | null;
};

type ShareNoteDialogProps = {
  open: boolean;
  /** The note already has a public link, so this only changes how it looks. */
  isShared: boolean;
  options: ShareOptions;
  /** The note fills the window, so there is no header to show or hide. */
  fullPage: boolean;
  suggestedName: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onConfirm: (options: ShareOptions) => void;
};

const button = "rounded-full px-5 py-2.5 text-sm font-semibold disabled:opacity-60";

export default function ShareNoteDialog({ open, isShared, options, fullPage, suggestedName, busy, error, onClose, onConfirm }: ShareNoteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState(options.showHeader);
  const [custom, setCustom] = useState(options.shareName !== null);
  const [name, setName] = useState(options.shareName ?? suggestedName);
  const problem = custom ? shareNameProblem(name) : null;
  const linkChanges = !isShared || (custom ? name : null) !== options.shareName;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setChoice(options.showHeader);
      setCustom(options.shareName !== null);
      setName(options.shareName ?? suggestedName);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, options, suggestedName]);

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
          if (!problem) onConfirm({ showHeader: choice, shareName: custom ? name : null });
        }}
      >
        <h2 id="share-note-title" className="font-heading text-2xl">
          {isShared ? "Share settings" : "Share this note"}
        </h2>
        <p className="mt-2 text-sm text-[var(--color-on-surface-variant)]">Anyone with the link can read it.</p>

        <fieldset disabled={busy} className="mt-5 rounded-xl border border-[var(--color-surface-border)] p-4">
          <legend className="sr-only">Link type</legend>
          {[
            { value: false, label: "Private link", hint: "Ends in a random code, so nobody can guess it." },
            { value: true, label: "Custom name", hint: "Easy to read and share, but people could guess it." },
          ].map(({ value, label, hint }) => (
            <label key={label} className="flex cursor-pointer items-start gap-3 text-sm font-semibold [&+label]:mt-3">
              <input
                type="radio"
                name="link-type"
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-electric-blue)]"
                checked={custom === value}
                onChange={() => setCustom(value)}
              />
              <span>
                {label}
                <span className="mt-0.5 block text-xs font-normal text-[var(--color-on-surface-variant)]">{hint}</span>
              </span>
            </label>
          ))}
          {custom && (
            <div className="mt-4">
              <div className="flex items-center overflow-hidden rounded-lg border border-[var(--color-surface-border)] text-sm focus-within:border-[var(--color-on-surface)]">
                <span className="shrink-0 pl-3 text-[var(--color-on-surface-variant)]">{NOTES_URL.replace(/^https?:\/\//, "")}/</span>
                <input
                  aria-label="Link name"
                  aria-invalid={problem !== null}
                  aria-describedby="share-name-problem"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={60}
                  className="min-w-0 flex-1 bg-transparent py-2.5 pr-3 outline-none"
                  value={name}
                  onChange={(event) => setName(event.target.value.toLowerCase().replace(/\s/g, "-"))}
                />
              </div>
              <p id="share-name-problem" className="mt-2 text-xs text-[var(--color-error)] empty:hidden">{problem}</p>
            </div>
          )}
          {isShared && options.shareName && linkChanges && (
            <p className="mt-3 text-xs text-[var(--color-on-surface-variant)]">Links using the old name will stop working.</p>
          )}
        </fieldset>

        {!fullPage && <label className="mt-3 flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-[var(--color-surface-border)] p-4">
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
        </label>}

        {error ? <p role="alert" className="mt-4 text-xs text-[var(--color-error)]">{error}</p> : null}

        <div className="mt-6 flex justify-end gap-3">
          <button type="button" disabled={busy} onClick={onClose} className={`${button} border border-[var(--color-surface-border)]`}>
            Cancel
          </button>
          <button type="submit" disabled={busy || problem !== null} className={`${button} bg-[var(--color-electric-blue)] text-[var(--color-on-primary)]`}>
            {busy ? "Saving…" : !isShared ? "Create and copy link" : linkChanges ? "Save and copy link" : "Save"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
