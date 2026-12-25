"use client";

import { useEffect, useRef } from "react";

type HtmlLayoutDialogProps = {
  fileName: string;
  /** The editor already has text that the file would replace. */
  replacesDraft: boolean;
  onChoose: (fullPage: boolean) => void;
  onCancel: () => void;
};

const OPTIONS = [
  { fullPage: true, label: "Show as it is", hint: "Fills the whole window with its own styles. Best for slides, dashboards and full web pages." },
  { fullPage: false, label: "Fit into the note page", hint: "Sits in the reading column with the note's title, fonts and theme. Best for articles and documents." },
];

/** Asks how an uploaded HTML file should be shown. Mount it to open it. */
export default function HtmlLayoutDialog({ fileName, replacesDraft, onChoose, onCancel }: HtmlLayoutDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="html-layout-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--color-surface-border)] bg-[var(--color-surface)] p-0 text-[var(--color-on-surface)] shadow-xl backdrop:bg-black/50"
      onClose={onCancel}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div className="p-6">
        <h2 id="html-layout-title" className="font-heading text-2xl">How should it look?</h2>
        <p className="mt-2 break-words text-sm text-[var(--color-on-surface-variant)]">
          {fileName}. You can change this later by editing the note.
        </p>
        {replacesDraft && (
          <p className="mt-3 text-sm text-[var(--color-error)]">This replaces what you&apos;ve written in the editor.</p>
        )}
        <div className="mt-5 space-y-3">
          {OPTIONS.map(({ fullPage, label, hint }) => (
            <button
              key={label}
              type="button"
              onClick={() => onChoose(fullPage)}
              className="block w-full rounded-xl border border-[var(--color-surface-border)] p-4 text-left text-sm font-semibold hover:border-[var(--color-electric-blue)] hover:bg-[var(--color-surface-container-low)]"
            >
              {label}
              <span className="mt-1 block text-xs font-normal leading-relaxed text-[var(--color-on-surface-variant)]">{hint}</span>
            </button>
          ))}
        </div>
        <div className="mt-6 flex justify-end">
          <button type="button" onClick={onCancel} className="rounded-full border border-[var(--color-surface-border)] px-5 py-2.5 text-sm font-semibold">
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  );
}
