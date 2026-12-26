"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { TabKey } from "../../lib/types";
import WorkspaceHeader from "../WorkspaceHeader";

export default function EditorHeader({ tab, title, children }: {
  tab: TabKey;
  title: string;
  children: ReactNode;
}) {
  const header = useRef<HTMLDivElement>(null);

  useEffect(() => {
    header.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);

  return (
    <div tabIndex={-1} ref={header} className="studio-editor-header" aria-label={title}>
      <WorkspaceHeader activeTab={tab} title={title} actions={children} />
    </div>
  );
}
