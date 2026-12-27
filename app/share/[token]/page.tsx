import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import FullPageHtml from "../../components/FullPageHtml";
import HeadingRail from "../../components/HeadingRail";
import NoteContent from "../../components/NoteContent";
import NoteCover from "../../components/NoteCover";
import NoteDownloads from "../../components/NoteDownloads";
import SharedNoteTools from "../../components/SharedNoteTools";
import ThemeFold from "../../components/ThemeFold";
import { getServiceRoleClient } from "../../admin/lib/server";
import { NOTE_COLUMNS, detectNoteFormat, isFullPageNote, noteFromRow, readingMinutes } from "../../lib/notesShared";
import { noteShareUrl, shareLinkColumn } from "../../lib/noteLinks";
import "./note-only.css";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ token: string }> };

const loadShared = cache(async (token: string) => {
  const value = token.toLowerCase();
  const column = shareLinkColumn(value);
  if (!column) notFound();
  const { data, error } = await getServiceRoleClient()
    .from("notes")
    .select(NOTE_COLUMNS)
    .eq(column, value)
    .not("share_token", "is", null)
    .maybeSingle();
  if (error || !data) notFound();
  return noteFromRow(data);
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;
  const note = await loadShared(token);
  const title = note.title;
  const description = "A note shared by Lati Tibabu.";
  const url = noteShareUrl(token, note.shareName);
  const images = note.coverImageUrl ? [{ url: note.coverImageUrl, alt: title }] : [];
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { type: "article", siteName: "Lati Tibabu", title, description, url, images },
    twitter: { card: images.length ? "summary_large_image" : "summary", title, description, images },
  };
}

export default async function SharedNotePage({ params }: PageProps) {
  const { token } = await params;
  const note = await loadShared(token);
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
