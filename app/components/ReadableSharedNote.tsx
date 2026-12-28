import { parse, type DefaultTreeAdapterTypes } from "parse5";
import { createElement, type ReactNode } from "react";
import type { Note } from "../lib/notesShared";

const contentTags = new Set([
  "a", "abbr", "article", "aside", "b", "blockquote", "br", "caption", "cite", "code", "dd", "del",
  "div", "dl", "dt", "em", "figcaption", "figure", "footer", "h2", "h3", "h4", "h5", "h6",
  "header", "hr", "i", "kbd", "li", "mark", "ol", "p", "pre", "q", "s", "section", "small",
  "span", "strong", "sub", "sup", "table", "tbody", "td", "th", "thead", "tfoot", "time", "tr", "ul",
]);
const ignoredTags = new Set([
  "audio", "button", "canvas", "embed", "iframe", "input", "math", "noscript", "object",
  "script", "select", "style", "svg", "template", "textarea", "video",
]);
const validId = /^[\w.:-]+$/;

function pageLink(href: string) {
  if (href.startsWith("#") && validId.test(href.slice(1))) return `#note-text-${href.slice(1)}`;
  try {
    const url = new URL(href);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    return undefined;
  }
}

// Rebuild the readable document from an allowlist. Authored markup and attributes
// never enter the host page directly.
function renderContent(nodes: DefaultTreeAdapterTypes.ChildNode[], depth = 0): ReactNode {
  if (depth >= 128) return null;
  return nodes.map((node, key) => {
    if ("value" in node) return node.value;
    if (!("tagName" in node)) return null;
    const attribute = (name: string) => node.attrs.find((attr) => attr.name === name)?.value;
    if (ignoredTags.has(node.tagName) || attribute("hidden") !== undefined) return null;
    if (node.tagName === "img") return attribute("alt");

    const children = renderContent(node.childNodes, depth + 1);
    const tag = node.tagName === "h1" ? "h2" : node.tagName === "details" ? "div" : node.tagName === "summary" ? "p" : node.tagName;
    if (!contentTags.has(tag)) return children;
    const id = attribute("id");
    const href = tag === "a" ? pageLink(attribute("href") ?? "") : undefined;
    const props = { key, id: id && validId.test(id) ? `note-text-${id}` : undefined, href };
    if (tag === "br" || tag === "hr") return createElement(tag, props);
    return createElement(tag === "a" && !href ? "span" : tag, props, children);
  });
}

export default function ReadableSharedNote({ note, interactiveUrl }: { note: Note; interactiveUrl: string }) {
  const document = parse(note.content);
  const html = document.childNodes.find((node): node is DefaultTreeAdapterTypes.Element => "tagName" in node && node.tagName === "html");
  const body = html?.childNodes.find((node): node is DefaultTreeAdapterTypes.Element => "tagName" in node && node.tagName === "body");

  return (
    <article className="mx-auto max-w-[820px] px-6 py-12">
      <header className="mb-8 border-b border-[var(--color-surface-border)] pb-6">
        <h1 className="font-heading text-3xl font-bold sm:text-4xl">{note.title}</h1>
        <a className="mt-4 inline-block font-semibold text-[var(--portfolio-indigo-text)] underline" href={interactiveUrl}>
          Open interactive version
        </a>
      </header>
      <div className="blog-prose blog-prose-article">{renderContent(body?.childNodes ?? [])}</div>
    </article>
  );
}
