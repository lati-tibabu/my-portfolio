"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { FiStar, FiX } from "react-icons/fi";
import { setMovieRating } from "../actions";

const scores = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export default function QuickRating({
  movieId,
  title,
  initialRating,
  variant,
}: {
  movieId: string;
  title: string;
  initialRating: number | null;
  variant: "bar" | "badge" | "inline";
}) {
  const [rating, setRating] = useState<number | null>(initialRating);
  const [hovered, setHovered] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const headingId = useId();

  useEffect(() => {
    setRating(initialRating);
  }, [initialRating]);

  function applyRating(next: number | null, closeOnSave = false) {
    const previous = rating;
    setError(null);
    setStatus(null);
    setRating(next);
    if (closeOnSave) dialog.current?.close();

    startTransition(async () => {
      const result = await setMovieRating(movieId, next);
      if (result.error) {
        setRating(previous);
        setError(result.error);
        if (closeOnSave) dialog.current?.showModal();
        return;
      }
      setStatus(next === null ? "Rating cleared." : `Saved ${next}/10.`);
    });
  }

  function handleSelect(score: number, closeOnSave = false) {
    const next = rating === score ? null : score;
    applyRating(next, closeOnSave);
  }

  if (variant === "bar") {
    const activeScore = hovered ?? rating ?? 0;
    return (
      <div className="movie-quick-rating">
        <div className="movie-quick-rating-meta">
          <strong>
            {rating !== null ? (
              <>
                {rating}
                <small>/10</small>
              </>
            ) : (
              <span className="movie-quick-rating-empty">Tap a number to rate</span>
            )}
          </strong>
          {rating !== null && (
            <button
              type="button"
              className="movie-rating-clear"
              disabled={pending}
              onClick={() => applyRating(null)}
            >
              Clear
            </button>
          )}
        </div>
        <div
          className="movie-score-row"
          role="group"
          aria-label={`Rate ${title} out of 10`}
          onMouseLeave={() => setHovered(null)}
        >
          {scores.map((score) => (
            <button
              key={score}
              type="button"
              className="movie-score-btn"
              data-filled={score <= activeScore || undefined}
              data-selected={score === rating || undefined}
              aria-pressed={score === rating}
              aria-label={score === rating ? `Clear rating ${score} out of 10` : `Rate ${score} out of 10`}
              disabled={pending}
              onMouseEnter={() => setHovered(score)}
              onFocus={() => setHovered(score)}
              onBlur={() => setHovered(null)}
              onClick={() => handleSelect(score)}
            >
              {score}
            </button>
          ))}
        </div>
        {error && (
          <p className="movie-action-error" role="alert">
            {error}
          </p>
        )}
        {!error && (pending || status) && (
          <p className="movie-action-status" role="status">
            {pending ? "Saving…" : status}
          </p>
        )}
      </div>
    );
  }

  const triggerClass = variant === "badge" ? "movie-rating-tag movie-rating-trigger" : "movie-rating-inline";
  const label =
    rating !== null
      ? `Rated ${rating} out of 10. Change rating for ${title}`
      : `Rate ${title}`;

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={triggerClass}
        data-rated={rating !== null || undefined}
        aria-haspopup="dialog"
        aria-label={label}
        onClick={() => {
          setError(null);
          setStatus(null);
          dialog.current?.showModal();
        }}
      >
        <FiStar aria-hidden="true" />
        <span>{rating !== null ? `${rating}/10` : "Rate"}</span>
      </button>

      <dialog
        ref={dialog}
        className="movie-rating-dialog"
        aria-labelledby={headingId}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current?.close();
        }}
        onClose={() => {
          setHovered(null);
          trigger.current?.focus();
        }}
      >
        <div className="movie-rating-dialog-body">
          <header className="movie-rating-dialog-head">
            <div>
              <p className="pw-kicker">Quick rate</p>
              <h2 id={headingId}>{title}</h2>
            </div>
            <button
              type="button"
              className="movie-icon-button"
              aria-label="Close rating picker"
              onClick={() => dialog.current?.close()}
            >
              <FiX size={18} aria-hidden="true" />
            </button>
          </header>

          <div
            className="movie-score-grid"
            role="group"
            aria-label={`Rate ${title} out of 10`}
            onMouseLeave={() => setHovered(null)}
          >
            {scores.map((score) => {
              const activeScore = hovered ?? rating ?? 0;
              return (
                <button
                  key={score}
                  type="button"
                  className="movie-score-btn"
                  data-filled={score <= activeScore || undefined}
                  data-selected={score === rating || undefined}
                  aria-pressed={score === rating}
                  aria-label={score === rating ? `Clear rating ${score} out of 10` : `Rate ${score} out of 10`}
                  disabled={pending}
                  onMouseEnter={() => setHovered(score)}
                  onFocus={() => setHovered(score)}
                  onBlur={() => setHovered(null)}
                  onClick={() => handleSelect(score, true)}
                >
                  {score}
                </button>
              );
            })}
          </div>

          <div className="movie-rating-dialog-foot">
            <span className="movie-rating-dialog-hint">
              {rating !== null ? `Current: ${rating}/10 · tap again to clear` : "Pick a score from 1 to 10"}
            </span>
            {rating !== null && (
              <button
                type="button"
                className="movie-rating-clear"
                disabled={pending}
                onClick={() => applyRating(null, true)}
              >
                Clear
              </button>
            )}
          </div>

          {error && (
            <p className="movie-action-error" role="alert">
              {error}
            </p>
          )}
        </div>
      </dialog>
    </>
  );
}
