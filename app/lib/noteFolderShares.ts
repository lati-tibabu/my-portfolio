import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NoteRow } from "./notesShared";

export type FolderShareOperation = "status" | "enable" | "disable";
export const sharedFolderPageSize = 30;
export const isNoteFolderShareToken = (value: string) => /^[a-f0-9]{36}$/.test(value);

export async function changeFolderShare(client: SupabaseClient, id: string, operation: FolderShareOperation) {
  const folders = client.from("note_folders");
  if (operation !== "status") {
    let request = folders.update({ share_token: operation === "enable" ? randomBytes(18).toString("hex") : null }).eq("id", id);
    if (operation === "enable") request = request.is("share_token", null);
    const { data, error } = await request.select("share_token").maybeSingle();
    if (error) throw error;
    if (data) return data.share_token as string | null;
  }
  const { data, error } = await folders.select("share_token").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("That folder is no longer available.");
  return data.share_token as string | null;
}

export function folderShareError(error: unknown) {
  if (error && typeof error === "object" && "code" in error && "message" in error
    && (error.code === "PGRST204" || error.code === "42703") && String(error.message).includes("share_token")) {
    return "Folder sharing requires the 20261229_note_folder_sharing.sql Supabase migration.";
  }
  return error instanceof Error ? error.message : "Could not update folder sharing. Try again.";
}

type SharedFolder = {
  folder: { id: string; name: string; parent_id: string | null };
  note: NoteRow | null;
  entries: { id: string; title: string; kind: "folder" | "note" }[];
};

export async function readFolderShare(client: SupabaseClient, token: string, folderId: string | null, noteId: string | null, page: number) {
  const { data, error } = await client.rpc("read_shared_note_folder", {
    p_token: token,
    p_folder_id: folderId,
    p_note_id: noteId,
    p_offset: (page - 1) * sharedFolderPageSize,
  });
  if (error) throw error;
  return data as SharedFolder | null;
}
