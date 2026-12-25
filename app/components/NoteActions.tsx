"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FiCheck, FiCopy, FiEdit2, FiLink, FiLock, FiRefreshCw, FiShare2, FiSliders, FiTrash2 } from "react-icons/fi";
import { supabaseBrowser } from "../lib/supabase/browser";
import { noteShareUrl } from "../lib/noteLinks";
import { detectNoteFormat, noteSlugify } from "../lib/notesShared";
import type { NoteReaderOptions } from "../lib/noteSharing";
import { IconButton, IconLink } from "./IconAction";
import NoteDownloads from "./NoteDownloads";
import ShareNoteDialog, { type ShareOptions } from "./ShareNoteDialog";

type NoteActionsProps = {
  id: string;
  slug: string;
  title: string;
  content: string;
  shareToken: string | null;
  shareName: string | null;
  shareShowHeader: boolean;
  shareReaderOptions: NoteReaderOptions;
  /** The note fills the window, so the public link never has a header. */
  fullPage?: boolean;
};

const newToken = () => {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
};

const sharingError = ({ code, message }: { code: string; message: string }) => {
  if (code === "23505" && message.includes("share_name")) return "Another note already uses that name. Try another.";
  if (code === "PGRST204" && message.includes("share_name")) {
    return "Custom names need a database update first: run 20261225_note_share_name.sql in Supabase.";
  }
  if (code === "PGRST204" && message.includes("share_show_header")) {
    return "Hiding the header needs a database update first: run 20261225_note_share_header.sql in Supabase.";
  }
  if (code === "PGRST204" && message.includes("share_reader_options")) {
    return "Reader settings need a database update first. Apply 20261225_note_share_reader_options.sql in Supabase.";
  }
  return message;
};

export default function NoteActions({ id, slug, title, content, shareToken, shareName, shareShowHeader, shareReaderOptions, fullPage = false }: NoteActionsProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<"md" | "link" | null>(null);
  const [token, setToken] = useState(shareToken);
  const [options, setOptions] = useState<ShareOptions>({ showHeader: shareShowHeader, shareName, reader: shareReaderOptions });
  const [sharingOpen, setSharingOpen] = useState(false);
  const [error, setError] = useState("");
  const link = token ? noteShareUrl(token, options.shareName) : "";

  const flash = (kind: "md" | "link") => {
    setCopied(kind);
    window.setTimeout(() => setCopied(null), 1600);
  };

  const setSharing = async (next: string | null, nextOptions = options) => {
    setBusy(true);
    setError("");
    const { error: updateError } = await supabaseBrowser.from("notes").update({
      share_token: next,
      // Sent only when changed, so plain sharing works before these columns' migrations have been run.
      ...(nextOptions.showHeader !== options.showHeader && { share_show_header: nextOptions.showHeader }),
      ...(nextOptions.shareName !== options.shareName && { share_name: nextOptions.shareName }),
      ...(JSON.stringify(nextOptions.reader) !== JSON.stringify(options.reader) && { share_reader_options: nextOptions.reader }),
    }).eq("id", id);
    setBusy(false);
    if (updateError) {
      setError(sharingError(updateError));
      return false;
    }
    setToken(next);
    setOptions(nextOptions);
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

  const confirmSharing = async (nextOptions: ShareOptions) => {
    const next = token ?? newToken();
    if (!(await setSharing(next, nextOptions))) return;
    setSharingOpen(false);
    const nextLink = noteShareUrl(next, nextOptions.shareName);
    if (nextLink === link) return;
    try {
      await navigator.clipboard.writeText(nextLink);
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
            {/* A new code would leave a custom name working, so only offer it for private links. */}
            {!options.shareName && (
              <IconButton label="Generate new link" disabled={busy} onClick={() => void setSharing(newToken())}>
                <FiRefreshCw aria-hidden />
              </IconButton>
            )}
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
        options={options}
        fullPage={fullPage}
        isHtml={detectNoteFormat(content) === "html"}
        suggestedName={noteSlugify(title).slice(0, 60).replace(/-$/, "")}
        busy={busy}
        error={error}
        onClose={closeSharing}
        onConfirm={(next) => void confirmSharing(next)}
      />
      {error && !sharingOpen ? <p role="alert" className="text-xs text-[var(--color-error)]">{error}</p> : null}
    </div>
  );
}
