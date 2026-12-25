import { detectNoteFormat } from "./notesShared";

export const MAX_HTML_FILE_BYTES = 5 * 1024 * 1024;

const cleanText = (value: string | null | undefined) => (value ?? "").replace(/\s+/g, " ").trim();

/** UTF-8 first; older exports (e.g. Word web pages) are usually Windows-1252. */
const decodeHtml = (bytes: ArrayBuffer) => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
};

/** Reads an .html file in the browser. Throws an Error with a user-facing message. */
export async function readNoteHtmlFile(file: File): Promise<{ title: string; content: string }> {
  if (!/\.html?$/i.test(file.name)) throw new Error("Choose an .html or .htm file.");
  if (file.size > MAX_HTML_FILE_BYTES) throw new Error("The HTML file must be 5 MB or smaller.");

  const text = decodeHtml(await file.arrayBuffer());
  if (!text.trim()) throw new Error("That HTML file is empty.");

  // DOMParser documents are inert: scripts never run here.
  const doc = new DOMParser().parseFromString(text, "text/html");
  const title =
    cleanText(doc.title) ||
    cleanText(doc.querySelector("h1")?.textContent) ||
    cleanText(file.name.replace(/\.html?$/i, "").replace(/[-_]+/g, " ")) ||
    "Untitled note";

  // Notes detect their format from the opening markup, so make sure files
  // starting with plain text or an inline tag still render as HTML.
  const content = detectNoteFormat(text) === "html" ? text : `<!DOCTYPE html>\n${text}`;
  return { title, content };
}
