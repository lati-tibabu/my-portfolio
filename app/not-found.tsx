import type { Metadata } from "next";
import Link from "next/link";
import Logo from "./components/Logo";
import "./components/HeaderBar.css";

export const metadata: Metadata = {
  title: "404 — Page Not Found",
  description: "The page you are looking for could not be found.",
  robots: { index: false, follow: false },
};

const QUICK_ROUTES = [
  { index: "01", label: "Home", detail: "Overview & selected work", href: "/" },
  { index: "02", label: "Products", detail: "Odoo apps & digital tools", href: "/marketplace" },
  { index: "03", label: "Graphics", detail: "Visual & brand design", href: "/graphics" },
  { index: "04", label: "Writing", detail: "Notes & engineering essays", href: "/blog" },
];

export default function NotFound() {
  return (
    <div
      data-not-found-page=""
      className="not-found-shell bg-[var(--color-background)] text-[var(--color-on-background)]"
    >
      <header className="not-found-header">
        <div className="mx-auto flex h-16 w-full max-w-[1280px] items-center px-6">
          <Link
            href="/"
            aria-label="Lati Tibabu home"
            className="inline-flex min-h-11 items-center rounded-sm transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--portfolio-accent)]"
          >
            <Logo />
          </Link>
        </div>
      </header>

      <section
        aria-labelledby="not-found-heading"
        className="flex flex-1 items-center px-6 py-12 sm:py-16"
      >
        <div className="mx-auto grid w-full max-w-[1280px] items-center gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
          <div className="animate-fade-up">
            <p className="not-found-eyebrow font-mono text-xs tracking-wide text-[var(--color-on-surface-variant)]">
              Error 404 · Page not found
            </p>
            <h1
              id="not-found-heading"
              className="mt-5 font-heading text-[clamp(2.5rem,5.5vw,4.75rem)] font-medium leading-[1.02] tracking-[-0.06em] text-[var(--color-on-surface)]"
            >
              This route drifted off the grid.
            </h1>
            <p className="mt-5 max-w-[46ch] text-base leading-7 text-[var(--color-on-surface-variant)]">
              The link may be outdated, the slug might have moved, or nothing has
              been built at this address yet.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/" className="portfolio-button portfolio-button-primary not-found-primary">
                <span aria-hidden="true">←</span>
                Back to home
              </Link>
              <Link href="/marketplace" className="portfolio-button not-found-secondary">
                Browse products
              </Link>
            </div>
          </div>

          <aside
            aria-label="Suggested destinations"
            className="not-found-card animate-fade-up rounded-xl border border-[var(--color-surface-border)] p-6 sm:p-8"
          >
            <div className="flex items-center justify-between gap-4 border-b border-[var(--color-surface-border)] pb-4 font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--color-on-surface-variant)]">
              <span>HTTP / 404</span>
              <span className="inline-flex items-center gap-2">
                <span className="not-found-status-dot h-2 w-2 rounded-full" aria-hidden="true" />
                Missing route
              </span>
            </div>

            <div className="py-7 sm:py-8">
              <p
                aria-hidden="true"
                className="font-heading text-[clamp(4.75rem,11vw,8.25rem)] font-semibold leading-none tracking-[-0.08em] text-[var(--color-on-surface)] select-none"
              >
                4<span className="not-found-numeral-accent">0</span>4
              </p>
              <p className="mt-3 font-mono text-xs text-[var(--color-on-surface-variant)]">
                Try one of the main sections instead:
              </p>
            </div>

            <nav aria-label="Quick links" className="divide-y divide-[var(--color-surface-border)] border-t border-[var(--color-surface-border)]">
              {QUICK_ROUTES.map((route) => (
                <Link
                  key={route.href}
                  href={route.href}
                  className="group flex min-h-12 items-center justify-between gap-4 py-3 transition-colors hover:text-[var(--color-on-surface)]"
                >
                  <div className="flex min-w-0 items-baseline gap-3">
                    <span className="font-mono text-[11px] text-[var(--color-on-surface-variant)]">
                      {route.index}
                    </span>
                    <span className="font-medium text-sm text-[var(--color-on-surface)] group-hover:underline group-hover:underline-offset-4">
                      {route.label}
                    </span>
                    <span className="hidden truncate text-xs text-[var(--color-on-surface-variant)] sm:inline">
                      {route.detail}
                    </span>
                  </div>
                  <span
                    aria-hidden="true"
                    className="font-mono text-xs text-[var(--color-on-surface-variant)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--color-on-surface)]"
                  >
                    ↗
                  </span>
                </Link>
              ))}
            </nav>
          </aside>
        </div>
      </section>

      <div className="px-6 py-5">
        <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-3 border-t border-[var(--color-surface-border)] pt-5 text-xs text-[var(--color-on-surface-variant)]">
          <p>© {new Date().getFullYear()} Lati Tibabu</p>
          <Link href="/" className="hover:text-[var(--color-on-surface)] hover:underline hover:underline-offset-4">
            latitibabu.com
          </Link>
        </div>
      </div>
    </div>
  );
}
