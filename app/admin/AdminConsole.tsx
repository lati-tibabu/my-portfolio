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

export default function AdminConsole() {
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
  const [message, setMessage] = useState(
    "Sign in to manage content.",
  );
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
    setMessage("Loading content...");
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
      setMessage(result.message);
    } catch (error) {
      setLoaded(false);
      setMessage(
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
      <div className="flex min-h-[calc(100vh-80px)] w-full items-center justify-center px-6">
        <div className="flex w-full max-w-sm flex-col items-center justify-center text-center">
          <div
            className="mb-5 flex h-12 w-12 items-center justify-center rounded-full border border-[var(--color-outline)] bg-[var(--color-surface)] shadow-sm"
            role="status"
            aria-label={loadingLabel}
          >
            <span className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--color-on-surface)] border-r-transparent" />
          </div>

          <p className="text-sm font-medium text-[var(--color-on-surface)]">
            {loadingLabel}
          </p>
          <p className="mt-1 text-xs text-[var(--color-on-surface-variant)]">
            Please wait a moment.
          </p>
        </div>
      </div>
    );
  }

  if (!auth.signedIn) {
    return (
      <AdminLoginScreen
        authEmail={auth.authEmail}
        authPassword={auth.authPassword}
        authMessage={auth.authMessage}
        busy={auth.busy}
        setAuthEmail={auth.setAuthEmail}
        setAuthPassword={auth.setAuthPassword}
        signIn={auth.signIn}
      />
    );
  }

  if (!auth.adminRole) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-6 py-16">
        <h1 className="text-xl font-semibold">CMS access required</h1>
        <p>Ask a portfolio administrator to grant this account access.</p>
        <button className="btn" onClick={() => void supabaseBrowser.auth.signOut()}>
          Sign out
        </button>
      </div>
    );
  }

  return (
    <div className="admin-workspace mx-auto grid w-full min-w-0 max-w-[1440px] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-8 lg:px-8 lg:py-8">
      <AdminSidebar
        activeTab={activeTab}
        onChange={handleTabChange}
        userEmail={auth.sessionUser?.email}
        userRole={auth.adminRole}
      />

      <div className="min-w-0 space-y-5">
        <WorkspaceHeader activeTab={activeTab} message={message} busy={busy} />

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
      </div>
    </div>
  );
}
