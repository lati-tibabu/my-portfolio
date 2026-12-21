"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import { personalIdSchema } from "../../lib/personal/model";
import {
  playlistPatchSchema,
  playlistReorderSchema,
  playlistSchema,
  playlistTrackInputSchema,
  playlistTrackPatchSchema,
} from "../../lib/personal/playlistsModel";
import {
  addPlaylistTrack,
  createPlaylist,
  deletePlaylist,
  removePlaylistTrack,
  reorderPlaylistTracks,
  setPlaylistSharing,
  updatePlaylist,
  updatePlaylistTrack,
} from "../../lib/personal/playlistsStore";

export type PlaylistActionState = { error?: string; message?: string };

export type PlaylistActionName =
  | "createPlaylist"
  | "updatePlaylist"
  | "deletePlaylist"
  | "setSharing"
  | "addTrack"
  | "updateTrack"
  | "removeTrack"
  | "reorderTracks";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const optText = (form: FormData, key: string) => {
  const val = text(form, key);
  return val ? val : null;
};

export async function runPlaylistAction(
  action: PlaylistActionName,
  _state: PlaylistActionState,
  form: FormData,
): Promise<PlaylistActionState> {
  const client = await requirePersonalAdmin();
  let destination: string | undefined;

  try {
    switch (action) {
      case "createPlaylist": {
        const rawTags = text(form, "tags");
        const input = playlistSchema.parse({
          name: text(form, "name"),
          slug: text(form, "slug") || undefined,
          purpose: text(form, "purpose"),
          description: text(form, "description"),
          tags: rawTags ? rawTags.split(",").map((t) => t.trim()).filter(Boolean) : [],
          cover_image_url: optText(form, "cover_image_url"),
        });
        const created = await createPlaylist(client, input);
        destination = `/personal/playlists/${created.id}`;
        break;
      }
      case "updatePlaylist": {
        const id = personalIdSchema.parse(text(form, "id"));
        const rawTags = form.has("tags") ? text(form, "tags") : undefined;
        const changes = playlistPatchSchema.parse({
          ...(form.has("name") ? { name: text(form, "name") } : {}),
          ...(form.has("purpose") ? { purpose: text(form, "purpose") } : {}),
          ...(form.has("description") ? { description: text(form, "description") } : {}),
          ...(rawTags !== undefined
            ? { tags: rawTags ? rawTags.split(",").map((t) => t.trim()).filter(Boolean) : [] }
            : {}),
          ...(form.has("cover_image_url") ? { cover_image_url: optText(form, "cover_image_url") } : {}),
        });
        await updatePlaylist(client, id, changes);
        break;
      }
      case "deletePlaylist": {
        const id = personalIdSchema.parse(text(form, "id"));
        await deletePlaylist(client, id);
        destination = "/personal/playlists";
        break;
      }
      case "setSharing": {
        const id = personalIdSchema.parse(text(form, "id"));
        const enabled = text(form, "enabled") === "true";
        const regenerate = text(form, "regenerate") === "true";
        await setPlaylistSharing(client, id, enabled, regenerate);
        break;
      }
      case "addTrack": {
        const playlistId = personalIdSchema.parse(text(form, "playlist_id"));
        const rawDuration = text(form, "duration_seconds");
        const input = playlistTrackInputSchema.parse({
          youtube_url: text(form, "youtube_url"),
          title: text(form, "title") || undefined,
          artist: text(form, "artist") || undefined,
          duration_seconds: rawDuration ? Number(rawDuration) : null,
          notes: text(form, "notes") || undefined,
        });
        await addPlaylistTrack(client, playlistId, input);
        break;
      }
      case "updateTrack": {
        const id = personalIdSchema.parse(text(form, "id"));
        const changes = playlistTrackPatchSchema.parse({
          ...(form.has("title") ? { title: text(form, "title") } : {}),
          ...(form.has("artist") ? { artist: text(form, "artist") } : {}),
          ...(form.has("notes") ? { notes: text(form, "notes") } : {}),
        });
        await updatePlaylistTrack(client, id, changes);
        break;
      }
      case "removeTrack": {
        const id = personalIdSchema.parse(text(form, "id"));
        await removePlaylistTrack(client, id);
        break;
      }
      case "reorderTracks": {
        const playlistId = personalIdSchema.parse(text(form, "playlist_id"));
        const orderedIds = playlistReorderSchema.parse(
          form
            .getAll("track_id")
            .map((value) => String(value).trim())
            .filter(Boolean),
        );
        await reorderPlaylistTracks(client, playlistId, orderedIds);
        break;
      }
      default:
        throw new Error("Unknown playlist action.");
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      const issue = error.issues[0];
      const field = issue.path[0]?.toString().replaceAll("_", " ");
      return { error: field ? `${field}: ${issue.message}` : issue.message };
    }
    const message = error && typeof error === "object" && "message" in error ? String(error.message) : "Could not save change.";
    return { error: message };
  }

  revalidatePath("/personal/playlists", "layout");
  revalidatePath("/share/playlist", "layout");
  if (destination) redirect(destination);
  return { message: "Saved." };
}
