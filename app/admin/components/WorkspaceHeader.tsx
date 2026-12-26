import { adminNavItems } from "../lib/constants";
import type { TabKey } from "../lib/types";

type WorkspaceHeaderProps = {
  activeTab: TabKey | "overview" | "analytics";
  message?: string;
};

export default function WorkspaceHeader({ activeTab, message }: WorkspaceHeaderProps) {
  const title = activeTab === "overview" ? "Portfolio overview" :
    activeTab === "analytics" ? "Analytics" :
      adminNavItems.find((item) => item.tab === activeTab)?.label;

  return (
    <header className="pw-head">
      <div>
        <p className="pw-kicker">Content studio</p>
        <h1 className="pw-title">{title}</h1>
        {message && <p role="status" className="pw-subtitle">{message}</p>}
      </div>
    </header>
  );
}
