import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import NoteContent from "../../components/NoteContent";
import NoteCover from "../../components/NoteCover";
import NoteDownloads from "../../components/NoteDownloads";
import { getServiceRoleClient } from "../../admin/lib/server";
import { NOTE_COLUMNS, noteFromRow, noteShareUrl, readingMinutes } from "../../lib/notesShared";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ token: string }> };

const loadShared = cache(async (token: string) => {
  if (!/^[a-f0-9]{16,64}$/i.test(token)) notFound();
  const { data, error } = await getServiceRoleClient()
    .from("notes")
    .select(NOTE_COLUMNS)
    .eq("share_token", token)
    .maybeSingle();
  if (error || !data) notFound();
  return noteFromRow(data);
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;
  const note = await loadShared(token);
  const title = note.title;
  const description = "A note shared by Lati Tibabu.";
  const url = noteShareUrl(token);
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
  const updated = new Intl.DateTimeFormat("en-US", { day: "numeric", month: "long", year: "numeric" }).format(
    new Date(note.updatedAt),
  );

  return (
    <div className="note-print-page bg-[var(--cd-bg)] text-[var(--cd-on-surface)]">
      <article>
        <header className="portfolio-intro article-intro px-6 pb-8 pt-12 md:pt-16">
          <div className="mx-auto max-w-[820px]">
            <div className="portfolio-eyebrow flex flex-wrap items-center gap-x-3 gap-y-2">
              <span>Shared note</span>
              <span>· Updated {updated}</span>
              <span>· {readingMinutes(note.content)} min read</span>
            </div>
            <h1 className="portfolio-title mt-4 text-[36px] leading-[1.08] sm:text-[52px]">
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
              <NoteDownloads
                title={note.title}
                slug={note.slug}
                content={note.content}
                tags={note.tags}
                updatedAt={note.updatedAt}
                url={noteShareUrl(token)}
              />
            </div>
            {note.coverImageUrl && <NoteCover src={note.coverImageUrl} title={note.title} />}
          </div>
        </header>
        <div className="note-print-content px-6 pb-24 pt-10 md:pt-12">
          <div className="mx-auto max-w-[820px]">
            <NoteContent content={note.content} title={note.title} />
          </div>
        </div>
      </article>
    </div>
  );
}
