"use client";

import { useState } from "react";
import { FiCheck, FiCopy, FiLink2, FiRefreshCw, FiSlash } from "react-icons/fi";
import PlaylistForm from "./PlaylistForm";

export default function PlaylistShareControl({
  playlistId,
  shareUrl,
}: {
  playlistId: string;
  shareUrl: string | null;
}) {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="pw-card pw-card-muted">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium flex items-center gap-2">
            <FiLink2 size={15} aria-hidden="true" />
            {shareUrl ? "Shared via read-only link" : "Private playlist"}
          </p>
          <p className="pw-meta mt-0.5">
            {shareUrl
              ? "Anyone with this unguessable link can view and play this playlist."
              : "Only you can view this playlist until you enable sharing."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {shareUrl ? (
            <>
              <button type="button" onClick={copyLink} className="pw-btn pw-btn-primary pw-btn-sm">
                {copied ? <FiCheck size={13} aria-hidden="true" /> : <FiCopy size={13} aria-hidden="true" />}
                {copied ? "Copied" : "Copy link"}
              </button>
              <a href={shareUrl} target="_blank" rel="noopener noreferrer" className="pw-btn pw-btn-sm">
                Preview
              </a>
              <PlaylistForm action="setSharing" quiet>
                <input type="hidden" name="id" value={playlistId} />
                <input type="hidden" name="enabled" value="true" />
                <input type="hidden" name="regenerate" value="true" />
                <button type="submit" className="pw-btn pw-btn-sm">
                  <FiRefreshCw size={12} aria-hidden="true" /> New link
                </button>
              </PlaylistForm>
              <PlaylistForm action="setSharing" quiet confirm="Disable sharing? The current link will stop working immediately.">
                <input type="hidden" name="id" value={playlistId} />
                <input type="hidden" name="enabled" value="false" />
                <button type="submit" className="pw-btn pw-btn-sm">
                  <FiSlash size={12} aria-hidden="true" /> Disable
                </button>
              </PlaylistForm>
            </>
          ) : (
            <PlaylistForm action="setSharing" quiet>
              <input type="hidden" name="id" value={playlistId} />
              <input type="hidden" name="enabled" value="true" />
              <button type="submit" className="pw-btn pw-btn-primary pw-btn-sm">
                <FiLink2 size={13} aria-hidden="true" /> Share playlist
              </button>
            </PlaylistForm>
          )}
        </div>
      </div>

      {shareUrl && (
        <input
          type="text"
          readOnly
          value={shareUrl}
          aria-label="Shareable playlist link"
          className="pw-input mt-3 font-mono text-xs"
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
    </div>
  );
}
