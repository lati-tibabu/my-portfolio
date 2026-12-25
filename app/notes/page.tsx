import Image from "next/image";
import Link from "next/link";
import { FiArrowUpRight, FiFileText, FiPlus, FiSearch, FiStar, FiX } from "react-icons/fi";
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
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const tag = typeof params.tag === "string" ? params.tag.trim() : "";
  const { notes, total } = await loadNotesPage({ page, query, tag });
  const pageCount = Math.max(1, Math.ceil(total / NOTES_PAGE_SIZE));

  const href = (nextPage = 1, nextTag = tag) => {
    const search = new URLSearchParams();
    if (query) search.set("q", query);
    if (nextTag) search.set("tag", nextTag);
    if (nextPage > 1) search.set("page", String(nextPage));
    const text = search.toString();
    return text ? `/notes?${text}` : "/notes";
  };

  return (
    <div className="pw-shell notes-library">
      <header className="pw-head notes-library-heading">
        <div>
          <p className="pw-kicker">Library</p>
          <h1 className="pw-title">Notes</h1>
        </div>
        <Link href="/notes/new" className="pw-btn pw-btn-primary">
          <FiPlus size={16} aria-hidden="true" /> New note
        </Link>
      </header>

      <div className="notes-toolbar">
        <form key={query} action="/notes" className="notes-search" role="search">
          <div className="notes-search-field">
            <FiSearch size={16} aria-hidden="true" />
            <input name="q" type="search" defaultValue={query} placeholder="Search notes" aria-label="Search notes" className="pw-input" />
          </div>
          {tag && <input type="hidden" name="tag" value={tag} />}
          <button type="submit" className="pw-btn">Search</button>
        </form>
        {(query || tag) && <Link href="/notes" className="notes-reset">Clear filters</Link>}
      </div>

      <div className="notes-results">
        <p className="pw-meta">
          {total} {total === 1 ? "note" : "notes"}{query && ` matching “${query}”`}
        </p>
        {tag && (
          <Link href={href(1, "")} className="pw-badge" aria-label={`Remove tag filter: ${tag}`}>
            {tag} <FiX size={12} aria-hidden="true" />
          </Link>
        )}
      </div>

      {notes.length === 0 ? (
        <div className="pw-empty notes-empty">
          <FiFileText size={23} aria-hidden="true" />
          <h2 className="pw-section-title">{query || tag ? "No matching notes" : page > 1 ? "No notes on this page" : "No notes yet"}</h2>
          {!query && !tag && page === 1 && <Link href="/notes/new" className="pw-btn pw-btn-primary">Write your first note</Link>}
        </div>
      ) : (
        <ul className="notes-grid">
          {notes.map((note) => {
            const preview = noteExcerpt(note.content, { title: note.title });
            return (
              <li key={note.id} className={`pw-card notes-card${note.isPinned ? " notes-card-pinned" : ""}`}>
                <Link href={`/notes/${note.slug}`} className="notes-card-link">
                  <div className="notes-card-header">
                    <time className="pw-meta" dateTime={note.updatedAt}>{formatDate(note.updatedAt)}</time>
                    {note.isPinned && <span className="notes-pin"><FiStar size={12} aria-hidden="true" /> Pinned</span>}
                    <FiArrowUpRight className="notes-card-arrow" aria-hidden="true" />
                  </div>
                  <div className="notes-card-body">
                    <div className="min-w-0">
                      <h2 className="pw-section-title line-clamp-2">{note.title}</h2>
                      {preview && <p className="notes-card-preview line-clamp-3">{preview}</p>}
                    </div>
                    {note.showCoverOnNote && note.coverImageUrl && (
                      <div className="notes-card-cover">
                        <Image src={note.coverImageUrl} alt="" fill sizes="80px" unoptimized referrerPolicy="no-referrer" />
                      </div>
                    )}
                  </div>
                </Link>
                <div className="notes-card-footer">
                  {Array.from(new Set(note.tags)).map((item) => (
                    <Link key={item} href={href(1, item)} className="pw-badge" aria-current={item === tag ? "true" : undefined}>{item}</Link>
                  ))}
                  <span className="pw-meta">{readingMinutes(note.content)} min read</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {pageCount > 1 || page > 1 ? (
        <nav aria-label="Pagination" className="notes-pagination">
          {page > 1 ? <Link href={href(page - 1)} className="pw-btn">← Newer</Link> : null}
          <span className="pw-meta">Page {page} of {pageCount}</span>
          {page < pageCount ? <Link href={href(page + 1)} className="pw-btn">Older →</Link> : null}
        </nav>
      ) : null}
    </div>
  );
}
