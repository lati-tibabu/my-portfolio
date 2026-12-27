"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ImageUploader from "../admin/components/ImageUploader";
import { uploadContentImage } from "../admin/lib/crud";
import { supabaseBrowser } from "../lib/supabase/browser";
import { NOTE_COLUMNS, noteFromRow, detectNoteFormat, noteSlugify, parseNoteCoverImageUrl, type Note } from "../lib/notesShared";
import { readNoteHtmlFile } from "../lib/noteHtmlFile";
import FullPageHtml from "./FullPageHtml";
import HtmlLayoutDialog from "./HtmlLayoutDialog";
import NoteContent from "./NoteContent";

type NoteEditorProps = {
  note?: Note;
  initialFolderId?: string;
  /** Called after a successful save/delete instead of navigating (admin tab). */
  onSaved?: (note: Note) => void;
  onCancel?: () => void;
  renderWorkspace?: (slots: NoteEditorSlots) => ReactNode;
};

export type NoteEditorSlots = {
  saveAction: ReactNode;
  cancelAction: ReactNode;
  titleInput: ReactNode;
  tagsInput: ReactNode;
  contentInput: ReactNode;
  preview: ReactNode;
  cover: ReactNode;
  layoutSetting: ReactNode;
  pinSetting: ReactNode;
  uploadHtml: ReactNode;
  error: string;
  dirty: boolean;
  format: "html" | "md";
  hasCover: boolean;
};

const STARTER = "# Title\n\nWrite Markdown, or start with `<!DOCTYPE html>` or an HTML tag for an interactive note (HTML + CSS + JS, sandboxed).\n\n```mermaid\nflowchart LR\n  Idea --> Draft --> Done\n```\n";
const COVER_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

const ensureUniqueSlug = async (base: string, excludeId?: string) => {
  const clean = noteSlugify(base);
  let candidate = clean;
  let counter = 1;
  for (;;) {
    let query = supabaseBrowser.from("notes").select("id").eq("slug", candidate).limit(1);
    if (excludeId) query = query.neq("id", excludeId);
    const { data, error } = await query;
    if (error) throw error;
    if (!data?.length) return candidate;
    counter += 1;
    candidate = `${clean}-${counter}`;
  }
};

