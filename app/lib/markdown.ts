import hljs from "highlight.js";
import { Marked, type Tokens } from "marked";

export type TocHeading = {
  id: string;
  text: string;
  level: 2 | 3;
};

type RenderMarkdownOptions = {
  stripTitle?: string;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const sanitizeUrl = (url: string | null | undefined): string => {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return "#";
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return "#";
  return trimmed;
};

const slugifyHeading = (value: string) =>
  value
    .toLowerCase()
    .replace(/<[^>]*>/g, "")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-") || "section";

const stripTags = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();

const normalizeComparable = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const stripLeadingDuplicateHeading = (markdown: string, title?: string): string => {
  if (!title) return markdown;
  const trimmed = markdown.trimStart();
  const h1Match = trimmed.match(/^#\s+([^\n]+)(?:\n+|$)/);
  if (!h1Match) return markdown;

  const headingNorm = normalizeComparable(h1Match[1]);
  const titleNorm = normalizeComparable(title);
  if (
    headingNorm &&
    titleNorm &&
    (headingNorm === titleNorm ||
      headingNorm.startsWith(titleNorm) ||
      titleNorm.startsWith(headingNorm))
  ) {
    return trimmed.slice(h1Match[0].length).trimStart();
  }
  return markdown;
};

const looksLikeShellCommand = (text: string) =>
  /^(?:\$\s+|sudo\s+|apt(?:-get)?\s+|npm\s+|npx\s+|pnpm\s+|yarn\s+|git\s+|curl\s+|docker\s+|kubectl\s+|ls\b|cd\s+|mkdir\s+|chmod\s+|modprobe\s+|qemu-nbd\s+|lsblk\b|mount\s+|umount\s+|find\s+|grep\s+|cat\s+|echo\s+)/m.test(
    text.trim(),
  );

type CalloutKind = "note" | "tip" | "important" | "warning" | "caution";

const CALLOUT_META: Record<CalloutKind, { label: string; iconSvg: string }> = {
  note: {
    label: "Note",
    iconSvg:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
  },
  tip: {
    label: "Tip",
    iconSvg:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>',
  },
  important: {
    label: "Important",
    iconSvg:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>',
  },
  warning: {
    label: "Warning",
    iconSvg:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  },
  caution: {
    label: "Caution",
    iconSvg:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>',
  },
};

export function renderRichMarkdown(
  markdown: string,
  options: RenderMarkdownOptions = {},
): {
  html: string;
  headings: TocHeading[];
} {
  const headings: TocHeading[] = [];
  const slugCounts = new Map<string, number>();

  const preparedMarkdown = stripLeadingDuplicateHeading(
    markdown ?? "",
    options.stripTitle,
  );

  const instance = new Marked({
    gfm: true,
    breaks: false,
  });

  const renderer = new instance.Renderer();

  renderer.heading = function ({ tokens, depth }: Tokens.Heading) {
    const innerHtml = this.parser.parseInline(tokens);
    const plainText = stripTags(innerHtml);
    const base = slugifyHeading(plainText);
    const seen = slugCounts.get(base) ?? 0;
    slugCounts.set(base, seen + 1);
    const id = seen === 0 ? base : `${base}-${seen + 1}`;

    if (depth === 2 || depth === 3) {
      headings.push({ id, text: plainText, level: depth });
    }

    return `<h${depth} id="${escapeHtml(id)}" class="md-heading"><a href="#${escapeHtml(id)}" class="md-heading-anchor" aria-label="Link to ${escapeHtml(plainText)}">#</a><span>${innerHtml}</span></h${depth}>\n`;
  };

  renderer.code = function ({ text, lang }: Tokens.Code) {
    const rawLang = (lang ?? "").trim().split(/\s+/)[0] ?? "";
    const normalizedLang = rawLang.toLowerCase();
    if (normalizedLang === "mermaid") {
      // Rendered client-side by BlogContent; the source stays readable as a fallback.
      return `<figure class="md-mermaid" data-mermaid-state="pending"><pre class="md-mermaid-source">${escapeHtml(text)}</pre></figure>\n`;
    }
    let highlighted = "";
    let resolvedLang = normalizedLang;

    if (normalizedLang && hljs.getLanguage(normalizedLang)) {
      highlighted = hljs.highlight(text, { language: normalizedLang }).value;
    } else if (!normalizedLang && looksLikeShellCommand(text)) {
      highlighted = hljs.highlight(text, { language: "bash" }).value;
      resolvedLang = "bash";
    } else {
      highlighted = escapeHtml(text);
      resolvedLang = normalizedLang || "text";
    }

    const displayLang = escapeHtml(resolvedLang);
    const lineCount = text.split("\n").length;

    return `<div class="md-code-block" data-lang="${displayLang}">
  <div class="md-code-header">
    <div class="md-code-meta">
      <span class="md-code-dots" aria-hidden="true"><span></span><span></span><span></span></span>
      <span class="md-code-lang">${displayLang}</span>
      <span class="md-code-lines">${lineCount} ${lineCount === 1 ? "line" : "lines"}</span>
    </div>
    <button type="button" class="md-copy-btn" data-copy-code="true" aria-label="Copy code snippet">Copy</button>
  </div>
  <pre><code class="hljs language-${displayLang}">${highlighted}</code></pre>
</div>\n`;
  };

  renderer.blockquote = function ({ tokens }: Tokens.Blockquote) {
    const bodyHtml = this.parser.parse(tokens);
    const calloutMatch = bodyHtml.match(
      /^\s*<p>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(?:<br\s*\/?>|\n)?([\s\S]*?)<\/p>([\s\S]*)$/i,
    );

    if (calloutMatch) {
      const kind = calloutMatch[1].toLowerCase() as CalloutKind;
      const firstParaRemainder = calloutMatch[2].trim();
      const rest = calloutMatch[3] ?? "";
      const meta = CALLOUT_META[kind];
      const inner = `${firstParaRemainder ? `<p>${firstParaRemainder}</p>` : ""}${rest}`;

      return `<aside class="md-callout md-callout-${kind}" role="note">
  <div class="md-callout-title">
    <span class="md-callout-icon" aria-hidden="true">${meta.iconSvg}</span>
    <span>${meta.label}</span>
  </div>
  <div class="md-callout-body">${inner}</div>
</aside>\n`;
    }

    return `<blockquote class="md-quote">${bodyHtml}</blockquote>\n`;
  };

  renderer.image = function ({ href, title, text }: Tokens.Image) {
    const safeHref = escapeHtml(sanitizeUrl(href));
    const safeAlt = escapeHtml(text ?? "");
    const caption = (title ?? text ?? "").trim();

    return `<figure class="md-figure">
  <img src="${safeHref}" alt="${safeAlt}" loading="lazy" data-zoomable="true" />
  ${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ""}
</figure>`;
  };

  renderer.link = function ({ href, title, tokens }: Tokens.Link) {
    const safeHref = sanitizeUrl(href);
    const label = this.parser.parseInline(tokens);
    const isExternal = /^https?:\/\//i.test(safeHref);
    const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";

    if (isExternal) {
      return `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" class="md-link-external"${titleAttr}>${label}<span aria-hidden="true" class="md-external-arrow">↗</span></a>`;
    }

    return `<a href="${escapeHtml(safeHref)}"${titleAttr}>${label}</a>`;
  };

  renderer.table = function (token: Tokens.Table) {
    let header = "";
    let body = "";

    const headerCells = token.header
      .map((cell) => this.tablecell(cell))
      .join("");
    header = `<thead><tr>${headerCells}</tr></thead>`;

    const bodyRows = token.rows
      .map((row) => {
        const cells = row.map((cell) => this.tablecell(cell)).join("");
        return `<tr>${cells}</tr>`;
      })
      .join("");
    if (bodyRows) {
      body = `<tbody>${bodyRows}</tbody>`;
    }

    return `<div class="md-table-wrap"><table>${header}${body}</table></div>\n`;
  };

  renderer.hr = function () {
    return `<hr class="md-divider" />\n`;
  };

  instance.use({ renderer });

  const html = instance.parse(preparedMarkdown, { async: false }) as string;
  return { html, headings };
}
