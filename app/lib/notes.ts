import { notFound } from "next/navigation";
import { requirePersonalAdmin as requireNotesAdmin } from "./personalAuth";
import { isNoteFolderSchemaMissing, readNoteFolders } from "./noteFolders";
import {
  NOTE_COLUMNS,
  NOTES_PAGE_SIZE,
  noteFromRow,
  type NoteRow,
} from "./notesShared";

export { NOTES_PAGE_SIZE, readingMinutes, noteSlugify, noteExcerpt } from "./notesShared";
export type { Note } from "./notesShared";

export { requireNotesAdmin };

export async function listNoteFolders() {
  const supabase = await requireNotesAdmin();
  try {
    return await readNoteFolders(supabase);
  } catch (error) {
    if (isNoteFolderSchemaMissing(error)) return null;
    throw error;
  }
}

export async function loadNotesPage({
  page,
  query,
  tag,
  folderIds,
}: {
  page: number;
  query?: string;
  tag?: string;
  folderIds?: string[] | null;
}) {
  const supabase = await requireNotesAdmin();
  const from = (page - 1) * NOTES_PAGE_SIZE;
  let request = supabase
    .from("notes")
    .select(NOTE_COLUMNS, { count: "exact" })
    .order("is_pinned", { ascending: false })
    .order("updated_at", { ascending: false })
    .range(from, from + NOTES_PAGE_SIZE - 1);

  const cleaned = (query ?? "").replace(/[%,()*\\]/g, " ").trim();
  if (cleaned) {
    request = request.or(`title.ilike.%${cleaned}%,content.ilike.%${cleaned}%`);
  }
  if (tag) request = request.contains("tags", [tag]);
  if (folderIds === null) request = request.is("folder_id", null);
  else if (folderIds) request = request.in("folder_id", folderIds);

  const { data, count, error } = await request;
  if (error) throw error;
  return {
    notes: (data ?? []).map((row) => noteFromRow(row as NoteRow)),
    total: count ?? 0,
  };
}

export async function loadNoteBySlug(slug: string) {
  const supabase = await requireNotesAdmin();
  const { data, error } = await supabase
    .from("notes")
    .select(NOTE_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  if (!data) notFound();
  return noteFromRow(data as NoteRow);
}
