import { parseNotePdfOptions, type NotePdfOptions } from "./noteSharing";

// Print a document in its own browsing context so the browser can paginate
// individual lines. Printing the outer page would slice the note iframe.
const printStyles = `
@media print {
  :root {
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  html, body {
    display: block !important;
    height: auto !important;
    min-height: 0 !important;
    overflow: visible !important;
    margin: 0;
  }
  body { overflow-wrap: anywhere; }
  body::before, body::after, .blog-toc, .md-copy-btn, .md-mermaid-controls,
  .md-heading-anchor, .print\\:hidden { display: none !important; }
  .note-print-page, .note-print-content { min-height: 0; padding: 0; }
  .note-print-page .blog-prose { font-size: 11.5pt; line-height: 1.65; }
  .note-print-page .md-mermaid svg { transform: none !important; }
  .note-print-page > article > header {
    padding: 0 0 5mm;
    margin-bottom: 6mm;
    border-bottom: 1px solid var(--color-surface-border);
    break-after: avoid;
  }
  .note-print-page .portfolio-eyebrow { margin-top: 0; }
  .note-print-page :is(.portfolio-title, .notes-reader-title) { font-size: 26pt; line-height: 1.15; }
  h1, h2, h3, h4, h5, h6, summary, caption, .md-code-header, .card-top {
    break-after: avoid;
    break-inside: avoid;
  }
  p, li, blockquote, pre, figure, tr, .callout, .md-callout, .md-code-block,
  .md-mermaid, .card, .panel, .article-cover, label {
    break-inside: avoid;
    orphans: 3;
    widows: 3;
  }
  pre, pre code {
    white-space: pre-wrap !important;
    overflow-wrap: anywhere !important;
  }
  pre, .md-code-block, .md-table-wrap, .table-wrap, .md-mermaid-viewport {
    overflow: visible !important;
    max-height: none !important;
  }
  table { min-width: 0 !important; max-width: 100%; width: 100%; }
  th, td {
    white-space: normal !important;
    overflow-wrap: anywhere;
    padding-inline: .55em;
  }
  tr:not(:has(> :nth-child(7))) > :is(th, td) { min-width: 10ch; }
  thead { display: table-header-group; }
  img, canvas, svg, video {
    max-width: 100%;
    max-height: 80vh;
    object-fit: contain;
    break-inside: avoid;
  }
  * { animation: none !important; transition: none !important; }
}`;

function pageStyles(input?: NotePdfOptions) {
  const { margins, paperSize, orientation, pageNumbers } = parseNotePdfOptions(input);
  const margin = {
    document: "",
    standard: "16mm 15mm 18mm",
    narrow: "10mm",
    wide: "24mm",
    none: pageNumbers ? "0 0 8mm" : "0",
  }[margins];
  const size = [paperSize, orientation].filter((value) => value !== "auto").join(" ");

  return `
@page {
  ${margin && `margin: ${margin};`}
  ${size && `size: ${size};`}
  ${pageNumbers ? `@bottom-right {
    content: counter(page) " / " counter(pages);
    font: 9pt system-ui, sans-serif;
    color: #737373;
    ${margins === "none" ? "padding-right: 3mm;" : ""}
  }` : ""}
}`;
}

function snapshotHtml(frame: HTMLIFrameElement): Promise<string> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = window.setTimeout(() => {
      channel.port1.close();
      reject(new Error("Note preview unavailable"));
    }, 10000);
    channel.port1.onmessage = ({ data }) => {
      clearTimeout(timeout);
      channel.port1.close();
      if (typeof data === "string") resolve(data);
      else reject(new Error("Could not capture the rendered note"));
    };
    frame.contentWindow?.postMessage({ type: "note-print" }, "*", [channel.port2]);
  });
}

function snapshotMarkdown(page: HTMLElement) {
  const root = document.documentElement.cloneNode(false) as HTMLElement;
  root.dataset.theme = "light";
  const head = document.createElement("head");
  for (const style of document.querySelectorAll('style, link[rel="stylesheet"]')) {
    head.append(style.cloneNode(true));
  }
  const body = document.body.cloneNode(false) as HTMLElement;
  const copy = page.cloneNode(true) as HTMLElement;
  copy.querySelectorAll(".print\\:hidden, script, .blog-toc, .md-heading-anchor").forEach(node => node.remove());
  body.append(copy);
  root.append(head, body);
  return root.outerHTML;
}

export async function printNote(page: HTMLElement, slug: string, isHtml: boolean, options?: NotePdfOptions) {
  const preview = page.querySelector<HTMLIFrameElement>("iframe[data-note-ready]");
  if (isHtml && !preview) throw new Error("Note is still loading");
  if (page.querySelector('[data-mermaid-state="pending"]')) throw new Error("Diagram is still loading");
  const markup = preview ? await snapshotHtml(preview) : snapshotMarkdown(page);

  // Never insert note markup into the app DOM. The temporary frame allows the
  // parent to request printing, but cannot execute scripts or submit forms.
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-same-origin allow-modals");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:820px;height:1000px;border:0";
  frame.referrerPolicy = "no-referrer";
  const loaded = new Promise<void>((resolve, reject) => {
    frame.onload = () => resolve();
    frame.onerror = () => reject(new Error("Print preview failed"));
  });
  frame.srcdoc = `<!doctype html><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'; connect-src 'none'">
    <meta name="referrer" content="no-referrer">${markup}`;
  document.body.append(frame);
  const oldTitle = document.title;
  let cleanupTimer: number | undefined;
  const cleanup = () => {
    clearTimeout(cleanupTimer);
    frame.remove();
  };
  try {
    await loaded;
    const doc = frame.contentDocument;
    if (!doc || !frame.contentWindow) throw new Error("Print preview unavailable");
    if (isHtml) {
      const heading = page.querySelector("h1");
      const cover = page.querySelector<HTMLImageElement>(".article-cover img");
      if (cover) {
        const image = doc.createElement("img");
        image.src = cover.currentSrc || cover.src;
        image.alt = cover.alt;
        image.style.cssText = "width:100%;height:auto;margin-bottom:1rem;border-radius:12px";
        doc.body.prepend(image);
      }
      if (heading && !doc.body.querySelector("h1")) {
        const title = doc.createElement("h1");
        title.textContent = heading.textContent;
        doc.body.prepend(title);
      }
    }
    const style = doc.createElement("style");
    style.textContent = pageStyles(options) + printStyles;
    doc.head.append(style);
    doc.title = slug;
    for (const link of doc.querySelectorAll("a[href]")) {
      if (!/^(https?:\/\/|mailto:)/i.test(link.getAttribute("href") || "")) link.removeAttribute("href");
    }
    await Promise.all(Array.from(doc.images, async image => {
      image.loading = "eager";
      await image.decode().catch(() => undefined);
    }));
    await doc.fonts.ready;
    document.title = slug;
    // Some browsers return from print() before closing the dialog.
    frame.contentWindow.addEventListener("afterprint", cleanup, { once: true });
    cleanupTimer = window.setTimeout(cleanup, 300000);
    frame.contentWindow.print();
  } catch (error) {
    cleanup();
    throw error;
  } finally {
    document.title = oldTitle;
  }
}
