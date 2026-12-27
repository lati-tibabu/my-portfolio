export function NotesResultsSkeleton({ announce = true }: { announce?: boolean }) {
  return (
    <div className="notes-skeleton">
      {announce && <p className="sr-only" role="status">Loading notes…</p>}
      <div aria-hidden="true">
        <div className="notes-results"><span className="notes-skeleton-line notes-skeleton-title" /></div>
        <div className="notes-list">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="notes-skeleton-row">
              <span className="notes-skeleton-line notes-skeleton-title" />
              <span className="notes-skeleton-line notes-skeleton-preview" />
              <span className="notes-skeleton-line notes-skeleton-meta" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function NotesLibrarySkeleton() {
  return (
    <div className="notes-library-layout" aria-busy="true">
      <aside className="notes-folder-sidebar" aria-hidden="true">
        <div className="notes-folder-heading"><span className="pw-kicker">Folders</span></div>
        <div className="notes-folder-nav notes-skeleton">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="notes-folder-link"><span className="notes-skeleton-line notes-skeleton-title" /></div>
          ))}
        </div>
      </aside>
      <div className="notes-library-content">
        <div className="notes-skeleton-line notes-skeleton-search" aria-hidden="true" />
        <NotesResultsSkeleton />
      </div>
    </div>
  );
}

export function NotePageSkeleton({ editor = false }: { editor?: boolean }) {
  return (
    <div className={editor ? "pw-shell" : "notes-reader"} aria-busy="true">
      <p className="sr-only" role="status">{editor ? "Loading note editor…" : "Opening note…"}</p>
      <div className="notes-skeleton" aria-hidden="true">
        <span className="notes-skeleton-line notes-skeleton-meta" />
        <span className="notes-skeleton-line notes-skeleton-heading" />
        <span className="notes-skeleton-line notes-skeleton-body" />
        <span className="notes-skeleton-line notes-skeleton-body" />
        <span className="notes-skeleton-line notes-skeleton-preview" />
      </div>
    </div>
  );
}
