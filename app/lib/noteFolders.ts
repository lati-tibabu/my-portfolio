import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { NoteFolder } from "./notesShared";

export const noteFolderName = z.string().trim().min(1).max(80);

export function isNoteFolderSchemaMissing(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  return error.code === "42P01" || error.code === "PGRST205"
    || ((error.code === "42703" || error.code === "PGRST204") && "message" in error && String(error.message).includes("folder_id"));
}

export async function readNoteFolders(client: SupabaseClient) {
  const { data, error } = await client.from("note_folders").select("id,name").order("name").order("id");
  if (error) throw error;
  return data as NoteFolder[];
}

export async function createNoteFolder(client: SupabaseClient, name: string) {
  const { data, error } = await client.from("note_folders").insert({ name }).select("id,name").single();
  if (error?.code === "23505") throw new Error("A folder with that name already exists.");
  if (error) throw error;
  return data as NoteFolder;
}

export async function moveNoteToFolder(client: SupabaseClient, noteId: string, folderId: string | null) {
  const { data, error } = await client.from("notes").update({ folder_id: folderId }).eq("id", noteId)
    .select("id,slug,title,folder_id").maybeSingle();
  if (error?.code === "23503") throw new Error("That folder is no longer available.");
  if (error) throw error;
  if (!data) throw new Error("That note is no longer available.");
  return data as { id: string; slug: string; title: string; folder_id: string | null };
}
