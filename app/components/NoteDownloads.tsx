"use client";

import { useState, type MouseEvent } from "react";
import { FiDownload, FiFileText } from "react-icons/fi";
import { printNote } from "../lib/notePrint";
import { IconButton } from "./IconAction";
import { detectNoteFormat } from "../lib/notesShared";
import type { NotePdfOptions } from "../lib/noteSharing";

type NoteDownloadsProps = {
  title: string;
  slug: string;
  content: string;
  pdfOnly?: boolean;
  showPdf?: boolean;
  pdfButtonClassName?: string;
  pdfOptions?: NotePdfOptions;
};

export default function NoteDownloads({ title, slug, content, pdfOnly = false, showPdf = true, pdfButtonClassName, pdfOptions }: NoteDownloadsProps) {
  const [pdfState, setPdfState] = useState<"idle" | "busy" | "error">("idle");

  const isHtml = detectNoteFormat(content) === "html";

  const downloadSource = () => {
    const hasTitle = /^\s*#\s+/.test(content);
    const body = isHtml || hasTitle ? content : `# ${title}\n\n${content}`;
    const format = isHtml ? "html" : "markdown";
    const blob = new Blob([body], { type: `text/${format};charset=utf-8` });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${slug}.${isHtml ? "html" : "md"}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  };

  const downloadPdf = async (event: MouseEvent<HTMLButtonElement>) => {
    if (pdfState === "busy") return;
    const button = event.currentTarget;
    setPdfState("busy");
    try {
      const page = button.closest<HTMLElement>(".note-print-page");
      if (!page) throw new Error("Note unavailable");
      await printNote(page, slug, isHtml, pdfOptions);
      setPdfState("idle");
    } catch {
      setPdfState("error");
      window.setTimeout(() => setPdfState("idle"), 2500);
    }
  };

  const pdfLabel =
    pdfState === "busy" ? "Exporting PDF…" :
    pdfState === "error" ? "PDF failed — retry" :
    "Save as PDF";

  if (pdfOnly) {
    return (
      <button type="button" onClick={downloadPdf} disabled={pdfState === "busy"}
        className={pdfButtonClassName ?? "inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--color-surface-border)] px-3 text-sm font-medium hover:bg-[var(--color-surface-container-low)] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60"}>
        <FiFileText aria-hidden="true" />
        <span aria-live="polite">{pdfLabel}</span>
      </button>
    );
  }

  return (
    <>
      <IconButton label={isHtml ? "Download .html" : "Download .md"} onClick={downloadSource}>
        <FiDownload aria-hidden />
      </IconButton>
      {showPdf && (
        <IconButton label={pdfLabel} onClick={downloadPdf} disabled={pdfState === "busy"}>
          <FiFileText aria-hidden />
        </IconButton>
      )}
    </>
  );
}
