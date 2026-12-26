"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "../lib/supabase/browser";
import { sectionClass } from "./lib/constants";
import { loadAll } from "./lib/crud";
import { useAdminAuth } from "./lib/useAdminAuth";
import { adminNavItems, isTabAllowedForRole } from "./lib/constants";
import type {
  BlogRecord,
  CertificationRecord,
  DevJourneyRecord,
  GraphicsRecord,
  HeroRecord,
  MarketplaceRecord,
  StatsRecord,
  TabKey,
  TestimonialRecord,
} from "./lib/types";
import AdminLoginScreen from "./components/AdminLoginScreen";
import AdminSidebar from "./components/AdminSidebar";
import AdminWorkspace from "./components/AdminWorkspace";
import StudioOverview from "./components/StudioOverview";
import WorkspaceHeader from "./components/WorkspaceHeader";
import GraphicsPanel from "./components/GraphicsPanel";
import MarketplacePanel from "./components/MarketplacePanel";
import BlogPanel from "./components/BlogPanel";
import TestimonialsPanel from "./components/TestimonialsPanel";
import HeroPanel from "./components/HeroPanel";
import DevJourneyPanel from "./components/DevJourneyPanel";
import CertificationsPanel from "./components/CertificationsPanel";
import StatsPanel from "./components/StatsPanel";
import UsersPanel from "./components/UsersPanel";
import ResumePanel from "./components/ResumePanel";
import McpPanel from "./components/McpPanel";
import NotesPanel from "./components/NotesPanel";

