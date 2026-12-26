"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { FiMoreHorizontal } from "react-icons/fi";

export default function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function close(restoreFocus = false) {
    setOpen(false);
    if (restoreFocus) trigger.current?.focus();
  }

  return (
    <div
      className="studio-row-menu"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.stopPropagation();
          close(true);
        }
      }}
    >
      <button
        type="button"
        ref={trigger}
        className="pw-btn pw-btn-sm studio-row-menu-trigger"
        aria-label={`More actions for ${label}`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          trigger.current?.focus();
          setOpen((current) => !current);
        }}
      >
        <FiMoreHorizontal size={17} aria-hidden />
      </button>
      <div
        id={id}
        className="studio-row-menu-items"
        hidden={!open}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("button, a")) close(true);
        }}
      >
        {children}
      </div>
    </div>
  );
}
