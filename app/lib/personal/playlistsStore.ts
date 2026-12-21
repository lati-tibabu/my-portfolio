import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { slugifyPersonalKey } from "./model";
import {
  extractYouTubeVideoId,
  normalizePlaylistTags,
  shareTokenRegex,
  youtubeThumbnailUrl,
  youtubeWatchUrl,
  type Playlist,
  type PlaylistSummary,
  type PlaylistTrack,
} from "./playlistsModel";

async function ensureUniquePlaylistSlug(client: SupabaseClient, base: string, excludeId?: string) {
  const clean = slugifyPersonalKey(base) || "playlist";
  let candidate = clean;
  let counter = 1;
  while (true) {
    let query = client.from("personal_playlists").select("id").eq("slug", candidate).limit(1);
    if (excludeId) query = query.neq("id", excludeId);
    const { data, error } = await query;
    if (error) throw error;
    if (!data?.length) return candidate;
    counter += 1;
    candidate = `${clean}-${counter}`;
  }
}

export function generatePlaylistShareToken() {
  return randomBytes(20).toString("hex");
}

async function fetchYouTubeOEmbed(videoId: string): Promise<{ title?: string; author_name?: string } | null> {
  try {
    const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(youtubeWatchUrl(videoId))}&format=json`;
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(3500) });
    if (!response.ok) return null;
    const data = (await response.json()) as { title?: unknown; author_name?: unknown };
    return {
      title: typeof data.title === "string" ? data.title.trim().slice(0, 200) : undefined,
      author_name: typeof data.author_name === "string" ? data.author_name.trim().slice(0, 160) : undefined,
    };
  } catch {
    return null;
  }
}

export async function listPlaylists(
  client: SupabaseClient,
  {
    query,
    tag,
    limit = 100,
    offset = 0,
  }: { query?: string; tag?: string; limit?: number; offset?: number } = {},
) {
  let req = client.from("personal_playlists").select("*", { count: "exact" });
  const cleanedQuery = query?.replace(/[%,()*\\]/g, " ").trim();
  if (cleanedQuery) {
    req = req.or(`name.ilike.%${cleanedQuery}%,purpose.ilike.%${cleanedQuery}%,description.ilike.%${cleanedQuery}%`);
  }
  const cleanedTag = tag?.trim().toLowerCase();
  if (cleanedTag) req = req.contains("tags", [cleanedTag]);

  const { data, count, error } = await req
    .order("updated_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;

  const playlists = (data ?? []) as Playlist[];
  const ids = playlists.map((p) => p.id);
  const trackCounts = new Map<string, number>();
  const firstThumbs = new Map<string, string>();

  if (ids.length) {
    const { data: tracks, error: trackErr } = await client
      .from("personal_playlist_tracks")
      .select("playlist_id,youtube_video_id,position")
      .in("playlist_id", ids)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true });
    if (trackErr) throw trackErr;
    for (const row of tracks ?? []) {
      const pid = String(row.playlist_id);
      trackCounts.set(pid, (trackCounts.get(pid) ?? 0) + 1);
      if (!firstThumbs.has(pid) && row.youtube_video_id) {
        firstThumbs.set(pid, youtubeThumbnailUrl(String(row.youtube_video_id)));
      }
    }
  }

  const summaries: PlaylistSummary[] = playlists.map((playlist) => ({
    ...playlist,
    track_count: trackCounts.get(playlist.id) ?? 0,
    thumbnail_url: playlist.cover_image_url ?? firstThumbs.get(playlist.id) ?? null,
  }));

  return { playlists: summaries, total: count ?? 0 };
}

export async function listAllPlaylistTags(client: SupabaseClient) {
  const { data, error } = await client.from("personal_playlists").select("tags").limit(200);
  if (error) throw error;
  const set = new Set<string>();
  for (const row of data ?? []) {
    if (Array.isArray(row.tags)) {
      for (const t of row.tags) {
        if (typeof t === "string" && t.trim()) set.add(t.trim().toLowerCase());
      }
    }
  }
  return [...set].sort();
}

export async function getPlaylistByIdOrSlug(client: SupabaseClient, idOrSlug: string) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
  const { data: playlist, error } = await client
    .from("personal_playlists")
    .select("*")
    .eq(isUuid ? "id" : "slug", idOrSlug)
    .maybeSingle();
  if (error) throw error;
  if (!playlist) return null;

  const { data: tracks, error: tracksErr } = await client
    .from("personal_playlist_tracks")
    .select("*")
    .eq("playlist_id", (playlist as Playlist).id)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  if (tracksErr) throw tracksErr;

  return {
    playlist: playlist as Playlist,
    tracks: (tracks ?? []) as PlaylistTrack[],
  };
}

export async function getSharedPlaylistByToken(client: SupabaseClient, token: string) {
  if (!shareTokenRegex.test(token)) return null;
  const { data: playlist, error } = await client
    .from("personal_playlists")
    .select("*")
    .eq("share_token", token)
    .maybeSingle();
  if (error || !playlist) return null;

  const { data: tracks, error: tracksErr } = await client
    .from("personal_playlist_tracks")
    .select("*")
    .eq("playlist_id", (playlist as Playlist).id)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  if (tracksErr) return null;

  return {
    playlist: playlist as Playlist,
    tracks: (tracks ?? []) as PlaylistTrack[],
  };
}

export async function createPlaylist(
  client: SupabaseClient,
  input: {
    name: string;
    slug?: string;
    purpose?: string;
    description?: string;
    tags?: string[];
    cover_image_url?: string | null;
  },
) {
  const slug = await ensureUniquePlaylistSlug(client, input.slug || input.name);
  const { data, error } = await client
    .from("personal_playlists")
    .insert({
      slug,
      name: input.name.trim(),
      purpose: (input.purpose ?? "").trim(),
      description: (input.description ?? "").trim(),
      tags: normalizePlaylistTags(input.tags ?? []),
      cover_image_url: input.cover_image_url ?? null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as Playlist;
}

export async function updatePlaylist(
  client: SupabaseClient,
  id: string,
  changes: Partial<{
    name: string;
    slug: string;
    purpose: string;
    description: string;
    tags: string[];
    cover_image_url: string | null;
  }>,
) {
  const patch: Record<string, unknown> = { ...changes };
  if (patch.slug && typeof patch.slug === "string") {
    patch.slug = await ensureUniquePlaylistSlug(client, patch.slug, id);
  }
  if (Array.isArray(patch.tags)) {
    patch.tags = normalizePlaylistTags(patch.tags as string[]);
  }
  const { data, error } = await client
    .from("personal_playlists")
    .update(patch)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Playlist not found.");
  return data as Playlist;
}

export async function deletePlaylist(client: SupabaseClient, id: string) {
  const { data, error } = await client
    .from("personal_playlists")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Playlist not found.");
}

export async function setPlaylistSharing(
  client: SupabaseClient,
  id: string,
  enabled: boolean,
  regenerate = false,
) {
  const { data: existing, error: fetchErr } = await client
    .from("personal_playlists")
    .select("id,share_token")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) throw fetchErr;
  if (!existing) throw new Error("Playlist not found.");

  const nextToken = enabled
    ? (!regenerate && (existing.share_token as string | null)) || generatePlaylistShareToken()
    : null;

  const { data, error } = await client
    .from("personal_playlists")
    .update({ share_token: nextToken })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as Playlist;
}

export async function addPlaylistTrack(
  client: SupabaseClient,
  playlistId: string,
  input: {
    youtube_url: string;
    title?: string;
    artist?: string;
    duration_seconds?: number | null;
    notes?: string;
  },
) {
  const videoId = extractYouTubeVideoId(input.youtube_url);
  if (!videoId) throw new Error("Enter a valid YouTube URL or 11-character video ID.");

  const oembed = !input.title?.trim() || !input.artist?.trim() ? await fetchYouTubeOEmbed(videoId) : null;
  const title = (input.title?.trim() || oembed?.title || `YouTube Track (${videoId})`).slice(0, 200);
  const artist = (input.artist?.trim() || oembed?.author_name || "").slice(0, 160);

  const { count, error: countErr } = await client
    .from("personal_playlist_tracks")
    .select("id", { count: "exact", head: true })
    .eq("playlist_id", playlistId);
  if (countErr) throw countErr;

  const { data, error } = await client
    .from("personal_playlist_tracks")
    .insert({
      playlist_id: playlistId,
      youtube_video_id: videoId,
      youtube_url: youtubeWatchUrl(videoId),
      title,
      artist,
      duration_seconds: input.duration_seconds ?? null,
      notes: (input.notes ?? "").trim(),
      position: count ?? 0,
    })
    .select("*")
    .single();
  if (error) throw error;

  await client
    .from("personal_playlists")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", playlistId);

  return data as PlaylistTrack;
}

export async function updatePlaylistTrack(
  client: SupabaseClient,
  trackId: string,
  changes: Partial<{
    title: string;
    artist: string;
    duration_seconds: number | null;
    notes: string;
  }>,
) {
  const { data, error } = await client
    .from("personal_playlist_tracks")
    .update(changes)
    .eq("id", trackId)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Track not found.");
  return data as PlaylistTrack;
}

export async function removePlaylistTrack(client: SupabaseClient, trackId: string) {
  const { data, error } = await client
    .from("personal_playlist_tracks")
    .delete()
    .eq("id", trackId)
    .select("id,playlist_id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Track not found.");
  return data as { id: string; playlist_id: string };
}

export async function reorderPlaylistTracks(
  client: SupabaseClient,
  playlistId: string,
  orderedTrackIds: string[],
) {
  const { data: existing, error: fetchErr } = await client
    .from("personal_playlist_tracks")
    .select("id")
    .eq("playlist_id", playlistId);
  if (fetchErr) throw fetchErr;
  const existingSet = new Set((existing ?? []).map((row) => String(row.id)));
  for (const id of orderedTrackIds) {
    if (!existingSet.has(id)) throw new Error(`Track ${id} does not belong to this playlist.`);
  }
  await Promise.all(
    orderedTrackIds.map((id, index) =>
      client
        .from("personal_playlist_tracks")
        .update({ position: index })
        .eq("id", id)
        .eq("playlist_id", playlistId),
    ),
  );
  await client
    .from("personal_playlists")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", playlistId);
  return { playlist_id: playlistId, count: orderedTrackIds.length };
}
