export function PersonalWorkspaceSkeleton() {
  return (
    <div className="pw-shell" aria-busy="true" aria-label="Loading workspace">
      <div className="pw-skel-nav" aria-hidden="true">
        {Array.from({ length: 6 }).map((_, index) => (
          <span key={index} className="pw-skel pw-skel-pill" />
        ))}
      </div>

      <div className="pw-head" aria-hidden="true">
        <div className="flex flex-col gap-3">
          <span className="pw-skel pw-skel-title" />
          <span className="pw-skel pw-skel-subtitle" />
        </div>
        <div className="flex gap-2">
          <span className="pw-skel pw-skel-badge" />
          <span className="pw-skel pw-skel-badge" />
        </div>
      </div>

      <div className="pw-card mb-6" aria-hidden="true">
        <span className="pw-skel mb-3 block h-5 w-36" />
        <div className="grid gap-2 sm:grid-cols-[1fr_110px]">
          <span className="pw-skel h-10 w-full rounded-[10px]" />
          <span className="pw-skel h-10 w-full rounded-[10px]" />
        </div>
      </div>

      <div className="pw-grid-2" aria-hidden="true">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="pw-card">
            <div className="mb-4 flex items-center justify-between gap-2">
              <span className="pw-skel h-6 w-40" />
              <span className="pw-skel h-4 w-16" />
            </div>
            <div className="pw-list">
              <span className="pw-skel h-16 w-full rounded-[12px]" />
              <span className="pw-skel h-16 w-full rounded-[12px]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PersonalMoviesSkeleton() {
  return (
    <div className="pw-shell" aria-busy="true" aria-label="Loading movies">
      <div className="pw-skel-nav" aria-hidden="true">
        {Array.from({ length: 3 }).map((_, index) => (
          <span key={index} className="pw-skel pw-skel-pill" />
        ))}
      </div>
      <span className="pw-skel mb-8 block h-64 w-full rounded-[18px]" aria-hidden="true" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6" aria-hidden="true">
        {Array.from({ length: 6 }).map((_, index) => (
          <span key={index} className="pw-skel block aspect-[2/3] w-full rounded-[12px]" />
        ))}
      </div>
    </div>
  );
}
