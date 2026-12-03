import type { Metadata } from "next";
import BlogCatalog from "../components/BlogCatalog";
import { loadBlogPosts } from "../lib/content";

// CMS content lives in Supabase; always render fresh so admin edits appear immediately.
export const revalidate = 0;

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://latitibabu.com";
const canonicalUrl = `${siteUrl}/blog`;

export const metadata: Metadata = {
  title: "Blog — Lati Tibabu",
  description: "Notes, project updates, and design thoughts from Lati Tibabu.",
  alternates: {
    canonical: "/blog",
  },
  openGraph: {
    title: "Blog — Lati Tibabu",
    description: "Notes, project updates, and design thoughts from Lati Tibabu.",
    url: "/blog",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Blog — Lati Tibabu",
    description: "Notes, project updates, and design thoughts from Lati Tibabu.",
  },
};

type PageProps = {
  searchParams: Promise<{ tag?: string }>;
};

export default async function BlogPage({ searchParams }: PageProps) {
  const [blogPosts, { tag }] = await Promise.all([
    loadBlogPosts(),
    searchParams,
  ]);

  const blogStructuredData = {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: "Lati Tibabu Blog",
    description: "Notes, project updates, and design thoughts from Lati Tibabu.",
    url: canonicalUrl,
    inLanguage: "en",
  };

  return (
    <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-on-background)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(blogStructuredData) }}
      />
      <section className="editorial-intro portfolio-intro">
        <div className="portfolio-frame mx-auto max-w-[1120px]">
          <p className="portfolio-eyebrow font-label text-[11px] uppercase tracking-[0.24em] text-[var(--color-electric-blue)]">
            Portfolio · Writing
          </p>
          <h1 className="editorial-title portfolio-title">Notes from the work</h1>
          <p className="mt-5 max-w-[640px] text-[17px] leading-[1.75] text-[var(--color-on-surface-variant)]">
            Practical notes on building products, shaping interfaces, and the
            details that make digital work feel considered.
          </p>
        </div>
      </section>

      <BlogCatalog posts={blogPosts} initialTag={tag?.trim() ?? ""} />
    </div>
  );
}
