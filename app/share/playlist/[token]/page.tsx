import type { Metadata } from "next";
import { IBM_Plex_Mono, Instrument_Serif, Inter } from "next/font/google";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getServiceRoleClient } from "../../../admin/lib/server";
import { playlistShareUrl, youtubeThumbnailUrl } from "../../../lib/personal/playlistsModel";
import { getSharedPlaylistByToken } from "../../../lib/personal/playlistsStore";
import PlaylistPlayer from "../../../personal/playlists/components/PlaylistPlayer";
import "../../../personal/workspace.css";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-cinema-display",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-cinema-body",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-cinema-mono",
});

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ token: string }> };

const loadSharedPlaylist = cache(async (token: string) => {
  const data = await getSharedPlaylistByToken(getServiceRoleClient(), token);
  if (!data) notFound();
  return data;
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;
  const { playlist, tracks } = await loadSharedPlaylist(token);
  const title = playlist.name;
  const description =
    playlist.description ||
    `A shared YouTube playlist by Lati Tibabu (${tracks.length} ${tracks.length === 1 ? "song" : "songs"}).`;
  const url = playlistShareUrl(token);
  const previewImage =
    playlist.cover_image_url ??
    (tracks[0] ? youtubeThumbnailUrl(tracks[0].youtube_video_id) : null);
  const images = previewImage ? [{ url: previewImage, alt: title }] : [];

  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { type: "music.playlist", siteName: "Lati Tibabu", title, description, url, images },
    twitter: { card: images.length ? "summary_large_image" : "summary", title, description, images },
  };
}

export default async function SharedPlaylistPage({ params }: PageProps) {
  const { token } = await params;
  const { playlist, tracks } = await loadSharedPlaylist(token);

  return (
    <div
      className={`personal-space ${instrumentSerif.variable} ${inter.variable} ${ibmPlexMono.variable}`}
      style={{ minHeight: "calc(100dvh - 4rem)" }}
    >
      <div className="pw-shell">
        <div className="pw-head">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="pw-badge">Shared playlist</span>
              {playlist.purpose && <span className="pw-badge pw-badge-solid">{playlist.purpose}</span>}
              <span className="pw-badge">
                {tracks.length} {tracks.length === 1 ? "song" : "songs"}
              </span>
              {playlist.tags.map((tag) => (
                <span key={tag} className="pw-badge">
                  #{tag}
                </span>
              ))}
            </div>
            <h1 className="pw-title">{playlist.name}</h1>
            {playlist.description && <p className="pw-subtitle max-w-[60ch]">{playlist.description}</p>}
          </div>
        </div>

        <PlaylistPlayer playlistId={playlist.id} tracks={tracks} editable={false} />
      </div>
    </div>
  );
}
