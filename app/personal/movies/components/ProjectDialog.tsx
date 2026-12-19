"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { FiList, FiSettings, FiX } from "react-icons/fi";

export default function ProjectDialog({ mode, title, children }: {
  mode: "queue" | "settings";
  title: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const heading = useId();
  const managingQueue = mode === "queue";
  const label = managingQueue ? "Manage queue" : "Project settings";
  const Icon = managingQueue ? FiList : FiSettings;

  return (
    <>
      <button ref={trigger} type="button" className="movie-button" aria-haspopup="dialog" onClick={() => {
        dialog.current?.showModal();
        setOpen(true);
      }}>
        <Icon aria-hidden="true" />{label}
      </button>
      <dialog ref={dialog} className="movie-editor-dialog movie-project-dialog" aria-labelledby={heading}
        onClose={() => {
          setOpen(false);
          trigger.current?.focus();
        }}>
        <header className="movie-editor-head">
          <div><h2 id={heading}>{label}</h2><p>{title}</p></div>
          <button type="button" className="movie-icon-button" aria-label="Close dialog" onClick={() => dialog.current?.close()}>
            <FiX size={21} aria-hidden="true" />
          </button>
        </header>
        {open && <div className="movie-editor-body">{children}</div>}
      </dialog>
    </>
  );
}
