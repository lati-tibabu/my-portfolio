import type { ReactNode } from "react";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import { loadSidebar } from "../../lib/personal/dashboard";
import { personalTimezone } from "../../lib/personal/model";
import PersonalSidebar from "./PersonalSidebar";
import PersonalTopbar from "./PersonalTopbar";
import WorkspaceWindow, { formatWorkspaceDate } from "../../components/WorkspaceWindow";

/** The window around every private page: the sidebar, the top bar and the page itself. */
export default async function PersonalShell({ children }: { children: ReactNode }) {
  const client = await requirePersonalAdmin();
  const sidebar = await loadSidebar(client);
  const date = formatWorkspaceDate(personalTimezone);

  return (
    <WorkspaceWindow
      contentId="personal-content"
      sidebar={<PersonalSidebar {...sidebar} />}
      topbar={<PersonalTopbar date={date} />}
    >
      {children}
    </WorkspaceWindow>
  );
}
