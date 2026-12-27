"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireNotesAdmin } from "../lib/notes";

const id = z.uuid();
const name = z.string().trim().min(1).max(80);
const folderChange = z.discriminatedUnion("type", [
  z.object({ type: z.literal("create"), name }),
  z.object({ type: z.literal("rename"), id, name }),
  z.object({ type: z.literal("delete"), id }),
  z.object({ type: z.literal("move"), id, folderId: id.nullable() }),
]);

export async function changeNoteFolder(input: z.input<typeof folderChange>): Promise<{ error?: string }> {
  const client = await requireNotesAdmin();
  const parsed = folderChange.safeParse(input);
  if (!parsed.success) return { error: "Enter a folder name of 1 to 80 characters or choose a valid destination." };

  const change = parsed.data;
  const folders = client.from("note_folders");
  const request = change.type === "create" ? folders.insert({ name: change.name })
    : change.type === "rename" ? folders.update({ name: change.name }).eq("id", change.id)
    : change.type === "delete" ? folders.delete().eq("id", change.id)
    : client.from("notes").update({ folder_id: change.folderId }).eq("id", change.id);
  const { data, error } = await request.select("id").maybeSingle();
  if (error?.code === "23505") return { error: "A folder with that name already exists." };
  if (error?.code === "23503") return { error: "That note or folder is no longer available." };
  if (error) return { error: "Could not save the folder change. Try again." };
  if (!data) return { error: "That note or folder is no longer available." };

  revalidatePath("/notes");
  return {};
}
