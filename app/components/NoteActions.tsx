"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FiCheck, FiCopy, FiEdit2, FiLink, FiLock, FiRefreshCw, FiShare2, FiTrash2 } from "react-icons/fi";
import { supabaseBrowser } from "../lib/supabase/browser";
import { noteShareUrl } from "../lib/notesShared";
import { IconButton, IconLink } from "./IconAction";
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
        <IconLink label="Edit" href={`/notes/${slug}/edit`}>
          <FiEdit2 aria-hidden />
        </IconLink>
        <IconButton
          label={copied === "md" ? "Copied!" : "Copy markdown"}
          onClick={async () => {
            await navigator.clipboard.writeText(content);
            flash("md");
          }}
        >
          {copied === "md" ? <FiCheck aria-hidden /> : <FiCopy aria-hidden />}
        </IconButton>
        <NoteDownloads title={title} slug={slug} content={content} tags={tags} updatedAt={updatedAt} url={link || undefined} />
        <IconButton label="Delete" danger onClick={() => void remove()} disabled={busy}>
          <FiTrash2 aria-hidden />
        </IconButton>
        <span className="mx-1 h-6 w-px bg-[var(--color-surface-border)]" aria-hidden />
        {token ? (
          <>
            <span className="rounded-full bg-[var(--color-success-teal)]/15 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-success-teal)]">
              Public
            </span>
            <IconButton
              label={copied === "link" ? "Copied!" : "Copy public link"}
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                flash("link");
              }}
            >
              {copied === "link" ? <FiCheck aria-hidden /> : <FiLink aria-hidden />}
            </IconButton>
            <IconButton label="Generate new link" disabled={busy} onClick={() => void setSharing(newToken())}>
              <FiRefreshCw aria-hidden />
            </IconButton>
            <IconButton label="Stop sharing" disabled={busy} onClick={() => void setSharing(null)}>
              <FiLock aria-hidden />
            </IconButton>
          </>
        ) : (
          <IconButton label="Create public link (read-only)" disabled={busy} onClick={() => void setSharing(newToken())}>
            <FiShare2 aria-hidden />
          </IconButton>
        )}
      </div>
      {error ? <p role="alert" className="text-xs text-[var(--color-error)]">{error}</p> : null}
    </div>
  );
}
