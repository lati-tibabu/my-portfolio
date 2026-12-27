/** Where shared notes live. In development, browsers send *.localhost to this machine. */
export const NOTES_URL = (
  process.env.NEXT_PUBLIC_NOTES_URL ||
  (process.env.NODE_ENV === "development" ? "http://notes.localhost:3000" : "https://notes.latitibabu.com")
).replace(/\/+$/, "");

/** Site sections. On the notes subdomain these go to the main site, so notes can't use the names. */
export const SITE_SECTIONS = [
  "about", "admin", "blog", "cv", "graphics", "marketplace", "notes", "personal", "privacy", "projects",
];
const RESERVED_NAMES = [...SITE_SECTIONS, "api", "playlist", "share"];

const isShareToken = (value: string) => /^[a-f0-9]{16,64}$/i.test(value);

export const noteShareUrl = (token: string, shareName?: string | null) => `${NOTES_URL}/${shareName || token}`;

export function noteFolderShareHref(token: string, { folderId, noteId, page }: {
  folderId?: string; noteId?: string; page?: number;
} = {}) {
  const search = new URLSearchParams();
  if (folderId) search.set("folder", folderId);
  if (noteId) search.set("note", noteId);
  if (page && page > 1) search.set("page", String(page));
  return `/share/folder/${token}${search.size ? `?${search}` : ""}`;
}

export const noteFolderShareUrl = (token: string) => `${NOTES_URL}${noteFolderShareHref(token)}`;

/** Returns the reason a custom link name can't be used, or null when it is fine. */
export const shareNameProblem = (name: string): string | null => {
  if (name.length < 2 || name.length > 60) return "Use 2 to 60 characters.";
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) return "Use lowercase letters, numbers and single dashes.";
  if (RESERVED_NAMES.includes(name)) return "That name is used by the website. Try another.";
  if (isShareToken(name)) return "That looks like a private link code. Try another.";
  return null;
};

/** Which column a shared link's last part refers to, or null when it can't be either. */
export const shareLinkColumn = (value: string): "share_token" | "share_name" | null => {
  if (isShareToken(value)) return "share_token";
  return shareNameProblem(value) ? null : "share_name";
};
