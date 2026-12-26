"use client";

import { useRouter } from "next/navigation";
import { FiLogOut, FiSearch } from "react-icons/fi";
import { createContext, useContext, type ReactNode } from "react";
import CommandPalette from "../../components/CommandPalette";
import WorkspaceTopbar from "../../components/WorkspaceTopbar";
import WorkspaceWindow from "../../components/WorkspaceWindow";
import { supabaseBrowser } from "../../lib/supabase/browser";
import "../workspace.css";

const AdminStatus = createContext("");

export const useAdminStatus = () => useContext(AdminStatus);

type AdminWorkspaceProps = {
  children: ReactNode;
  date: string;
  sidebar?: ReactNode;
  userEmail?: string | null;
  signedIn?: boolean;
  message?: string;
};

export default function AdminWorkspace({ children, date, sidebar, userEmail, signedIn, message = "" }: AdminWorkspaceProps) {
  const router = useRouter();

  async function signOut() {
    await supabaseBrowser.auth.signOut();
    router.refresh();
  }

  return (
    <WorkspaceWindow
      contentId="admin-content"
      sidebar={sidebar}
      topbar={
        <WorkspaceTopbar
          date={date}
          hasSidebar={Boolean(sidebar)}
          actions={signedIn && (
            <button
              type="button"
              className="pw-btn pw-btn-primary pa-capture"
              onClick={() => void signOut()}
              title={userEmail ? `Sign out ${userEmail}` : "Sign out"}
              aria-label="Sign out"
            >
              <FiLogOut size={16} aria-hidden />
              <span>Sign out</span>
            </button>
          )}
        >
          <button
            type="button"
            className="pa-search text-left"
            onClick={() => window.dispatchEvent(new Event("portfolio:open-command-palette"))}
          >
            <FiSearch size={18} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-sm">Search website…</span>
            <kbd aria-hidden>⌘K</kbd>
          </button>
        </WorkspaceTopbar>
      }
    >
      <CommandPalette />
      <div className={sidebar ? "pw-shell admin-workspace" : "pw-shell admin-workspace admin-workspace-standalone"}>
        <AdminStatus.Provider value={message}>{children}</AdminStatus.Provider>
      </div>
    </WorkspaceWindow>
  );
}
