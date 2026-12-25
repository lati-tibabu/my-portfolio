import Link from "next/link";
import { FiPlus, FiSearch, FiStar } from "react-icons/fi";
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
    <div className="pw-shell">
      <div className="pw-head">
        <div>
          <p className="pw-kicker">Library</p>
          <h1 className="pw-title">Notes</h1>
          <p className="pw-subtitle">
            {total} {total === 1 ? "note" : "notes"}
            {tag ? ` tagged “${tag}”` : ""}
            {query ? ` matching “${query}”` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {query || tag ? <Link href="/notes" className="pw-btn">Show all notes</Link> : null}
          <Link href="/notes/new" className="pw-btn pw-btn-primary">
            <FiPlus size={16} aria-hidden="true" /> New note
          </Link>
        </div>
      </div>

      <form action="/notes" className="mb-6 flex max-w-xl gap-2">
        <input name="q" defaultValue={query} placeholder="Search notes…" aria-label="Search notes" className="pw-input" />
        {tag ? <input type="hidden" name="tag" value={tag} /> : null}
        <button type="submit" className="pw-btn">
          <FiSearch size={14} aria-hidden="true" /> Search
        </button>
      </form>

      {notes.length === 0 ? (
        <div className="pw-empty">{query || tag ? "No notes match." : "No notes yet. Write your first one."}</div>
      ) : (
        <ul className="pw-note-grid">
          {notes.map((note) => {
            const preview = noteExcerpt(note.content, { title: note.title });
            return (
              <li key={note.id}>
                <Link href={`/notes/${note.slug}`} className="pw-card pw-note-card">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="pw-section-title line-clamp-2 min-w-0">{note.title}</h2>
                    {note.isPinned ? <span className="pw-badge pw-badge-solid"><FiStar size={11} aria-hidden="true" /> Pinned</span> : null}
                  </div>
                  {preview ? (
                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--cd-on-surface-variant)]">{preview}</p>
                  ) : null}
                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4">
                    {note.tags.map((item) => <span key={item} className="pw-badge">{item}</span>)}
                    <span className="pw-meta ml-auto">{formatDate(note.updatedAt)} · {readingMinutes(note.content)} min</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {pageCount > 1 ? (
        <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-4">
          {page > 1 ? <Link href={href(page - 1)} className="pw-btn">← Newer</Link> : null}
          <span className="pw-meta">Page {page} of {pageCount}</span>
          {page < pageCount ? <Link href={href(page + 1)} className="pw-btn">Older →</Link> : null}
        </nav>
      ) : null}
    </div>
  );
}
