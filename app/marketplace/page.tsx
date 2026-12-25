import ProductCatalog from "../components/ProductCatalog";
import type { Metadata } from "next";
import Link from "next/link";
import { loadMarketplaceItems } from "../lib/content";
import "../components/ClassicHomeSections.css";

// CMS content lives in Supabase; always render fresh so admin edits appear immediately.
export const revalidate = 0;

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://latitibabu.com";
const canonicalUrl = `${siteUrl}/marketplace`;

export const metadata: Metadata = {
  title: "Products — Lati Tibabu",
  description:
    "Explore digital products, apps, themes, templates, and tools with details, previews, pricing, and support.",
  alternates: {
    canonical: "/marketplace",
  },
  openGraph: {
    title: "Products — Lati Tibabu",
    description:
      "Explore digital products, apps, themes, templates, and tools with details, previews, pricing, and support.",
    url: "/marketplace",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Products — Lati Tibabu",
    description:
      "Explore digital products, apps, themes, templates, and tools with details, previews, pricing, and support.",
  },
};

export default async function MarketplacePage() {
  const marketplaceItems = await loadMarketplaceItems();
  const marketplaceStructuredData = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Digital product catalog",
    url: canonicalUrl,
    numberOfItems: marketplaceItems.length,
    itemListElement: marketplaceItems.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: `${siteUrl}/marketplace/${item.slug}`,
      name: item.name,
    })),
  };

  return (
    <div className="home-block mono-section catalog min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(marketplaceStructuredData).replace(
            /</g,
            "\\u003c",
          ),
        }}
      />
      <div className="home-block-frame">
        <div className="home-block-head">
          <div>
            <p className="section-kicker">The product collection</p>
            <h1>Small tools. Better everyday work.</h1>
            <p>Thoughtfully built apps, themes, and digital tools. Explore the details, find your fit, and make your workflow a little better.</p>
          </div>
          <Link href="/#contact" className="home-button">
            Need something custom? <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <ProductCatalog items={marketplaceItems} />
      </div>
    </div>
  );
}
