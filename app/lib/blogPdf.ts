import hljs from "highlight.js";
import { marked, type Token, type Tokens } from "marked";

export type BlogPdfInput = {
  title: string;
  excerpt?: string;
  authorName?: string;
  publishedAt?: string;
  readingTime?: number;
  tags?: string[];
  content: string;
  contentFormat?: "html" | "md";
  coverImage?: string;
  url?: string;
};

type InlineSegment = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
};

type loadedImage = {
  dataUrl: string;
  format: "PNG" | "JPEG";
  width: number;
  height: number;
};

type Rgb = [number, number, number];

const PAGE_WIDTH = 595.28; // A4 pt
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 46;
const MARGIN_TOP = 58;
const MARGIN_BOTTOM = 56;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const COLOR_INK: Rgb = [24, 27, 34];
const COLOR_BODY: Rgb = [55, 62, 74];
const COLOR_MUTED: Rgb = [110, 118, 132];
const COLOR_BORDER: Rgb = [222, 226, 234];
const COLOR_SURFACE_SOFT: Rgb = [246, 248, 251];
const COLOR_DARK_BG: Rgb = [20, 22, 27];
const COLOR_DARK_HEADER: Rgb = [28, 31, 39];
const COLOR_ACCENT: Rgb = [14, 165, 233];

const HLJS_COLORS: Record<string, Rgb> = {
  keyword: [255, 123, 114],
  selector_tag: [255, 123, 114],
  subst: [255, 123, 114],
  string: [165, 214, 255],
  doctag: [165, 214, 255],
  regexp: [165, 214, 255],
  number: [121, 192, 255],
  literal: [121, 192, 255],
  variable: [121, 192, 255],
  template_variable: [121, 192, 255],
  meta: [121, 192, 255],
  attr: [121, 192, 255],
  title: [210, 168, 255],
  section: [210, 168, 255],
  built_in: [255, 166, 87],
  type: [255, 166, 87],
  symbol: [255, 166, 87],
  bullet: [255, 166, 87],
  tag: [126, 231, 135],
  name: [126, 231, 135],
  attribute: [126, 231, 135],
  comment: [139, 148, 158],
  quote: [139, 148, 158],
  addition: [175, 245, 180],
  deletion: [255, 220, 215],
};

/**
 * Convert Unicode characters unsupported by standard PDF WinAnsi fonts
 * (arrows, box drawing, checkmarks, smart punctuation) into crisp ASCII/Latin-1 equivalents.
 */
const normalizePdfText = (value: string): string => {
  const replaced = value
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/\u2014/g, " -- ")
    .replace(/\u2013/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u2192\u279C\u2794\u27A1]/g, "->")
    .replace(/\u2190/g, "<-")
    .replace(/\u2191/g, "^")
    .replace(/\u2193/g, "v")
    .replace(/\u2197/g, "->")
    .replace(/[\u251C\u2514][\u2500\u2501]{1,2}/g, "|-- ")
    .replace(/[\u2502\u2503]/g, "|")
    .replace(/[\u2500\u2501]/g, "-")
    .replace(/[\u2713\u2714\u2611]/g, "[x]")
    .replace(/[\u2717\u2718\u2610]/g, "[ ]")
    .replace(/\u00A0/g, " ");

  // Keep standard printable Latin-1 / WinAnsi safe glyphs (including bullet \u2022 and middot \u00B7)
  let safe = "";
  for (const ch of replaced) {
    const code = ch.codePointAt(0) ?? 32;
    if (
      ch === "\n" ||
      ch === "\r" ||
      ch === "\t" ||
      (code >= 32 && code <= 126) ||
      (code >= 160 && code <= 255) ||
      code === 0x2022
    ) {
      safe += ch;
    } else {
      safe += " ";
    }
  }
  return safe;
};

const stripHtmlToText = (html: string): string =>
  html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, level, inner) => {
      const hashes = "#".repeat(Number(level));
      return `\n\n${hashes} ${inner.replace(/<[^>]+>/g, "").trim()}\n\n`;
    })
    .replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, (_m, code) => {
      return `\n\n\`\`\`\n${code.replace(/<[^>]+>/g, "")}\n\`\`\`\n\n`;
    })
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, inner) => {
      const text = inner.replace(/<[^>]+>/g, "").trim();
      return `\n\n> ${text.replace(/\n+/g, "\n> ")}\n\n`;
    })
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, inner) => {
      return `\n- ${inner.replace(/<[^>]+>/g, "").trim()}`;
    })
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|section|tr)>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const wordOverlapRatio = (a: string, b: string) => {
  const wordsA = new Set(
    a
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2),
  );
  const wordsB = new Set(
    b
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2),
  );
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  let shared = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) shared += 1;
  }
  return shared / Math.min(wordsA.size, wordsB.size);
};

const extractStandaloneImage = (
  p: Tokens.Paragraph,
): Tokens.Image | null => {
  const nonEmpty = (p.tokens ?? []).filter(
    (t) => !(t.type === "text" && !(t as Tokens.Text).text.trim()),
  );
  if (nonEmpty.length !== 1) return null;
  const only = nonEmpty[0];
  if (only.type === "image") return only as Tokens.Image;
  if (only.type === "link") {
    const inner = ((only as Tokens.Link).tokens ?? []).filter(
      (t) => !(t.type === "text" && !(t as Tokens.Text).text.trim()),
    );
    if (inner.length === 1 && inner[0].type === "image") {
      return inner[0] as Tokens.Image;
    }
  }
  return null;
};
const looksLikeShellCommand = (text: string) =>
  /^(?:\$\s+|sudo\s+|apt(?:-get)?\s+|npm\s+|npx\s+|pnpm\s+|yarn\s+|git\s+|curl\s+|docker\s+|kubectl\s+|ls\b|cd\s+|mkdir\s+|chmod\s+|modprobe\s+|qemu-nbd\s+|lsblk\b|mount\s+|umount\s+|find\s+|grep\s+|cat\s+|echo\s+)/m.test(
    text.trim(),
  );

