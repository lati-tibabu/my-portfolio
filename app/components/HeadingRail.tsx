"use client";

import { useEffect, useState, type MouseEvent } from "react";
import "./HeadingRail.css";

type RailHeading = {
  id: string;
  text: string;
  level: number;
  /** The heading, or the frame around it for interactive HTML notes. */
  element: HTMLElement;
  /** Distance from the top of `element` to the heading. */
  offset: number;
};

const MAX_FRAME_HEADINGS = 200;

function viewportTop({ element, offset }: RailHeading) {
  const bounds = element.getBoundingClientRect();
  // An HTML iframe reports heading offsets in its own unscaled viewport.
  const scale = element instanceof HTMLIFrameElement && element.offsetWidth
    ? bounds.width / element.offsetWidth
    : 1;
  return bounds.top + offset * scale;
}

/** A heading counts as "current" once it is this close to the top of the window. */
const READING_LINE = 140;

function headingText(element: HTMLElement) {
  const copy = element.cloneNode(true) as HTMLElement;
  copy.querySelectorAll(".md-heading-anchor").forEach((node) => node.remove());
  return copy.textContent?.replace(/\s+/g, " ").trim() ?? "";
}

/** HTML posts render inside a shadow root (see RichHtml); Markdown posts do not. */
function contentRoots(root: HTMLElement): (HTMLElement | ShadowRoot)[] {
  const shadows = Array.from(root.querySelectorAll("*")).flatMap((node) => node.shadowRoot ?? []);
  return [root, ...shadows];
}

function collectHeadings(roots: (HTMLElement | ShadowRoot)[]): RailHeading[] {
  return roots
    .flatMap((root) => Array.from(root.querySelectorAll<HTMLElement>("h1, h2, h3")))
    .flatMap((element, index) => {
      const text = headingText(element);
      if (!text) return [];
      if (!element.id) element.id = `section-${index + 1}`;
      return [{ id: element.id, text, level: Number(element.tagName[1]), element, offset: 0 }];
    });
}

/** HTML notes run in a sandboxed frame, which reports its own headings (see SandboxedHtml). */
function readFrameHeadings(frame: HTMLIFrameElement, value: unknown): RailHeading[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_FRAME_HEADINGS).flatMap((item, index) => {
    const { text, level, top } = (item ?? {}) as Record<string, unknown>;
    if (typeof text !== "string" || !text || !Number.isFinite(top) || ![1, 2, 3].includes(level as number)) return [];
    return [{
      id: `note-section-${index + 1}`,
      text: text.slice(0, 200),
      level: level as number,
      element: frame,
      offset: top as number,
    }];
  });
}

export default function HeadingRail({ targetId }: { targetId: string }) {
  const [pageHeadings, setHeadings] = useState<RailHeading[]>([]);
  const [frameHeadings, setFrameHeadings] = useState<RailHeading[]>([]);
  const headings = pageHeadings.length ? pageHeadings : frameHeadings;
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    const root = document.getElementById(targetId);
    if (!root) return;

    const roots = contentRoots(root);
    const refresh = () => {
      const next = collectHeadings(roots);
      setHeadings((current) =>
        current.length === next.length &&
        current.every((heading, index) => heading.element === next[index].element)
          ? current
          : next,
      );
    };

    refresh();
    const observer = new MutationObserver(refresh);
    roots.forEach((node) => observer.observe(node, { childList: true, subtree: true }));
    return () => observer.disconnect();
  }, [targetId]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "note-headings") return;
      const frame = Array.from(
        document.getElementById(targetId)?.querySelectorAll("iframe") ?? [],
      ).find((node) => node.contentWindow === event.source);
      if (frame) setFrameHeadings(readFrameHeadings(frame, event.data.headings));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [targetId]);

  useEffect(() => {
    if (headings.length < 2) return;
    let frame = 0;

    const update = () => {
      frame = 0;
      const next = headings.findIndex((heading) => viewportTop(heading) > READING_LINE);
      setActiveIndex(next === -1 ? headings.length - 1 : next - 1);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [headings]);

  if (headings.length < 2) return null;

  const goTo = (event: MouseEvent<HTMLAnchorElement>, heading: RailHeading) => {
    // Leave open-in-new-tab and similar clicks to the browser.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const { id, element } = heading;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({
      top: viewportTop(heading) + window.scrollY - 96,
      behavior: reduceMotion ? "instant" : "smooth",
    });
    // Browsers cannot reopen a link to a heading inside a shadow root or a frame.
    if (element.id === id && element.getRootNode() === document) {
      window.history.replaceState(window.history.state, "", `#${encodeURIComponent(id)}`);
    }
  };

  return (
    <nav className="heading-rail print:hidden" aria-label="Article sections">
      <ol role="list">
        {headings.map((heading, index) => (
          <li key={`${index}-${heading.id}`}>
            <a
              href={`#${heading.id}`}
              data-level={heading.level}
              aria-label={heading.text}
              aria-current={activeIndex === index ? "location" : undefined}
              onClick={(event) => goTo(event, heading)}
            >
              <span className="heading-rail-label" aria-hidden="true">{heading.text}</span>
              <span className="heading-rail-line" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
