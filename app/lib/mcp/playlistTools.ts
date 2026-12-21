import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { personalIdSchema } from "../personal/model";
import {
  playlistPatchSchema,
  playlistReorderSchema,
  playlistSchema,
  playlistShareUrl,
  playlistTrackInputSchema,
  playlistTrackPatchSchema,
  youtubeEmbedUrl,
  youtubeThumbnailUrl,
} from "../personal/playlistsModel";
import {
  addPlaylistTrack,
  createPlaylist,
  deletePlaylist,
  getPlaylistByIdOrSlug,
  listPlaylists,
  removePlaylistTrack,
  reorderPlaylistTracks,
  setPlaylistSharing,
  updatePlaylist,
  updatePlaylistTrack,
} from "../personal/playlistsStore";

const pagination = {
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
};
const readOnly = { readOnlyHint: true };
const write = { destructiveHint: false };
const editing = { destructiveHint: true, idempotentHint: true };
const destructive = { destructiveHint: true };

export function registerPlaylistTools(
  server: McpServer,
  getClient: () => SupabaseClient,
  siteUrl: () => string,
) {
  const respond = async (operation: (client: SupabaseClient) => Promise<unknown>) => {
    try {
      const result = await operation(getClient());
      return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      const message = error && typeof error === "object" && "message" in error ? error.message : error;
      return { content: [{ type: "text" as const, text: `Error: ${message}` }], isError: true };
    }
  };

  const formatShareUrl = (token: string | null) => (token ? playlistShareUrl(token, siteUrl()) : null);

  server.registerTool(
    "list_playlists",
    {
      title: "List playlists",
      description:
        "List private YouTube music playlists with track counts, tags, and share status. Optionally filter by search query or tag.",
      inputSchema: {
        ...pagination,
        query: z.string().trim().max(120).optional(),
        tag: z.string().trim().max(40).optional(),
      },
      annotations: readOnly,
    },
    (input) =>
      respond(async (client) => {
        const { playlists, total } = await listPlaylists(client, input);
        return {
          total,
          playlists: playlists.map((p) => ({
            ...p,
            url: `${siteUrl()}/personal/playlists/${p.id}`,
            shareUrl: formatShareUrl(p.share_token),
          })),
        };
      }),
  );

  server.registerTool(
    "get_playlist",
    {
      title: "Get playlist",
      description:
        "Fetch a YouTube music playlist by UUID or slug, including its ordered tracks, embed URLs, thumbnails, and share URL.",
      inputSchema: { id_or_slug: z.string().trim().min(1).max(160) },
      annotations: readOnly,
    },
    ({ id_or_slug }) =>
      respond(async (client) => {
        const data = await getPlaylistByIdOrSlug(client, id_or_slug);
        if (!data) throw new Error("Playlist not found.");
        return {
          playlist: {
            ...data.playlist,
            url: `${siteUrl()}/personal/playlists/${data.playlist.id}`,
            shareUrl: formatShareUrl(data.playlist.share_token),
          },
          tracks: data.tracks.map((track) => ({
            ...track,
            embed_url: youtubeEmbedUrl(track.youtube_video_id),
            thumbnail_url: youtubeThumbnailUrl(track.youtube_video_id),
          })),
        };
      }),
  );

  server.registerTool(
    "create_playlist",
    {
      title: "Create playlist",
      description:
        "Create a new private YouTube music playlist with a name, optional purpose/mood, description, tags, and optional HTTPS cover image URL.",
      inputSchema: playlistSchema,
      annotations: write,
    },
    (input) =>
      respond(async (client) => {
        const playlist = await createPlaylist(client, input);
        return {
          playlist,
          url: `${siteUrl()}/personal/playlists/${playlist.id}`,
        };
      }),
  );

  server.registerTool(
    "update_playlist",
    {
      title: "Update playlist",
      description: "Update selected fields on a playlist (name, purpose, description, tags, cover_image_url, slug).",
      inputSchema: {
        id: personalIdSchema,
        changes: playlistPatchSchema.refine((v) => Object.keys(v).length > 0, "Provide at least one change."),
      },
      annotations: editing,
    },
    ({ id, changes }) =>
      respond(async (client) => {
        const playlist = await updatePlaylist(client, id, changes);
        return {
          playlist,
          url: `${siteUrl()}/personal/playlists/${playlist.id}`,
          shareUrl: formatShareUrl(playlist.share_token),
        };
      }),
  );

  server.registerTool(
    "delete_playlist",
    {
      title: "Delete playlist",
      description: "Permanently delete a playlist and all of its tracks.",
      inputSchema: { id: personalIdSchema },
      annotations: destructive,
    },
    ({ id }) =>
      respond(async (client) => {
        await deletePlaylist(client, id);
        return { deleted: id };
      }),
  );

  server.registerTool(
    "add_playlist_track",
    {
      title: "Add YouTube song to playlist",
      description:
        "Add a song from YouTube (any watch, youtu.be, shorts, music.youtube.com URL, or 11-character video ID) to a playlist. Title and artist auto-populate from YouTube oEmbed when omitted.",
      inputSchema: playlistTrackInputSchema.extend({
        playlist_id: personalIdSchema,
      }),
      annotations: write,
    },
    ({ playlist_id, ...input }) =>
      respond(async (client) => {
        const track = await addPlaylistTrack(client, playlist_id, input);
        return {
          track: {
            ...track,
            embed_url: youtubeEmbedUrl(track.youtube_video_id),
            thumbnail_url: youtubeThumbnailUrl(track.youtube_video_id),
          },
          url: `${siteUrl()}/personal/playlists/${playlist_id}`,
        };
      }),
  );

  server.registerTool(
    "update_playlist_track",
    {
      title: "Update playlist track",
      description: "Edit a song's title, artist, duration_seconds, or notes inside a playlist.",
      inputSchema: {
        track_id: personalIdSchema,
        changes: playlistTrackPatchSchema.refine((v) => Object.keys(v).length > 0, "Provide at least one change."),
      },
      annotations: editing,
    },
    ({ track_id, changes }) => respond((client) => updatePlaylistTrack(client, track_id, changes)),
  );

  server.registerTool(
    "remove_playlist_track",
    {
      title: "Remove playlist track",
      description: "Remove a song from a playlist by track ID.",
      inputSchema: { track_id: personalIdSchema },
      annotations: destructive,
    },
    ({ track_id }) => respond((client) => removePlaylistTrack(client, track_id)),
  );

  server.registerTool(
    "reorder_playlist_tracks",
    {
      title: "Reorder playlist tracks",
      description: "Set the playback order of tracks in a playlist by providing their track UUIDs in the desired order.",
      inputSchema: {
        playlist_id: personalIdSchema,
        track_ids: playlistReorderSchema,
      },
      annotations: editing,
    },
    ({ playlist_id, track_ids }) => respond((client) => reorderPlaylistTracks(client, playlist_id, track_ids)),
  );

  server.registerTool(
    "set_playlist_sharing",
    {
      title: "Share or unshare playlist",
      description:
        "Turn the public read-only share link for a playlist on or off. Enabling returns an unguessable public URL where anyone with the link can view and play the songs via YouTube; disabling revokes the link. Playlists are private by default.",
      inputSchema: {
        id: personalIdSchema,
        enabled: z.boolean(),
        regenerate: z.boolean().optional().default(false).describe("Issue a new link, invalidating the previous one."),
      },
      annotations: editing,
    },
    ({ id, enabled, regenerate }) =>
      respond(async (client) => {
        const playlist = await setPlaylistSharing(client, id, enabled, regenerate);
        return {
          message: enabled ? "Playlist is now shared publicly." : "Sharing disabled; the link no longer works.",
          shareUrl: formatShareUrl(playlist.share_token),
        };
      }),
  );
}
