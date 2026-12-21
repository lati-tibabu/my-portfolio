"use client";

import { useState, useTransition } from "react";
import {
  FiArrowDown,
  FiArrowUp,
  FiExternalLink,
  FiMusic,
  FiPlay,
  FiShuffle,
  FiSkipBack,
  FiSkipForward,
  FiTrash2,
} from "react-icons/fi";
import {
  formatDuration,
  youtubeEmbedUrl,
  youtubeThumbnailUrl,
  type PlaylistTrack,
} from "../../../lib/personal/playlistsModel";
import { runPlaylistAction } from "../actions";

export default function PlaylistPlayer({
  playlistId,
  tracks,
  editable = false,
}: {
  playlistId: string;
  tracks: PlaylistTrack[];
  editable?: boolean;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [pending, startTransition] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);

  const safeIndex = tracks.length ? Math.min(activeIndex, tracks.length - 1) : 0;
  const activeTrack = tracks[safeIndex] ?? null;

  function playTrack(index: number) {
    setActiveIndex(index);
    setHasInteracted(true);
  }

  function prevTrack() {
    if (!tracks.length) return;
    playTrack((safeIndex - 1 + tracks.length) % tracks.length);
  }

  function nextTrack() {
    if (!tracks.length) return;
    playTrack((safeIndex + 1) % tracks.length);
  }

  function shuffleTrack() {
    if (tracks.length <= 1) return;
    let next = safeIndex;
    while (next === safeIndex) {
      next = Math.floor(Math.random() * tracks.length);
    }
    playTrack(next);
  }

  function moveTrack(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= tracks.length || pending) return;
    const ids = tracks.map((t) => t.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    const form = new FormData();
    form.set("playlist_id", playlistId);
    for (const id of ids) form.append("track_id", id);
    setActionError(null);
    startTransition(async () => {
      const result = await runPlaylistAction("reorderTracks", {}, form);
      if (result.error) setActionError(result.error);
      else if (safeIndex === index) setActiveIndex(target);
      else if (safeIndex === target) setActiveIndex(index);
    });
  }

  function removeTrack(trackId: string, index: number) {
    if (pending || !window.confirm("Remove this song from the playlist?")) return;
    const form = new FormData();
    form.set("id", trackId);
    setActionError(null);
    startTransition(async () => {
      const result = await runPlaylistAction("removeTrack", {}, form);
      if (result.error) setActionError(result.error);
      else if (index < safeIndex) setActiveIndex((prev) => Math.max(0, prev - 1));
    });
  }

  if (!tracks.length) {
    return (
      <div className="pw-empty">
        <FiMusic size={22} className="mx-auto mb-2 text-[var(--cd-primary)]" aria-hidden="true" />
        <p>{editable ? "No songs yet. Paste a YouTube link above to start this playlist." : "No songs in this playlist yet."}</p>
      </div>
    );
  }

  return (
    <div className="pw-player-layout">
      {/* Main YouTube stage */}
      <div className="pw-card pw-player-stage">
        {activeTrack && (
          <>
            <div className="pw-player-frame-wrap">
              <iframe
                key={`${activeTrack.id}-${hasInteracted ? "play" : "idle"}`}
                src={youtubeEmbedUrl(activeTrack.youtube_video_id, hasInteracted)}
                title={activeTrack.title}
                className="pw-player-frame"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>

            <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="pw-meta">
                  NOW PLAYING · {safeIndex + 1} / {tracks.length}
                </p>
                <h2 className="mt-1 font-heading text-2xl">{activeTrack.title}</h2>
                {activeTrack.artist && (
                  <p className="text-sm text-[var(--cd-on-surface-variant)]">{activeTrack.artist}</p>
                )}
                {activeTrack.notes && (
                  <p className="pw-pre mt-2 text-sm text-[var(--cd-on-surface-variant)]">{activeTrack.notes}</p>
                )}
              </div>
              <a
                href={activeTrack.youtube_url}
                target="_blank"
                rel="noopener noreferrer"
                className="pw-btn pw-btn-sm shrink-0"
              >
                YouTube <FiExternalLink size={12} aria-hidden="true" />
              </a>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--cd-outline-variant)] pt-3">
              <button type="button" onClick={prevTrack} className="pw-btn pw-btn-sm" aria-label="Previous song">
                <FiSkipBack size={14} aria-hidden="true" /> Prev
              </button>
              <button type="button" onClick={nextTrack} className="pw-btn pw-btn-primary pw-btn-sm" aria-label="Next song">
                Next <FiSkipForward size={14} aria-hidden="true" />
              </button>
              {tracks.length > 1 && (
                <button type="button" onClick={shuffleTrack} className="pw-btn pw-btn-sm" aria-label="Play random song">
                  <FiShuffle size={14} aria-hidden="true" /> Shuffle
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Queue list */}
      <div className="pw-card">
        <div className="pw-section-head">
          <h2 className="pw-section-title">Queue</h2>
          <span className="pw-meta">{tracks.length} {tracks.length === 1 ? "song" : "songs"}</span>
        </div>

        {actionError && (
          <p className="pw-error mb-3" role="alert">
            {actionError}
          </p>
        )}

        <ol className="pw-track-list">
          {tracks.map((track, index) => {
            const isActive = index === safeIndex;
            const duration = formatDuration(track.duration_seconds);

            return (
              <li
                key={track.id}
                className={`pw-track-row${isActive ? " pw-track-row-active" : ""}`}
              >
                <button
                  type="button"
                  onClick={() => playTrack(index)}
                  className="pw-track-play"
                  aria-current={isActive ? "true" : undefined}
                >
                  <span className="pw-track-thumb-wrap">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={youtubeThumbnailUrl(track.youtube_video_id)}
                      alt=""
                      className="pw-track-thumb"
                      loading="lazy"
                    />
                    <span className="pw-track-thumb-overlay" aria-hidden="true">
                      <FiPlay size={13} />
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm font-medium">{track.title}</span>
                    <span className="pw-meta block truncate">
                      {[track.artist, duration].filter(Boolean).join(" · ") || `Track ${index + 1}`}
                    </span>
                  </span>
                </button>

                {editable && (
                  <div className="pw-track-actions">
                    <button
                      type="button"
                      disabled={pending || index === 0}
                      onClick={() => moveTrack(index, -1)}
                      className="pw-btn pw-btn-sm"
                      aria-label={`Move ${track.title} up`}
                    >
                      <FiArrowUp size={12} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={pending || index === tracks.length - 1}
                      onClick={() => moveTrack(index, 1)}
                      className="pw-btn pw-btn-sm"
                      aria-label={`Move ${track.title} down`}
                    >
                      <FiArrowDown size={12} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => removeTrack(track.id, index)}
                      className="pw-btn pw-btn-sm"
                      aria-label={`Remove ${track.title}`}
                    >
                      <FiTrash2 size={12} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
