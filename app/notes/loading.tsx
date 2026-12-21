export default function NotesLoading() {
  return (
    <div className="pw-shell" style={{ maxWidth: 860 }} aria-busy="true" aria-label="Loading notes">
      <div className="pw-head" aria-hidden="true">
        <div className="flex flex-col gap-3">
          <span className="pw-skel h-3 w-36" />
          <span className="pw-skel pw-skel-title" />
          <span className="pw-skel h-4 w-28" />
        </div>
        <span className="pw-skel h-10 w-28 rounded-full" />
      </div>
      <div className="mb-6 flex gap-2" aria-hidden="true">
        <span className="pw-skel h-11 flex-1 rounded-full" />
        <span className="pw-skel h-11 w-24 rounded-full" />
      </div>
      <div className="pw-list" aria-hidden="true">
        {Array.from({ length: 4 }).map((_, index) => (
          <span key={index} className="pw-skel h-28 w-full rounded-[16px]" />
        ))}
      </div>
    </div>
  );
}
