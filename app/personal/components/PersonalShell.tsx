import type { ReactNode } from "react";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import { loadSidebar } from "../../lib/personal/dashboard";
import { personalTimezone } from "../../lib/personal/model";
import PersonalSidebar from "./PersonalSidebar";
import PersonalTopbar from "./PersonalTopbar";
import "../workspace.css";
import "../shell.css";

/* Runs before the first paint, so a collapsed sidebar never opens and snaps shut. */
const restoreSidebar = `try{if(localStorage.getItem("personal-sidebar")==="collapsed")document.documentElement.dataset.personalSidebar="collapsed"}catch{}`;

/** The window around every private page: the sidebar, the top bar and the page itself. */
export default async function PersonalShell({ children }: { children: ReactNode }) {
  const client = await requirePersonalAdmin();
  const sidebar = await loadSidebar(client);
  const date = new Intl.DateTimeFormat("en-US", {
    weekday: "long", month: "long", day: "numeric", timeZone: personalTimezone,
  }).format(new Date());

  return (
    <div className="personal-space pa-shell">
      <script dangerouslySetInnerHTML={{ __html: restoreSidebar }} />
      <a className="skip-link" href="#personal-content">Skip navigation</a>
      <div className="pa-window">
        <PersonalSidebar {...sidebar} />
        <div className="pa-main">
          <PersonalTopbar date={date} />
          <div id="personal-content" tabIndex={-1} className="pa-content">{children}</div>
        </div>
      </div>
    </div>
  );
}
