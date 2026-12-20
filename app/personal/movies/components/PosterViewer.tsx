"use client";

import Image from "next/image";
import { useId, useRef, useState } from "react";
import { FiMaximize2, FiX } from "react-icons/fi";

export default function PosterViewer({ source, title }: { source: string; title: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useId();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <>
      <button ref={trigger} className="movie-poster-trigger" type="button" aria-haspopup="dialog" onClick={() => {
        dialog.current?.showModal();
        setOpen(true);
      }}>
        <FiMaximize2 size={15} aria-hidden="true" /> View poster
      </button>
      <dialog ref={dialog} className="movie-poster-dialog" aria-labelledby={heading} onClose={() => {
        setOpen(false);
        setFailed(false);
        trigger.current?.focus();
      }}>
        <header className="movie-poster-dialog-header">
          <h2 id={heading}>{title}</h2>
          <button className="movie-icon-button" type="button" aria-label="Close poster" onClick={() => dialog.current?.close()}>
            <FiX size={20} aria-hidden="true" />
          </button>
        </header>
        {open && (
          <div className="movie-poster-image">
            {failed ? <p role="status">The poster couldn’t load.</p> : (
              <Image src={source} alt={`Poster for ${title}`} fill unoptimized sizes="(max-width: 600px) 100vw, 520px"
                referrerPolicy="no-referrer" onError={() => setFailed(true)} />
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
