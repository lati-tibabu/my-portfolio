export type ProductPageMode = "structured" | "html";

export const MAX_PRODUCT_HTML_BYTES = 5 * 1024 * 1024;
export const PRODUCT_MEDIA_FOLDER = "products";

export const PRODUCT_HTML_GUIDELINES = [
  "Authoring contained single-HTML product pages (supported HTML, CSS & JS):",
  "- Document & sizing: Write a complete, self-contained HTML5 document starting with <!DOCTYPE html> (max 5 MiB). It renders inside a full-width, opaque-origin sandboxed iframe taking the entire space between the sticky 64px site header and footer (or the full viewport edge-to-edge when `showSiteChrome: false` hides the site header, footer, and grain overlay). The frame auto-resizes vertically (up to 40,000px) via ResizeObserver, MutationObserver, load, and document.fonts.ready — avoid nested vertical scrollbars and rigid height: 100vh loops (prefer content-driven heights so accordions/tabs shrink cleanly).",
  "- Full style ownership: Only `:where(html, body) { margin: 0; padding: 0; }` is injected (zero specificity). No site typography, button, table, or form resets override your styles. You own the full layout, palette, CSS Grid/Flexbox, custom properties, @keyframes, inline <svg>, and fonts (load Google Fonts via <link> or use system stacks).",
  "- Responsive design: Design fluidly from 360px mobile to 1440px+ desktop using clamp(), responsive grids, and media queries. Prevent horizontal overflow.",
  "- Supported theme reactivity (mandatory): The host sets `data-theme=\"light\"` or `data-theme=\"dark\"` and `color-scheme` on <html> BEFORE your markup paints, and updates them live whenever the visitor clicks the header theme toggle. Avoid fixed single-theme palettes, separate in-page theme toggles, or prefers-color-scheme-only overrides.",
  "- Three supported theming approaches: (1) Define your own light/dark palettes with `:root` and `:root[data-theme=\"dark\"]` (or `[data-theme=\"light\"]` / `[data-theme=\"dark\"]`); (2) Use native CSS `light-dark(lightColor, darkColor)`; (3) Reuse mirrored host tokens: `--color-background`, `--color-on-background`, `--color-surface`, `--color-surface-dim`, `--color-surface-bright`, `--color-surface-container-lowest`, `--color-surface-container-low`, `--color-surface-container`, `--color-surface-container-high`, `--color-surface-container-highest`, `--color-on-surface`, `--color-on-surface-variant`, `--color-surface-border`, `--color-outline`, `--color-outline-variant`, `--color-primary`, `--color-on-primary`, `--color-secondary`, `--color-on-secondary`, `--color-electric-blue`, `--color-success-teal`, `--color-error`, `--color-on-error`, `--portfolio-indigo-text`, `--portfolio-accent`, `--portfolio-accent-ink`, `--deck-bg`, `--deck-card`, `--deck-art`, `--deck-line`, `--deck-ink`, `--deck-muted`, `--deck-shadow`.",
  "- Theme-aware JavaScript: For canvas, charts, or dynamic SVG colors, listen to `window.addEventListener(\"themechange\", (e) => { /* e.detail.theme is 'light' | 'dark'; e.detail.vars has current tokens */ })` or observe `data-theme` on `document.documentElement`.",
  "- Images & media: Never use relative local image paths. First save a draft product (`isDraft: true`), then upload images linked to that product's `productId` or `productSlug` using `upload_product_image` / `upload_product_images` (or `POST /api/marketplace/images`, supporting PNG, JPEG, GIF, WebP, AVIF), and embed the returned permanent HTTPS `imageUrl` in `<img src=\"...\">` or CSS `url(...)`.",
  "- Downloadable product files: To attach APKs, ZIPs, PDFs, or other downloads to the product page, upload them linked to the saved product via `upload_product_file` (or `POST /api/marketplace/files`, up to 50 MiB). Use the returned `downloadUrl` in `<a href=\"...\" download>` (the sandbox includes `allow-downloads`).",
  "- Links & navigation: External links (https://, mailto:) open in a new tab automatically (`<base target=\"_blank\">`). Same-page anchor links like `<a href=\"#pricing\">` are intercepted and smoothly scroll the host window with the 64px sticky header offset applied automatically.",
  "- Interactivity & sandbox restrictions: Inline scripts, tabs, accordions, pricing toggles, carousels, calculators, canvas, and modals are supported. Allowed sandbox capabilities: `allow-scripts allow-popups allow-popups-to-escape-sandbox allow-downloads`. Blocked by CSP: `<object>`/`<embed>` (`object-src 'none'`), nested `<iframe>` (`frame-src 'none'`), and native `<form>` submission (`form-action 'none'` — handle interactions in JS or link to external URLs). The frame has an opaque origin (no access to parent DOM, cookies, or session); guard any `localStorage` calls in try/catch.",
  "- Accessibility & polish: Keep readable contrast in both light and dark modes, visible `:focus-visible` outlines, descriptive `alt` text on images, semantic headings (`<h1>`–`<h3>`), and proper `lang` attribute on `<html>`.",
].join("\n");

export function normalizeProductPageMode(
  pageMode: string | null | undefined,
  customHtml: string | null | undefined,
): ProductPageMode {
  return pageMode === "html" && Boolean(customHtml?.trim()) ? "html" : "structured";
}

export function validateProductHtml(html: string): string {
  if (!html || !html.trim()) {
    throw new Error("Product HTML cannot be empty.");
  }
  const bytes = new TextEncoder().encode(html).byteLength;
  if (bytes > MAX_PRODUCT_HTML_BYTES) {
    throw new Error("Product HTML must be 5 MiB or smaller.");
  }
  return html;
}

export function sanitizeProductFolderSlug(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
}
