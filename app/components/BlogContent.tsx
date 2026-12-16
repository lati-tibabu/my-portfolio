"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { renderRichMarkdown } from "../lib/markdown";
import { addMermaidViewport } from "../lib/mermaidViewport";
import RichHtml from "./RichHtml";

type BlogContentProps = {
  content: string;
  format: "html" | "md";
  variant?: "default" | "article";
  showToc?: boolean;
  articleTitle?: string;
};

type LightboxImage = {
  src: string;
  alt: string;
};

export default function BlogContent({
  content,
  format,
  variant = "article",
  showToc = true,
  articleTitle,
}: BlogContentProps) {
  const proseRef = useRef<HTMLDivElement | null>(null);
  const renderedMarkdown = useMemo(() => {
    if (format !== "md") {
      return null;
    }
    return renderRichMarkdown(content, { stripTitle: articleTitle });
  }, [content, format, articleTitle]);

  const markdownHtml = renderedMarkdown?.html;
  // Preserve the DOM that Mermaid and the other Markdown enhancements update.
  const proseHtml = useMemo(() => ({ __html: markdownHtml ?? "" }), [markdownHtml]);

  const headingCount = renderedMarkdown?.headings.length ?? 0;
  const [tocOpen, setTocOpen] = useState(() => headingCount <= 6);
  const [activeHeadingId, setActiveHeadingId] = useState<string>("");
  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);

  useEffect(() => {
    setTocOpen(headingCount <= 6);
  }, [headingCount]);

  useEffect(() => {
    const container = proseRef.current;
    if (!container || format !== "md") return;

    const handleClick = async (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const copyBtn = target.closest<HTMLButtonElement>("[data-copy-code]");
      if (copyBtn) {
        const block = copyBtn.closest(".md-code-block");
        const codeText = block?.querySelector("pre code")?.textContent ?? "";
        if (!codeText) return;
        try {
          await navigator.clipboard.writeText(codeText);
          copyBtn.textContent = "Copied!";
          copyBtn.classList.add("is-copied");
          window.setTimeout(() => {
            copyBtn.textContent = "Copy";
            copyBtn.classList.remove("is-copied");
          }, 1800);
        } catch {
          copyBtn.textContent = "Failed";
          window.setTimeout(() => {
            copyBtn.textContent = "Copy";
          }, 1800);
        }
        return;
      }

      const zoomImg = target.closest<HTMLImageElement>("img[data-zoomable]");
      if (zoomImg && zoomImg.src && !zoomImg.dataset.broken) {
        setLightbox({
          src: zoomImg.src,
          alt: zoomImg.alt || "Article image",
        });
      }
    };

    // Collapse broken external images cleanly into their figure caption card
    const imgs = Array.from(
      container.querySelectorAll<HTMLImageElement>("img[data-zoomable]"),
    );
    const cleanups: (() => void)[] = [];
    for (const img of imgs) {
      const onError = () => {
        img.dataset.broken = "true";
        img.style.display = "none";
        img.closest("figure")?.classList.add("md-figure-broken");
      };
      if (img.complete && img.naturalWidth === 0) {
        onError();
      } else {
        img.addEventListener("error", onError);
        cleanups.push(() => img.removeEventListener("error", onError));
      }
    }

    container.addEventListener("click", handleClick);
    return () => {
      container.removeEventListener("click", handleClick);
      cleanups.forEach((fn) => fn());
    };
  }, [format, renderedMarkdown]);

  useEffect(() => {
    const container = proseRef.current;
    if (!container || format !== "md" || !renderedMarkdown?.headings.length) {
      return;
    }

    const headingEls = Array.from(
      container.querySelectorAll<HTMLElement>("h2.md-heading, h3.md-heading"),
    );
    if (!headingEls.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          );
        if (visible[0]?.target.id) {
          setActiveHeadingId(visible[0].target.id);
        }
      },
      { rootMargin: "-90px 0px -65% 0px", threshold: 0 },
    );

    headingEls.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [format, renderedMarkdown]);

  useEffect(() => {
    const container = proseRef.current;
    if (!container || format !== "md") return;
    const blocks = Array.from(
      container.querySelectorAll<HTMLElement>('.md-mermaid[data-mermaid-state="pending"]'),
    );
    if (!blocks.length) return;

    let cancelled = false;
    const fail = (message: string) => {
      for (const block of blocks) {
        if (block.dataset.mermaidState === "pending") {
          block.dataset.mermaidState = "error";
          block.setAttribute("data-mermaid-error", message);
        }
      }
    };
    const withTimeout = <T,>(promise: Promise<T>, ms: number) =>
      Promise.race([
        promise,
        new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error("Timed out")), ms)),
      ]);
    const render = async () => {
      try {
        const { default: mermaid } = await withTimeout(import("mermaid"), 20000);
        if (cancelled) return;
        const dark = document.documentElement.getAttribute("data-theme") === "dark";
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: dark ? "dark" : "neutral",
          fontFamily: "inherit",
        });
        for (const block of blocks) {
          const source = block.querySelector("pre")?.textContent ?? "";
          const id = `mermaid-${Math.random().toString(36).slice(2)}`;
          try {
            const { svg } = await withTimeout(mermaid.render(id, source), 20000);
            if (cancelled) return;
            block.innerHTML = svg;
            addMermaidViewport(block);
            block.dataset.mermaidState = "done";
          } catch (error) {
            document.getElementById(`d${id}`)?.remove();
            if (cancelled) return;
            block.dataset.mermaidState = "error";
            const message = error instanceof Error ? error.message : "Invalid diagram";
            block.setAttribute("data-mermaid-error", message.split("\n")[0]);
          }
        }
      } catch (error) {
        console.error("Mermaid failed to load", error);
        if (!cancelled) fail(error instanceof Error ? error.message : "Could not load the diagram engine");
      }
    };
    void render();
    return () => {
      cancelled = true;
    };
  }, [format, proseHtml]);

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLightbox(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightbox]);

  if (format !== "md" || !renderedMarkdown) {
    return <RichHtml html={content} variant={variant} />;
  }

  const { headings } = renderedMarkdown;
  const displayToc = showToc && variant === "article" && headings.length >= 2;

  return (
    <div className="blog-markdown-root">
      {displayToc && (
        <nav
          aria-label="Table of contents"
          className="blog-toc mb-10 rounded-xl border border-[var(--color-surface-border)] bg-[var(--color-surface-container-low)] p-4 sm:p-5"
        >
          <button
            type="button"
            onClick={() => setTocOpen((open) => !open)}
            aria-expanded={tocOpen}
            className="flex w-full items-center justify-between gap-3 text-left"
          >
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--color-on-surface-variant)]">
              On this page · {headings.length} sections
            </span>
            <span className="rounded-full border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--color-on-surface-variant)]">
              {tocOpen ? "Hide −" : "Show +"}
            </span>
          </button>
          {tocOpen && (
            <ol className="mt-4 space-y-2 border-t border-[var(--color-surface-border)] pt-4 text-[13px]">
              {headings.map((heading, idx) => {
                const isActive = activeHeadingId === heading.id;
                return (
                  <li
                    key={heading.id}
                    className={heading.level === 3 ? "pl-5" : ""}
                  >
                    <a
                      href={`#${heading.id}`}
                      className={`group inline-flex items-baseline gap-2.5 transition ${
                        isActive
                          ? "font-semibold text-[var(--color-on-surface)]"
                          : "text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]"
                      }`}
                    >
                      <span className="font-mono text-[10px] opacity-50 group-hover:opacity-100">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="underline-offset-4 group-hover:underline">
                        {heading.text}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ol>
          )}
        </nav>
      )}

      <div
        ref={proseRef}
        className={`blog-prose ${variant === "article" ? "blog-prose-article" : ""}`}
        dangerouslySetInnerHTML={proseHtml}
      />

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.alt}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            className="relative max-h-[90vh] max-w-[92vw] overflow-hidden rounded-xl border border-white/15 bg-[var(--color-surface)] p-2 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="Close image preview"
              className="absolute right-4 top-4 z-10 rounded-full bg-black/70 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-black"
            >
              Close ✕
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightbox.src}
              alt={lightbox.alt}
              className="max-h-[82vh] max-w-[88vw] rounded-lg object-contain"
            />
            {lightbox.alt && (
              <p className="px-3 py-2 text-center text-xs text-[var(--color-on-surface-variant)]">
                {lightbox.alt}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
