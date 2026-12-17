"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { FiArrowRight, FiChevronDown, FiList } from "react-icons/fi";
import { renderRichMarkdown } from "../lib/markdown";
import { addMermaidViewport } from "../lib/mermaidViewport";
import ImageLightbox, { type LightboxImage } from "./ImageLightbox";
import RichHtml from "./RichHtml";

type BlogContentProps = {
  content: string;
  format: "html" | "md";
  variant?: "default" | "article";
  showToc?: boolean;
  articleTitle?: string;
  zoomInlineImages?: boolean;
};

export default function BlogContent({
  content,
  format,
  variant = "article",
  showToc = true,
  articleTitle,
  zoomInlineImages = false,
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
  const tocId = useId();
  const [tocOpen, setTocOpen] = useState(() => headingCount <= 6);
  const [activeHeadingId, setActiveHeadingId] = useState<string>("");
  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);

  useEffect(() => {
    setTocOpen(headingCount <= 6);
  }, [headingCount]);

  useEffect(() => {
    const container = proseRef.current;
    if (!container || format !== "md") return;

    const imageSelector = zoomInlineImages ? "img" : "img[data-zoomable]";
    const openImage = (event: MouseEvent | KeyboardEvent) => {
      const image = (event.target as Element | null)?.closest<HTMLImageElement>(imageSelector);
      if (!image?.naturalWidth || image.closest("a, button, [role='button']")) return;
      event.preventDefault();
      setLightbox({ src: image.currentSrc || image.src, alt: image.alt });
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") openImage(event);
    };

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

      openImage(event);
    };

    // Collapse broken external images cleanly into their figure caption card
    const imgs = Array.from(
      container.querySelectorAll<HTMLImageElement>(imageSelector),
    );
    const cleanups: (() => void)[] = [];
    for (const img of imgs) {
      if (!img.closest("a, button, [role='button']")) {
        img.tabIndex = 0;
        img.dataset.imagePreview = "";
        img.setAttribute("aria-haspopup", "dialog");
      }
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
    container.addEventListener("keydown", handleKeyDown);
    return () => {
      container.removeEventListener("click", handleClick);
      container.removeEventListener("keydown", handleKeyDown);
      cleanups.forEach((fn) => fn());
    };
  }, [format, renderedMarkdown, zoomInlineImages]);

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

  if (format !== "md" || !renderedMarkdown) {
    return <RichHtml html={content} variant={variant} />;
  }

  const { headings } = renderedMarkdown;
  const displayToc = showToc && variant === "article" && headings.length >= 2;

  return (
    <div className="blog-markdown-root">
      {displayToc && (
        <nav aria-label="On this page" className="blog-toc">
          <button
            type="button"
            onClick={() => setTocOpen((open) => !open)}
            aria-expanded={tocOpen}
            aria-controls={tocId}
            className="blog-toc-toggle"
          >
            <span className="blog-toc-icon" aria-hidden="true">
              <FiList />
            </span>
            <span>On this page</span>
            <FiChevronDown className="blog-toc-chevron" aria-hidden="true" />
          </button>
          <ol id={tocId} className="blog-toc-list" role="list" hidden={!tocOpen}>
            {headings.map((heading) => (
              <li key={heading.id} className={heading.level === 3 ? "blog-toc-subsection" : undefined}>
                <a
                  href={`#${heading.id}`}
                  aria-current={activeHeadingId === heading.id ? "location" : undefined}
                  className="blog-toc-link"
                >
                  <span>{heading.text}</span>
                  <FiArrowRight className="blog-toc-arrow" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}

      <div
        ref={proseRef}
        className={`blog-prose ${variant === "article" ? "blog-prose-article" : ""}`}
        dangerouslySetInnerHTML={proseHtml}
      />

      <ImageLightbox image={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
}
