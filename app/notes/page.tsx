import Image from "next/image";
import Link from "next/link";
import { FiArrowUpRight, FiFileText, FiFolder, FiPlus, FiSearch, FiStar, FiX } from "react-icons/fi";
import { listNoteFolders, loadNotesPage, noteExcerpt, NOTES_PAGE_SIZE, readingMinutes } from "../lib/notes";
import { noteFolderEntries, notesLibraryHref } from "../lib/notesShared";
import NoteFolderOrganizer, { NoteMoveButton } from "./NoteFolderOrganizer";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{ page?: string; q?: string; tag?: string; folder?: string }>;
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
  const requestedFolder = typeof params.folder === "string" ? params.folder : undefined;
  const folderDataPromise = listNoteFolders().then((folders) => ({
    folders,
    entries: noteFolderEntries(folders ?? []),
  }));
  const selectedFolderData = requestedFolder ? await folderDataPromise : null;
  const activeEntry = selectedFolderData?.entries.find(({ folder }) => folder.id === requestedFolder);
  const activeFolder = activeEntry?.folder;
  const folder = activeFolder?.id ?? (selectedFolderData?.folders && requestedFolder === "unfiled" ? "unfiled" : undefined);
  const folderIds = activeFolder && selectedFolderData
    ? selectedFolderData.entries
      .filter(({ folder, ancestors }) => folder.id === activeFolder.id || ancestors.includes(activeFolder.id))
      .map(({ folder }) => folder.id)
    : folder === "unfiled" ? null : undefined;
  const [{ notes, total }, { folders: availableFolders, entries }] = await Promise.all([
    loadNotesPage({ page, query, tag, folderIds }),
    folderDataPromise,
  ]);
  const pageCount = Math.max(1, Math.ceil(total / NOTES_PAGE_SIZE));
  const folderPaths = new Map(entries.map(({ folder, path }) => [folder.id, path]));
  const activePath = activeEntry?.path;
  const newNoteHref = activeFolder ? `/notes/new?folder=${activeFolder.id}` : "/notes/new";
  const href = (nextPage = 1, nextTag = tag) => notesLibraryHref({ page: nextPage, query, tag: nextTag, folder });

  const library = (
    <section className="notes-library-content" aria-labelledby="notes-list-title">
      <div className="notes-toolbar">
        <form key={query} action="/notes" className="notes-search" role="search">
          <div className="notes-search-field">
            <FiSearch size={16} aria-hidden="true" />
            <input name="q" type="search" defaultValue={query} placeholder="Search notes" aria-label="Search notes" className="pw-input" />
          </div>
          {tag && <input type="hidden" name="tag" value={tag} />}
          {folder && <input type="hidden" name="folder" value={folder} />}
          <button type="submit" className="pw-btn">Search</button>
        </form>
        {(query || tag) && <Link href={notesLibraryHref({ folder })} className="notes-reset">Clear filters</Link>}
      </div>

      {activePath && activePath.length > 1 && <p className="pw-meta notes-folder-path">{activePath.slice(0, -1).join(" / ")}</p>}
      <div className="notes-results">
        <h2 className="pw-section-title" id="notes-list-title">{activeFolder?.name ?? (folder === "unfiled" ? "Unfiled" : "All notes")}</h2>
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
          <h2 className="pw-section-title">{query || tag ? "No matching notes" : page > 1 ? "No notes on this page" : folder ? "No notes here yet" : "No notes yet"}</h2>
          {!query && !tag && page === 1 && <Link href={newNoteHref} className="pw-btn pw-btn-primary">New note</Link>}
        </div>
      ) : (
        <ul className="notes-list">
          {notes.map((note) => {
            const preview = noteExcerpt(note.content, { title: note.title });
            const folderName = note.folderId && note.folderId !== folder
              ? folderPaths.get(note.folderId)?.join(" / ")
              : undefined;
            return (
              <li key={note.id} className="notes-list-row">
                <Link href={`/notes/${note.slug}`} className="notes-list-link">
                  {note.showCoverOnNote && note.coverImageUrl && (
                    <div className="notes-list-cover">
                      <Image src={note.coverImageUrl} alt="" fill sizes="52px" unoptimized referrerPolicy="no-referrer" />
                    </div>
                  )}
                  <div className="notes-list-copy">
                    <h3 className="pw-section-title">
                      {note.isPinned && <FiStar size={13} role="img" aria-label="Pinned" />}
                      <span className="line-clamp-2">{note.title}</span>
                    </h3>
                    {preview && <p className="notes-list-preview line-clamp-1">{preview}</p>}
                  </div>
                  <FiArrowUpRight className="notes-list-arrow" size={15} aria-hidden="true" />
                </Link>
                <div className="notes-list-details">
                  <div className="notes-list-tags">
                    {folderName && note.folderId && (
                      <Link className="pw-badge notes-list-folder" href={notesLibraryHref({ folder: note.folderId })}>
                        <FiFolder size={12} aria-hidden="true" /> {folderName}
                      </Link>
                    )}
                    {Array.from(new Set(note.tags)).map((item) => (
                      <Link key={item} href={href(1, item)} className="pw-badge" aria-current={item === tag ? "true" : undefined}>{item}</Link>
                    ))}
                  </div>
                  <div className="notes-list-info">
                    <time className="pw-meta" dateTime={note.updatedAt}>{formatDate(note.updatedAt)}</time>
                    <span className="pw-meta">{readingMinutes(note.content)} min read</span>
                  </div>
                </div>
                <div className="notes-list-action">
                  <NoteMoveButton note={{ id: note.id, title: note.title, folderId: note.folderId }} />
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
    </section>
  );

  return (
    <div className="pw-shell notes-library">
      <header className="pw-head notes-library-heading">
        <div>
          <p className="pw-kicker">Library</p>
          <h1 className="pw-title">Notes</h1>
        </div>
        <Link href={newNoteHref} className="pw-btn pw-btn-primary">
          <FiPlus size={16} aria-hidden="true" /> New note
        </Link>
      </header>
      {availableFolders ? (
        <NoteFolderOrganizer folders={availableFolders} folder={folder} query={query} tag={tag}>
          {library}
        </NoteFolderOrganizer>
      ) : library}
    </div>
  );
}
