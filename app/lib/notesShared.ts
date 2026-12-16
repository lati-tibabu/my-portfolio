export type Note = {
  id: string;
  slug: string;
  title: string;
  content: string;
  tags: string[];
  isPinned: boolean;
  shareToken: string | null;
  createdAt: string;
  updatedAt: string;
};

export const NOTES_PAGE_SIZE = 10;

export type NoteRow = {
  id: string;
  slug: string;
  title: string;
  content: string | null;
  tags: string[] | string | null;
  is_pinned: boolean | null;
  share_token?: string | null;
  created_at: string;
  updated_at: string;
};

export const NOTE_COLUMNS = "id,slug,title,content,tags,is_pinned,share_token,created_at,updated_at";

export const noteFromRow = (row: NoteRow): Note => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  content: row.content ?? "",
  tags: Array.isArray(row.tags)
    ? row.tags
    : typeof row.tags === "string"
      ? row.tags.split(",").map((tag) => tag.trim()).filter(Boolean)
      : [],
  isPinned: Boolean(row.is_pinned),
  shareToken: row.share_token ?? null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const noteSlugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "note";

export const noteShareUrl = (token: string, origin = "") =>
  `${origin || (process.env.NEXT_PUBLIC_SITE_URL || "https://latitibabu.com").replace(/\/+$/, "")}/share/${token}`;

export const readingMinutes = (content: string) =>
  Math.max(1, Math.ceil(content.trim().split(/\s+/).filter(Boolean).length / 220));

export type NoteFormat = "md" | "html";

/**
 * Notes are stored as plain text; the format is detected from the content.
 * A note is interactive HTML when it opens with a doctype/html tag or a
 * block-level HTML element (optionally after comments). Anything else —
 * including markdown with a few inline tags — is rendered as markdown.
 */
export const detectNoteFormat = (content: string): NoteFormat => {
  const text = content.replace(/^(?:\s|<!--[\s\S]*?-->)+/, "");
  return /^<(!doctype\s+html|html|head|body|style|script|link|meta|div|main|section|article|aside|header|footer|nav|canvas|svg|form|table|button|details|template|figure|h[1-6]|p|ul|ol|label|input|select|textarea)(\s|>|\/)/i.test(
    text,
  )
    ? "html"
    : "md";
};
