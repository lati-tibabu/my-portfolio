import type { TabKey } from "./types";

export const STORAGE_BUCKET = "portfolio-media";
export const DEFAULT_PLACEHOLDER_IMAGE = "https://placehold.co/600x400@2x.png";

// Fixed singleton id for the hero_content row so re-seeding / admin upserts
// always target the same single row instead of creating duplicates.
export const HERO_SINGLETON_ID = "00000000-0000-0000-0000-000000000001";

export type AdminRole = "admin" | "editor";

export const editorAllowedTabs: TabKey[] = [
  "graphics",
  "marketplace",
  "blog",
  "testimonials",
];

export const adminNavItems: Array<{
  tab: TabKey;
  label: string;
  description: string;
}> = [
  { tab: "graphics", label: "Graphics", description: "Visual work" },
  { tab: "marketplace", label: "Products", description: "Apps and themes" },
  { tab: "blog", label: "Blog", description: "Articles and updates" },
  { tab: "testimonials", label: "Testimonials", description: "Client feedback" },
  { tab: "hero", label: "Hero", description: "Home header" },
  { tab: "dev-journey", label: "Dev Journey", description: "Project highlights" },
  { tab: "certifications", label: "Certifications", description: "Credentials" },
  { tab: "stats", label: "Stats", description: "Home page cards" },
  { tab: "users", label: "Users", description: "Admin accounts" },
  { tab: "notes", label: "Notes", description: "Private markdown" },
  { tab: "resume", label: "Resume", description: "Publish a CV PDF" },
  { tab: "mcp", label: "MCP / Agents", description: "Connect AI tools" },
];

export const isTabAllowedForRole = (tab: TabKey, role: AdminRole) => {
  if (role === "admin") return true;
  return editorAllowedTabs.includes(tab);
};

export const inputClass =
  "w-full rounded-lg border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] px-4 py-3 text-sm text-[var(--color-on-surface)] outline-none focus:border-[var(--color-electric-blue)] focus:ring-2 focus:ring-[var(--color-electric-blue)]/20 transition-all duration-200";

export const labelClass = "block space-y-2 text-sm font-medium text-[var(--color-on-surface)]";

export const sectionClass =
  "rounded-2xl border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] p-6 shadow-[0_4px_6px_-1px_rgba(0,0,0,0.1),0_2px_4px_-2px_rgba(0,0,0,0.1)] hover:shadow-[0_10px_15px_-3px_rgba(0,0,0,0.1),0_4px_6px_-4px_rgba(0,0,0,0.1)] transition-shadow duration-300";
