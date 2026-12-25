"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FiCheck, FiCopy, FiEdit2, FiLink, FiLock, FiRefreshCw, FiShare2, FiSliders, FiTrash2 } from "react-icons/fi";
import { supabaseBrowser } from "../lib/supabase/browser";
import { noteShareUrl } from "../lib/notesShared";
import { IconButton, IconLink } from "./IconAction";
import NoteDownloads from "./NoteDownloads";
import ShareNoteDialog from "./ShareNoteDialog";

type NoteActionsProps = {
  id: string;
  slug: string;
  title: string;
  content: string;
  shareToken: string | null;
  shareShowHeader: boolean;
};

const newToken = () => {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
};

export default function NoteActions({ id, slug, title, content, shareToken, shareShowHeader }: NoteActionsProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<"md" | "link" | null>(null);
  const [token, setToken] = useState(shareToken);
  const [showHeader, setShowHeader] = useState(shareShowHeader);
  const [sharingOpen, setSharingOpen] = useState(false);
  const [error, setError] = useState("");
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const link = token ? noteShareUrl(token, origin) : "";

  const flash = (kind: "md" | "link") => {
    setCopied(kind);
    window.setTimeout(() => setCopied(null), 1600);
  };

  const setSharing = async (next: string | null, nextShowHeader = showHeader) => {
    setBusy(true);
    setError("");
    const { error: updateError } = await supabaseBrowser.from("notes").update({
      share_token: next,
      // Sent only when changed, so plain sharing works before the column's migration has been run.
      ...(nextShowHeader !== showHeader && { share_show_header: nextShowHeader }),
    }).eq("id", id);
    setBusy(false);
    if (updateError) {
      setError(
        updateError.message.includes("share_show_header")
          ? "Hiding the header needs a database update first: run 20261225_note_share_header.sql in Supabase."
          : updateError.message,
      );
      return false;
    }
    setToken(next);
    setShowHeader(nextShowHeader);
    router.refresh();
    return true;
  };

  const openSharing = () => {
    setError("");
    setSharingOpen(true);
  };
  const closeSharing = () => {
    setError("");
    setSharingOpen(false);
  };

  const confirmSharing = async (nextShowHeader: boolean) => {
    const next = token ?? newToken();
    if (!(await setSharing(next, nextShowHeader))) return;
    setSharingOpen(false);
    if (token) return;
    try {
      await navigator.clipboard.writeText(noteShareUrl(next, origin));
      flash("link");
    } catch {
      /* The copy button is still there if the browser blocks this. */
    }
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
          label={copied === "md" ? "Copied!" : "Copy source"}
          onClick={async () => {
            await navigator.clipboard.writeText(content);
            flash("md");
          }}
        >
          {copied === "md" ? <FiCheck aria-hidden /> : <FiCopy aria-hidden />}
        </IconButton>
        <NoteDownloads title={title} slug={slug} content={content} />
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
            <IconButton label="Share settings" disabled={busy} onClick={openSharing}>
              <FiSliders aria-hidden />
            </IconButton>
            <IconButton label="Generate new link" disabled={busy} onClick={() => void setSharing(newToken())}>
              <FiRefreshCw aria-hidden />
            </IconButton>
            <IconButton label="Stop sharing" disabled={busy} onClick={() => void setSharing(null)}>
              <FiLock aria-hidden />
            </IconButton>
          </>
        ) : (
          <IconButton label="Create public link (read-only)" disabled={busy} onClick={openSharing}>
            <FiShare2 aria-hidden />
          </IconButton>
        )}
      </div>
      <ShareNoteDialog
        open={sharingOpen}
        isShared={token !== null}
        showHeader={showHeader}
        busy={busy}
        error={error}
        onClose={closeSharing}
        onConfirm={(next) => void confirmSharing(next)}
      />
      {error && !sharingOpen ? <p role="alert" className="text-xs text-[var(--color-error)]">{error}</p> : null}
    </div>
  );
}
