import type { Metadata } from "next";
import ProductImage from "../../components/ProductImage";
import {
  FiArrowLeft,
  FiArrowUpRight,
  FiCheck,
  FiExternalLink,
} from "react-icons/fi";
import Link from "next/link";
import { notFound } from "next/navigation";
import RichHtml from "../../components/RichHtml";
import ProductHtmlFrame from "../../components/ProductHtmlFrame";
import { loadMarketplaceItems } from "../../lib/content";
import "../../components/ClassicHomeSections.css";

// CMS content lives in Supabase; always render fresh so admin edits appear immediately.
export const revalidate = 0;

type PageProps = {
  params: Promise<{ slug: string }>;
};
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://latitibabu.com";

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const marketplaceItems = await loadMarketplaceItems();
  const item = marketplaceItems.find((entry) => entry.slug === slug);

  if (!item) {
    return { title: "Product — Lati Tibabu" };
  }

  return {
    title: `${item.name} — Lati Tibabu`,
    description: item.description,
    alternates: {
      canonical: `/marketplace/${item.slug}`,
    },
    openGraph: {
      title: item.name,
      description: item.description,
      url: `/marketplace/${item.slug}`,
      type: "website",
      images: item.coverImage ? [{ url: item.coverImage, alt: item.name }] : [],
    },
    twitter: {
      card: "summary_large_image",
      title: item.name,
      description: item.description,
      images: item.coverImage ? [item.coverImage] : [],
    },
  };
}

