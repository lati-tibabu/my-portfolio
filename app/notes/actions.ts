"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireNotesAdmin } from "../lib/notes";
import { createNoteFolder, moveNoteToFolder, noteFolderName } from "../lib/noteFolders";
import { changeFolderShare, folderShareError, type FolderShareOperation } from "../lib/noteFolderShares";
import { noteFolderShareUrl } from "../lib/noteLinks";

const id = z.uuid();
const folderChange = z.discriminatedUnion("type", [
  z.object({ type: z.literal("create"), name: noteFolderName, parentId: id.nullable().optional() }),
  z.object({ type: z.literal("rename"), id, name: noteFolderName }),
  z.object({ type: z.literal("delete"), id }),
  z.object({ type: z.literal("move"), id, folderId: id.nullable() }),
]);

export async function changeNoteFolder(input: z.input<typeof folderChange>): Promise<{ error?: string }> {
  const client = await requireNotesAdmin();
  const parsed = folderChange.safeParse(input);
  if (!parsed.success) return { error: "Enter a folder name of 1 to 80 characters or choose a valid destination." };

  const change = parsed.data;
  try {
    if (change.type === "create") await createNoteFolder(client, change.name, change.parentId);
    else if (change.type === "move") await moveNoteToFolder(client, change.id, change.folderId);
    else {
      const folders = client.from("note_folders");
      const request = change.type === "rename" ? folders.update({ name: change.name }) : folders.delete();
      const { data, error } = await request.eq("id", change.id).select("id").maybeSingle();
      if (error?.code === "23505") return { error: "A folder with that name already exists at this location." };
      if (change.type === "delete" && (error?.code === "23503" || error?.code === "23001")) {
        return { error: "Delete this folder’s subfolders first." };
      }
      if (error) throw error;
      if (!data) return { error: "That folder is no longer available." };
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save the folder change. Try again." };
  }

  revalidatePath("/notes");
  return {};
}

export async function manageNoteFolderShare(folderId: string, operation: FolderShareOperation): Promise<{ url: string | null } | { error: string }> {
  const client = await requireNotesAdmin();
  if (!id.safeParse(folderId).success || !z.enum(["status", "enable", "disable"]).safeParse(operation).success) {
    return { error: "Choose a valid folder and sharing action." };
  }
  try {
    const token = await changeFolderShare(client, folderId, operation);
    return { url: token ? noteFolderShareUrl(token) : null };
  } catch (error) {
    return { error: folderShareError(error) };
  }
}
