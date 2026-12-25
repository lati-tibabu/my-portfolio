import Link from "next/link";
import FullPageHtml from "../../components/FullPageHtml";
import HeadingRail from "../../components/HeadingRail";
import NoteContent from "../../components/NoteContent";
import NoteActions from "../../components/NoteActions";
import NoteCover from "../../components/NoteCover";
import { loadNoteBySlug, readingMinutes } from "../../lib/notes";
import { isFullPageNote } from "../../lib/notesShared";

export const dynamic = "force-dynamic";

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-US", { day: "numeric", month: "long", year: "numeric" }).format(
    new Date(value),
  );

export default async function NotePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const note = await loadNoteBySlug(slug);
  const fullPage = isFullPageNote(note);
  const actions = (
    <NoteActions
      id={note.id}
      slug={note.slug}
      title={note.title}
      content={note.content}
      shareToken={note.shareToken}
      shareName={note.shareName}
      shareShowHeader={note.shareShowHeader}
      fullPage={fullPage}
    />
  );

  if (fullPage) {
    return (
      <div data-full-page-note className="note-print-page fixed inset-0 flex flex-col bg-[var(--color-background)] text-[var(--color-on-background)]">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-[var(--color-surface-border)] px-4 py-2 print:hidden">
          <Link href="/notes" className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--color-electric-blue)]">
            ← All notes
          </Link>
          {actions}
        </div>
        <div className="min-h-0 flex-1">
          <FullPageHtml source={note.content} title={note.title} />
        </div>
      </div>
    );
  }

  return (
    <div className="note-print-page min-h-screen bg-[var(--color-background)] text-[var(--color-on-background)]">
      <article>
        <header className="portfolio-intro article-intro px-6 pb-8 pt-14 md:pt-20">
          <div className="mx-auto max-w-[820px]">
            <Link
              href="/notes"
              className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--color-electric-blue)] print:hidden"
            >
              ← All notes
            </Link>
            <div className="mt-6 print:hidden">{actions}</div>
            <div className="portfolio-eyebrow mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 font-label text-[10px] uppercase tracking-[0.18em] text-[var(--color-on-surface-variant)]">
              <span>Private note</span>
              <span>Updated {formatDate(note.updatedAt)}</span>
              <span>{readingMinutes(note.content)} min read</span>
            </div>
            <h1 className="portfolio-title mt-4 font-heading text-[36px] leading-[1.1] tracking-[-0.04em] text-[var(--color-on-surface)] sm:text-[48px]">
              {note.title}
            </h1>
            {note.tags.length > 0 ? (
              <div className="mt-5 flex flex-wrap gap-2">
                {note.tags.map((tag) => (
                  <Link key={tag} href={`/notes?tag=${encodeURIComponent(tag)}`} className="tag-chip">
                    {tag}
                  </Link>
                ))}
              </div>
            ) : null}
            {note.showCoverOnNote && note.coverImageUrl && (
              <NoteCover src={note.coverImageUrl} title={note.title} />
            )}
          </div>
        </header>
        <div className="note-print-content px-6 pb-24 pt-10 md:pt-12">
          <div id="note-body" className="mx-auto max-w-[820px]">
            <NoteContent content={note.content} title={note.title} />
          </div>
        </div>
      </article>
      <HeadingRail targetId="note-body" />
    </div>
  );
}
