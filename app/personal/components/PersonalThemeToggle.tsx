"use client";

import { useEffect, useState } from "react";
import { FiMoon, FiSun } from "react-icons/fi";

const STORAGE_KEY = "personal-dossier-theme";

type PersonalTheme = "dark" | "light";

function applyTheme(theme: PersonalTheme) {
  document.documentElement.dataset.personalTheme = theme;
}

export default function PersonalThemeToggle() {
  const [theme, setTheme] = useState<PersonalTheme>("dark");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const saved = (() => {
      try {
        const value = window.localStorage.getItem(STORAGE_KEY);
        return value === "light" || value === "dark" ? value : "dark";
      } catch {
        return "dark";
      }
    })();
    setTheme(saved);
    applyTheme(saved);
    setMounted(true);
  }, []);

  function toggleTheme() {
    const next: PersonalTheme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyTheme(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage failures in restricted browsing modes.
    }
  }

  const isLight = theme === "light";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="pw-theme-toggle"
      aria-label={isLight ? "Switch personal space to dark mode" : "Switch personal space to light mode"}
      aria-pressed={isLight}
      title={isLight ? "Switch to dark mode" : "Switch to light mode"}
    >
      {mounted && isLight ? (
        <>
          <FiMoon size={15} aria-hidden="true" />
          <span>Dark</span>
        </>
      ) : (
        <>
          <FiSun size={15} aria-hidden="true" />
          <span>Light</span>
        </>
      )}
    </button>
  );
}
