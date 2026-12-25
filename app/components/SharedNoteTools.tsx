"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { FiArrowUp, FiChevronRight, FiLink, FiMinus, FiSliders, FiSun } from "react-icons/fi";
import "./SharedNoteTools.css";

export default function SharedNoteTools({ pdf, scrollsWithPage }: { pdf?: ReactNode; scrollsWithPage: boolean }) {
  const menuId = useId();
  const container = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [mode, setMode] = useState<"closed" | "preview" | "open">("closed");
  const [guide, setGuide] = useState(false);
  const [guidePosition, setGuidePosition] = useState(45);
  const [contrast, setContrast] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const expanded = mode !== "closed";

  useEffect(() => {
    if (!expanded) return;

    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setMode("closed");
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (container.current?.contains(document.activeElement)) {
        event.preventDefault();
        trigger.current?.focus();
      }
      setMode("closed");
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [expanded]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyStatus("Link copied");
    } catch {
      setCopyStatus("Copy failed. Use the address bar.");
    }
  };

  return (
    <>
      {guide && (
        <div className="shared-note-reading-guide print:hidden" aria-hidden="true" style={{ top: `${guidePosition}%` }} />
      )}
      <aside
        ref={container}
        className="shared-note-tools print:hidden"
        aria-label="Accessibility tools"
        data-expanded={expanded ? "" : undefined}
        data-contrast={contrast ? "" : undefined}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") setMode((current) => current === "closed" ? "preview" : current);
        }}
        onPointerLeave={() => {
          if (!container.current?.contains(document.activeElement)) setMode((current) => current === "preview" ? "closed" : current);
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setMode((current) => current === "preview" ? "closed" : current);
        }}
      >
        <button
          ref={trigger}
          type="button"
          className="shared-note-tools-trigger"
          aria-label="Accessibility menu"
          aria-controls={menuId}
          aria-expanded={expanded}
          onClick={() => setMode((current) => current === "open" ? "closed" : "open")}
        >
          <FiSliders className="shared-note-tools-glyph" aria-hidden="true" />
          <span aria-hidden="true">Reading tools</span>
          <FiChevronRight className="shared-note-tools-chevron" aria-hidden="true" />
        </button>

        <div id={menuId} className="shared-note-tools-panel" inert={!expanded}>
          <div className="shared-note-tools-panel-inner">
            <div className="shared-note-tools-actions">
              {pdf}
              <button type="button" className="shared-note-tools-action" aria-pressed={guide} onClick={() => setGuide((value) => !value)}>
                <FiMinus aria-hidden="true" /> Reading guide
              </button>
              {guide && (
                <label className="shared-note-guide-position">
                  Guide position
                  <input type="range" min={15} max={85} value={guidePosition} onChange={(event) => setGuidePosition(event.target.valueAsNumber)} />
                </label>
              )}
              <button type="button" className="shared-note-tools-action" aria-pressed={contrast} onClick={() => setContrast((value) => !value)}>
                <FiSun aria-hidden="true" /> Boost contrast
              </button>
              {scrollsWithPage && (
                <button type="button" className="shared-note-tools-action" onClick={() => {
                  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                  window.scrollTo({ top: 0, behavior: reduce ? "instant" : "smooth" });
                }}>
                  <FiArrowUp aria-hidden="true" /> Back to top
                </button>
              )}
              <button type="button" className="shared-note-tools-action" onClick={() => void copyLink()}>
                <FiLink aria-hidden="true" /> Copy link
              </button>
              <p role="status" className="shared-note-tools-status">{copyStatus}</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
