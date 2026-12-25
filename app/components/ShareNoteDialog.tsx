"use client";

import { useEffect, useRef, useState } from "react";
import { NOTES_URL, shareNameProblem } from "../lib/noteLinks";
import { noteSharingPresets, parseNotePdfOptions, pdfMargins, pdfOrientations, pdfPaperSizes, type NoteReaderOptions } from "../lib/noteSharing";
import "./ShareNoteDialog.css";

export type ShareOptions = {
  showHeader: boolean;
  /** Readable link name, or null for a private link with a random code. */
  shareName: string | null;
  reader: NoteReaderOptions;
};

type ShareNoteDialogProps = {
  open: boolean;
  /** The note already has a public link, so this only changes how it looks. */
  isShared: boolean;
  options: ShareOptions;
  /** The note fills the window, so there is no header to show or hide. */
  fullPage: boolean;
  isHtml: boolean;
  suggestedName: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onConfirm: (options: ShareOptions) => void;
};

const button = "rounded-full px-5 py-2.5 text-sm font-semibold disabled:opacity-60";
const select = "mt-1 block w-full rounded-lg border border-[var(--color-surface-border)] bg-[var(--color-surface)] p-2 text-sm";

function ReaderToggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 text-sm">
      {label}
      <input type="checkbox" role="switch" className="share-note-switch"
        checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

