"use client";

import { useAdminAuth } from "../lib/useAdminAuth";
import AdminLoginScreen from "../components/AdminLoginScreen";
import AdminSidebar from "../components/AdminSidebar";
import AdminWorkspace from "../components/AdminWorkspace";
import AnalyticsPanel from "../components/AnalyticsPanel";
import WorkspaceHeader from "../components/WorkspaceHeader";

export default function AdminAnalyticsConsole({ date }: { date: string }) {
  const auth = useAdminAuth();
  const ready = auth.signedIn && auth.adminRole === "admin" && !auth.loadingSession && !auth.loadingProfile;

  return (
    <AdminWorkspace
      date={date}
      signedIn={auth.signedIn && !auth.loadingProfile}
      userEmail={auth.sessionUser?.email}
      sidebar={ready ? <AdminSidebar activeTab="analytics" userRole="admin" /> : undefined}
    >
      {auth.loadingSession || auth.loadingProfile ? (
        <div role="status" className="pw-card mx-auto max-w-md text-center">
          <p className="pw-section-title">Loading admin session…</p>
        </div>
      ) : !auth.signedIn ? (
        <AdminLoginScreen {...auth} />
      ) : ready ? (
        <>
          <WorkspaceHeader activeTab="analytics" />
          <AnalyticsPanel />
        </>
      ) : (
        <div className="pw-card mx-auto max-w-md">
          <h1 className="pw-section-title">Analytics access required</h1>
          <p className="pw-subtitle">Only administrators can view analytics.</p>
        </div>
      )}
    </AdminWorkspace>
  );
}