const flattenInlineTokens = (
  tokens: Token[] | undefined,
  state: { bold?: boolean; italic?: boolean } = {},
): InlineSegment[] => {
  if (!tokens?.length) return [];
  const out: InlineSegment[] = [];

  for (const token of tokens) {
    switch (token.type) {
      case "text": {
        const textTok = token as Tokens.Text;
        if (textTok.tokens?.length) {
          out.push(...flattenInlineTokens(textTok.tokens, state));
        } else if (textTok.text) {
          out.push({ text: normalizePdfText(textTok.text), ...state });
        }
        break;
      }
      case "escape":
        out.push({
          text: normalizePdfText((token as Tokens.Escape).text),
          ...state,
        });
        break;
      case "strong":
        out.push(
          ...flattenInlineTokens((token as Tokens.Strong).tokens, {
            ...state,
            bold: true,
          }),
        );
        break;
      case "em":
        out.push(
          ...flattenInlineTokens((token as Tokens.Em).tokens, {
            ...state,
            italic: true,
          }),
        );
        break;
      case "codespan":
        out.push({
          text: normalizePdfText((token as Tokens.Codespan).text),
          code: true,
        });
        break;
      case "link": {
        const linkTok = token as Tokens.Link;
        out.push(...flattenInlineTokens(linkTok.tokens, state));
        break;
      }
      case "image": {
        const imgTok = token as Tokens.Image;
        if (imgTok.text) {
          out.push({
            text: `[Figure: ${normalizePdfText(imgTok.text)}]`,
            italic: true,
          });
        }
        break;
      }
      case "del":
        out.push(...flattenInlineTokens((token as Tokens.Del).tokens, state));
        break;
      case "br":
        out.push({ text: "\n" });
        break;
      default:
        if ("tokens" in token && Array.isArray(token.tokens)) {
          out.push(...flattenInlineTokens(token.tokens, state));
        } else if ("text" in token && typeof token.text === "string") {
          out.push({ text: normalizePdfText(token.text), ...state });
        }
        break;
    }
  }

  return out;
};

type HljsSpan = { text: string; color: Rgb };

const parseHljsHtmlToLines = (html: string): HljsSpan[][] => {
  const defaultColor: Rgb = [226, 232, 240];
  const colorStack: Rgb[] = [defaultColor];
  const lines: HljsSpan[][] = [[]];

  const pushText = (raw: string, color: Rgb) => {
    const decoded = normalizePdfText(
      raw
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#x27;|&#39;/g, "'"),
    );
    const parts = decoded.split("\n");
    parts.forEach((part, idx) => {
      if (idx > 0) lines.push([]);
      if (part) {
        lines[lines.length - 1].push({ text: part, color });
      }
    });
  };

  const tokenRegex = /(<span\s+class="([^"]+)">|<\/span>)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(html)) !== null) {
    if (match.index > lastIdx) {
      pushText(
        html.slice(lastIdx, match.index),
        colorStack[colorStack.length - 1],
      );
    }
    if (match[1] === "</span>") {
      if (colorStack.length > 1) colorStack.pop();
    } else {
      const classes = match[2].split(/\s+/);
      let nextColor = colorStack[colorStack.length - 1];
      for (const cls of classes) {
        const key = cls.replace(/^hljs-/, "").replace(/-/g, "_");
        if (HLJS_COLORS[key]) {
          nextColor = HLJS_COLORS[key];
          break;
        }
      }
      colorStack.push(nextColor);
    }
    lastIdx = tokenRegex.lastIndex;
  }

  if (lastIdx < html.length) {
    pushText(html.slice(lastIdx), colorStack[colorStack.length - 1]);
  }

  return lines;
};

