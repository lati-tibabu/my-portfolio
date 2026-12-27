"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export default function NotesError({ reset }: { reset: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div className="pw-shell">
      <div className="pw-empty notes-empty" aria-busy={pending}>
        <h1 className="pw-section-title">Couldn’t load this Notes page</h1>
        <button type="button" className="pw-btn" disabled={pending} onClick={() => startTransition(() => {
          router.refresh();
          reset();
        })}>
          {pending ? "Retrying…" : "Try again"}
        </button>
      </div>
    </div>
  );
}
