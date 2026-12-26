import { supabaseBrowser } from "../../lib/supabase/browser";
import type { NoteRow } from "../../lib/notesShared";

export const ADMIN_NOTES_PAGE_SIZE = 8;

const summaryColumns = "id,slug,title,tags,is_pinned";
const searchBatchSize = 200;

type NoteSummaryRow = Pick<NoteRow, "id" | "slug" | "title" | "tags" | "is_pinned">;
export type AdminNoteSummary = Omit<NoteSummaryRow, "tags"> & { tags: string[] };

function toSummary(row: NoteSummaryRow): AdminNoteSummary {
  return {
    ...row,
    tags: Array.isArray(row.tags) ? row.tags : (row.tags ?? "").split(",").map((tag) => tag.trim()).filter(Boolean),
  };
}

function summaries(signal: AbortSignal, exactCount = false) {
  return supabaseBrowser.from("notes")
    .select(summaryColumns, exactCount ? { count: "exact" } : undefined)
    .order("is_pinned", { ascending: false })
    .order("updated_at", { ascending: false })
    .order("id")
    .abortSignal(signal);
}

export async function loadAdminNotesPage(page: number, signal: AbortSignal) {
  const start = (page - 1) * ADMIN_NOTES_PAGE_SIZE;
  const { data, count, error } = await summaries(signal, true).range(start, start + ADMIN_NOTES_PAGE_SIZE - 1);
  if (error) throw new Error(error.message);
  return { rows: data.map(toSummary), total: count ?? data.length };
}

async function readSearchPages<T>(load: (from: number, to: number) =>
  PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  signal: AbortSignal,
) {
  const rows: T[] = [];
  for (let from = 0; !signal.aborted; from += searchBatchSize) {
    const { data, error } = await load(from, from + searchBatchSize - 1);
    if (error) throw new Error(error.message);
    if (!data) break;
    rows.push(...data);
    if (data.length < searchBatchSize) break;
  }
  return rows;
}

export async function searchAdminNotes(query: string, signal: AbortSignal) {
  // Match a literal substring in PostgreSQL. Only matching IDs cross the network.
  const pattern = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const [metadata, matchingContent] = await Promise.all([
    readSearchPages((from, to) => summaries(signal).range(from, to), signal),
    readSearchPages((from, to) => supabaseBrowser.from("notes")
      .select("id")
      .filter("content", "imatch", pattern)
      .order("id")
      .abortSignal(signal)
      .range(from, to), signal),
  ]);
  const contentIds = new Set(matchingContent.map(({ id }) => id));
  return {
    rows: metadata.map(toSummary).filter(({ id, title, tags }) =>
      contentIds.has(id) || title.toLowerCase().includes(query) || tags.some((tag) => tag.toLowerCase().includes(query)),
    ),
    total: metadata.length,
  };
}