export default function ShareNoteDialog({ open, isShared, options, fullPage, isHtml, suggestedName, busy, error, onClose, onConfirm }: ShareNoteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState(options.showHeader);
  const [custom, setCustom] = useState(options.shareName !== null);
  const [name, setName] = useState(options.shareName ?? suggestedName);
  const [reader, setReader] = useState(options.reader);
  const problem = custom ? shareNameProblem(name) : null;
  const linkChanges = !isShared || (custom ? name : null) !== options.shareName;
  const standalone = isHtml && (reader.htmlView === "standalone" || reader.htmlView === "default" && fullPage);
  const presets = noteSharingPresets.filter((preset) => isHtml || !preset.htmlOnly);
  const selectedPreset = (fullPage || !choice)
    ? presets.find((preset) => JSON.stringify(preset.reader) === JSON.stringify(reader))
    : undefined;
  const updateReader = <K extends keyof NoteReaderOptions>(key: K, value: NoteReaderOptions[K]) =>
    setReader((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setChoice(options.showHeader);
      setCustom(options.shareName !== null);
      setName(options.shareName ?? suggestedName);
      setReader(options.reader);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, options, suggestedName]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="share-note-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-[var(--color-surface-border)] bg-[var(--color-surface)] p-0 text-[var(--color-on-surface)] shadow-xl backdrop:bg-black/50"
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
          if (!busy && !problem) onConfirm({ showHeader: choice, shareName: custom ? name : null, reader });
        }}
      >
        <h2 id="share-note-title" className="font-heading text-2xl">
          {isShared ? "Share settings" : "Share this note"}
        </h2>
        <p className="mt-2 text-sm text-[var(--color-on-surface-variant)]">Anyone with the link can read it.</p>

        <label className="mt-5 block text-sm font-semibold">
          Sharing preset
          <select className={`${select} font-normal`} disabled={busy} value={selectedPreset?.id ?? ""}
            onChange={(event) => {
              const preset = presets.find((item) => item.id === event.target.value);
              if (!preset) return;
              setChoice(false);
              setReader(preset.reader);
            }}>
            <option disabled value="">Custom settings</option>
            {presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
          </select>
        </label>
        {selectedPreset && <p className="mt-1 text-xs text-[var(--color-on-surface-variant)]">{selectedPreset.description}</p>}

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
                : "Hide the title section, site bar and footer. Choose which reader controls to show below."}
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            aria-label="Show header"
            className="share-note-switch mt-0.5"
            checked={choice}
            disabled={busy}
            onChange={(event) => setChoice(event.target.checked)}
          />
        </label>}

        <fieldset disabled={busy} className="mt-3 rounded-xl border border-[var(--color-surface-border)] p-4">
          <ReaderToggle label="Show accessibility menu" checked={reader.showAccessibility}
            onChange={(value) => updateReader("showAccessibility", value)} />
          <p className="mt-1 text-xs text-[var(--color-on-surface-variant)]">
            Opens from the left edge with reading tools and PDF download when available.
          </p>
        </fieldset>

        {(fullPage || !choice) && (
          <fieldset disabled={busy} className="mt-4 space-y-3 rounded-xl border border-[var(--color-surface-border)] p-4">
            <legend className="px-1 text-sm font-semibold">Headerless reader</legend>
            {isHtml && (
              <label className="block text-sm">
                Shared HTML view
                <select className={select} value={reader.htmlView}
                  onChange={(event) => {
                    const value = event.target.value;
                    updateReader("htmlView", value === "standalone" || value === "reader" ? value : "default");
                  }}>
                  <option value="default">Follow the note’s layout</option>
                  <option value="standalone">Full-page HTML</option>
                  <option value="reader">Reader with optional theme and section controls</option>
                </select>
              </label>
            )}
            {!standalone && (
              <>
                <ReaderToggle label="Show theme switch" checked={reader.showThemeToggle}
                  onChange={(value) => updateReader("showThemeToggle", value)} />
                <ReaderToggle label="Show section navigation" checked={reader.showOutline}
                  onChange={(value) => updateReader("showOutline", value)} />
              </>
            )}
            <ReaderToggle label="Allow text selection" checked={reader.allowSelection}
              onChange={(value) => updateReader("allowSelection", value)} />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                Save as PDF button
                <select className={select} value={reader.showAccessibility && reader.pdfPlacement === "bottom" ? "top" : reader.pdfPlacement} onChange={(event) => {
                  const value = event.target.value;
                  updateReader("pdfPlacement", value === "top" || value === "bottom" ? value : "hidden");
                }}>
                  <option value="hidden">Hidden</option>
                  <option value="top">{reader.showAccessibility ? "In the accessibility menu" : "Above the note"}</option>
                  {!reader.showAccessibility && <option value="bottom">Below the note</option>}
                </select>
              </label>
              {isHtml && (
                <label className="block text-sm">
                  HTML on small screens
                  <select className={select} value={reader.htmlMobileLayout}
                    onChange={(event) => updateReader("htmlMobileLayout", event.target.value === "original" ? "original" : "responsive")}>
                    <option value="responsive">Use the available width</option>
                    <option value="original">Scale desktop layout to fit</option>
                  </select>
                </label>
              )}
            </div>
            {isHtml && reader.htmlMobileLayout === "original" && (
              <p className="text-xs text-[var(--color-on-surface-variant)]">The desktop layout scales down as a whole on narrow screens.</p>
            )}
          </fieldset>
        )}

        {((!fullPage && choice) || reader.pdfPlacement !== "hidden") && (
          <details className="mt-4 rounded-xl border border-[var(--color-surface-border)] p-4">
            <summary className="cursor-pointer text-sm font-semibold">PDF export settings</summary>
            <fieldset disabled={busy} className="mt-3 space-y-3">
              <legend className="sr-only">Page setup</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {([
                  ["margins", "Page margins", pdfMargins],
                  ["paperSize", "Paper size", pdfPaperSizes],
                  ["orientation", "Orientation", pdfOrientations],
                ] as const).map(([key, label, values]) => (
                  <label key={key} className="block text-sm">
                    {label}
                    <select className={select} value={reader.pdf[key]}
                      onChange={(event) => updateReader("pdf", parseNotePdfOptions({ ...reader.pdf, [key]: event.target.value }))}>
                      {Object.entries(values).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                    </select>
                  </label>
                ))}
              </div>
              <ReaderToggle label="Add page numbers" checked={reader.pdf.pageNumbers}
                onChange={(pageNumbers) => updateReader("pdf", { ...reader.pdf, pageNumbers })} />
              {reader.pdf.margins === "none" && reader.pdf.pageNumbers && (
                <p className="text-xs text-[var(--color-on-surface-variant)]">A small bottom margin is reserved for page numbers.</p>
              )}
            </fieldset>
          </details>
        )}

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
