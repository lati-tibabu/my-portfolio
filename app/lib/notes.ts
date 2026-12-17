import { notFound } from "next/navigation";
import { createServerSupabaseClient } from "./supabase/server";
import {
  NOTE_COLUMNS,
  NOTES_PAGE_SIZE,
  noteFromRow,
  type NoteRow,
} from "./notesShared";

export { NOTES_PAGE_SIZE, readingMinutes, noteSlugify, noteExcerpt } from "./notesShared";
export type { Note } from "./notesShared";

/** Notes are private: 404 for everyone except a signed-in admin. */
export async function requireNotesAdmin() {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) notFound();
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profile?.role !== "admin") notFound();
  return supabase;
}

export async function loadNotesPage({
  page,
  query,
  tag,
}: {
  page: number;
  query?: string;
  tag?: string;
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
