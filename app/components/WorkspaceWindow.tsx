import type { ReactNode } from "react";
import "../personal/workspace.css";
import "../personal/shell.css";

/* Restore the collapsed sidebar before first paint. */
const restoreSidebar = `try{if(localStorage.getItem("personal-sidebar")==="collapsed")document.documentElement.dataset.personalSidebar="collapsed"}catch{}`;

export function formatWorkspaceDate(timeZone: string) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long", month: "long", day: "numeric", timeZone,
  }).format(new Date());
}

type WorkspaceWindowProps = {
  children: ReactNode;
  contentId: string;
  sidebar?: ReactNode;
  topbar: ReactNode;
};

export default function WorkspaceWindow({ children, contentId, sidebar, topbar }: WorkspaceWindowProps) {
  return (
    <div className="personal-space pa-shell">
      {sidebar && <script dangerouslySetInnerHTML={{ __html: restoreSidebar }} />}
      <a className="skip-link" href={`#${contentId}`}>Skip navigation</a>
      <div className="pa-window" data-sidebar={sidebar ? undefined : "none"}>
        {sidebar}
        <div className="pa-main">
          {topbar}
          <div id={contentId} tabIndex={-1} className="pa-content">{children}</div>
        </div>
      </div>
    </div>
  );
}
