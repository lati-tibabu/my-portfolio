"use client";

import { startTransition, useActionState, useRef, type FormEvent, type ReactNode } from "react";
import { runPlaylistAction, type PlaylistActionName, type PlaylistActionState } from "../actions";

export default function PlaylistForm({
  action,
  children,
  className,
  confirm,
  resetOnSuccess = false,
  quiet = false,
}: {
  action: PlaylistActionName;
  children: ReactNode;
  className?: string;
  confirm?: string;
  resetOnSuccess?: boolean;
  quiet?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, dispatch, pending] = useActionState<PlaylistActionState, FormData>(
    async (previous, formData) => {
      const result = await runPlaylistAction(action, previous, formData);
      if (result.message && resetOnSuccess) formRef.current?.reset();
      return result;
    },
    {},
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (confirm && !window.confirm(confirm))) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => dispatch(data));
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className={className}>
      <fieldset disabled={pending} className="pw-fields">
        {children}
      </fieldset>
      {state.error && (
        <p className="pw-error" role="alert">
          {state.error}
        </p>
      )}
      {!quiet && (pending || state.message) && (
        <p className="pw-status" role="status">
          {pending ? "Saving…" : state.message}
        </p>
      )}
    </form>
  );
}