export default function AdminConsole({ date }: { date: string }) {
  const auth = useAdminAuth();
  const [activeTab, setActiveTab] = useState<TabKey | "overview">("overview");
  const [initialDraft, setInitialDraft] = useState<BlogRecord>();
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const syncTab = () => {
      const tab = window.location.hash.slice(1) as TabKey;
      const canOpenTab =
        auth.adminRole &&
        adminNavItems.some((item) => item.tab === tab) &&
        isTabAllowedForRole(tab, auth.adminRole);
      setInitialDraft(undefined);
      setActiveTab(canOpenTab ? tab : "overview");
    };
    syncTab();
    window.addEventListener("hashchange", syncTab);
    return () => window.removeEventListener("hashchange", syncTab);
  }, [auth.adminRole]);

  const handleTabChange = (tab: TabKey | "overview") => {
    if (tab === "overview" || (auth.adminRole && isTabAllowedForRole(tab, auth.adminRole))) {
      setInitialDraft(undefined);
      setActiveTab(tab);
      window.history.replaceState(null, "", tab === "overview" ? "/admin" : `/admin#${tab}`);
    }
  };
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [loadMessage, setLoadMessage] = useState("");
  useEffect(() => {
    setMessage("");
    window.scrollTo(0, 0);
  }, [activeTab]);

  const [graphics, setGraphics] = useState<GraphicsRecord[]>([]);
  const [marketplace, setMarketplace] = useState<MarketplaceRecord[]>([]);
  const [blog, setBlog] = useState<BlogRecord[]>([]);
  const [testimonials, setTestimonials] = useState<TestimonialRecord[]>([]);
  const [hero, setHero] = useState<HeroRecord | null>(null);
  const [devJourney, setDevJourney] = useState<DevJourneyRecord[]>([]);
  const [certifications, setCertifications] = useState<CertificationRecord[]>([]);
  const [stats, setStats] = useState<StatsRecord[]>([]);

  const reload = async () => {
    setBusy(true);
    try {
      const result = await loadAll(supabaseBrowser);
      setGraphics(result.graphics);
      setMarketplace(result.marketplace);
      setBlog(result.blog);
      setTestimonials(result.testimonials);
      setHero(result.hero);
      setDevJourney(result.devJourney);
      setCertifications(result.certifications);
      setStats(result.stats);
      setLoaded(result.overviewAvailable);
      setLoadMessage(result.message);
    } catch (error) {
      setLoaded(false);
      setLoadMessage(
        error instanceof Error
          ? error.message
          : "Could not load CMS content.",
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (auth.signedIn && auth.adminRole) {
      void reload();
    }
    // Load content after sign-in and role verification.
  }, [auth.signedIn, auth.adminRole]);

  if (auth.loadingSession || auth.loadingProfile) {
    const loadingLabel = auth.loadingSession
      ? "Checking your session"
      : "Loading your admin profile";

    return (
      <AdminWorkspace date={date}>
        <div role="status" className="pw-card mx-auto max-w-md text-center">
          <p className="pw-section-title">{loadingLabel}…</p>
        </div>
      </AdminWorkspace>
    );
  }

  if (!auth.signedIn) {
    return (
      <AdminWorkspace date={date}>
        <AdminLoginScreen {...auth} />
      </AdminWorkspace>
    );
  }

  if (!auth.adminRole) {
    return (
      <AdminWorkspace date={date} signedIn userEmail={auth.sessionUser?.email}>
        <div className="pw-card mx-auto max-w-md">
          <h1 className="pw-section-title">CMS access required</h1>
          <p className="pw-subtitle">Ask a portfolio administrator to grant this account access.</p>
        </div>
      </AdminWorkspace>
    );
  }

  return (
    <AdminWorkspace
      date={date}
      signedIn
      message={loadMessage || message || (busy && !loaded ? "Loading content…" : "")}
      userEmail={auth.sessionUser?.email}
      sidebar={<AdminSidebar activeTab={activeTab} onChange={handleTabChange} userRole={auth.adminRole} />}
    >
      {["overview", "resume"].includes(activeTab) && <WorkspaceHeader activeTab={activeTab} />}
      {activeTab === "overview" && (
        <StudioOverview
          posts={blog}
          products={marketplace.length}
          graphics={graphics.length}
          testimonials={testimonials.length}
          loaded={loaded}
          busy={busy}
          isAdmin={auth.adminRole === "admin"}
          onOpen={handleTabChange}
          onEditDraft={(draft) => {
            handleTabChange("blog");
            setInitialDraft(draft);
          }}
        />
      )}

      {activeTab === "graphics" && (
        <GraphicsPanel
          records={graphics}
          reload={reload}
          busy={busy}
          setBusy={setBusy}
          setMessage={setMessage}
          adminName={auth.adminName}
        />
      )}

      {activeTab === "marketplace" && (
        <MarketplacePanel
          records={marketplace}
          reload={reload}
          busy={busy}
          setBusy={setBusy}
          setMessage={setMessage}
          adminName={auth.adminName}
        />
      )}

      {activeTab === "blog" && (
        <BlogPanel
          key={initialDraft?.id ?? "blog"}
          initialDraft={initialDraft}
          records={blog}
          reload={reload}
          busy={busy}
          setBusy={setBusy}
          setMessage={setMessage}
          adminName={auth.adminName}
        />
      )}

      {activeTab === "testimonials" && (
        <TestimonialsPanel
          records={testimonials}
          reload={reload}
          busy={busy}
          setBusy={setBusy}
          setMessage={setMessage}
        />
      )}

      {activeTab === "hero" && auth.adminRole === "admin" && (
        <HeroPanel
          record={hero}
          reload={reload}
          busy={busy}
          setBusy={setBusy}
          setMessage={setMessage}
        />
      )}

      {activeTab === "dev-journey" && auth.adminRole === "admin" && (
        <DevJourneyPanel
          records={devJourney}
          reload={reload}
          busy={busy}
          setBusy={setBusy}
          setMessage={setMessage}
        />
      )}

      {activeTab === "certifications" && auth.adminRole === "admin" && (
        <CertificationsPanel
          records={certifications}
          reload={reload}
          busy={busy}
          setBusy={setBusy}
          setMessage={setMessage}
        />
      )}

      {activeTab === "stats" && auth.adminRole === "admin" && (
        <StatsPanel
          records={stats}
          reload={reload}
          busy={busy}
          setBusy={setBusy}
          setMessage={setMessage}
        />
      )}

      {activeTab === "users" && auth.adminRole === "admin" && (
        <UsersPanel
          currentUserId={auth.sessionUser?.id}
          currentUserEmail={auth.sessionUser?.email}
          adminName={auth.adminName}
          onAdminNameChange={auth.updateDisplayName}
          busy={busy}
          setBusy={setBusy}
          setMessage={setMessage}
        />
      )}

      {activeTab === "resume" && auth.adminRole === "admin" && <ResumePanel />}
      {activeTab === "notes" && auth.adminRole === "admin" && (
        <NotesPanel setMessage={setMessage} />
      )}
      {activeTab === "mcp" && auth.adminRole === "admin" && <McpPanel />}

      {activeTab !== "overview" && !isTabAllowedForRole(activeTab, auth.adminRole) && (
        <div className={sectionClass}>
          <p className="text-sm text-[var(--color-on-surface-variant)]">
            You do not have access to this section.
          </p>
        </div>
      )}
    </AdminWorkspace>
  );
}
