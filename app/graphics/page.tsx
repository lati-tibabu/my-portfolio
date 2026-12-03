import CollectionEmptyState from "../components/CollectionEmptyState";
import type { Metadata } from "next";
import Link from "next/link";
import Icon from "../components/Icon";
import GraphicsCardsClient from "../components/GraphicsCardsClient";
import { loadGraphicsItems } from "../lib/content";

// CMS content lives in Supabase; always render fresh so admin edits appear immediately.
export const revalidate = 0;

const PAGE_SIZE = 6;

export const metadata: Metadata = {
  title: "Graphics — Lati Tibabu",
  description:
    "A selection of posters, event banners, and brand visuals by Lati Tibabu.",
};

type PageProps = {
  searchParams: Promise<{ page?: string }>;
};

export default async function GraphicsPage({ searchParams }: PageProps) {
  const graphicsItems = await loadGraphicsItems();
  const { page } = await searchParams;
  const currentPage = Math.max(Number.parseInt(page ?? "1", 10) || 1, 1);
  const totalPages = Math.max(Math.ceil(graphicsItems.length / PAGE_SIZE), 1);
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const pageItems = graphicsItems.slice(startIndex, startIndex + PAGE_SIZE);

  return (
    <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-on-background)]">
      <section className="portfolio-intro px-6 pt-24 pb-12">
        <div className="portfolio-frame gallery-intro mx-auto max-w-[1100px] space-y-4 text-center">
          <p className="portfolio-eyebrow font-label text-[11px] uppercase tracking-[0.24em] text-[var(--color-electric-blue)]">
            Portfolio · Creative
          </p>
          <h1 className="portfolio-title font-heading text-[36px] md:text-[52px] text-[var(--color-on-surface)]">
            Graphics work
          </h1>
          <p className="text-[16px] text-[var(--color-on-surface-variant)] max-w-[640px] mx-auto gallery-description">
            A curated gallery of event banners, posters, and brand visuals
            designed for community initiatives.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-[var(--color-electric-blue)]"
          >
            <Icon name="arrow-left" size={16} /> Back to home
          </Link>
        </div>
      </section>

      <section className="gallery-content px-6 pb-20">
        {graphicsItems.length === 0 && <CollectionEmptyState title="New work is on the way" description="Check back for posters, event artwork, and brand visuals, or get in touch about a design project." />}
        <GraphicsCardsClient items={pageItems} />

        {totalPages > 1 && <nav aria-label="Graphics pages" className="portfolio-frame max-w-[1100px] mx-auto mt-10 flex flex-wrap items-center justify-center gap-3 text-[12px] font-semibold uppercase tracking-[0.12em]">
          {Array.from({ length: totalPages }, (_, index) => index + 1).map(
            (pageNumber) => (
              <Link
                key={pageNumber}
                href={`/graphics?page=${pageNumber}`}
                aria-current={pageNumber === safePage ? "page" : undefined}
                className={`rounded-full border px-4 py-2 transition ${
                  pageNumber === safePage
                    ? "border-[var(--color-electric-blue)] bg-[var(--color-on-surface)] text-[var(--color-background)]"
                    : "border-[var(--color-surface-border)] text-[var(--color-on-surface-variant)] hover:border-[var(--color-electric-blue)] hover:text-[var(--color-on-surface)]"
                }`}
              >
                {pageNumber}
              </Link>
            ),
          )}
        </nav>}
      </section>
    </div>
  );
}
