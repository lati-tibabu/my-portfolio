"use client";

import { useId, useRef, useState } from "react";
import { FiEdit2, FiTrash2, FiX } from "react-icons/fi";
import type { Movie } from "../../../lib/movies/model";
import ActionForm from "./ActionForm";
import { MovieFields } from "./Fields";

export default function MovieEditor({ movie }: { movie: Movie }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const heading = useId();

  function close() {
    dialog.current?.close();
  }

  return (
    <>
      <button
        ref={trigger}
        className="movie-edit-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-label="Edit movie"
        title="Edit movie"
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
      >
        <FiEdit2 size={19} aria-hidden="true" />
      </button>
      <dialog
        ref={dialog}
        className="movie-editor-dialog"
        aria-labelledby={heading}
        onClose={() => {
          setOpen(false);
          trigger.current?.focus();
        }}
      >
        <header className="movie-editor-head">
          <div>
            <h2 id={heading}>Edit movie</h2>
            <p>{movie.title}</p>
          </div>
          <button className="movie-icon-button" type="button" aria-label="Close editor" onClick={close}>
            <FiX size={21} aria-hidden="true" />
          </button>
        </header>
        {open && (
          <div className="movie-editor-body">
            <MovieFields movie={movie} onCancel={close} onSaved={close} />
            <ActionForm
              action="deleteMovie"
              className="movie-editor-delete"
              confirm={`Delete “${movie.title}” from the library, its watch history, and all projects?`}
            >
              <input type="hidden" name="id" value={movie.id} />
              <button className="movie-button movie-button-danger" type="submit">
                <FiTrash2 aria-hidden="true" /> Delete movie
              </button>
            </ActionForm>
          </div>
        )}
      </dialog>
    </>
  );
}
