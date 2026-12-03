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

const PAGE_WIDTH = 595.28; // A4 pt
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 48;
const MARGIN_TOP = 56;
const MARGIN_BOTTOM = 56;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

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

const normalizePdfText = (value: string): string =>
  value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, "--")
    .replace(/\u2013/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2197/g, "->")
    .replace(/\u00A0/g, " ");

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
        out.push({ text: normalizePdfText((token as Tokens.Escape).text), ...state });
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
        const inner = flattenInlineTokens(linkTok.tokens, state);
        out.push(...inner);
        break;
      }
      case "image": {
        const imgTok = token as Tokens.Image;
        if (imgTok.text) {
          out.push({ text: `[Image: ${normalizePdfText(imgTok.text)}]`, italic: true });
        }
        break;
      }
      case "del":
        out.push(
          ...flattenInlineTokens((token as Tokens.Del).tokens, state),
        );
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

async function loadImageAsDataUrl(
  src: string,
): Promise<{ dataUrl: string; format: "PNG" | "JPEG" } | null> {
  if (!src || src.includes("placehold.co")) return null;
  try {
    const resolved = src.startsWith("/")
      ? `${window.location.origin}${src}`
      : src;
    const response = await fetch(resolved, { mode: "cors" });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) return null;

    // Normalize WEBP/AVIF/SVG via offscreen canvas to JPEG so jsPDF always accepts it.
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = "anonymous";
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objectUrl;
      });

      const maxWidth = 1200;
      const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return {
        dataUrl: canvas.toDataURL("image/jpeg", 0.88),
        format: "JPEG",
      };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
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

  let y = MARGIN_TOP;

  const ensureSpace = (needed: number) => {
    if (y + needed > PAGE_HEIGHT - MARGIN_BOTTOM) {
      doc.addPage();
      y = MARGIN_TOP;
    }
  };

  const setFontStyle = (seg: InlineSegment) => {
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

  const drawInlineSegments = (
    segments: InlineSegment[],
    options: {
      x: number;
      maxWidth: number;
      fontSize: number;
      lineHeight: number;
      color?: [number, number, number];
    },
  ) => {
    const {
      x,
      maxWidth,
      fontSize,
      lineHeight,
      color = [52, 56, 65],
    } = options;
    doc.setFontSize(fontSize);

    // Tokenize segments into words while preserving whitespace and newlines.
    type Word = {
      text: string;
      bold?: boolean;
      italic?: boolean;
      code?: boolean;
      newline?: boolean;
    };
    const words: Word[] = [];
    for (const seg of segments) {
      const parts = seg.text.split(/(\n|\s+)/);
      for (const part of parts) {
        if (!part) continue;
        if (part === "\n") {
          words.push({ text: "", newline: true });
        } else {
          words.push({
            text: part,
            bold: seg.bold,
            italic: seg.italic,
            code: seg.code,
          });
        }
      }
    }

    const lines: Word[][] = [[]];
    let currentLineWidth = 0;

    for (const word of words) {
      if (word.newline) {
        lines.push([]);
        currentLineWidth = 0;
        continue;
      }

      setFontStyle(word);
      const wordFontSize = word.code ? fontSize * 0.9 : fontSize;
      doc.setFontSize(wordFontSize);
      const w = doc.getTextWidth(word.text);

      const isSpace = /^\s+$/.test(word.text);
      if (
        lines[lines.length - 1].length > 0 &&
        !isSpace &&
        currentLineWidth + w > maxWidth
      ) {
        lines.push([word]);
        currentLineWidth = w;
      } else {
        if (lines[lines.length - 1].length === 0 && isSpace) {
          continue;
        }
        lines[lines.length - 1].push(word);
        currentLineWidth += w;
      }
    }

    for (const line of lines) {
      ensureSpace(lineHeight);
      let cursorX = x;
      for (const word of line) {
        setFontStyle(word);
        const wordFontSize = word.code ? fontSize * 0.9 : fontSize;
        doc.setFontSize(wordFontSize);
        const w = doc.getTextWidth(word.text);

        if (word.code && word.text.trim()) {
          doc.setFillColor(240, 242, 246);
          doc.roundedRect(
            cursorX - 2,
            y - wordFontSize + 1,
            w + 4,
            wordFontSize + 3,
            2,
            2,
            "F",
          );
          doc.setTextColor(23, 23, 23);
        } else {
          doc.setTextColor(color[0], color[1], color[2]);
        }

        doc.text(word.text, cursorX, y);
        cursorX += w;
      }
      y += lineHeight;
    }
  };

  // Top editorial eyebrow
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 105, 115);
  doc.text("LATI TIBABU  ·  JOURNAL", MARGIN_X, y);
  y += 10;
  doc.setDrawColor(220, 223, 228);
  doc.setLineWidth(0.75);
  doc.line(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y);
  y += 24;

  // Tags
  if (post.tags?.length) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(85, 90, 100);
    doc.text(
      normalizePdfText(post.tags.map((t) => `#${t.toUpperCase()}`).join("   ")),
      MARGIN_X,
      y,
    );
    y += 18;
  }

  // Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(23);
  doc.setTextColor(20, 22, 26);
  const titleLines = doc.splitTextToSize(
    normalizePdfText(post.title),
    CONTENT_WIDTH,
  ) as string[];
  for (const line of titleLines) {
    ensureSpace(28);
    doc.text(line, MARGIN_X, y);
    y += 28;
  }
  y += 4;

  // Excerpt
  if (post.excerpt?.trim()) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11.5);
    doc.setTextColor(90, 95, 105);
    const excerptLines = doc.splitTextToSize(
      normalizePdfText(post.excerpt.trim()),
      CONTENT_WIDTH,
    ) as string[];
    for (const line of excerptLines) {
      ensureSpace(17);
      doc.text(line, MARGIN_X, y);
      y += 17;
    }
    y += 6;
  }

  // Metadata bar
  const metaParts = [
    post.authorName ? `By ${post.authorName}` : "By Lati Tibabu",
    post.publishedAt || "",
    post.readingTime ? `${post.readingTime} min read` : "",
  ].filter(Boolean);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(115, 120, 130);
  doc.text(normalizePdfText(metaParts.join("  ·  ")), MARGIN_X, y);
  y += 14;
  doc.setDrawColor(23, 23, 23);
  doc.setLineWidth(1);
  doc.line(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y);
  y += 20;

  // Optional cover image
  if (post.coverImage) {
    const img = await loadImageAsDataUrl(post.coverImage);
    if (img) {
      const imgHeight = Math.min(220, (CONTENT_WIDTH * 9) / 16);
      ensureSpace(imgHeight + 18);
      doc.addImage(
        img.dataUrl,
        img.format,
        MARGIN_X,
        y,
        CONTENT_WIDTH,
        imgHeight,
        undefined,
        "FAST",
      );
      y += imgHeight + 20;
    }
  }

  // Parse markdown or normalized HTML into tokens
  const markdownSource =
    post.contentFormat === "html"
      ? stripHtmlToText(post.content)
      : post.content;

  const tokens = marked.lexer(markdownSource, { gfm: true });

  const renderTokens = (tokenList: Token[], indent = 0) => {
    for (const token of tokenList) {
      switch (token.type) {
        case "space":
          break;

        case "heading": {
          const h = token as Tokens.Heading;
          const sizeMap: Record<number, number> = {
            1: 18,
            2: 15,
            3: 12.5,
            4: 11.5,
            5: 10.5,
            6: 10,
          };
          const fontSize = sizeMap[h.depth] ?? 11;
          const lineHeight = fontSize * 1.35;
          y += h.depth <= 2 ? 10 : 6;
          ensureSpace(lineHeight + 18);
          const segments = flattenInlineTokens(h.tokens, { bold: true });
          drawInlineSegments(segments, {
            x: MARGIN_X + indent,
            maxWidth: CONTENT_WIDTH - indent,
            fontSize,
            lineHeight,
            color: [20, 22, 26],
          });
          y += 5;
          break;
        }

        case "paragraph": {
          const p = token as Tokens.Paragraph;
          const segments = flattenInlineTokens(p.tokens);
          drawInlineSegments(segments, {
            x: MARGIN_X + indent,
            maxWidth: CONTENT_WIDTH - indent,
            fontSize: 10.5,
            lineHeight: 16.5,
            color: [52, 56, 65],
          });
          y += 8;
          break;
        }

        case "blockquote": {
          const bq = token as Tokens.Blockquote;
          const rawText = normalizePdfText(bq.text || "");
          const calloutMatch = rawText.match(
            /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*([\s\S]*)$/i,
          );
          const label = calloutMatch ? calloutMatch[1].toUpperCase() : "";
          const bodyText = calloutMatch ? calloutMatch[2].trim() : rawText.trim();

          doc.setFont("helvetica", "normal");
          doc.setFontSize(10);
          const innerWidth = CONTENT_WIDTH - indent - 24;
          const wrapped = doc.splitTextToSize(bodyText, innerWidth) as string[];
          const boxHeight =
            (label ? 16 : 0) + Math.max(1, wrapped.length) * 14.5 + 16;

          ensureSpace(Math.min(boxHeight, 120));
          const boxStartY = y;

          doc.setFillColor(246, 247, 250);
          doc.roundedRect(
            MARGIN_X + indent,
            boxStartY,
            CONTENT_WIDTH - indent,
            boxHeight,
            4,
            4,
            "F",
          );
          doc.setFillColor(23, 23, 23);
          doc.rect(MARGIN_X + indent, boxStartY, 3, boxHeight, "F");

          let innerY = boxStartY + 14;
          if (label) {
            doc.setFont("helvetica", "bold");
            doc.setFontSize(8.5);
            doc.setTextColor(23, 23, 23);
            doc.text(label, MARGIN_X + indent + 12, innerY);
            innerY += 15;
          }

          doc.setFont("helvetica", label ? "normal" : "italic");
          doc.setFontSize(10);
          doc.setTextColor(65, 70, 80);
          for (const line of wrapped) {
            doc.text(line, MARGIN_X + indent + 12, innerY);
            innerY += 14.5;
          }

          y = boxStartY + boxHeight + 10;
          break;
        }

        case "code": {
          const codeTok = token as Tokens.Code;
          const langLabel = (codeTok.lang || "code").toUpperCase();
          const codeLines = normalizePdfText(codeTok.text).split("\n");
          doc.setFont("courier", "normal");
          doc.setFontSize(8.5);

          const wrappedCodeLines: string[] = [];
          for (const line of codeLines) {
            const split = doc.splitTextToSize(
              line || " ",
              CONTENT_WIDTH - indent - 24,
            ) as string[];
            wrappedCodeLines.push(...split);
          }

          const lineHeight = 12;
          const headerHeight = 20;
          // Chunk large code blocks across pages safely
          let idx = 0;
          while (idx < wrappedCodeLines.length) {
            const available = PAGE_HEIGHT - MARGIN_BOTTOM - y;
            const minNeeded = headerHeight + lineHeight * 2 + 16;
            if (available < minNeeded) {
              doc.addPage();
              y = MARGIN_TOP;
            }
            const maxLines = Math.max(
              1,
              Math.floor(
                (PAGE_HEIGHT - MARGIN_BOTTOM - y - (idx === 0 ? headerHeight : 10) - 12) /
                  lineHeight,
              ),
            );
            const slice = wrappedCodeLines.slice(idx, idx + maxLines);
            const blockHeight =
              (idx === 0 ? headerHeight : 10) + slice.length * lineHeight + 10;

            doc.setFillColor(24, 26, 31);
            doc.roundedRect(
              MARGIN_X + indent,
              y,
              CONTENT_WIDTH - indent,
              blockHeight,
              4,
              4,
              "F",
            );

            let cursorY = y;
            if (idx === 0) {
              doc.setFont("helvetica", "bold");
              doc.setFontSize(7.5);
              doc.setTextColor(165, 175, 190);
              doc.text(langLabel, MARGIN_X + indent + 12, cursorY + 13);
              cursorY += headerHeight;
            } else {
              cursorY += 10;
            }

            doc.setFont("courier", "normal");
            doc.setFontSize(8.5);
            doc.setTextColor(236, 239, 244);
            for (const cLine of slice) {
              cursorY += lineHeight - 2;
              doc.text(cLine, MARGIN_X + indent + 12, cursorY);
              cursorY += 2;
            }

            y += blockHeight + (idx + maxLines < wrappedCodeLines.length ? 6 : 12);
            idx += slice.length;
          }
          break;
        }

        case "list": {
          const listTok = token as Tokens.List;
          const startNum = typeof listTok.start === "number" ? listTok.start : 1;
          listTok.items.forEach((item, index) => {
            const prefix = listTok.ordered
              ? `${startNum + index}.`
              : item.task
                ? item.checked
                  ? "[x]"
                  : "[ ]"
                : "•";

            ensureSpace(16);
            doc.setFont("helvetica", "bold");
            doc.setFontSize(10);
            doc.setTextColor(23, 23, 23);
            doc.text(prefix, MARGIN_X + indent + 4, y);

            // Render item's inline/block content indented
            const itemTokens = item.tokens ?? [];
            for (const sub of itemTokens) {
              if (sub.type === "text") {
                const segs = flattenInlineTokens((sub as Tokens.Text).tokens ?? [sub]);
                drawInlineSegments(segs, {
                  x: MARGIN_X + indent + 20,
                  maxWidth: CONTENT_WIDTH - indent - 20,
                  fontSize: 10.5,
                  lineHeight: 16,
                });
                y += 3;
              } else if (sub.type === "paragraph") {
                const segs = flattenInlineTokens((sub as Tokens.Paragraph).tokens);
                drawInlineSegments(segs, {
                  x: MARGIN_X + indent + 20,
                  maxWidth: CONTENT_WIDTH - indent - 20,
                  fontSize: 10.5,
                  lineHeight: 16,
                });
                y += 3;
              } else if (sub.type === "list") {
                renderTokens([sub], indent + 18);
              }
            }
          });
          y += 6;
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

          for (const row of allRows) {
            doc.setFont("helvetica", row.isHeader ? "bold" : "normal");
            doc.setFontSize(9);
            const cellLines = row.cells.map((cell) => {
              const txt = flattenInlineTokens(cell.tokens)
                .map((s) => s.text)
                .join("");
              return doc.splitTextToSize(txt, colWidth - 12) as string[];
            });
            const maxLines = Math.max(1, ...cellLines.map((l) => l.length));
            const rowHeight = maxLines * 13 + 10;
            ensureSpace(rowHeight);

            if (row.isHeader) {
              doc.setFillColor(242, 243, 247);
              doc.rect(
                MARGIN_X + indent,
                y,
                CONTENT_WIDTH - indent,
                rowHeight,
                "F",
              );
            }

            doc.setDrawColor(218, 222, 228);
            doc.setLineWidth(0.5);
            row.cells.forEach((_cell, colIdx) => {
              const cellX = MARGIN_X + indent + colIdx * colWidth;
              doc.rect(cellX, y, colWidth, rowHeight, "S");
              doc.setTextColor(
                row.isHeader ? 20 : 55,
                row.isHeader ? 22 : 60,
                row.isHeader ? 26 : 70,
              );
              cellLines[colIdx].forEach((line, lineIdx) => {
                doc.text(line, cellX + 6, y + 14 + lineIdx * 13);
              });
            });

            y += rowHeight;
          }
          y += 12;
          break;
        }

        case "hr": {
          ensureSpace(20);
          y += 6;
          doc.setDrawColor(210, 214, 220);
          doc.setLineWidth(0.75);
          doc.line(
            PAGE_WIDTH / 2 - 48,
            y,
            PAGE_WIDTH / 2 + 48,
            y,
          );
          y += 14;
          break;
        }

        default: {
          if ("text" in token && typeof token.text === "string" && token.text.trim()) {
            drawInlineSegments([{ text: normalizePdfText(token.text.trim()) }], {
              x: MARGIN_X + indent,
              maxWidth: CONTENT_WIDTH - indent,
              fontSize: 10.5,
              lineHeight: 16.5,
            });
            y += 8;
          }
          break;
        }
      }
    }
  };

  renderTokens(tokens);

  // Add running footer on all pages
  const totalPages = doc.getNumberOfPages();
  const footerText = normalizePdfText(
    post.url || "https://latitibabu.com/blog",
  );
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(225, 228, 232);
    doc.setLineWidth(0.5);
    doc.line(
      MARGIN_X,
      PAGE_HEIGHT - 38,
      PAGE_WIDTH - MARGIN_X,
      PAGE_HEIGHT - 38,
    );
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(130, 135, 145);
    doc.text(footerText, MARGIN_X, PAGE_HEIGHT - 24);
    doc.text(
      `Page ${p} of ${totalPages}`,
      PAGE_WIDTH - MARGIN_X,
      PAGE_HEIGHT - 24,
      { align: "right" },
    );
  }

  const safeSlug =
    filenameSlug
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-|-$/g, "") || "article";
  doc.save(`${safeSlug}.pdf`);
}

