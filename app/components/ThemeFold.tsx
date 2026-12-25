"use client";

import { useRef } from "react";
import { FiMoon, FiSun } from "react-icons/fi";
import { toggleTheme } from "../lib/toggleTheme";
import "./ThemeFold.css";

/** Time for the page, and the frame around an interactive HTML note, to repaint under the sheet. */
const REPAINT_MS = 120;

/** A turned-over page corner that peels the page to the other theme. */
export default function ThemeFold() {
  const sheetRef = useRef<HTMLSpanElement>(null);
  const paperRef = useRef<HTMLSpanElement>(null);
  const peeling = useRef(false);

  const peel = async () => {
    const sheet = sheetRef.current;
    const paper = paperRef.current;
    if (peeling.current) return;
    if (!sheet || !paper || !paper.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      toggleTheme();
      return;
    }

    peeling.current = true;
    // Freeze the incoming paper colour while the theme tokens switch.
    sheet.style.setProperty("--fold-paper", getComputedStyle(sheet).getPropertyValue("--fold-under"));
    sheet.hidden = false;
    let switched = false;
    try {
      await paper.animate(
        { transform: ["rotate(-45deg) translateX(0)", "rotate(-45deg) translateX(-150vmax)"] },
        { duration: 490, easing: "cubic-bezier(.72, 0, .28, 1)", fill: "forwards" },
      ).finished;
      if (!sheet.isConnected) return;
      toggleTheme();
      switched = true;
      await new Promise((resolve) => window.setTimeout(resolve, REPAINT_MS));
      await sheet.animate({ opacity: [1, 0] }, { duration: 200, easing: "ease-out", fill: "forwards" }).finished;
    } catch {
      if (!switched && sheet.isConnected) toggleTheme();
    } finally {
      sheet.hidden = true;
      paper.getAnimations().forEach((animation) => animation.cancel());
      sheet.getAnimations().forEach((animation) => animation.cancel());
      sheet.style.removeProperty("--fold-paper");
      peeling.current = false;
    }
  };

  return (
    <div className="theme-fold-root print:hidden">
      <span ref={sheetRef} className="theme-fold-sheet" hidden aria-hidden="true">
        <span ref={paperRef} className="theme-fold-paper" />
      </span>
      <button type="button" className="theme-fold" onClick={() => void peel()}>
        <span className="theme-fold-under">
          <span className="theme-to-dark"><FiMoon aria-hidden="true" /><span className="sr-only">Switch to dark mode</span></span>
          <span className="theme-to-light"><FiSun aria-hidden="true" /><span className="sr-only">Switch to light mode</span></span>
        </span>
        <span className="theme-fold-flap" aria-hidden="true" />
      </button>
    </div>
  );
}
