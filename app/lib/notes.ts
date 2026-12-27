import { notFound } from "next/navigation";
import { requirePersonalAdmin as requireNotesAdmin } from "./personalAuth";
import {
  NOTE_COLUMNS,
  NOTES_PAGE_SIZE,
  noteFromRow,
  type NoteFolder,
  type NoteRow,
} from "./notesShared";

export { NOTES_PAGE_SIZE, readingMinutes, noteSlugify, noteExcerpt } from "./notesShared";
export type { Note } from "./notesShared";

export { requireNotesAdmin };

export async function listNoteFolders() {
  const supabase = await requireNotesAdmin();
  const { data, error } = await supabase.from("note_folders").select("id,name").order("name").order("id");
  if (error?.code === "42P01" || error?.code === "PGRST205") return null;
  if (error) throw error;
  return data as NoteFolder[];
}

export async function loadNotesPage({
  page,
  query,
  tag,
  folder,
}: {
  page: number;
  query?: string;
  tag?: string;
  folder?: string;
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
  if (folder === "unfiled") request = request.is("folder_id", null);
  else if (folder) request = request.eq("folder_id", folder);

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
