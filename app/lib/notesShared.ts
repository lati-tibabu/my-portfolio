import { parseNoteReaderOptions, type NoteReaderOptions } from "./noteSharing";

export type Note = {
  id: string;
  slug: string;
  title: string;
  content: string;
  tags: string[];
  isPinned: boolean;
  folderId: string | null;
  shareToken: string | null;
  /** Readable name used in the public link instead of the token. */
  shareName: string | null;
  /** When false, the public link shows only the note: no title section, site bar or footer. */
  shareShowHeader: boolean;
  shareReaderOptions: NoteReaderOptions;
  showCoverOnNote: boolean;
  /** HTML notes only: fill the whole window instead of sitting in the note layout. */
  htmlFullPage: boolean;
  coverImageUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

export const NOTES_PAGE_SIZE = 10;
export type NoteFolder = { id: string; name: string; parent_id: string | null };

export function noteFolderEntries(folders: NoteFolder[]) {
  const children = new Map<string | null, NoteFolder[]>();
  for (const folder of folders) {
    const siblings = children.get(folder.parent_id);
    if (siblings) siblings.push(folder);
    else children.set(folder.parent_id, [folder]);
  }

  function entries(parentId: string | null, path: string[], ancestors: string[]): {
    folder: NoteFolder; path: string[]; ancestors: string[]; hasChildren: boolean;
  }[] {
    return (children.get(parentId) ?? []).flatMap((folder) => {
      const folderPath = [...path, folder.name];
      return [
        { folder, path: folderPath, ancestors, hasChildren: children.has(folder.id) },
        ...entries(folder.id, folderPath, [...ancestors, folder.id]),
      ];
    });
  }

  return entries(null, [], []);
}

export function notesLibraryHref({ page = 1, query, tag, folder }: {
  page?: number; query?: string; tag?: string; folder?: string;
} = {}) {
  const search = new URLSearchParams();
  if (query) search.set("q", query);
  if (tag) search.set("tag", tag);
  if (folder) search.set("folder", folder);
  if (page > 1) search.set("page", String(page));
  return search.size ? `/notes?${search}` : "/notes";
}

export type NoteRow = {
  id: string;
  slug: string;
  title: string;
  content: string | null;
  tags: string[] | string | null;
  is_pinned: boolean | null;
  folder_id?: string | null;
  share_token?: string | null;
  share_name?: string | null;
  share_show_header?: boolean;
  share_reader_options?: unknown;
  show_cover_on_note?: boolean;
  html_full_page?: boolean;
  cover_image_url?: string | null;
  created_at: string;
  updated_at: string;
};

/** Every column, so notes still load before a new column's migration has been run. */
export const NOTE_COLUMNS = "*";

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
  folderId: row.folder_id ?? null,
  shareToken: row.share_token ?? null,
  shareName: row.share_name ?? null,
  shareShowHeader: row.share_show_header ?? true,
  shareReaderOptions: parseNoteReaderOptions(row.share_reader_options, row.html_full_page === true),
  showCoverOnNote: row.show_cover_on_note ?? true,
  htmlFullPage: row.html_full_page ?? false,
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

export const isFullPageNote = (note: Pick<Note, "content" | "htmlFullPage">) =>
  note.htmlFullPage && detectNoteFormat(note.content) === "html";

const HTML_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  mdash: "—",
  ndash: "–",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  hellip: "…",
  middot: "·",
  bull: "•",
  rarr: "→",
  larr: "←",
  times: "×",
  divide: "÷",
  copy: "©",
  reg: "®",
  trade: "™",
};