export default function NoteEditor({ note, initialFolderId, onSaved, onCancel, renderWorkspace }: NoteEditorProps) {
  const router = useRouter();
  const [folderId, setFolderId] = useState(initialFolderId);
  const [title, setTitle] = useState(note?.title ?? "");
  const [content, setContent] = useState(note?.content ?? STARTER);
  const [tagsText, setTagsText] = useState(note?.tags.join(", ") ?? "");
  const [isPinned, setIsPinned] = useState(note?.isPinned ?? false);
  const [coverUrl, setCoverUrl] = useState(note?.coverImageUrl ?? "");
  const [showCoverOnNote, setShowCoverOnNote] = useState(note?.showCoverOnNote ?? true);
  const [htmlFullPage, setHtmlFullPage] = useState(note?.htmlFullPage ?? false);
  const [pendingHtml, setPendingHtml] = useState<{ fileName: string; title: string; content: string } | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [writing, setWriting] = useState(false);
  const [opening, startNavigation] = useTransition();
  const saving = writing || opening;
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [mobileTab, setMobileTab] = useState<"write" | "preview">("write");
  const [debouncedContent, setDebouncedContent] = useState(content);
  const saveRef = useRef<() => void>(() => {});
  const saveInProgress = useRef(false);
  const htmlInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedContent(content), 250);
    return () => window.clearTimeout(timer);
  }, [content]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /** `imported` overrides the editor state, which has not re-rendered yet. */
  const save = useCallback(async (imported?: { title: string; content: string; htmlFullPage: boolean }) => {
    if (saveInProgress.current || opening) return;
    const cleanTitle = (imported?.title ?? title).trim();
    if (!cleanTitle) {
      setError("Give the note a title.");
      return;
    }
    let coverImageUrl = coverUrl.trim() ? parseNoteCoverImageUrl(coverUrl) : null;
    if (!coverFile && coverUrl.trim() && !coverImageUrl) {
      setError("Use an HTTPS URL for the cover image.");
      return;
    }
    if (coverFile && !COVER_IMAGE_TYPES.includes(coverFile.type)) {
      setError("Choose a JPEG, PNG, WebP, or GIF cover image.");
      return;
    }
    saveInProgress.current = true;
    setWriting(true);
    setError("");
    try {
      const tags = tagsText.split(",").map((tag) => tag.trim()).filter(Boolean);
      if (coverFile) {
        const uploaded = await uploadContentImage(coverFile, "note-covers");
        coverImageUrl = uploaded.imageUrl;
        setCoverUrl(coverImageUrl);
        setCoverFile(null);
      }
      const fullPage = imported?.htmlFullPage ?? htmlFullPage;
      const payload = {
        title: cleanTitle,
        content: imported?.content ?? content,
        tags,
        is_pinned: isPinned,
        cover_image_url: coverImageUrl,
        show_cover_on_note: showCoverOnNote,
        // Sent only when changed, so saving works before this column's migration has been run.
        ...(fullPage !== (note?.htmlFullPage ?? false) && { html_full_page: fullPage }),
      };
      const columns = NOTE_COLUMNS;
      const result = note
        ? await supabaseBrowser.from("notes").update(payload).eq("id", note.id).select(columns).single()
        : await supabaseBrowser
            .from("notes")
            .insert({ ...payload, slug: await ensureUniqueSlug(cleanTitle), ...(folderId && { folder_id: folderId }) })
            .select(columns)
            .single();
      if (result.error) {
        if (!note && folderId && result.error.code === "23503") {
          setFolderId(undefined);
          throw new Error("This folder was removed. Save again to put this note in Unfiled.");
        }
        if (result.error.code === "PGRST204" && result.error.message.includes("html_full_page")) {
          throw new Error("Showing HTML as it is needs a database update first: run 20261225_note_html_full_page.sql in Supabase.");
        }
        throw result.error;
      }
      const row = result.data;
      const saved = noteFromRow(row);
      setDirty(false);
      if (onSaved) onSaved(saved);
      else startNavigation(() => {
        router.push(`/notes/${saved.slug}`);
        router.refresh();
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the note.");
    } finally {
      saveInProgress.current = false;
      setWriting(false);
    }
  }, [title, content, tagsText, isPinned, coverUrl, coverFile, showCoverOnNote, htmlFullPage, note, folderId, onSaved, opening, router]);

  saveRef.current = () => void save();

  const importHtml = async (file: File) => {
    if (saveInProgress.current) return;
    setError("");
    try {
      const parsed = await readNoteHtmlFile(file);
      setPendingHtml({ fileName: file.name, ...parsed });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that HTML file.");
    }
  };

  const createFromHtml = (fullPage: boolean) => {
    if (!pendingHtml) return;
    const imported = {
      title: title.trim() || pendingHtml.title,
      content: pendingHtml.content,
      htmlFullPage: fullPage,
    };
    setPendingHtml(null);
    // Fill the editor too, so nothing is lost if saving fails.
    setTitle(imported.title);
    setContent(imported.content);
    setHtmlFullPage(fullPage);
    setDirty(true);
    void save(imported);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const preview = useMemo(
    () =>
      htmlFullPage && detectNoteFormat(debouncedContent) === "html" ? (
        <div className="h-[65vh]">
          <FullPageHtml source={debouncedContent} title={title} />
        </div>
      ) : (
        <NoteContent content={debouncedContent} title={title} variant="default" showToc={false} />
      ),
    [debouncedContent, title, htmlFullPage],
  );

  const format = detectNoteFormat(content);

  const field =
    "w-full rounded-xl border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] px-4 py-3 text-sm outline-none focus:border-[var(--color-electric-blue)] focus:ring-2 focus:ring-[var(--color-electric-blue)]/20";
  const touch = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setDirty(true);
  };

  const saveAction = (
    <button
      type="button"
      onClick={() => void save()}
      disabled={saving}
      className={renderWorkspace
        ? "pw-btn pw-btn-primary disabled:opacity-60"
        : "rounded-full bg-[var(--color-electric-blue)] px-6 py-2.5 text-sm font-semibold text-[var(--color-on-primary)] disabled:opacity-60"}
    >
      {opening ? "Opening note…" : saving ? "Saving…" : note ? "Save changes" : "Create note"}
    </button>
  );
  const cancelAction = onCancel ? (
    <button
      type="button"
      onClick={onCancel}
      disabled={renderWorkspace ? saving : undefined}
      className={renderWorkspace ? "pw-btn" : "rounded-full border border-[var(--color-surface-border)] px-5 py-2.5 text-sm"}
    >
      Cancel
    </button>
  ) : (
    <Link
      href={note ? `/notes/${note.slug}` : "/notes"}
      className="rounded-full border border-[var(--color-surface-border)] px-5 py-2.5 text-sm"
    >
      Cancel
    </Link>
  );

  const titleInput = (
    <input
      aria-label="Title"
      placeholder="Note title"
      className={renderWorkspace ? "studio-blog-title" : `${field} font-heading text-lg`}
      value={title}
      onChange={(event) => touch(setTitle)(event.target.value)}
    />
  );
  const tagsInput = (
    <input
      aria-label="Tags"
      placeholder="tags, comma separated"
      className={renderWorkspace ? "pw-input" : field}
      value={tagsText}
      onChange={(event) => touch(setTagsText)(event.target.value)}
    />
  );
  const contentInput = (
    <textarea
      aria-label="Note content (Markdown or HTML)"
      spellCheck
      className={renderWorkspace
        ? "pw-textarea studio-blog-markdown"
        : `${field} min-h-[60vh] resize-y font-mono leading-relaxed ${mobileTab === "preview" ? "hidden lg:block" : ""}`}
      value={content}
      onChange={(event) => touch(setContent)(event.target.value)}
    />
  );
  const pinSetting = (
    <label className={renderWorkspace ? "studio-blog-check" : "ml-auto flex items-center gap-2 text-sm"}>
      <input
        type="checkbox"
        className="h-4 w-4 accent-[var(--color-electric-blue)]"
        checked={isPinned}
        onChange={(event) => touch(setIsPinned)(event.target.checked)}
      />
      Pin to top
    </label>
  );
  const cover = (
    <fieldset disabled={saving} className="min-w-0">
      {!renderWorkspace && <legend className="mb-2 text-sm font-semibold">Cover image (optional)</legend>}
      <ImageUploader
        file={coverFile}
        onFileChange={touch(setCoverFile)}
        imageUrl={coverUrl}
        onImageUrlChange={touch(setCoverUrl)}
        title={title || "Note cover"}
        accept={COVER_IMAGE_TYPES.join(",")}
        description="Uploaded covers are publicly accessible by their image URL."
      />
      {(coverFile || coverUrl.trim()) && (
        <label className="mt-3 flex cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            role="switch"
            className="toggle toggle-sm checked:bg-[var(--color-electric-blue)]"
            checked={showCoverOnNote}
            onChange={(event) => touch(setShowCoverOnNote)(event.target.checked)}
          />
          <span>
            Show cover on the note
            <span className="block text-xs text-[var(--color-on-surface-variant)]">
              Shared link previews still use the cover when this is off.
            </span>
          </span>
        </label>
      )}
    </fieldset>
  );
  const layoutSetting = format === "html" ? (
    <label className={renderWorkspace ? "studio-blog-check" : "flex cursor-pointer items-center gap-3 text-sm"}>
      <input
        type="checkbox"
        role="switch"
        className="toggle toggle-sm checked:bg-[var(--color-electric-blue)]"
        checked={htmlFullPage}
        onChange={(event) => touch(setHtmlFullPage)(event.target.checked)}
      />
      <span>
        Show the HTML as it is
        <span className="block text-xs text-[var(--color-on-surface-variant)]">
          Fills the whole window with its own styles, without the note&apos;s title, cover or theme.
        </span>
      </span>
    </label>
  ) : null;
  const uploadHtml = note ? null : (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <input
        ref={htmlInputRef}
        type="file"
        accept=".html,.htm,text/html"
        aria-label="HTML file"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Reset so the same file can be chosen again.
          event.target.value = "";
          if (file) void importHtml(file);
        }}
      />
      <button
        type="button"
        onClick={() => htmlInputRef.current?.click()}
        disabled={saving}
        className={renderWorkspace
          ? "pw-btn disabled:opacity-60"
          : "rounded-full border border-[var(--color-surface-border)] px-5 py-2.5 text-sm font-semibold hover:bg-[var(--color-surface-container-low)] disabled:opacity-60"}
      >
        Upload HTML file
      </button>
      {!renderWorkspace && (
        <p className="text-xs text-[var(--color-on-surface-variant)]">
          You choose how it looks, then the note is created. The title comes from the file unless you enter one below.
        </p>
      )}
    </div>
  );
  const importDialog = pendingHtml ? (
    <HtmlLayoutDialog
      fileName={pendingHtml.fileName}
      replacesDraft={content !== STARTER && content.trim() !== ""}
      onChoose={createFromHtml}
      onCancel={() => setPendingHtml(null)}
    />
  ) : null;
  const previewContent = debouncedContent.trim() ? preview : (
    <p className="text-sm text-[var(--color-on-surface-variant)]">Preview appears here.</p>
  );

  if (renderWorkspace) {
    return (
      <>
        {renderWorkspace({
          saveAction, cancelAction, titleInput, tagsInput, contentInput, cover, layoutSetting, pinSetting,
          uploadHtml, error, dirty, format, hasCover: Boolean(coverFile || coverUrl.trim()),
          preview: previewContent,
        })}
        {importDialog}
      </>
    );
  }

  return (
    <div className="space-y-4">
      {uploadHtml}
      {importDialog}
      <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)]">
        {titleInput}
        {tagsInput}
      </div>
      {cover}
      {layoutSetting}

      <div className="flex items-center justify-between gap-3 lg:hidden">
        <div className="inline-flex rounded-full border border-[var(--color-surface-border)] p-1 text-xs font-semibold">
          {(["write", "preview"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setMobileTab(tab)}
              className={`rounded-full px-4 py-1.5 capitalize ${
                mobileTab === tab ? "bg-[var(--color-electric-blue)] text-[var(--color-on-primary)]" : ""
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        {contentInput}
        <div
          className={`min-w-0 overflow-auto rounded-xl border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] p-5 lg:max-h-[75vh] ${
            mobileTab === "write" ? "hidden lg:block" : ""
          }`}
        >
          {previewContent}
        </div>
      </div>

      {error ? <p role="alert" className="text-sm text-[var(--color-error)]">{error}</p> : null}

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--color-surface-border)] bg-[var(--color-surface)] p-3 shadow-lg">
        {saveAction}
        {cancelAction}
        {pinSetting}
        <span className="hidden text-xs text-[var(--color-on-surface-variant)] sm:inline">
          {dirty ? "Unsaved changes · " : ""}Ctrl/⌘+S to save
        </span>
        <span className="rounded-full bg-[var(--color-surface-container)] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider">
          {format === "html" ? "HTML · interactive" : "Markdown"}
        </span>
      </div>
    </div>
  );
}
