import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { NoteFolder } from "./notesShared";

export const noteFolderName = z.string().trim().min(1).max(80);

export function isNoteFolderSchemaMissing(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  return error.code === "42P01" || error.code === "PGRST205"
    || ((error.code === "42703" || error.code === "PGRST204") && "message" in error
      && /\b(folder_id|parent_id)\b/.test(String(error.message)));
}

function noteFolderFromRow(row: { id: string; name: string; parent_id?: string | null }): NoteFolder {
  return { id: row.id, name: row.name, parent_id: row.parent_id ?? null };
}

export async function readNoteFolders(client: SupabaseClient) {
  const { data, error } = await client.from("note_folders").select("*").order("name").order("id");
  if (error) throw error;
  return data.map(noteFolderFromRow);
}

export async function createNoteFolder(client: SupabaseClient, name: string, parentId?: string | null) {
  const { data, error } = await client.from("note_folders").insert({ name, ...(parentId && { parent_id: parentId }) }).select("*").single();
  if ((error?.code === "PGRST204" || error?.code === "42703") && error.message.includes("parent_id")) {
    throw new Error("Subfolders require the 20261228_nested_note_folders.sql Supabase migration.");
  }
  if (error?.code === "23505") throw new Error("A folder with that name already exists at this location.");
  if (error?.code === "23503") throw new Error("That parent folder is no longer available.");
  if (error) throw error;
  return noteFolderFromRow(data);
}

export async function moveNoteToFolder(client: SupabaseClient, noteId: string, folderId: string | null) {
  const { data, error } = await client.from("notes").update({ folder_id: folderId }).eq("id", noteId)
    .select("id,slug,title,folder_id").maybeSingle();
  if (error?.code === "23503") throw new Error("That folder is no longer available.");
  if (error) throw error;
  if (!data) throw new Error("That note is no longer available.");
  return data as { id: string; slug: string; title: string; folder_id: string | null };
}
