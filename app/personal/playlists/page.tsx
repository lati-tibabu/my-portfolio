import type { Metadata } from "next";
import Link from "next/link";
import { FiArrowUpRight, FiLink2, FiMusic, FiSearch } from "react-icons/fi";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import { listAllPlaylistTags, listPlaylists } from "../../lib/personal/playlistsStore";
import WorkspaceNav from "../components/WorkspaceNav";
import PlaylistForm from "./components/PlaylistForm";

export const metadata: Metadata = {
  title: "Playlists",
  robots: { index: false, follow: false },
};

export const revalidate = 0;
export const dynamic = "force-dynamic";

export default async function PersonalPlaylistsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tag?: string }>;
}) {
  const client = await requirePersonalAdmin();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const activeTag = typeof params.tag === "string" ? params.tag.trim().toLowerCase().slice(0, 40) : "";

  const [{ playlists, total }, allTags] = await Promise.all([
    listPlaylists(client, { query: query || undefined, tag: activeTag || undefined }),
    listAllPlaylistTags(client),
  ]);

  return (
    <div className="pw-shell">
      <WorkspaceNav />

      <div className="pw-head">
        <div>
          <h1 className="pw-title">Playlists</h1>
          <p className="pw-subtitle">
            Curate YouTube music collections by mood or purpose, tag them, play inline, and share read-only links.
          </p>
        </div>
        <span className="pw-badge">
          <FiMusic size={13} aria-hidden="true" /> {total} {total === 1 ? "playlist" : "playlists"}
        </span>
      </div>

      <details className="pw-card pw-details mb-6">
        <summary>+ New playlist</summary>
        <PlaylistForm action="createPlaylist">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="pw-label">
              Playlist name
              <input name="name" required className="pw-input" placeholder="e.g. Late Night Coding" maxLength={160} />
            </label>
            <label className="pw-label">
              Purpose / mood (optional)
              <input name="purpose" className="pw-input" placeholder="Focus, workout, chill, road trip..." maxLength={120} />
            </label>
            <label className="pw-label">
              Tags (comma-separated)
              <input name="tags" className="pw-input" placeholder="lofi, coding, instrumental" />
            </label>
            <label className="pw-label">
              Cover image URL (optional HTTPS)
              <input name="cover_image_url" type="url" className="pw-input" placeholder="https://..." />
            </label>
          </div>
          <label className="pw-label mt-3">
            Description (optional)
            <textarea name="description" className="pw-textarea" maxLength={4000} />
          </label>
          <div className="mt-3 flex justify-end">
            <button type="submit" className="pw-btn pw-btn-primary">
              Create playlist
            </button>
          </div>
        </PlaylistForm>
      </details>

      {/* Search & tag filter */}
      <div className="mb-6 flex flex-col gap-3">
        <form action="/personal/playlists" className="flex flex-wrap gap-2">
          <input
            name="q"
            defaultValue={query}
            placeholder="Search playlists..."
            aria-label="Search playlists"
            className="pw-input max-w-sm flex-1"
            maxLength={120}
          />
          {activeTag && <input type="hidden" name="tag" value={activeTag} />}
          <button type="submit" className="pw-btn">
            <FiSearch size={14} aria-hidden="true" /> Search
          </button>
          {(query || activeTag) && (
            <Link href="/personal/playlists" className="pw-btn">
              Clear
            </Link>
          )}
        </form>

        {allTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <Link
              href={query ? `/personal/playlists?q=${encodeURIComponent(query)}` : "/personal/playlists"}
              className={`pw-badge ${!activeTag ? "pw-badge-solid" : ""}`}
            >
              All tags
            </Link>
            {allTags.map((tag) => {
              const href = query
                ? `/personal/playlists?q=${encodeURIComponent(query)}&tag=${encodeURIComponent(tag)}`
                : `/personal/playlists?tag=${encodeURIComponent(tag)}`;
              return (
                <Link
                  key={tag}
                  href={href}
                  className={`pw-badge ${activeTag === tag ? "pw-badge-solid" : ""}`}
                >
                  #{tag}
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {playlists.length ? (
        <div className="pw-playlist-grid">
          {playlists.map((playlist) => (
            <Link
              key={playlist.id}
              href={`/personal/playlists/${playlist.id}`}
              className="pw-card pw-playlist-card"
            >
              <div className="pw-playlist-cover">
                {playlist.thumbnail_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={playlist.thumbnail_url} alt="" className="pw-playlist-cover-img" loading="lazy" />
                ) : (
                  <FiMusic size={28} aria-hidden="true" />
                )}
                {playlist.share_token && (
                  <span className="pw-playlist-shared-pill">
                    <FiLink2 size={11} aria-hidden="true" /> Shared
                  </span>
                )}
              </div>

              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  {playlist.purpose && <p className="pw-meta">{playlist.purpose}</p>}
                  <h2 className="mt-0.5 font-heading text-2xl leading-tight">{playlist.name}</h2>
                </div>
                <FiArrowUpRight size={17} className="mt-1 shrink-0 text-[var(--cd-outline)]" aria-hidden="true" />
              </div>

              {playlist.description && (
                <p className="mt-1.5 line-clamp-2 text-sm text-[var(--cd-on-surface-variant)]">
                  {playlist.description}
                </p>
              )}

              <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
                <span className="pw-badge">
                  {playlist.track_count} {playlist.track_count === 1 ? "song" : "songs"}
                </span>
                {playlist.tags.slice(0, 4).map((tag) => (
                  <span key={tag} className="pw-badge">
                    #{tag}
                  </span>
                ))}
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="pw-empty">
          {query || activeTag ? "No playlists match that filter." : "No playlists yet. Create your first one above."}
        </div>
      )}
    </div>
  );
}