async function loadImageAsDataUrl(src: string): Promise<loadedImage | null> {
  if (!src || src.includes("placehold.co")) return null;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3000);

  try {
    const resolved = src.startsWith("/")
      ? `${window.location.origin}${src}`
      : src;
    const response = await fetch(resolved, {
      mode: "cors",
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) return null;

    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = "anonymous";
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objectUrl;
      });

      const maxWidth = 1280;
      const scale =
        img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return {
        dataUrl: canvas.toDataURL("image/jpeg", 0.9),
        format: "JPEG",
        width: canvas.width,
        height: canvas.height,
      };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function exportBlogPostToPdf(
  post: BlogPdfInput,
  filenameSlug: string,
): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({
    unit: "pt",
    format: "a4",
    compress: true,
  });

  doc.setProperties({
    title: normalizePdfText(post.title),
    subject: normalizePdfText(post.excerpt || ""),
    author: normalizePdfText(post.authorName || "Lati Tibabu"),
    keywords: normalizePdfText((post.tags ?? []).join(", ")),
  });

  // Collect inline markdown image URLs so we can pre-fetch them cleanly in parallel
  const markdownSourceRaw =
    post.contentFormat === "html"
      ? stripHtmlToText(post.content)
      : post.content;

  let tokens: Token[] = [
    ...marked.lexer(markdownSourceRaw, { gfm: true }),
  ];

  // Strip redundant leading H1/paragraph if they duplicate the masthead title/excerpt
  if (tokens[0]?.type === "heading" && (tokens[0] as Tokens.Heading).depth === 1) {
    const hText = normalizePdfText((tokens[0] as Tokens.Heading).text);
    if (wordOverlapRatio(hText, post.title) >= 0.45) {
      tokens = tokens.slice(1);
      while (tokens[0]?.type === "space") tokens = tokens.slice(1);
    }
  }
  if (
    post.excerpt &&
    tokens[0]?.type === "paragraph" &&
    wordOverlapRatio((tokens[0] as Tokens.Paragraph).text, post.excerpt) >= 0.75
  ) {
    tokens = tokens.slice(1);
    while (tokens[0]?.type === "space") tokens = tokens.slice(1);
  }
  // Skip a leading hero/cover image inside the body if the masthead already displays a cover image
  if (post.coverImage && tokens[0]?.type === "paragraph") {
    const leadImg = extractStandaloneImage(tokens[0] as Tokens.Paragraph);
    if (
      leadImg &&
      (/hero|cover/i.test(leadImg.text) || leadImg.href === post.coverImage)
    ) {
      tokens = tokens.slice(1);
      while (tokens[0]?.type === "space") tokens = tokens.slice(1);
    }
  }

  // Pre-fetch cover image + any standalone image paragraphs
  const imageUrls = new Set<string>();
  if (post.coverImage) imageUrls.add(post.coverImage);
  for (const tok of tokens) {
    if (tok.type === "paragraph") {
      const standImg = extractStandaloneImage(tok as Tokens.Paragraph);
      if (standImg) imageUrls.add(standImg.href);
    }
  }

  const imageMap = new Map<string, loadedImage>();
  await Promise.all(
    [...imageUrls].slice(0, 8).map(async (url) => {
      const loaded = await loadImageAsDataUrl(url);
      if (loaded) imageMap.set(url, loaded);
    }),
  );

  // ---------------------------------------------------------------------------
  // 1. Editorial Dark Masthead Cover Block (Page 1)
  // ---------------------------------------------------------------------------
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  const cleanTitle = normalizePdfText(post.title);
  const titleLines = doc.splitTextToSize(cleanTitle, CONTENT_WIDTH) as string[];

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  const cleanExcerpt = normalizePdfText(post.excerpt?.trim() || "");
  const excerptLines = cleanExcerpt
    ? (doc.splitTextToSize(cleanExcerpt, CONTENT_WIDTH) as string[])
    : [];

  // Layout wrapped tag pills cleanly inside CONTENT_WIDTH (up to 2 rows)
  type TagChip = { label: string; x: number; yOffset: number; w: number };
  const chips: TagChip[] = [];
  let chipX = 0;
  let chipRow = 0;
  const maxChipRows = 2;
  const tagList = (post.tags ?? []).map((t) => normalizePdfText(t));
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  for (let i = 0; i < tagList.length; i += 1) {
    const label = tagList[i].toUpperCase();
    const w = doc.getTextWidth(label) + 14;
    if (chipX > 0 && chipX + w > CONTENT_WIDTH) {
      chipRow += 1;
      chipX = 0;
    }
    if (chipRow >= maxChipRows) {
      const remaining = tagList.length - i;
      const moreLabel = `+${remaining} MORE`;
      const moreW = doc.getTextWidth(moreLabel) + 14;
      if (chips.length > 0 && chips[chips.length - 1].yOffset === 1) {
        // Ensure "+N MORE" fits on row 2
        while (
          chips.length > 0 &&
          chips[chips.length - 1].yOffset === 1 &&
          chips[chips.length - 1].x + chips[chips.length - 1].w + 6 + moreW >
            CONTENT_WIDTH
        ) {
          chips.pop();
        }
        const prev = chips[chips.length - 1];
        const nextX = prev && prev.yOffset === 1 ? prev.x + prev.w + 6 : 0;
        chips.push({ label: moreLabel, x: nextX, yOffset: 1, w: moreW });
      }
      break;
    }
    chips.push({ label, x: chipX, yOffset: chipRow, w });
    chipX += w + 6;
  }

  const tagRowsUsed = chips.length
    ? Math.max(...chips.map((c) => c.yOffset)) + 1
    : 0;

  // Compute masthead height dynamically
  const mastheadTopPad = 34;
  const eyebrowBlockH = 26;
  const titleBlockH = titleLines.length * 27 + 6;
  const excerptBlockH = excerptLines.length ? excerptLines.length * 15.5 + 10 : 0;
  const tagsBlockH = tagRowsUsed > 0 ? tagRowsUsed * 21 + 10 : 0;
  const metaBlockH = 28;
  const mastheadBottomPad = 20;
  const mastheadHeight =
    mastheadTopPad +
    eyebrowBlockH +
    titleBlockH +
    excerptBlockH +
    tagsBlockH +
    metaBlockH +
    mastheadBottomPad;

  // Full-width dark masthead + accent bottom stripe
  doc.setFillColor(COLOR_DARK_BG[0], COLOR_DARK_BG[1], COLOR_DARK_BG[2]);
  doc.rect(0, 0, PAGE_WIDTH, mastheadHeight, "F");
  doc.setFillColor(COLOR_ACCENT[0], COLOR_ACCENT[1], COLOR_ACCENT[2]);
  doc.rect(0, mastheadHeight, PAGE_WIDTH, 3, "F");

  let cursorY = mastheadTopPad;

  // Eyebrow row
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(COLOR_ACCENT[0], COLOR_ACCENT[1], COLOR_ACCENT[2]);
  doc.text("LATI TIBABU  /  ENGINEERING JOURNAL", MARGIN_X, cursorY);

  doc.setFont("courier", "normal");
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text("ARTICLE EDITION", PAGE_WIDTH - MARGIN_X, cursorY, {
    align: "right",
  });

  cursorY += eyebrowBlockH;

  // Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(248, 250, 252);
  for (const line of titleLines) {
    doc.text(line, MARGIN_X, cursorY);
    cursorY += 27;
  }
  cursorY += 6;

  // Excerpt
  if (excerptLines.length) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    doc.setTextColor(203, 213, 225);
    for (const line of excerptLines) {
      doc.text(line, MARGIN_X, cursorY);
      cursorY += 15.5;
    }
    cursorY += 10;
  }

  // Wrapped tag pills
  if (chips.length) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    for (const chip of chips) {
      const cx = MARGIN_X + chip.x;
      const cy = cursorY + chip.yOffset * 21 - 11;
      doc.setFillColor(34, 38, 49);
      doc.setDrawColor(56, 63, 82);
      doc.setLineWidth(0.5);
      doc.roundedRect(cx, cy, chip.w, 16, 4, 4, "FD");
      doc.setTextColor(226, 232, 240);
      doc.text(chip.label, cx + 7, cy + 10.5);
    }
    cursorY += tagRowsUsed * 21 + 10;
  }

  // Metadata divider & items
  doc.setDrawColor(45, 51, 66);
  doc.setLineWidth(0.6);
  doc.line(MARGIN_X, cursorY, PAGE_WIDTH - MARGIN_X, cursorY);
  cursorY += 17;

  const metaItems = [
    post.authorName ? `By ${post.authorName}` : "By Lati Tibabu",
    post.publishedAt || "",
    post.readingTime ? `${post.readingTime} min read` : "",
  ]
    .filter(Boolean)
    .map(normalizePdfText);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(156, 163, 175);
  doc.text(metaItems.join("   \u2022   "), MARGIN_X, cursorY);

  let y = mastheadHeight + 28;

  // ---------------------------------------------------------------------------
  // Helper Drawing Primitives
  // ---------------------------------------------------------------------------
  const ensureSpace = (needed: number) => {
    if (y + needed > PAGE_HEIGHT - MARGIN_BOTTOM) {
      doc.addPage();
      y = MARGIN_TOP;
    }
  };

  const drawFramedImage = (img: loadedImage, caption?: string) => {
    const maxW = CONTENT_WIDTH;
    const maxH = 240;
    const scale = Math.min(maxW / img.width, maxH / img.height, 1);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const drawX = MARGIN_X + (CONTENT_WIDTH - drawW) / 2;

    ensureSpace(drawH + (caption ? 26 : 14));

    // Subtle card frame behind image
    doc.setFillColor(244, 246, 250);
    doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
    doc.setLineWidth(0.75);
    doc.roundedRect(drawX - 4, y - 4, drawW + 8, drawH + 8, 6, 6, "FD");
    doc.addImage(img.dataUrl, img.format, drawX, y, drawW, drawH, undefined, "FAST");
    y += drawH + 10;

    if (caption?.trim()) {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(8.5);
      doc.setTextColor(COLOR_MUTED[0], COLOR_MUTED[1], COLOR_MUTED[2]);
      doc.text(normalizePdfText(caption.trim()), PAGE_WIDTH / 2, y + 6, {
        align: "center",
      });
      y += 16;
    }
    y += 12;
  };

  // Cover image (preserving exact aspect ratio!)
  if (post.coverImage) {
    const cover = imageMap.get(post.coverImage);
    if (cover) {
      drawFramedImage(cover);
    }
  }

  const setFontStyle = (seg: {
    bold?: boolean;
    italic?: boolean;
    code?: boolean;
  }) => {
    if (seg.code) {
      doc.setFont("courier", "normal");
      return;
    }
    const style =
      seg.bold && seg.italic
        ? "bolditalic"
        : seg.bold
          ? "bold"
          : seg.italic
            ? "italic"
            : "normal";
    doc.setFont("helvetica", style);
  };

  /**
   * Renders rich inline segments (bold, italic, inline code pills) with proper wrapping.
   * Crucially, adjacent code tokens within the same line share ONE unified pill background!
   */
  const drawInlineSegments = (
    segments: InlineSegment[],
    options: {
      x: number;
      maxWidth: number;
      fontSize: number;
      lineHeight: number;
      color?: Rgb;
    },
  ) => {
    const {
      x,
      maxWidth,
      fontSize,
      lineHeight,
      color = COLOR_BODY,
    } = options;

    type Piece = {
      text: string;
      bold?: boolean;
      italic?: boolean;
      code?: boolean;
      codeGroupId?: number;
      newline?: boolean;
    };

    const pieces: Piece[] = [];
    let codeSeq = 0;

    for (const seg of segments) {
      if (seg.code) {
        codeSeq += 1;
        const gid = codeSeq;
        // Split long code spans on spaces only if needed for line wrapping, keeping group id
        const parts = seg.text.split(/(\s+)/);
        for (const p of parts) {
          if (!p) continue;
          pieces.push({ text: p, code: true, codeGroupId: gid });
        }
        continue;
      }

      const parts = seg.text.split(/(\n|\s+)/);
      for (const part of parts) {
        if (!part) continue;
        if (part === "\n") {
          pieces.push({ text: "", newline: true });
        } else {
          pieces.push({
            text: part,
            bold: seg.bold,
            italic: seg.italic,
          });
        }
      }
    }

    const lines: Piece[][] = [[]];
    let currentLineWidth = 0;

    for (const piece of pieces) {
      if (piece.newline) {
        lines.push([]);
        currentLineWidth = 0;
        continue;
      }

      setFontStyle(piece);
      const pieceFontSize = piece.code ? fontSize * 0.86 : fontSize;
      doc.setFontSize(pieceFontSize);
      const w = doc.getTextWidth(piece.text);
      const extraPad =
        piece.code &&
        (lines[lines.length - 1].length === 0 ||
          lines[lines.length - 1][lines[lines.length - 1].length - 1]
            .codeGroupId !== piece.codeGroupId)
          ? 6
          : 0;

      const isPlainSpace = !piece.code && /^\s+$/.test(piece.text);
      if (
        lines[lines.length - 1].length > 0 &&
        !isPlainSpace &&
        currentLineWidth + w + extraPad > maxWidth
      ) {
        lines.push([piece]);
        currentLineWidth = w + (piece.code ? 6 : 0);
      } else {
        if (lines[lines.length - 1].length === 0 && isPlainSpace) {
          continue;
        }
        lines[lines.length - 1].push(piece);
        currentLineWidth += w + extraPad;
      }
    }

    for (const line of lines) {
      ensureSpace(lineHeight);
      // Pre-compute horizontal positions so consecutive pieces of same codeGroupId share ONE pill
      type Positioned = {
        piece: Piece;
        x: number;
        w: number;
        fontSize: number;
      };
      const positioned: Positioned[] = [];
      let cursorX = x;
      let prevGroup: number | undefined;

      for (const piece of line) {
        setFontStyle(piece);
        const pSize = piece.code ? fontSize * 0.86 : fontSize;
        doc.setFontSize(pSize);
        const w = doc.getTextWidth(piece.text);

        if (piece.code && piece.codeGroupId !== prevGroup) {
          cursorX += 3; // left pill padding
        }
        positioned.push({ piece, x: cursorX, w, fontSize: pSize });
        cursorX += w;
        if (piece.code) {
          prevGroup = piece.codeGroupId;
        } else {
          prevGroup = undefined;
        }
      }

      // Draw merged code pill rectangles first
      let i = 0;
      while (i < positioned.length) {
        const cur = positioned[i];
        if (!cur.piece.code) {
          i += 1;
          continue;
        }
        const gid = cur.piece.codeGroupId;
        let end = i;
        while (
          end + 1 < positioned.length &&
          positioned[end + 1].piece.code &&
          positioned[end + 1].piece.codeGroupId === gid
        ) {
          end += 1;
        }
        const pillX = cur.x - 3;
        const pillEnd = positioned[end].x + positioned[end].w + 3;
        const pillW = pillEnd - pillX;
        const pillH = cur.fontSize + 4;
        const pillY = y - cur.fontSize + 0.5;

        doc.setFillColor(238, 242, 247);
        doc.setDrawColor(213, 221, 232);
        doc.setLineWidth(0.45);
        doc.roundedRect(pillX, pillY, pillW, pillH, 2.5, 2.5, "FD");
        i = end + 1;
      }

      // Draw text on top
      for (const item of positioned) {
        setFontStyle(item.piece);
        doc.setFontSize(item.fontSize);
        if (item.piece.code) {
          doc.setTextColor(15, 23, 42);
        } else {
          doc.setTextColor(color[0], color[1], color[2]);
        }
        doc.text(item.piece.text, item.x, y);
      }
      y += lineHeight;
    }
  };

  // ---------------------------------------------------------------------------
  // 2. Render Body Tokens
  // ---------------------------------------------------------------------------
  const renderTokens = (tokenList: Token[], indent = 0) => {
    for (let idx = 0; idx < tokenList.length; idx += 1) {
      const token = tokenList[idx];

      switch (token.type) {
        case "space":
          break;

        case "heading": {
          const h = token as Tokens.Heading;
          const sizeMap: Record<number, number> = {
            1: 17,
            2: 14.5,
            3: 12,
            4: 11,
            5: 10.5,
            6: 10,
          };
          const fontSize = sizeMap[h.depth] ?? 11;
          const lineHeight = fontSize * 1.38;
          y += h.depth <= 2 ? 12 : 7;

          // Keep heading glued to at least 48pt of following content so headings never orphan
          ensureSpace(lineHeight + 52);

          if (h.depth === 2) {
            // Subtle accent notch to the left of H2
            doc.setFillColor(COLOR_ACCENT[0], COLOR_ACCENT[1], COLOR_ACCENT[2]);
            doc.rect(MARGIN_X + indent, y - fontSize + 2, 3, fontSize + 1, "F");
          }

          const segments = flattenInlineTokens(h.tokens, { bold: true });
          drawInlineSegments(segments, {
            x: MARGIN_X + indent + (h.depth === 2 ? 9 : 0),
            maxWidth: CONTENT_WIDTH - indent - (h.depth === 2 ? 9 : 0),
            fontSize,
            lineHeight,
            color: COLOR_INK,
          });

          if (h.depth <= 2) {
            doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
            doc.setLineWidth(0.6);
            doc.line(
              MARGIN_X + indent,
              y - 2,
              PAGE_WIDTH - MARGIN_X,
              y - 2,
            );
            y += 7;
          } else {
            y += 3;
          }
          break;
        }

        case "paragraph": {
          const p = token as Tokens.Paragraph;
          const imgTok = extractStandaloneImage(p);
          if (imgTok) {
            const loaded = imageMap.get(imgTok.href);
            const rawCaption = (imgTok.title || imgTok.text || "")
              .replace(/[-_]+/g, " ")
              .trim();
            if (loaded) {
              drawFramedImage(loaded, rawCaption);
            } else if (rawCaption) {
              ensureSpace(34);
              doc.setFillColor(248, 250, 252);
              doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
              doc.setLineWidth(0.5);
              doc.roundedRect(
                MARGIN_X + indent,
                y,
                CONTENT_WIDTH - indent,
                24,
                4,
                4,
                "FD",
              );
              doc.setFont("courier", "normal");
              doc.setFontSize(8.5);
              doc.setTextColor(COLOR_MUTED[0], COLOR_MUTED[1], COLOR_MUTED[2]);
              doc.text(
                normalizePdfText(`Figure: ${rawCaption}`),
                MARGIN_X + indent + 10,
                y + 15,
              );
              y += 32;
            }
            break;
          }

          const segments = flattenInlineTokens(p.tokens);
          drawInlineSegments(segments, {
            x: MARGIN_X + indent,
            maxWidth: CONTENT_WIDTH - indent,
            fontSize: 10.2,
            lineHeight: 16,
            color: COLOR_BODY,
          });
          y += 7;
          break;
        }

        case "blockquote": {
          const bq = token as Tokens.Blockquote;
          const rawText = normalizePdfText(bq.text || "");
          const calloutMatch = rawText.match(
            /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*([\s\S]*)$/i,
          );
          const kind = calloutMatch ? calloutMatch[1].toUpperCase() : "";
          const bodyText = calloutMatch ? calloutMatch[2].trim() : rawText.trim();

          const calloutPalette: Record<
            string,
            { accent: Rgb; fill: Rgb; title: Rgb }
          > = {
            NOTE: {
              accent: [59, 130, 246],
              fill: [239, 246, 255],
              title: [29, 78, 216],
            },
            TIP: {
              accent: [16, 185, 129],
              fill: [236, 253, 245],
              title: [4, 120, 87],
            },
            IMPORTANT: {
              accent: [139, 92, 246],
              fill: [245, 243, 255],
              title: [109, 40, 217],
            },
            WARNING: {
              accent: [245, 158, 11],
              fill: [255, 251, 235],
              title: [180, 83, 9],
            },
            CAUTION: {
              accent: [239, 68, 68],
              fill: [254, 242, 242],
              title: [185, 28, 28],
            },
          };
          const palette = calloutPalette[kind] ?? {
            accent: COLOR_INK,
            fill: COLOR_SURFACE_SOFT,
            title: COLOR_INK,
          };

          doc.setFont("helvetica", kind ? "normal" : "italic");
          doc.setFontSize(9.8);
          const innerWidth = CONTENT_WIDTH - indent - 26;
          const wrapped = doc.splitTextToSize(bodyText, innerWidth) as string[];
          const boxHeight =
            (kind ? 16 : 0) + Math.max(1, wrapped.length) * 14.5 + 18;

          ensureSpace(Math.min(boxHeight, 140));
          const boxStartY = y;

          doc.setFillColor(palette.fill[0], palette.fill[1], palette.fill[2]);
          doc.roundedRect(
            MARGIN_X + indent,
            boxStartY,
            CONTENT_WIDTH - indent,
            boxHeight,
            5,
            5,
            "F",
          );
          doc.setFillColor(
            palette.accent[0],
            palette.accent[1],
            palette.accent[2],
          );
          doc.roundedRect(MARGIN_X + indent, boxStartY, 3.5, boxHeight, 1.5, 1.5, "F");

          let innerY = boxStartY + 15;
          if (kind) {
            doc.setFont("helvetica", "bold");
            doc.setFontSize(8.2);
            doc.setTextColor(palette.title[0], palette.title[1], palette.title[2]);
            doc.text(kind, MARGIN_X + indent + 13, innerY);
            innerY += 15;
          }

          doc.setFont("helvetica", kind ? "normal" : "italic");
          doc.setFontSize(9.8);
          doc.setTextColor(COLOR_BODY[0], COLOR_BODY[1], COLOR_BODY[2]);
          for (const line of wrapped) {
            doc.text(line, MARGIN_X + indent + 13, innerY);
            innerY += 14.5;
          }

          y = boxStartY + boxHeight + 11;
          break;
        }

        case "code": {
          const codeTok = token as Tokens.Code;
          const rawLang = (codeTok.lang ?? "").trim().split(/\s+/)[0]?.toLowerCase() ?? "";
          let resolvedLang = rawLang;
          let highlightedHtml = "";

          if (rawLang && hljs.getLanguage(rawLang)) {
            highlightedHtml = hljs.highlight(codeTok.text, {
              language: rawLang,
            }).value;
          } else if (!rawLang && looksLikeShellCommand(codeTok.text)) {
            resolvedLang = "bash";
            highlightedHtml = hljs.highlight(codeTok.text, {
              language: "bash",
            }).value;
          } else {
            resolvedLang = rawLang || "text";
            highlightedHtml = normalizePdfText(codeTok.text)
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;");
          }

          const rawSpanLines = parseHljsHtmlToLines(highlightedHtml);
          const langLabel = resolvedLang.toUpperCase();
          const lineCountLabel = `${rawSpanLines.length} ${rawSpanLines.length === 1 ? "line" : "lines"}`;

          // Wrap long colored code lines cleanly inside maxCodeWidth
          doc.setFont("courier", "normal");
          doc.setFontSize(8.5);
          const maxCodeW = CONTENT_WIDTH - indent - 26;
          const wrappedLines: HljsSpan[][] = [];

          for (const spanLine of rawSpanLines) {
            if (spanLine.length === 0) {
              wrappedLines.push([]);
              continue;
            }
            let currentLine: HljsSpan[] = [];
            let currentW = 0;

            for (const span of spanLine) {
              // Split span if needed on word/char boundary
              let remaining = span.text;
              while (remaining.length > 0) {
                const w = doc.getTextWidth(remaining);
                if (currentW + w <= maxCodeW) {
                  currentLine.push({ text: remaining, color: span.color });
                  currentW += w;
                  break;
                }
                // Find longest slice that fits on current line
                let cut = remaining.length;
                while (
                  cut > 1 &&
                  currentW + doc.getTextWidth(remaining.slice(0, cut)) > maxCodeW
                ) {
                  cut = Math.max(1, Math.floor(cut * 0.85));
                  while (
                    cut < remaining.length &&
                    currentW + doc.getTextWidth(remaining.slice(0, cut + 1)) <=
                      maxCodeW
                  ) {
                    cut += 1;
                  }
                }
                if (currentLine.length > 0 && currentW + doc.getTextWidth(remaining.slice(0, 1)) > maxCodeW) {
                  wrappedLines.push(currentLine);
                  currentLine = [];
                  currentW = 0;
                  continue;
                }
                currentLine.push({
                  text: remaining.slice(0, cut),
                  color: span.color,
                });
                remaining = remaining.slice(cut);
                if (remaining.length > 0) {
                  wrappedLines.push(currentLine);
                  currentLine = [];
                  currentW = 0;
                } else {
                  currentW += doc.getTextWidth(currentLine[currentLine.length - 1].text);
                }
              }
            }
            wrappedLines.push(currentLine);
          }

          const lineHeight = 12.8;
          const headerHeight = 22;

          let lineIdx = 0;
          while (lineIdx < wrappedLines.length) {
            const isFirstChunk = lineIdx === 0;
            const topHeader = isFirstChunk ? headerHeight : 10;
            const available = PAGE_HEIGHT - MARGIN_BOTTOM - y;
            const minNeeded = topHeader + lineHeight + 14;
            if (available < minNeeded) {
              doc.addPage();
              y = MARGIN_TOP;
            }
            const maxLinesHere = Math.max(
              1,
              Math.floor(
                (PAGE_HEIGHT - MARGIN_BOTTOM - y - topHeader - 12) / lineHeight,
              ),
            );
            const slice = wrappedLines.slice(lineIdx, lineIdx + maxLinesHere);
            const blockH = topHeader + slice.length * lineHeight + 12;

            // Main dark body
            doc.setFillColor(COLOR_DARK_BG[0], COLOR_DARK_BG[1], COLOR_DARK_BG[2]);
            doc.roundedRect(
              MARGIN_X + indent,
              y,
              CONTENT_WIDTH - indent,
              blockH,
              6,
              6,
              "F",
            );

            let cursorY = y;
            if (isFirstChunk) {
              // Window titlebar
              doc.setFillColor(
                COLOR_DARK_HEADER[0],
                COLOR_DARK_HEADER[1],
                COLOR_DARK_HEADER[2],
              );
              doc.roundedRect(
                MARGIN_X + indent,
                y,
                CONTENT_WIDTH - indent,
                headerHeight,
                6,
                6,
                "F",
              );
              // Square off bottom edge of header bar
              doc.rect(
                MARGIN_X + indent,
                y + headerHeight - 6,
                CONTENT_WIDTH - indent,
                6,
                "F",
              );
              doc.setDrawColor(42, 47, 60);
              doc.setLineWidth(0.5);
              doc.line(
                MARGIN_X + indent,
                y + headerHeight,
                PAGE_WIDTH - MARGIN_X,
                y + headerHeight,
              );

              // macOS window dots
              const dotY = y + 11;
              doc.setFillColor(255, 95, 86);
              doc.circle(MARGIN_X + indent + 13, dotY, 2.8, "F");
              doc.setFillColor(255, 189, 46);
              doc.circle(MARGIN_X + indent + 23, dotY, 2.8, "F");
              doc.setFillColor(39, 201, 63);
              doc.circle(MARGIN_X + indent + 33, dotY, 2.8, "F");

              // Language label & line count
              doc.setFont("courier", "bold");
              doc.setFontSize(7.5);
              doc.setTextColor(180, 190, 208);
              doc.text(langLabel, MARGIN_X + indent + 45, y + 13.5);

              doc.setFont("courier", "normal");
              doc.setFontSize(7);
              doc.setTextColor(115, 125, 145);
              doc.text(lineCountLabel, PAGE_WIDTH - MARGIN_X - 12, y + 13.5, {
                align: "right",
              });

              cursorY += headerHeight + 8;
            } else {
              cursorY += 10;
            }

            doc.setFont("courier", "normal");
            doc.setFontSize(8.5);
            for (const cLine of slice) {
              let cx = MARGIN_X + indent + 13;
              const baselineY = cursorY + lineHeight - 3.5;
              for (const span of cLine) {
                doc.setTextColor(span.color[0], span.color[1], span.color[2]);
                doc.text(span.text, cx, baselineY);
                cx += doc.getTextWidth(span.text);
              }
              cursorY += lineHeight;
            }

            y += blockH + (lineIdx + maxLinesHere < wrappedLines.length ? 6 : 12);
            lineIdx += slice.length;
          }
          break;
        }

        case "list": {
          const listTok = token as Tokens.List;
          const startNum = typeof listTok.start === "number" ? listTok.start : 1;
          listTok.items.forEach((item, index) => {
            ensureSpace(16);
            const markerX = MARGIN_X + indent + 5;
            if (listTok.ordered) {
              doc.setFont("helvetica", "bold");
              doc.setFontSize(9.5);
              doc.setTextColor(COLOR_ACCENT[0], COLOR_ACCENT[1], COLOR_ACCENT[2]);
              doc.text(`${startNum + index}.`, markerX, y);
            } else if (item.task) {
              doc.setFont("courier", "bold");
              doc.setFontSize(9.5);
              doc.setTextColor(
                item.checked ? 16 : COLOR_MUTED[0],
                item.checked ? 185 : COLOR_MUTED[1],
                item.checked ? 129 : COLOR_MUTED[2],
              );
              doc.text(item.checked ? "[x]" : "[ ]", markerX - 2, y);
            } else {
              doc.setFillColor(COLOR_ACCENT[0], COLOR_ACCENT[1], COLOR_ACCENT[2]);
              doc.circle(markerX + 2, y - 3.2, 2.1, "F");
            }

            const itemTokens = item.tokens ?? [];
            const markerOffset = item.task ? 24 : 18;
            for (const sub of itemTokens) {
              if (sub.type === "text") {
                const segs = flattenInlineTokens(
                  (sub as Tokens.Text).tokens ?? [sub],
                );
                drawInlineSegments(segs, {
                  x: MARGIN_X + indent + markerOffset,
                  maxWidth: CONTENT_WIDTH - indent - markerOffset,
                  fontSize: 10.2,
                  lineHeight: 15.8,
                });
                y += 3;
              } else if (sub.type === "paragraph") {
                const segs = flattenInlineTokens((sub as Tokens.Paragraph).tokens);
                drawInlineSegments(segs, {
                  x: MARGIN_X + indent + markerOffset,
                  maxWidth: CONTENT_WIDTH - indent - markerOffset,
                  fontSize: 10.2,
                  lineHeight: 15.8,
                });
                y += 3;
              } else if (sub.type === "list") {
                renderTokens([sub], indent + 18);
              }
            }
          });
          y += 7;
          break;
        }

        case "table": {
          const tableTok = token as Tokens.Table;
          const colCount = Math.max(1, tableTok.header.length);
          const colWidth = (CONTENT_WIDTH - indent) / colCount;
          const allRows = [
            { cells: tableTok.header, isHeader: true },
            ...tableTok.rows.map((cells) => ({ cells, isHeader: false })),
          ];

          allRows.forEach((row, rIdx) => {
            doc.setFont("helvetica", row.isHeader ? "bold" : "normal");
            doc.setFontSize(9);
            const cellLines = row.cells.map((cell) => {
              const txt = flattenInlineTokens(cell.tokens)
                .map((s) => s.text)
                .join("");
              return doc.splitTextToSize(txt, colWidth - 14) as string[];
            });
            const maxLines = Math.max(1, ...cellLines.map((l) => l.length));
            const rowHeight = maxLines * 13 + 12;
            ensureSpace(rowHeight);

            if (row.isHeader) {
              doc.setFillColor(
                COLOR_DARK_BG[0],
                COLOR_DARK_BG[1],
                COLOR_DARK_BG[2],
              );
              doc.rect(
                MARGIN_X + indent,
                y,
                CONTENT_WIDTH - indent,
                rowHeight,
                "F",
              );
            } else if (rIdx % 2 === 0) {
              doc.setFillColor(248, 250, 252);
              doc.rect(
                MARGIN_X + indent,
                y,
                CONTENT_WIDTH - indent,
                rowHeight,
                "F",
              );
            }

            doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
            doc.setLineWidth(0.5);
            row.cells.forEach((_cell, colIdx) => {
              const cellX = MARGIN_X + indent + colIdx * colWidth;
              doc.rect(cellX, y, colWidth, rowHeight, "S");
              if (row.isHeader) {
                doc.setTextColor(248, 250, 252);
              } else {
                doc.setTextColor(COLOR_BODY[0], COLOR_BODY[1], COLOR_BODY[2]);
              }
              cellLines[colIdx].forEach((line, lineIdx) => {
                doc.text(line, cellX + 7, y + 15 + lineIdx * 13);
              });
            });

            y += rowHeight;
          });
          y += 12;
          break;
        }

        case "hr": {
          ensureSpace(24);
          y += 8;
          const midX = PAGE_WIDTH / 2;
          doc.setFillColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
          doc.circle(midX - 10, y, 1.5, "F");
          doc.circle(midX, y, 1.5, "F");
          doc.circle(midX + 10, y, 1.5, "F");
          y += 16;
          break;
        }

        default: {
          if (
            "text" in token &&
            typeof token.text === "string" &&
            token.text.trim()
          ) {
            drawInlineSegments([{ text: normalizePdfText(token.text.trim()) }], {
              x: MARGIN_X + indent,
              maxWidth: CONTENT_WIDTH - indent,
              fontSize: 10.2,
              lineHeight: 16,
            });
            y += 7;
          }
          break;
        }
      }
    }
  };

  renderTokens(tokens);

  // ---------------------------------------------------------------------------
  // 3. Running Headers (Pages 2+) and Clickable Footers (All Pages)
  // ---------------------------------------------------------------------------
  const totalPages = doc.getNumberOfPages();
  const footerUrl = normalizePdfText(
    post.url || "https://latitibabu.com/blog",
  );
  const shortHeaderTitle =
    cleanTitle.length > 58 ? `${cleanTitle.slice(0, 55)}...` : cleanTitle;

  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);

    if (p > 1) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(COLOR_MUTED[0], COLOR_MUTED[1], COLOR_MUTED[2]);
      doc.text(shortHeaderTitle, MARGIN_X, 30);
      doc.setFont("helvetica", "bold");
      doc.text("LATI TIBABU  /  JOURNAL", PAGE_WIDTH - MARGIN_X, 30, {
        align: "right",
      });
      doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
      doc.setLineWidth(0.5);
      doc.line(MARGIN_X, 37, PAGE_WIDTH - MARGIN_X, 37);
    }

    doc.setDrawColor(COLOR_BORDER[0], COLOR_BORDER[1], COLOR_BORDER[2]);
    doc.setLineWidth(0.5);
    doc.line(
      MARGIN_X,
      PAGE_HEIGHT - 38,
      PAGE_WIDTH - MARGIN_X,
      PAGE_HEIGHT - 38,
    );

    doc.setFont("courier", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(COLOR_MUTED[0], COLOR_MUTED[1], COLOR_MUTED[2]);
    const linkWidth = Math.min(
      doc.getTextWidth(footerUrl),
      CONTENT_WIDTH - 80,
    );
    const displayFooterUrl =
      doc.getTextWidth(footerUrl) > CONTENT_WIDTH - 80
        ? `${footerUrl.slice(0, 62)}...`
        : footerUrl;
    doc.text(displayFooterUrl, MARGIN_X, PAGE_HEIGHT - 23);
    if (post.url) {
      doc.link(MARGIN_X, PAGE_HEIGHT - 32, linkWidth, 14, { url: post.url });
    }

    // Page pill on right
    const pageLabel = `Page ${p} of ${totalPages}`;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    const pillW = doc.getTextWidth(pageLabel) + 12;
    const pillX = PAGE_WIDTH - MARGIN_X - pillW;
    doc.setFillColor(242, 244, 248);
    doc.roundedRect(pillX, PAGE_HEIGHT - 32, pillW, 14, 3, 3, "F");
    doc.setTextColor(COLOR_INK[0], COLOR_INK[1], COLOR_INK[2]);
    doc.text(pageLabel, pillX + 6, PAGE_HEIGHT - 22.5);
  }

  const safeSlug =
    filenameSlug
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-|-$/g, "") || "article";
  doc.save(`${safeSlug}.pdf`);
}