const decodeHtmlEntities = (value: string) =>
  value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith("#x")) {
      const code = Number.parseInt(lower.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    if (lower.startsWith("#")) {
      const code = Number.parseInt(lower.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return HTML_ENTITIES[lower] ?? match;
  });

const BLOCK_TAG_RE =
  /<\/?(?:address|article|aside|blockquote|br|dd|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|table|tbody|td|tfoot|th|thead|tr|ul)(?:\s+(?:[^>"']|"[^"]*"|'[^']*')*)?\s*\/?>/gi;
const ADJACENT_INLINE_TAG_RE =
  /<\/(?:a|abbr|b|button|cite|code|del|em|i|ins|kbd|label|mark|q|s|samp|small|span|strong|sub|sup|time|u|var)\s*>\s*(?=<(?:a|abbr|b|button|cite|code|del|em|i|ins|kbd|label|mark|q|s|samp|small|span|strong|sub|sup|time|u|var)\b)/gi;
const ANY_TAG_RE = /<\/?[a-zA-Z][a-zA-Z0-9:-]*(?:\s+(?:[^>"']|"[^"]*"|'[^']*')*)?\s*\/?>|<!doctype\b[^>]*>/gi;

const NON_CONTENT_BLOCK_RE =
  /<!--[\s\S]*?-->|<(script|style|noscript|template|svg|textarea|select)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi;

const stripTagBlocks = (html: string, tags: readonly string[]) => {
  let out = html;
  for (const tag of tags) {
    out = out.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?(?:<\\/${tag}\\s*>|$)`, "gi"), " ");
  }
  return out;
};

const htmlFragmentToText = (fragment: string) =>
  decodeHtmlEntities(
    fragment
      .replace(BLOCK_TAG_RE, " ")
      .replace(ADJACENT_INLINE_TAG_RE, " ")
      .replace(ANY_TAG_RE, ""),
  )
    .replace(/\s+/g, " ")
    .trim();

const stripLeadingMatchingHeading = (fragment: string, title?: string) => {
  const cleanTitle = title?.replace(/\s+/g, " ").trim().toLowerCase();
  if (!cleanTitle) return fragment;
  const match = fragment.match(
    /^(\s*(?:<(?:header|div|section)\b[^>]*>\s*)*)<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i,
  );
  if (!match) return fragment;
  if (htmlFragmentToText(match[2]).toLowerCase() !== cleanTitle) return fragment;
  const rest = match[1] + fragment.slice(match[0].length);
  return htmlFragmentToText(rest).length >= 20 ? rest : fragment;
};

const extractHtmlBodyRegion = (html: string) => {
  const cleaned = html.replace(NON_CONTENT_BLOCK_RE, " ");
  const bodyMatch = cleaned.match(/<body\b[^>]*>([\s\S]*?)(?:<\/body\s*>|$)/i);
  if (bodyMatch) return bodyMatch[1];
  return stripTagBlocks(cleaned.replace(/<head\b[^>]*>[\s\S]*?<\/head\s*>/gi, " "), ["title"]);
};

const extractHtmlMainText = (
  html: string,
  { stripPre = true, title }: { stripPre?: boolean; title?: string } = {},
) => {
  const body = extractHtmlBodyRegion(html);
  const withoutPre = stripPre ? stripTagBlocks(body, ["pre"]) : body;

  const pickRegionText = (region: string) => {
    const focused = stripTagBlocks(region, ["nav", "aside", "footer"]);
    const candidate = stripLeadingMatchingHeading(focused, title);
    const text = htmlFragmentToText(candidate);
    if (text) return text;
    return htmlFragmentToText(stripLeadingMatchingHeading(region, title));
  };

  const mainMatch = withoutPre.match(/<main\b[^>]*>([\s\S]*?)(?:<\/main\s*>|$)/i);
  const mainText = mainMatch ? pickRegionText(mainMatch[1]) : "";
  if (mainText.length >= 20) return mainText;

  const articleMatch = withoutPre.match(/<article\b[^>]*>([\s\S]*?)(?:<\/article\s*>|$)/i);
  const articleText = articleMatch ? pickRegionText(articleMatch[1]) : "";
  if (articleText.length >= 20) return articleText;

  const bodyText = pickRegionText(withoutPre);
  if (bodyText) return bodyText;

  return mainText || articleText || (stripPre ? htmlFragmentToText(body) : "");
};

const markdownToPlainText = (content: string) =>
  content
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(BLOCK_TAG_RE, " ")
    .replace(ANY_TAG_RE, "")
    .replace(/[#>*_~|]/g, " ")
    .replace(/^\s*[-+]\s+/gm, " ")
    .replace(/\s+/g, " ")
    .trim();

export const readingMinutes = (content: string) => {
  const text = detectNoteFormat(content) === "html" ? extractHtmlMainText(content, { stripPre: false }) : content;
  return Math.max(1, Math.ceil(text.trim().split(/\s+/).filter(Boolean).length / 220));
};

/** Build a clean plain-text preview excerpt for both Markdown and HTML notes. */
export const noteExcerpt = (
  content: string,
  { maxLength = 180, title }: { maxLength?: number; title?: string } = {},
) => {
  const plain =
    detectNoteFormat(content) === "html"
      ? extractHtmlMainText(content, { stripPre: true, title })
      : markdownToPlainText(content);

  if (!plain || plain.length <= maxLength) return plain;
  const slice = plain.slice(0, maxLength - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const bounded = lastSpace > maxLength * 0.6 ? slice.slice(0, lastSpace) : slice;
  return `${bounded.trimEnd()}…`;
};
