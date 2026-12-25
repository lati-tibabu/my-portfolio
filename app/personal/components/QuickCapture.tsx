"use client";

import { useEffect, useRef, useState } from "react";
import { FiCheck, FiPlus, FiX } from "react-icons/fi";
import WorkspaceForm from "./WorkspaceForm";

/** Drop a thought into the inbox from any page. */
export default function QuickCapture() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [captured, setCaptured] = useState(false);

  useEffect(() => {
    if (!captured) return;
    const timer = window.setTimeout(() => setCaptured(false), 2500);
    return () => window.clearTimeout(timer);
  }, [captured]);

  return (
    <>
      <button type="button" className="pw-btn pw-btn-primary pa-capture" aria-haspopup="dialog" aria-label="Quick capture" onClick={() => dialog.current?.showModal()}>
        {captured ? <FiCheck size={16} aria-hidden="true" /> : <FiPlus size={16} aria-hidden="true" />}
        <span role="status">{captured ? "In your inbox" : "Capture"}</span>
      </button>
      <dialog
        ref={dialog}
        className="pa-dialog"
        aria-labelledby="quick-capture-title"
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
      >
        <div className="pa-dialog-body">
          <div className="pw-section-head">
            <h2 id="quick-capture-title" className="pw-section-title">Quick capture</h2>
            <button type="button" className="pa-icon-button" aria-label="Close" onClick={() => dialog.current?.close()}>
              <FiX size={18} aria-hidden="true" />
            </button>
          </div>
          <WorkspaceForm
            action="captureInbox"
            resetOnSuccess
            quiet
            onSuccess={() => {
              dialog.current?.close();
              setCaptured(true);
            }}
          >
            <label className="pw-label">
              A thought, link or client message
              <textarea name="raw_text" required autoFocus className="pw-textarea" maxLength={12000} />
            </label>
            <div className="mt-4 flex justify-end">
              <button type="submit" className="pw-btn pw-btn-primary">Save to inbox</button>
            </div>
          </WorkspaceForm>
        </div>
      </dialog>
    </>
  );
}
