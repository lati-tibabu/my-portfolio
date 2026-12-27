import Link from "next/link";
import { Suspense } from "react";
import { FiArrowLeft, FiArrowUpRight, FiGlobe } from "react-icons/fi";
import FullPageHtml from "../../components/FullPageHtml";
import HeadingRail from "../../components/HeadingRail";
import NoteContent from "../../components/NoteContent";
import NoteActions from "../../components/NoteActions";
import NoteCover from "../../components/NoteCover";
import { loadNoteBySlug, readingMinutes } from "../../lib/notes";
import { noteShareUrl } from "../../lib/noteLinks";
import { isFullPageNote } from "../../lib/notesShared";
import { NoteLinkIcon } from "../NotesNavigation";
import { NotePageSkeleton } from "../NotesSkeleton";

export const dynamic = "force-dynamic";

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-US", { day: "numeric", month: "long", year: "numeric" }).format(
    new Date(value),
  );

type PageProps = { params: Promise<{ slug: string }> };

export default function NotePage({ params }: PageProps) {
  return <Suspense fallback={<NotePageSkeleton />}><NoteReader params={params} /></Suspense>;
}

async function NoteReader({ params }: PageProps) {
  const { slug } = await params;
  const note = await loadNoteBySlug(slug);
  const fullPage = isFullPageNote(note);
  const publicLink = note.shareToken && (
    <a
      className="notes-public-link print:hidden"
      href={noteShareUrl(note.shareToken, note.shareName)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Public link (opens in a new tab)"
    >
      <FiGlobe aria-hidden="true" />
      Public link
      <FiArrowUpRight aria-hidden="true" />
    </a>
  );
  const actions = (
    <NoteActions
      id={note.id}
      slug={note.slug}
      title={note.title}
      content={note.content}
      shareToken={note.shareToken}
      shareName={note.shareName}
      shareShowHeader={note.shareShowHeader}
      shareReaderOptions={note.shareReaderOptions}
      fullPage={fullPage}
    />
  );

  if (fullPage) {
    return (
      <div data-full-page-note className="note-print-page fixed inset-0 flex flex-col bg-[var(--color-background)] text-[var(--color-on-background)]">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-[var(--color-surface-border)] px-4 py-2 print:hidden">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link href="/notes" className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--color-electric-blue)]">
              ← All notes
            </Link>
            {publicLink}
          </div>
          {actions}
        </div>
        <div className="min-h-0 flex-1">
          <FullPageHtml source={note.content} title={note.title} />
        </div>
      </div>
    );
  }

  return (
    <div className="note-print-page notes-reader">
      <div className="notes-reader-bar print:hidden">
        <Link href="/notes" className="pw-btn">
          <NoteLinkIcon><FiArrowLeft aria-hidden="true" /></NoteLinkIcon> All notes
        </Link>
        {actions}
      </div>
      <article>
        <header className="notes-reader-header">
          <div className="pw-kicker flex flex-wrap items-center gap-x-3 gap-y-1">
            {publicLink}
            <time dateTime={note.updatedAt}>Updated {formatDate(note.updatedAt)}</time>
            <span>{readingMinutes(note.content)} min read</span>
            {note.isPinned && <span>Pinned</span>}
          </div>
          <h1 className="pw-title notes-reader-title">{note.title}</h1>
          {note.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {Array.from(new Set(note.tags)).map((tag) => (
                <Link key={tag} href={`/notes?tag=${encodeURIComponent(tag)}`} className="pw-badge">{tag}</Link>
              ))}
            </div>
          )}
          {note.showCoverOnNote && note.coverImageUrl && <NoteCover src={note.coverImageUrl} title={note.title} />}
        </header>
        <div id="note-body" className="note-print-content">
          <NoteContent content={note.content} title={note.title} />
        </div>
      </article>
      <HeadingRail targetId="note-body" />
    </div>
  );
}
