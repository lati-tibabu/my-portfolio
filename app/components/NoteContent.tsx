"use client";

import { useMemo } from "react";
import { detectNoteFormat } from "../lib/notesShared";
import BlogContent from "./BlogContent";
import SandboxedHtml from "./SandboxedHtml";

type NoteContentProps = {
  content: string;
  title: string;
  variant?: "default" | "article";
  showToc?: boolean;
  allowSelection?: boolean;
  responsiveHtml?: boolean;
  eagerHtml?: boolean;
  storageNoteId?: string;
};

/** Renders a note as markdown or sandboxed interactive HTML, auto-detected. */
export default function NoteContent({ content, title, variant, showToc, allowSelection, responsiveHtml, eagerHtml, storageNoteId }: NoteContentProps) {
  const format = useMemo(() => detectNoteFormat(content), [content]);
  if (format === "html") return (
    <SandboxedHtml source={content} title={title} eager={eagerHtml ?? variant !== "default"}
      allowSelection={allowSelection} responsive={responsiveHtml} storageNoteId={storageNoteId} />
  );
  return <BlogContent content={content} format="md" articleTitle={title} variant={variant} showToc={showToc} zoomInlineImages />;
}
