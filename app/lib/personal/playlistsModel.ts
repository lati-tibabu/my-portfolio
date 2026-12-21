import { z } from "zod";
import { isSafeHttpsUrl, personalIdSchema } from "./model";

export const youtubeVideoIdRegex = /^[A-Za-z0-9_-]{11}$/;
export const shareTokenRegex = /^[a-f0-9]{16,64}$/i;

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (youtubeVideoIdRegex.test(trimmed)) return trimmed;

  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;

    const host = url.hostname.toLowerCase();
    let candidate: string | null = null;

    if (host === "youtu.be") {
      candidate = url.pathname.split("/").filter(Boolean)[0] ?? null;
    } else if (
      [
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "www.youtube-nocookie.com",
        "youtube-nocookie.com",
      ].includes(host)
    ) {
      candidate =
        url.searchParams.get("v") ??
        url.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/)?.[1] ??
        null;
    }

    return candidate && youtubeVideoIdRegex.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function youtubeWatchUrl(videoId: string) {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export function youtubeEmbedUrl(videoId: string, autoplay = false) {
  const params = new URLSearchParams({
    rel: "0",
    modestbranding: "1",
    ...(autoplay ? { autoplay: "1" } : {}),
  });
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params}`;
}

export function youtubeThumbnailUrl(videoId: string) {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
}

export function playlistShareUrl(token: string, origin = "") {
  const base = (origin || process.env.NEXT_PUBLIC_SITE_URL || "https://latitibabu.com").replace(/\/+$/, "");
  return `${base}/share/playlist/${token}`;
}

export function formatDuration(seconds: number | null) {
  if (!seconds || seconds <= 0) return null;
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function normalizePlaylistTags(tags: string[]) {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim().toLowerCase().slice(0, 40);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    cleaned.push(tag);
    if (cleaned.length >= 20) break;
  }
  return cleaned;
}

const optionalCoverUrl = z
  .string()
  .trim()
  .max(2048)
  .refine(isSafeHttpsUrl, "Enter an HTTPS image URL.")
  .nullable();

const playlistFields = {
  name: z.string().trim().min(1, "Enter a playlist name.").max(160),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9][a-z0-9-]*$/, "Use lowercase letters, numbers, and hyphens."),
  purpose: z.string().trim().max(120),
  description: z.string().trim().max(4000),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).transform(normalizePlaylistTags),
  cover_image_url: optionalCoverUrl,
};

export const playlistPatchSchema = z.object(playlistFields).partial();
export const playlistSchema = z.object({
  ...playlistFields,
  slug: playlistFields.slug.optional(),
  purpose: playlistFields.purpose.default(""),
  description: playlistFields.description.default(""),
  tags: playlistFields.tags.default([]),
  cover_image_url: playlistFields.cover_image_url.default(null),
});

export const playlistTrackInputSchema = z.object({
  youtube_url: z
    .string()
    .trim()
    .min(1, "Paste a YouTube song URL or video ID.")
    .max(2048)
    .refine((val) => extractYouTubeVideoId(val) !== null, "Enter a valid YouTube URL or 11-character video ID."),
  title: z.string().trim().max(200).optional(),
  artist: z.string().trim().max(160).optional(),
  duration_seconds: z.number().int().min(1).max(86400).nullable().optional(),
  notes: z.string().trim().max(2000).optional(),
});

export const playlistTrackPatchSchema = z.object({
  title: z.string().trim().min(1, "Enter a track title.").max(200).optional(),
  artist: z.string().trim().max(160).optional(),
  duration_seconds: z.number().int().min(1).max(86400).nullable().optional(),
  notes: z.string().trim().max(2000).optional(),
});

export const playlistReorderSchema = z
  .array(personalIdSchema)
  .max(500)
  .refine((ids) => new Set(ids).size === ids.length, "Each track can only appear once.");

export type Playlist = {
  id: string;
  slug: string;
  name: string;
  purpose: string;
  description: string;
  tags: string[];
  cover_image_url: string | null;
  share_token: string | null;
  created_at: string;
  updated_at: string;
};

export type PlaylistTrack = {
  id: string;
  playlist_id: string;
  youtube_video_id: string;
  youtube_url: string;
  title: string;
  artist: string;
  duration_seconds: number | null;
  notes: string;
  position: number;
  created_at: string;
};

export type PlaylistSummary = Playlist & {
  track_count: number;
  thumbnail_url: string | null;
};
