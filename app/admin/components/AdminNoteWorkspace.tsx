"use client";

import { useEffect, useRef, useState } from "react";
import type { NoteEditorSlots } from "../../components/NoteEditor";
import { Button, EditorHeader, FormField, FormSection, StatusPill } from "./ui";

export default function AdminNoteWorkspace({ editing, slots }: {
  editing: boolean;
  slots: NoteEditorSlots;
}) {
  const [showPreview, setShowPreview] = useState(false);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const previewButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (showPreview) {
      previewHeading.current?.focus({ preventScroll: true });
      previewHeading.current?.scrollIntoView({ block: "nearest" });
    }
  }, [showPreview]);

  return (
    <div className="studio-blog studio-note">
      <EditorHeader tab="notes" title={editing ? "Edit note" : "New note"}>
        {slots.saveAction}
        <Button
          ref={previewButton}
          aria-expanded={showPreview}
          aria-controls={showPreview ? "studio-note-preview" : undefined}
          onClick={() => setShowPreview((current) => !current)}
        >
          {showPreview ? "Close preview" : "Open preview"}
        </Button>
        {slots.cancelAction}
      </EditorHeader>

      {slots.error && <p role="alert" className="pw-error mb-4">{slots.error}</p>}

      <div className={`studio-blog-layout studio-editor-columns ${showPreview ? "studio-blog-layout-preview" : ""}`}>
        <section className="pw-card studio-blog-writing" aria-labelledby="studio-note-content">
          <FormField label="Title">{slots.titleInput}</FormField>
          <div className="studio-blog-body-heading">
            <h2 id="studio-note-content" className="pw-section-title">Content</h2>
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill>{slots.format === "html" ? "HTML" : "Markdown"}</StatusPill>
              {slots.uploadHtml}
            </div>
          </div>
          {slots.contentInput}
          {slots.dirty && <p className="pw-meta mt-2">Unsaved changes · Ctrl/⌘+S to save</p>}
        </section>

        <aside className="studio-blog-details">
          {showPreview && (
            <section id="studio-note-preview" className="pw-card studio-blog-preview" aria-labelledby="studio-note-preview-title">
              <div className="pw-section-head">
                <h2 id="studio-note-preview-title" className="pw-section-title" ref={previewHeading} tabIndex={-1}>
                  Preview
                </h2>
                <Button
                  size="sm"
                  onClick={() => {
                    setShowPreview(false);
                    previewButton.current?.focus({ preventScroll: true });
                  }}
                >
                  Close
                </Button>
              </div>
              <div className="studio-note-preview-content">{slots.preview}</div>
            </section>
          )}

          <FormSection title="Note settings">
            <FormField label="Tags" hint="Comma separated.">{slots.tagsInput}</FormField>
            {slots.pinSetting}
            {slots.layoutSetting}
          </FormSection>

          <FormSection
            title="Cover image"
            description={slots.hasCover ? "Cover image set" : undefined}
            collapsible
            defaultOpen={false}
          >
            {slots.cover}
          </FormSection>
        </aside>
      </div>
    </div>
  );
}
