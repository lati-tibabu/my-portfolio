"use client";

import { useRef } from "react";
import { toggleTheme } from "../lib/toggleTheme";
import "./ThemeFold.css";

/** Time for the page, and the frame around an interactive HTML note, to repaint under the sheet. */
const REPAINT_MS = 120;

/** A turned-over page corner that peels the page to the other theme. */
export default function ThemeFold() {
  const sheetRef = useRef<HTMLSpanElement>(null);
  const peeling = useRef(false);

  const peel = async () => {
    const sheet = sheetRef.current;
    if (peeling.current) return;
    if (!sheet || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      toggleTheme();
      return;
    }

    peeling.current = true;
    // Keep the new theme's colour after the switch, when the variable changes again.
    sheet.style.backgroundColor = getComputedStyle(sheet).backgroundColor;
    sheet.style.display = "block";
    try {
      await sheet.animate(
        { clipPath: ["polygon(100% 0, 100% 0, 100% 0)", "polygon(100% 0, -100% 0, 100% 200%)"] },
        { duration: 450, easing: "cubic-bezier(0.6, 0, 0.3, 1)" },
      ).finished;
      toggleTheme();
      await new Promise((resolve) => window.setTimeout(resolve, REPAINT_MS));
      await sheet.animate({ opacity: [1, 0] }, { duration: 260, easing: "ease-out" }).finished;
    } finally {
      sheet.removeAttribute("style");
      peeling.current = false;
    }
  };

  return (
    <div className="theme-fold-root print:hidden">
      <span ref={sheetRef} className="theme-fold-sheet" aria-hidden="true" />
      <button type="button" className="theme-fold" onClick={() => void peel()}>
        <span className="theme-fold-under">
          <span className="theme-to-dark"><span aria-hidden="true">☾</span><span className="sr-only">Switch to dark mode</span></span>
          <span className="theme-to-light"><span aria-hidden="true">☀</span><span className="sr-only">Switch to light mode</span></span>
        </span>
        <span className="theme-fold-flap" aria-hidden="true" />
      </button>
    </div>
  );
}
