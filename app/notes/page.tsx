import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { FiArrowUpRight, FiFileText, FiFolder, FiPlus, FiStar, FiX } from "react-icons/fi";
import { listNoteFolders, loadNotesPage, noteExcerpt, NOTES_PAGE_SIZE, readingMinutes } from "../lib/notes";
import { noteFolderEntries, notesLibraryHref } from "../lib/notesShared";
import PersonalBreadcrumb from "../personal/components/PersonalBreadcrumb";
import NoteFolderOrganizer, { NoteMoveButton } from "./NoteFolderOrganizer";
import { NoteLinkIcon, NotesFilterLink, NotesNavigation, NotesResultsRegion, NotesSearch } from "./NotesNavigation";
import { NotesLibrarySkeleton, NotesResultsSkeleton } from "./NotesSkeleton";

export const dynamic = "force-dynamic";

type SearchParams = { page?: string; q?: string; tag?: string; folder?: string };

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(value),
  );

export default function NotesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <div className="pw-shell notes-library">
      <Suspense fallback={<><NotesHeading /><NotesLibrarySkeleton /></>}>
        <NotesLibrary searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function NotesHeading({ newNoteHref }: { newNoteHref?: string }) {
  return (
    <>
      <PersonalBreadcrumb items={[{ label: "Notes" }]} />
      <header className="pw-head notes-library-heading">
        <div>
          <p className="pw-kicker">Library</p>
          <h1 className="pw-title">Notes</h1>
        </div>
        {newNoteHref ? (
          <Link href={newNoteHref} className="pw-btn pw-btn-primary">
            <NoteLinkIcon><FiPlus size={16} aria-hidden="true" /></NoteLinkIcon> New note
          </Link>
        ) : <span className="notes-skeleton-line notes-skeleton-action" aria-hidden="true" />}
      </header>
    </>
  );
}

async function NotesLibrary({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const tag = typeof params.tag === "string" ? params.tag.trim() : "";
  const requestedFolder = typeof params.folder === "string" ? params.folder : undefined;
  const foldersPromise = listNoteFolders();
  const allNotes = requestedFolder ? undefined : loadNotesPage({ page, query, tag });
  // The results boundary reads this promise once the folder tree is available.
  void allNotes?.catch(() => {});

  const folders = await foldersPromise;
  const entries = noteFolderEntries(folders ?? []);
  const activeEntry = entries.find(({ folder }) => folder.id === requestedFolder);
  const folder = activeEntry?.folder.id ?? (folders && requestedFolder === "unfiled" ? "unfiled" : undefined);
  const folderIds = activeEntry
    ? entries.filter(({ folder, ancestors }) => folder.id === activeEntry.folder.id || ancestors.includes(activeEntry.folder.id))
      .map(({ folder }) => folder.id)
    : folder === "unfiled" ? null : undefined;
  const newNoteHref = activeEntry ? `/notes/new?folder=${activeEntry.folder.id}` : "/notes/new";
  const currentHref = notesLibraryHref({ page, query, tag, folder });
  const results = allNotes ?? loadNotesPage({ page, query, tag, folderIds });
  const library = (
    <section className="notes-library-content" aria-label="Note results">
      <NotesSearch query={query} tag={tag} folder={folder} />
      <NotesResultsRegion>
        <Suspense key={currentHref} fallback={<NotesResultsSkeleton />}>
          <NotesResults results={results} page={page} query={query} tag={tag} folder={folder}
            activePath={activeEntry?.path} entries={entries} newNoteHref={newNoteHref} />
        </Suspense>
      </NotesResultsRegion>
    </section>
  );

  return (
    <NotesNavigation currentHref={currentHref}>
      <NotesHeading newNoteHref={newNoteHref} />
      {folders ? (
        <NoteFolderOrganizer folders={folders} folder={folder} query={query} tag={tag}>
          {library}
        </NoteFolderOrganizer>
      ) : library}
    </NotesNavigation>
  );
}

async function NotesResults({ results, page, query, tag, folder, activePath, entries, newNoteHref }: {
  results: ReturnType<typeof loadNotesPage>;
  page: number;
  query: string;
  tag: string;
  folder?: string;
  activePath?: string[];
  entries: ReturnType<typeof noteFolderEntries>;
  newNoteHref: string;
}) {
  const { notes, total } = await results;
  const pageCount = Math.max(1, Math.ceil(total / NOTES_PAGE_SIZE));
  const folderPaths = new Map(entries.map(({ folder, path }) => [folder.id, path]));
  const href = (nextPage = 1, nextTag = tag) => notesLibraryHref({ page: nextPage, query, tag: nextTag, folder });
  const pageHref = (nextPage: number) => `${href(nextPage)}#notes-results`;

  return (
    <>
      {activePath && activePath.length > 1 && <p className="pw-meta notes-folder-path">{activePath.slice(0, -1).join(" / ")}</p>}
      <div className="notes-results">
        <h2 className="pw-section-title" id="notes-list-title">{activePath?.at(-1) ?? (folder === "unfiled" ? "Unfiled" : "All notes")}</h2>
        <p className="pw-meta" role="status">
          {total} {total === 1 ? "note" : "notes"}{query && ` matching “${query}”`}
        </p>
        {tag && (
          <NotesFilterLink href={href(1, "")} className="pw-badge" aria-label={`Remove tag filter: ${tag}`}>
            {tag} <FiX size={12} aria-hidden="true" />
          </NotesFilterLink>
        )}
      </div>

      {notes.length === 0 ? (
        <div className="pw-empty notes-empty">
          <FiFileText size={23} aria-hidden="true" />
          <h2 className="pw-section-title">{page > 1 ? "No notes on this page" : query || tag ? "No matching notes" : folder ? "No notes here yet" : "No notes yet"}</h2>
          {page > 1 ? (
            <NotesFilterLink href={pageHref(pageCount)} scroll className="pw-btn">Back to page {pageCount}</NotesFilterLink>
          ) : query || tag ? (
            <NotesFilterLink href={notesLibraryHref({ folder })} className="pw-btn">Clear filters</NotesFilterLink>
          ) : (
            <Link href={newNoteHref} className="pw-btn pw-btn-primary">
              <NoteLinkIcon><FiPlus size={16} aria-hidden="true" /></NoteLinkIcon> New note
            </Link>
          )}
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
                  <NoteLinkIcon><FiArrowUpRight className="notes-list-arrow" size={15} aria-hidden="true" /></NoteLinkIcon>
                </Link>
                <div className="notes-list-details">
                  <div className="notes-list-tags">
                    {folderName && note.folderId && (
                      <NotesFilterLink className="pw-badge notes-list-folder" href={notesLibraryHref({ folder: note.folderId })}>
                        <FiFolder size={12} aria-hidden="true" /> {folderName}
                      </NotesFilterLink>
                    )}
                    {Array.from(new Set(note.tags)).map((item) => (
                      <NotesFilterLink key={item} href={href(1, item)} className="pw-badge" aria-current={item === tag ? "true" : undefined}>{item}</NotesFilterLink>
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

      {notes.length > 0 && pageCount > 1 && (
        <nav aria-label="Pagination" className="notes-pagination">
          {page > 1 && <NotesFilterLink href={pageHref(page - 1)} scroll className="pw-btn">← Newer</NotesFilterLink>}
          <span className="pw-meta">Page {page} of {pageCount}</span>
          {page < pageCount && <NotesFilterLink href={pageHref(page + 1)} scroll className="pw-btn">Older →</NotesFilterLink>}
        </nav>
      )}
    </>
  );
}
