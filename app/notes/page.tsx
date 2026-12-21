import Link from "next/link";
import { loadNotesPage, noteExcerpt, NOTES_PAGE_SIZE, readingMinutes } from "../lib/notes";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{ page?: string; q?: string; tag?: string }>;
};

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(value),
  );

export default async function NotesPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const query = params.q?.trim() ?? "";
  const tag = params.tag?.trim() ?? "";
  const { notes, total } = await loadNotesPage({ page, query, tag });
  const pageCount = Math.max(1, Math.ceil(total / NOTES_PAGE_SIZE));

  const href = (nextPage: number) => {
    const search = new URLSearchParams();
    if (query) search.set("q", query);
    if (tag) search.set("tag", tag);
    if (nextPage > 1) search.set("page", String(nextPage));
    const text = search.toString();
    return text ? `/notes?${text}` : "/notes";
  };

  return (
    <div className="min-h-screen bg-[var(--cd-bg)] text-[var(--cd-on-surface)]">
      <section className="portfolio-intro px-6 pb-8 pt-12 md:pt-16">
        <div className="mx-auto flex max-w-[860px] flex-wrap items-end justify-between gap-4">
          <div>
            <p className="portfolio-eyebrow">
              Private · only visible to you
            </p>
            <h1 className="portfolio-title mt-3 text-[44px] leading-[1.05] md:text-[56px]">
              Notes
            </h1>
            <p className="note-card-meta mt-3">
              {total} {total === 1 ? "note" : "notes"}
              {tag ? ` tagged “${tag}”` : ""}
              {query ? ` matching “${query}”` : ""}
            </p>
          </div>
          <Link
            href="/notes/new"
            className="pw-btn pw-btn-primary rounded-full px-5 py-2.5"
          >
            <span aria-hidden="true" className="text-base leading-none">+</span> New note
          </Link>
        </div>
      </section>

      <section className="px-6 pb-20 pt-8 md:pt-10">
        <div className="mx-auto max-w-[860px]">
          <form action="/notes" className="mb-6 flex gap-2">
            <input
              name="q"
              defaultValue={query}
              placeholder="Search notes…"
              className="pw-input min-w-0 flex-1 rounded-full px-5"
            />
            {tag ? <input type="hidden" name="tag" value={tag} /> : null}
            <button type="submit" className="pw-btn rounded-full px-5">
              Search
            </button>
            {query || tag ? (
              <Link href="/notes" className="pw-btn rounded-full px-4">
                Clear
              </Link>
            ) : null}
          </form>

          {notes.length === 0 ? (
            <div className="pw-empty">
              <p className="text-lg font-medium text-[var(--cd-on-surface)]">
                {query || tag ? "No notes match." : "No notes yet."}
              </p>
              <p className="mt-2 text-sm text-[var(--cd-on-surface-variant)]">
                Capture a thought, a plan, or a diagram — it stays private.
              </p>
              <Link href="/notes/new" className="pw-btn pw-btn-primary mt-5 rounded-full px-5">
                + New note
              </Link>
            </div>
          ) : (
            <ul className="space-y-3">
              {notes.map((note) => {
                const preview = noteExcerpt(note.content, { title: note.title });
                return (
                <li key={note.id}>
                  <Link href={`/notes/${note.slug}`} className="note-card">
                    <div className="flex items-start justify-between gap-4">
                      <h2 className="note-card-title min-w-0 truncate">
                        {note.isPinned ? <span title="Pinned">📌 </span> : null}
                        {note.title}
                      </h2>
                      <span className="note-card-meta shrink-0 whitespace-nowrap pt-1.5 uppercase">
                        {formatDate(note.updatedAt)}
                      </span>
                    </div>
                    {preview ? (
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--cd-on-surface-variant)]">
                        {preview}
                      </p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="note-card-meta">{readingMinutes(note.content)} min read</span>
                      {note.tags.map((item) => (
                        <span key={item} className="tag-chip">
                          {item}
                        </span>
                      ))}
                    </div>
                  </Link>
                </li>
                );
              })}
            </ul>
          )}

          {pageCount > 1 ? (
            <nav aria-label="Pagination" className="mt-8 flex items-center justify-between gap-3 text-sm">
              {page > 1 ? (
                <Link href={href(page - 1)} className="pw-btn rounded-full px-4">
                  ← Newer
                </Link>
              ) : (
                <span />
              )}
              <span className="note-card-meta">
                Page {page} of {pageCount}
              </span>
              {page < pageCount ? (
                <Link href={href(page + 1)} className="pw-btn rounded-full px-4">
                  Older →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </div>
      </section>
    </div>
  );
}
