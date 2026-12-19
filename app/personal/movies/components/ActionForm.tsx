"use client";

import { startTransition, useActionState, type FormEvent, type ReactNode } from "react";
import { runMovieAction } from "../actions";

export default function ActionForm({ action, children, className, confirm, quiet = false }: {
  action: Parameters<typeof runMovieAction>[0];
  children: ReactNode;
  className?: string;
  confirm?: string;
  quiet?: boolean;
}) {
  const [state, dispatch, pending] = useActionState(runMovieAction.bind(null, action), {});

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (confirm && !window.confirm(confirm))) return;
    const form = new FormData(event.currentTarget);
    startTransition(() => dispatch(form));
  }

  return (
    <form onSubmit={submit} className={className}>
      <fieldset disabled={pending} className="movie-action-fields">
        {children}
      </fieldset>
      {state.error && <p className="movie-action-error" role="alert">{state.error}</p>}
      {!quiet && (pending || state.message) && <p className="movie-action-status" role="status">{pending ? "Saving…" : state.message}</p>}
    </form>
  );
}
