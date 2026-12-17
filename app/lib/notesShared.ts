export type Note = {
  id: string;
  slug: string;
  title: string;
  content: string;
  tags: string[];
  isPinned: boolean;
  shareToken: string | null;
  coverImageUrl: string | null;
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
  cover_image_url?: string | null;
  created_at: string;
  updated_at: string;
};

export const NOTE_COLUMNS = "id,slug,title,content,tags,is_pinned,share_token,cover_image_url,created_at,updated_at";

export const parseNoteCoverImageUrl = (value: string): string | null => {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
};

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
  coverImageUrl: parseNoteCoverImageUrl(row.cover_image_url ?? ""),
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

export const isSharedNotePath = (pathname: string | null) => pathname?.startsWith("/share/") ?? false;

export const readingMinutes = (content: string) =>
  Math.max(1, Math.ceil(content.trim().split(/\s+/).filter(Boolean).length / 220));

export type NoteFormat = "md" | "html";

/**
 * Notes are stored as plain text; the format is detected from the content.
 * Full documents and fragments starting with structural or image markup
 * are rendered as HTML, including when preceded by comments.
 */
export const detectNoteFormat = (content: string): NoteFormat => {
  const text = content.replace(/^(?:\s|<!--[\s\S]*?-->)+/, "");
  return /^<(!doctype\s+html|html|head|body|style|script|link|meta|div|main|section|article|aside|header|footer|nav|canvas|svg|img|picture|form|table|button|details|template|figure|h[1-6]|p|ul|ol|label|input|select|textarea)(\s|>|\/)/i.test(
    text,
  )
    ? "html"
    : "md";
};
