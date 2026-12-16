"use client";

import { useState, type MouseEvent } from "react";
import { FiDownload, FiFileText } from "react-icons/fi";
import { exportBlogPostToPdf } from "../lib/blogPdf";
import { IconButton } from "./IconAction";
import { detectNoteFormat, readingMinutes } from "../lib/notesShared";

type NoteDownloadsProps = {
  title: string;
  slug: string;
  content: string;
  tags: string[];
  updatedAt: string;
  url?: string;
};

export default function NoteDownloads({ title, slug, content, tags, updatedAt, url }: NoteDownloadsProps) {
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
      if (isHtml) {
        if (!button.closest(".note-print-page")?.querySelector("iframe[data-note-ready]")) {
          throw new Error("The HTML note is still loading");
        }
        const pageTitle = document.title;
        try {
          document.title = slug;
          window.print();
        } finally {
          document.title = pageTitle;
        }
      } else {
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
      }
      setPdfState("idle");
    } catch {
      setPdfState("error");
      window.setTimeout(() => setPdfState("idle"), 2500);
    }
  };

  const pdfLabel =
    pdfState === "busy" ? "Exporting PDF…" :
    pdfState === "error" ? "PDF failed — retry" :
    isHtml ? "Save as PDF" : "Download PDF";

  return (
    <>
      <IconButton label={isHtml ? "Download .html" : "Download .md"} onClick={downloadSource}>
        <FiDownload aria-hidden />
      </IconButton>
      <IconButton label={pdfLabel} onClick={downloadPdf} disabled={pdfState === "busy"}>
        <FiFileText aria-hidden />
      </IconButton>
    </>
  );
}
