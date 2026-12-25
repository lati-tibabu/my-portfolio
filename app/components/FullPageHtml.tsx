"use client";

import { useEffect, useMemo, useRef } from "react";
import { buildRawSrcDoc } from "./SandboxedHtml";

/** Let keyboard controls (e.g. slide arrows) work without a click first. */
const focusFrame = (frame: HTMLIFrameElement | null) => {
  if (document.activeElement === document.body) frame?.focus();
};

/**
 * Shows an HTML note exactly as written, filling its parent: no site styles,
 * theme or auto-sizing. Like SandboxedHtml, the frame has an opaque origin, so
 * its scripts cannot reach the parent page, cookies, storage or session.
 */
export default function FullPageHtml({ source, title, allowSelection, responsive }: {
  source: string; title: string; allowSelection?: boolean; responsive?: boolean;
}) {
  const srcDoc = useMemo(() => buildRawSrcDoc(source, { allowSelection, responsive }), [source, allowSelection, responsive]);
  const frameRef = useRef<HTMLIFrameElement>(null);

  // A server-rendered frame can finish loading before onLoad is attached.
  useEffect(() => focusFrame(frameRef.current), []);

  return (
    <iframe
      ref={frameRef}
      title={title || "HTML note"}
      srcDoc={srcDoc}
      data-note-ready=""
      sandbox="allow-scripts allow-popups allow-modals allow-downloads"
      allowFullScreen
      referrerPolicy="no-referrer"
      className="block h-full w-full border-0 bg-white"
      onLoad={(event) => focusFrame(event.currentTarget)}
    />
  );
}
