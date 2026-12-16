import Link from "next/link";
import { loadNotesPage, NOTES_PAGE_SIZE, readingMinutes } from "../lib/notes";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{ page?: string; q?: string; tag?: string }>;
};

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(value),
  );

const excerpt = (content: string) =>
  content
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_`~\-\[\]()!|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);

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
    <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-on-background)]">
      <section className="portfolio-intro px-6 pb-8 pt-14 md:pt-20">
        <div className="mx-auto flex max-w-[860px] flex-wrap items-end justify-between gap-4">
          <div>
            <p className="portfolio-eyebrow font-label text-[10px] uppercase tracking-[0.18em] text-[var(--color-on-surface-variant)]">
              Private · only visible to you
            </p>
            <h1 className="portfolio-title mt-3 font-heading text-[44px] leading-[1.05] tracking-[-0.04em] text-[var(--color-on-surface)] md:text-[56px]">
              Notes
            </h1>
            <p className="mt-3 text-[15px] text-[var(--color-on-surface-variant)]">
              {total} {total === 1 ? "note" : "notes"}
              {tag ? ` tagged “${tag}”` : ""}
              {query ? ` matching “${query}”` : ""}
            </p>
          </div>
          <Link
            href="/notes/new"
            className="inline-flex items-center gap-2 rounded-full bg-[var(--color-electric-blue)] px-5 py-3 text-sm font-semibold text-[var(--color-on-primary)] transition hover:opacity-90"
          >
            <span aria-hidden="true" className="text-lg leading-none">+</span> New note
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
              className="min-w-0 flex-1 rounded-full border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] px-5 py-3 text-sm outline-none focus:border-[var(--color-electric-blue)]"
            />
            {tag ? <input type="hidden" name="tag" value={tag} /> : null}
            <button
              type="submit"
              className="rounded-full border border-[var(--color-surface-border)] px-5 py-3 text-sm font-medium hover:bg-[var(--color-surface-container-low)]"
            >
              Search
            </button>
            {query || tag ? (
              <Link
                href="/notes"
                className="inline-flex items-center rounded-full px-4 text-sm text-[var(--color-on-surface-variant)] hover:underline"
              >
                Clear
              </Link>
            ) : null}
          </form>

          {notes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--color-surface-border)] p-12 text-center">
              <p className="text-lg font-medium">
                {query || tag ? "No notes match." : "No notes yet."}
              </p>
              <p className="mt-2 text-sm text-[var(--color-on-surface-variant)]">
                Capture a thought, a plan, or a diagram — it stays private.
              </p>
              <Link
                href="/notes/new"
                className="mt-5 inline-flex rounded-full bg-[var(--color-electric-blue)] px-5 py-2.5 text-sm font-semibold text-[var(--color-on-primary)]"
              >
                + New note
              </Link>
            </div>
          ) : (
            <ul className="space-y-3">
              {notes.map((note) => (
                <li key={note.id}>
                  <Link
                    href={`/notes/${note.slug}`}
                    className="group block rounded-2xl border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] p-5 transition hover:border-[var(--color-electric-blue)] hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <h2 className="min-w-0 truncate font-heading text-xl tracking-[-0.02em] text-[var(--color-on-surface)] group-hover:text-[var(--color-electric-blue)]">
                        {note.isPinned ? <span title="Pinned">📌 </span> : null}
                        {note.title}
                      </h2>
                      <span className="shrink-0 whitespace-nowrap font-label text-[10px] uppercase tracking-[0.14em] text-[var(--color-on-surface-variant)]">
                        {formatDate(note.updatedAt)}
                      </span>
                    </div>
                    {excerpt(note.content) ? (
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--color-on-surface-variant)]">
                        {excerpt(note.content)}
                      </p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[var(--color-on-surface-variant)]">
                      <span>{readingMinutes(note.content)} min read</span>
                      {note.tags.map((item) => (
                        <span key={item} className="tag-chip">
                          {item}
                        </span>
                      ))}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {pageCount > 1 ? (
            <nav aria-label="Pagination" className="mt-8 flex items-center justify-between gap-3 text-sm">
              {page > 1 ? (
                <Link href={href(page - 1)} className="rounded-full border border-[var(--color-surface-border)] px-4 py-2 hover:bg-[var(--color-surface-container-low)]">
                  ← Newer
                </Link>
              ) : (
                <span />
              )}
              <span className="text-[var(--color-on-surface-variant)]">
                Page {page} of {pageCount}
              </span>
              {page < pageCount ? (
                <Link href={href(page + 1)} className="rounded-full border border-[var(--color-surface-border)] px-4 py-2 hover:bg-[var(--color-surface-container-low)]">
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
