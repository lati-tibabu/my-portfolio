"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FiCheck, FiCopy, FiEdit2, FiLink, FiLock, FiRefreshCw, FiTrash2 } from "react-icons/fi";
import { supabaseBrowser } from "../lib/supabase/browser";
import { noteShareUrl } from "../lib/notesShared";
import NoteDownloads from "./NoteDownloads";

type NoteActionsProps = {
  id: string;
  slug: string;
  title: string;
  content: string;
  tags: string[];
  updatedAt: string;
  shareToken: string | null;
};

const newToken = () => {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
};

export default function NoteActions({ id, slug, title, content, tags, updatedAt, shareToken }: NoteActionsProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<"md" | "link" | null>(null);
  const [token, setToken] = useState(shareToken);
  const [error, setError] = useState("");
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const btn =
    "inline-flex items-center gap-2 rounded-full border border-[var(--color-surface-border)] px-4 py-2 text-sm font-medium transition hover:bg-[var(--color-surface-container-low)] disabled:opacity-60";
  const link = token ? noteShareUrl(token, origin) : "";

  const flash = (kind: "md" | "link") => {
    setCopied(kind);
    window.setTimeout(() => setCopied(null), 1600);
  };

  const setSharing = async (next: string | null) => {
    setBusy(true);
    setError("");
    const { error: updateError } = await supabaseBrowser.from("notes").update({ share_token: next }).eq("id", id);
    setBusy(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setToken(next);
    router.refresh();
  };

  const remove = async () => {
    if (!window.confirm("Delete this note permanently?")) return;
    setBusy(true);
    const { error: deleteError } = await supabaseBrowser.from("notes").delete().eq("id", id);
    if (deleteError) {
      setBusy(false);
      setError(deleteError.message);
      return;
    }
    router.push("/notes");
    router.refresh();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/notes/${slug}/edit`} className={btn}><FiEdit2 aria-hidden />Edit</Link>
        <button
          type="button"
          className={btn}
          onClick={async () => {
            await navigator.clipboard.writeText(content);
            flash("md");
          }}
        >
          {copied === "md" ? <FiCheck aria-hidden /> : <FiCopy aria-hidden />}
          {copied === "md" ? "Copied!" : "Copy markdown"}
        </button>
        <NoteDownloads title={title} slug={slug} content={content} tags={tags} updatedAt={updatedAt} url={link || undefined} />
        <button type="button" onClick={() => void remove()} disabled={busy} className={`${btn} text-[var(--color-error)]`}>
          <FiTrash2 aria-hidden />
          Delete
        </button>
      </div>

      <div className="rounded-2xl border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] p-3 text-sm">
        {token ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[var(--color-success-teal)]/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-success-teal)]">
              Public link on
            </span>
            <input
              readOnly
              value={link}
              onFocus={(event) => event.currentTarget.select()}
              className="min-w-0 flex-1 rounded-lg border border-[var(--color-surface-border)] bg-transparent px-3 py-1.5 font-mono text-xs"
              aria-label="Public share link"
            />
            <button
              type="button"
              className={btn}
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                flash("link");
              }}
            >
              {copied === "link" ? <FiCheck aria-hidden /> : <FiCopy aria-hidden />}
              {copied === "link" ? "Copied!" : "Copy link"}
            </button>
            <button type="button" className={btn} disabled={busy} onClick={() => void setSharing(newToken())}>
              <FiRefreshCw aria-hidden />
              New link
            </button>
            <button type="button" className={btn} disabled={busy} onClick={() => void setSharing(null)}>
              <FiLock aria-hidden />
              Stop sharing
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[var(--color-on-surface-variant)]">
              Private. Create a link to let anyone with it read this note (read-only).
            </span>
            <button type="button" className={btn} disabled={busy} onClick={() => void setSharing(newToken())}>
              <FiLink aria-hidden />
              Create public link
            </button>
          </div>
        )}
        {error ? <p role="alert" className="mt-2 text-xs text-[var(--color-error)]">{error}</p> : null}
      </div>
    </div>
  );
}