export default async function MarketplaceDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const marketplaceItems = await loadMarketplaceItems();
  const item = marketplaceItems.find((entry) => entry.slug === slug);

  if (!item) {
    notFound();
  }
  const productUrl = `${siteUrl}/marketplace/${item.slug}`;
  const productStructuredData = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: item.name,
    description: item.description,
    image: item.coverImage ? [item.coverImage] : undefined,
    category: item.category,
    sku: item.technicalName,
    brand: {
      "@type": "Brand",
      name: item.authorName || "Lati Tibabu",
    },
    url: productUrl,
    offers: {
      "@type": "Offer",
      url: item.link,
      priceCurrency: "USD",
      price:
        item.price === "Free" ? "0" : item.price.replace(/[^0-9.]/g, "") || "0",
      availability: "https://schema.org/InStock",
    },
  };

  if (item.pageMode === "html" && item.customHtml?.trim()) {
    const showChrome = item.showSiteChrome !== false;
    return (
      <div
        className={
          showChrome
            ? "product-html-shell w-full"
            : "product-html-shell product-standalone w-full"
        }
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(productStructuredData).replace(
              /</g,
              "\\u003c",
            ),
          }}
        />
        <ProductHtmlFrame
          source={item.customHtml}
          title={item.name}
          minHeight={showChrome ? "calc(100dvh - 64px)" : "100dvh"}
          headerOffset={showChrome ? 64 : 0}
        />
      </div>
    );
  }

  return (
    <div className="home-block mono-section pd min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(productStructuredData).replace(
            /</g,
            "\\u003c",
          ),
        }}
      />
      <div className="home-block-frame">
        <Link href="/marketplace" className="pd-back">
          <FiArrowLeft aria-hidden /> All products
        </Link>
        <header className="home-block-head">
          <div>
            <p className="section-kicker">{item.category}</p>
            <h1>{item.name}</h1>
            <p>{item.description}</p>
            <p className="pd-byline">
              Made by {item.authorName || "Lati Tibabu"}
              {item.version ? ` · Version ${item.version}` : ""}
            </p>
          </div>
        </header>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="order-2 min-w-0 space-y-4 lg:order-1">
            <div className="prod-image pd-shot">
              <ProductImage
                src={item.coverImage}
                name={item.name}
                sizes="(min-width: 1024px) 760px, 90vw"
              />
            </div>
            {!!item.highlights?.length && (
              <section className="pd-panel">
                <h2 className="pd-title">
                  Built to make a difference
                </h2>
                <ul className="mt-5 grid gap-4 sm:grid-cols-2">
                  {item.highlights.map((highlight, index) => (
                    <li
                      key={index}
                      className="flex items-start gap-3 text-sm leading-6"
                    >
                      <FiCheck
                        className="mt-1 shrink-0"
                        aria-hidden
                      />
                      {highlight}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {item.detailsHtml && (
              <section className="pd-panel">
                <h2 className="pd-title mb-6">A closer look</h2>
                <RichHtml html={item.detailsHtml} />
              </section>
            )}
            {!!item.screenshots?.length && (
              <section>
                <h2 className="pd-title mb-4 mt-12">
                  Inside the product
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  {item.screenshots.map((src, index) => (
                    <a
                      href={src}
                      target="_blank"
                      rel="noopener noreferrer"
                      key={`${src}-${index}`}
                      className="prod-image pd-shot block"
                      aria-label={`Open ${item.name} screenshot ${index + 1}`}
                    >
                      <ProductImage
                        src={src}
                        name={`${item.name} screenshot ${index + 1}`}
                      />
                      <span className="absolute bottom-3 right-3 rounded-full border border-[var(--deck-line)] bg-[var(--deck-card)] p-2">
                        <FiExternalLink size={14} aria-hidden />
                      </span>
                    </a>
                  ))}
                </div>
              </section>
            )}
          </div>
          <aside className="pd-panel order-1 space-y-6 lg:order-2 lg:sticky lg:top-20">
            <div>
              <p className="home-label">Make it yours</p>
              <p className="pd-price">{item.price}</p>
              <p className="mt-2 text-xs text-[var(--deck-muted)]">
                {item.license || "View licensing on the product website"}
              </p>
            </div>
            <div className="space-y-3">
              {item.link && (
                <a
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="home-button w-full justify-center"
                >
                  {item.price.toLowerCase() === "free"
                    ? "Get it for free"
                    : "Get product"}
                  <FiArrowUpRight aria-hidden />
                </a>
              )}
              {item.livePreview && (
                <a
                  href={item.livePreview}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pd-outline"
                >
                  Live preview <FiArrowUpRight aria-hidden />
                </a>
              )}
            </div>
            <dl className="space-y-4 border-t border-[var(--deck-line)] pt-6 text-sm">
              {[
                ["Version", item.version],
                ["Works with", item.compatibility],
                ["License", item.license],
                ["Technical name", item.technicalName],
                [
                  "Created",
                  item.createdAt
                    ? new Date(item.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })
                    : "",
                ],
              ]
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div
                    key={label}
                    className="flex flex-wrap justify-between gap-2"
                  >
                    <dt className="text-[var(--deck-muted)]">
                      {label}
                    </dt>
                    <dd className="max-w-full break-words font-medium">
                      {value}
                    </dd>
                  </div>
                ))}
            </dl>
            {item.warning && (
              <p className="rounded-xl border border-[var(--deck-line)] bg-[var(--deck-art)] p-4 text-sm leading-6">
                {item.warning}
              </p>
            )}
            <div className="space-y-3 border-t border-[var(--deck-line)] pt-5 text-sm">
              <p className="font-semibold">Have a question?</p>
              {item.contactEmail && (
                <a
                  href={`mailto:${item.contactEmail}`}
                  className="block break-all underline underline-offset-4"
                >
                  {item.contactEmail}
                </a>
              )}
              {[
                ["Product support", item.supportUrl],
                ["Website", item.website],
                ["Explore upgrade", item.upgradeUrl],
              ]
                .filter(([, url]) => url)
                .map(([label, url]) => (
                  <a
                    key={label}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between text-[var(--deck-muted)]"
                  >
                    {label}
                    <FiArrowUpRight aria-hidden />
                  </a>
                ))}
              {!item.contactEmail && !item.supportUrl && (
                <Link
                  href="/#contact"
                  className="block underline underline-offset-4"
                >
                  Get in touch
                </Link>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
