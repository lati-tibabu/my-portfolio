import type { ReactNode } from "react";
import FullPageHtml from "./FullPageHtml";
import HeadingRail from "./HeadingRail";
import NoteContent from "./NoteContent";
import NoteCover from "./NoteCover";
import NoteDownloads from "./NoteDownloads";
import SharedNoteTools from "./SharedNoteTools";
import ThemeFold from "./ThemeFold";
import { detectNoteFormat, isFullPageNote, readingMinutes, type Note } from "../lib/notesShared";
import "../share/[token]/note-only.css";

export default function SharedNoteReader({ note, back }: { note: Note; back?: ReactNode }) {
  const isHtml = detectNoteFormat(note.content) === "html";
  const fullPage = isFullPageNote(note);
  const reader = note.shareReaderOptions;
  const storageNoteId = isHtml && reader.persistentStorage ? note.id : undefined;
  const headerless = fullPage || !note.shareShowHeader;
  const standalone = headerless && isHtml && (reader.htmlView === "standalone" || reader.htmlView === "default" && fullPage);
  const desktopLayout = isHtml && reader.htmlMobileLayout === "original";
  const downloads = { title: note.title, slug: note.slug, content: note.content, pdfOptions: reader.pdf };
  const pdfAvailable = !headerless || reader.pdfPlacement !== "hidden";
  const tools = reader.showAccessibility && (
    <SharedNoteTools scrollsWithPage={!standalone} pdf={pdfAvailable && (
      <NoteDownloads {...downloads} pdfOnly pdfButtonClassName="shared-note-tools-action" />
    )} />
  );
  const pdfButton = !reader.showAccessibility && pdfAvailable && (
    <div className="shared-note-pdf print:hidden">
      <NoteDownloads {...downloads} pdfOnly />
    </div>
  );

  if (standalone) {
    return (
      <div data-full-page-note data-note-only className="note-print-page fixed inset-0 flex flex-col bg-[var(--color-background)]">
        {back}
        {tools}
        {reader.pdfPlacement === "top" && pdfButton}
        <div data-shared-reading-content className={`min-h-0 flex-1${desktopLayout ? " shared-note-desktop" : ""}`}>
          <FullPageHtml source={note.content} title={note.title} allowSelection={reader.allowSelection}
            responsive={reader.htmlMobileLayout === "responsive"} storageNoteId={storageNoteId} />
        </div>
        {reader.pdfPlacement === "bottom" && pdfButton}
      </div>
    );
  }

  if (headerless) {
    return (
      <div data-note-only className="note-print-page relative min-h-screen bg-[var(--color-background)] text-[var(--color-on-background)]">
        {tools}
        {reader.showThemeToggle && <ThemeFold />}
        <article aria-label={note.title} className="note-print-content px-6 pb-10 pt-16 md:pb-14">
          <div className="mx-auto max-w-[820px]">
            {back}
            {reader.pdfPlacement === "top" && pdfButton}
            <div id="note-body" data-shared-reading-content data-note-selection={reader.allowSelection ? undefined : "off"}
              className={desktopLayout ? "shared-note-desktop" : undefined}>
              <NoteContent content={note.content} title={note.title} allowSelection={reader.allowSelection}
                responsiveHtml={!desktopLayout} storageNoteId={storageNoteId} eagerHtml />
            </div>
            {reader.pdfPlacement === "bottom" && pdfButton}
          </div>
        </article>
        {reader.showOutline && <HeadingRail targetId="note-body" />}
      </div>
    );
  }

  const updated = new Intl.DateTimeFormat("en-US", { day: "numeric", month: "long", year: "numeric" }).format(
    new Date(note.updatedAt),
  );

  return (
    <div className="note-print-page bg-[var(--color-background)] text-[var(--color-on-background)]">
      {tools}
      <article>
        <header className="portfolio-intro article-intro px-6 pb-8 pt-14 md:pt-20">
          <div className="mx-auto max-w-[820px]">
            {back}
            <div className="portfolio-eyebrow flex flex-wrap items-center gap-x-3 gap-y-2 font-label text-[10px] uppercase tracking-[0.18em] text-[var(--color-on-surface-variant)]">
              <span>Shared note</span>
              <span>Updated {updated}</span>
              <span>{readingMinutes(note.content)} min read</span>
            </div>
            <h1 className="portfolio-title mt-4 font-heading text-[36px] leading-[1.1] tracking-[-0.04em] text-[var(--color-on-surface)] sm:text-[48px]">
              {note.title}
            </h1>
            {note.tags.length > 0 ? (
              <div className="mt-5 flex flex-wrap gap-2">
                {note.tags.map((tag) => (
                  <span key={tag} className="tag-chip">{tag}</span>
                ))}
              </div>
            ) : null}
            <div className="mt-6 flex flex-wrap gap-2 print:hidden">
              <NoteDownloads {...downloads} showPdf={!reader.showAccessibility} />
            </div>
            {note.showCoverOnNote && note.coverImageUrl && (
              <NoteCover src={note.coverImageUrl} title={note.title} />
            )}
          </div>
        </header>
        <div className="note-print-content px-6 pb-24 pt-10 md:pt-12">
          <div id="note-body" data-shared-reading-content className="mx-auto max-w-[820px]">
            <NoteContent content={note.content} title={note.title} storageNoteId={storageNoteId} />
          </div>
        </div>
      </article>
      <HeadingRail targetId="note-body" />
    </div>
  );
}
