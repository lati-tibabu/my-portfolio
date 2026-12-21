import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FiArrowLeft, FiPlus, FiTrash2 } from "react-icons/fi";
import { requirePersonalAdmin } from "../../../lib/personalAuth";
import { playlistShareUrl } from "../../../lib/personal/playlistsModel";
import { getPlaylistByIdOrSlug } from "../../../lib/personal/playlistsStore";
import WorkspaceNav from "../../components/WorkspaceNav";
import PlaylistForm from "../components/PlaylistForm";
import PlaylistPlayer from "../components/PlaylistPlayer";
import PlaylistShareControl from "../components/PlaylistShareControl";

export const metadata: Metadata = {
  title: "Playlist",
  robots: { index: false, follow: false },
};

export const revalidate = 0;
export const dynamic = "force-dynamic";

export default async function PersonalPlaylistDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const client = await requirePersonalAdmin();
  const { id } = await params;
  const data = await getPlaylistByIdOrSlug(client, id);
  if (!data) notFound();

  const { playlist, tracks } = data;
  const shareUrl = playlist.share_token ? playlistShareUrl(playlist.share_token) : null;

  return (
    <div className="pw-shell">
      <WorkspaceNav />

      <Link href="/personal/playlists" className="pw-meta mb-4 inline-flex items-center gap-1.5 hover:underline">
        <FiArrowLeft size={14} aria-hidden="true" /> All playlists
      </Link>

      <div className="pw-head">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {playlist.purpose && <span className="pw-badge pw-badge-solid">{playlist.purpose}</span>}
            <span className="pw-badge">
              {tracks.length} {tracks.length === 1 ? "song" : "songs"}
            </span>
            {playlist.tags.map((tag) => (
              <Link
                key={tag}
                href={`/personal/playlists?tag=${encodeURIComponent(tag)}`}
                className="pw-badge"
              >
                #{tag}
              </Link>
            ))}
          </div>
          <h1 className="pw-title">{playlist.name}</h1>
          {playlist.description && <p className="pw-subtitle max-w-[60ch]">{playlist.description}</p>}
        </div>
      </div>

      {/* Share control */}
      <div className="mb-6">
        <PlaylistShareControl playlistId={playlist.id} shareUrl={shareUrl} />
      </div>

      {/* Add YouTube song */}
      <section className="pw-card mb-6" aria-labelledby="add-song-heading">
        <h2 id="add-song-heading" className="pw-section-title mb-3">
          Add song from YouTube
        </h2>
        <PlaylistForm action="addTrack" resetOnSuccess>
          <input type="hidden" name="playlist_id" value={playlist.id} />
          <div className="grid gap-3 md:grid-cols-3">
            <label className="pw-label md:col-span-2">
              YouTube URL or video ID
              <input
                name="youtube_url"
                required
                className="pw-input"
                placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                maxLength={2048}
              />
            </label>
            <label className="pw-label">
              Artist / channel (auto-fills if blank)
              <input name="artist" className="pw-input" placeholder="Optional" maxLength={160} />
            </label>
            <label className="pw-label md:col-span-2">
              Song title (auto-fills from YouTube if blank)
              <input name="title" className="pw-input" placeholder="Optional" maxLength={200} />
            </label>
            <div className="flex items-end">
              <button type="submit" className="pw-btn pw-btn-primary w-full">
                <FiPlus size={14} aria-hidden="true" /> Add song
              </button>
            </div>
          </div>
        </PlaylistForm>
      </section>

      {/* Player + Queue */}
      <PlaylistPlayer playlistId={playlist.id} tracks={tracks} editable />

      {/* Edit / Delete playlist */}
      <details className="pw-card pw-details mt-6">
        <summary>Edit playlist details & tags</summary>
        <PlaylistForm action="updatePlaylist">
          <input type="hidden" name="id" value={playlist.id} />
          <div className="grid gap-3 md:grid-cols-2">
            <label className="pw-label">
              Name
              <input name="name" defaultValue={playlist.name} required className="pw-input" maxLength={160} />
            </label>
            <label className="pw-label">
              Purpose / mood
              <input name="purpose" defaultValue={playlist.purpose} className="pw-input" maxLength={120} />
            </label>
            <label className="pw-label">
              Tags (comma-separated)
              <input name="tags" defaultValue={playlist.tags.join(", ")} className="pw-input" />
            </label>
            <label className="pw-label">
              Cover image URL (HTTPS)
              <input name="cover_image_url" type="url" defaultValue={playlist.cover_image_url ?? ""} className="pw-input" />
            </label>
          </div>
          <label className="pw-label mt-3">
            Description
            <textarea name="description" defaultValue={playlist.description} className="pw-textarea" maxLength={4000} />
          </label>
          <div className="mt-3 flex justify-end">
            <button type="submit" className="pw-btn pw-btn-primary">
              Save playlist
            </button>
          </div>
        </PlaylistForm>
        <div className="mt-3 border-t border-[var(--cd-outline-variant)] pt-3">
          <PlaylistForm action="deletePlaylist" confirm="Permanently delete this playlist and all songs in it?">
            <input type="hidden" name="id" value={playlist.id} />
            <button type="submit" className="pw-btn pw-btn-sm">
              <FiTrash2 size={13} aria-hidden="true" /> Delete playlist
            </button>
          </PlaylistForm>
        </div>
      </details>
    </div>
  );
}
