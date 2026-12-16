"use client";

import { useState } from "react";
import { FiDownload, FiFileText } from "react-icons/fi";
import { exportBlogPostToPdf } from "../lib/blogPdf";
import { readingMinutes } from "../lib/notesShared";

type NoteDownloadsProps = {
  title: string;
  slug: string;
  content: string;
  tags: string[];
  updatedAt: string;
  url?: string;
};

const btn =
  "inline-flex items-center gap-2 rounded-full border border-[var(--color-surface-border)] px-4 py-2 text-sm font-medium transition hover:bg-[var(--color-surface-container-low)] disabled:opacity-60";

export default function NoteDownloads({ title, slug, content, tags, updatedAt, url }: NoteDownloadsProps) {
  const [pdfState, setPdfState] = useState<"idle" | "busy" | "error">("idle");

  const downloadMarkdown = () => {
    const hasTitle = /^\s*#\s+/.test(content);
    const body = hasTitle ? content : `# ${title}\n\n${content}`;
    const blob = new Blob([body], { type: "text/markdown;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${slug}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  };

  const downloadPdf = async () => {
    if (pdfState === "busy") return;
    setPdfState("busy");
    try {
      await exportBlogPostToPdf(
        {
          title,
          excerpt: "",
          authorName: "Lati Tibabu",
          publishedAt: new Intl.DateTimeFormat("en-US", {
            day: "numeric",
            month: "long",
            year: "numeric",
          }).format(new Date(updatedAt)),
          readingTime: readingMinutes(content),
          tags,
          content,
          contentFormat: "md",
          kind: "note",
          url: url ?? "",
        },
        slug,
      );
      setPdfState("idle");
    } catch {
      setPdfState("error");
      window.setTimeout(() => setPdfState("idle"), 2500);
    }
  };

  return (
    <>
      <button type="button" onClick={downloadMarkdown} className={btn}>
        <FiDownload aria-hidden />
        Download .md
      </button>
      <button type="button" onClick={() => void downloadPdf()} disabled={pdfState === "busy"} className={btn}>
        <FiFileText aria-hidden />
        {pdfState === "busy" ? "Exporting…" : pdfState === "error" ? "Retry PDF" : "Download PDF"}
      </button>
    </>
  );
}
