"use client";

import { useState } from "react";
import Icon from "./Icon";
import { exportBlogPostToPdf, type BlogPdfInput } from "../lib/blogPdf";

type BlogPdfButtonProps = {
  post: BlogPdfInput;
  slug: string;
};

export default function BlogPdfButton({ post, slug }: BlogPdfButtonProps) {
  const [status, setStatus] = useState<"idle" | "generating" | "done" | "error">(
    "idle",
  );

  const handleDownload = async () => {
    if (status === "generating") return;
    setStatus("generating");
    try {
      await exportBlogPostToPdf(post, slug);
      setStatus("done");
      window.setTimeout(() => setStatus("idle"), 2200);
    } catch {
      setStatus("error");
      window.setTimeout(() => setStatus("idle"), 2500);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleDownload()}
      disabled={status === "generating"}
      aria-label="Download article as PDF"
      className="inline-flex items-center gap-2 rounded-md border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-[var(--color-on-surface)] transition hover:border-[var(--color-electric-blue)] hover:text-[var(--color-electric-blue)] active:scale-95 disabled:opacity-60"
    >
      <Icon name="download" size={13} />
      {status === "generating"
        ? "Exporting..."
        : status === "done"
          ? "PDF Saved"
          : status === "error"
            ? "Retry PDF"
            : "Download PDF"}
    </button>
  );
}

