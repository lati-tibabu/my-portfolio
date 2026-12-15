import type { Metadata } from "next";
import { loadActiveResume } from "./lib/resume/public";
import { RESUME_DOWNLOAD_PATH } from "./lib/resume/shared";
import Image from "next/image";
import Link from "next/link";
import AnimatedStatValue from "./components/AnimatedStatValue";
import MarkdownText from "./components/MarkdownText";
import ProjectJourney from "./components/ProjectJourney";
import SelectedProjects from "./components/SelectedProjects";
import ProjectBrief from "./components/ProjectBrief";
import ClassicHomeSections from "./components/ClassicHomeSections";
import { getPortfolioAppearance } from "./lib/portfolioAppearance";
import ProductImage from "./components/ProductImage";
import Icon from "./components/Icon";
import TestimonialsMarquee from "./components/TestimonialsMarquee";
import {
  devJourneyItems as defaultDevJourneyItems,
  heroContent as defaultHeroContent,
  stats as defaultStats,
} from "./data/cms";
import type {
  DevJourneyItem,
  HeroContent,
} from "./data/cms";
import {
  loadDevJourneyItems,
  loadGraphicsItems,
  loadHeroContent,
  loadMarketplaceItems,
  loadMostViewedBlogPosts,
  loadStats,
  loadTestimonials,
} from "./lib/content";

// CMS content lives in Supabase; always render fresh so admin edits appear immediately.
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Lati Tibabu — Full Stack & Odoo ERP Developer",
  description:
    "Lati Tibabu builds scalable web apps, Odoo ERP solutions, and digital products. Based in Ethiopia, available for freelance work globally.",
  keywords: [
    "Full Stack Developer",
    "Odoo ERP",
    "Digital Products",
    "Odoo Themes",
    "Next.js",
    "Python",
  ],
};

const graphicsPreview = [
  "/Images/Graphics/akkamitti_qophoofna_2025.png",
  "/Images/Graphics/duula_kadhannaa_2023.png",
  "/Images/Graphics/gc_night_2025.png",
  "/Images/Graphics/faith_success_2025.png",
];

export default async function Home() {
  const [
    marketplaceItems,
    heroFromCms,
    testimonials,
    devJourneyFromCms,
    statsFromCms,
    graphicsFromCms,
    mostViewedPosts,
    appearance,
    activeResume,
  ] = await Promise.all([
    loadMarketplaceItems(),
    loadHeroContent(),
    loadTestimonials(),
    loadDevJourneyItems(),
    loadStats(),
    loadGraphicsItems(),
    loadMostViewedBlogPosts(3),
    getPortfolioAppearance(),
    loadActiveResume(),
  ]);
  const classic = appearance === "classic";
  const hero: HeroContent = heroFromCms ?? defaultHeroContent;
  const aura = marketplaceItems.find((item) => /aura.*backend/i.test(item.name));
  const featuredProduct = aura ?? marketplaceItems[0];
  const devJourney: DevJourneyItem[] =
    devJourneyFromCms.length > 0 ? devJourneyFromCms : defaultDevJourneyItems;
  const stats = statsFromCms.length > 0 ? statsFromCms : defaultStats;
  const graphicsGalleryPreview =
    graphicsFromCms.length > 0
      ? graphicsFromCms.slice(0, 4).map((item) => ({
          src: item.image,
          title: item.title,
          category: item.category,
        }))
      : graphicsPreview.map((src, idx) => ({
          src,
          title: `Graphics preview ${idx + 1}`,
          category: "Visual design",
        }));

  const isResumeCta = /(?:\b(?:cv|resume)\b|résumé)/i.test(hero.cta2Label ?? "") ||
    /^\/(?:cv|LatiTibabu_CV[.]pdf)(?:[?#]|$)/i.test(hero.cta2Href ?? "");
  const resumeCta = {
    label: isResumeCta ? hero.cta2Label || "Download CV" : "Download CV",
    href: activeResume ? RESUME_DOWNLOAD_PATH : undefined,
    primary: false,
  };
  const heroCtas = [
    { label: hero.cta1Label, href: hero.cta1Href, primary: true },
    isResumeCta ? resumeCta : { label: hero.cta2Label, href: hero.cta2Href, primary: false },
    { label: hero.cta3Label, href: hero.cta3Href, primary: false },
    ...(!isResumeCta ? [resumeCta] : []),
  ].map((cta) => ({ ...cta, href: cta.href === "/#skills" || cta.href === "#skills" ? "/about#skills" : cta.href })).filter((cta) => cta.label?.trim() && cta.href?.trim()) as {
    label: string;
    href: string;
    primary: boolean;
  }[];

  const isCentered = hero.layout === "centered";
  const showHeroImage = hero.imageEnabled && !isCentered && !!hero.imageUrl;

  const heroText = (
    <div
      className={`hero-copy animate-fade-up ${isCentered ? "hero-copy-centered" : ""}`}
    >
      <p className={classic
        ? "font-label text-[11px] uppercase tracking-[0.24em] text-[var(--color-electric-blue)]"
        : "hero-specialty font-mono"
      }>
        {hero.eyebrow}
      </p>
      <h1 className="hero-title font-heading">
        {hero.headline}
      </h1>
      <MarkdownText
        content={hero.bodyMd}
        className="hero-description [&_p+p]:mt-4"
      />
      {heroCtas.length > 0 && (
        <div
          className={`flex flex-wrap items-center gap-3 ${isCentered ? "justify-center" : ""}`}
        >
          {heroCtas.map((cta) => {
            const external = /^https?:\/\//i.test(cta.href);
            const className = cta.primary
              ? "portfolio-button portfolio-button-primary"
              : "portfolio-button";
            if (cta.href === RESUME_DOWNLOAD_PATH) {
              return <a key={cta.href} href={cta.href} className={className}>{cta.label}</a>;
            }
            return external ? (
              <a
                key={cta.href}
                href={cta.href}
                target="_blank"
                rel="noopener noreferrer"
                className={className}
              >
                {cta.label}
              </a>
            ) : (
              <Link key={cta.href} href={cta.href} className={className}>
                {cta.label}
              </Link>
            );
          })}
        </div>
      )}
      {!classic && <a href="#services" className="hero-brief-link">Build a project brief</a>}
    </div>
  );

  const heroArtwork = hero.imageUrl ? (
    <Image
      src={hero.imageUrl}
      alt={hero.imageAlt || hero.headline}
      fill
      sizes="(min-width: 1024px) 420px, (min-width: 480px) 400px, 90vw"
      className="object-cover"
      priority
    />
  ) : null;
  const availability = (hero.availabilityLabel || hero.availabilityValue) && (
    <div className={classic ? "hero-availability" : "portrait-availability"}>
      {hero.availabilityLabel && (
        <span className="font-label text-[10px] uppercase tracking-[0.2em] text-[var(--color-electric-blue)]">
          {hero.availabilityLabel}
        </span>
      )}
      {hero.availabilityValue && (
        <span className="inline-flex items-center gap-2 font-medium text-[var(--color-on-surface)]">
          <span className="relative h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true">
            {classic && <span className="absolute inset-0 rounded-full bg-emerald-500 opacity-75 motion-safe:animate-ping" />}
          </span>
          {hero.availabilityValue}
        </span>
      )}
    </div>
  );

  const heroImage = classic ? (
    <div className="hero-portrait">
      <div className="hero-portrait-frame">
        <div className="relative aspect-square overflow-hidden rounded-lg">{heroArtwork}</div>
        {availability}
      </div>
    </div>
  ) : (
    <figure className="hero-portrait portrait-figure">
      <div className={`portrait-art ${hero.imageUrl === "/me4.png" || hero.imageUrl === "/me-line-portrait.png" ? "portrait-art-ink" : "portrait-art-photo"}`}>
        {heroArtwork}
      </div>
      <figcaption className="portrait-caption">
        <div className="portrait-identity">
          <span>Lati Tibabu</span>
          <span className="font-mono">Addis Ababa, ET</span>
        </div>
        {availability}
      </figcaption>
    </figure>
  );

  return (
    <div data-home-ui={classic ? "classic" : "current"} className="min-h-screen bg-[var(--color-background)] text-[var(--color-on-background)]">
      <section className={classic ? "home-hero" : "home-hero home-hero-current"} data-layout={hero.layout}>
        <div className={`hero-layout mx-auto max-w-[1280px] ${showHeroImage ? "hero-layout-split" : "hero-layout-text"} ${isCentered ? "hero-layout-centered" : ""}`}>
          {heroText}
          {showHeroImage && heroImage}
        </div>
      </section>

      {classic ? (
        <>
          <ClassicHomeSections stats={stats} productCount={marketplaceItems.length} />
          <ProjectJourney projects={devJourney} />
        </>
      ) : (
        <>
          <section id="marketplace" className="home-showcase px-6" aria-labelledby="showcase-heading">
            <div className="mx-auto max-w-[1280px]">
              <div className="showcase-heading">
                <h2 id="showcase-heading" className="home-section-title font-heading">Explore my work</h2>
                <Link href="/marketplace" className="showcase-link">All products</Link>
              </div>
              <div className={`showcase-grid ${featuredProduct ? "showcase-grid-product" : ""}`}>
                {featuredProduct && (
                  <Link href={`/marketplace/${featuredProduct.slug}`} className="showcase-product">
                    <div className="showcase-product-copy">
                      <p className="font-mono">{featuredProduct.category || "Marketplace"}</p>
                      <h3>{featuredProduct.name}</h3>
                      <span>View product</span>
                    </div>
                    <div className="showcase-product-image">
                      <ProductImage
                        src={featuredProduct === aura ? "/static/aura_backend_theme_dashboard.png" : featuredProduct.coverImage}
                        name={featuredProduct.name}
                      />
                    </div>
                  </Link>
                )}
                <div className="showcase-index">
                  {[
                    { href: "#work", title: "Project portfolio", description: "Web apps, ERP and integrations" },
                    { href: "/graphics", title: "Graphics gallery", description: "Posters, branding and illustrations" },
                    { href: "/blog", title: "Engineering journal", description: "Notes on building and shipping" },
                  ].map((item) => (
                    <Link key={item.href} href={item.href} className="showcase-index-link">
                      <div><h3>{item.title}</h3><p>{item.description}</p></div>
                      <span aria-hidden="true">↗</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <SelectedProjects projects={devJourney} />

          {stats.length > 0 && (
            <section aria-label="Work in numbers" className="home-impact px-6">
              <dl className="impact-stats mx-auto max-w-[1280px]">
                {stats.map((stat) => (
                  <div key={stat.id ?? stat.label} className="impact-stat">
                    <dt>{stat.label}</dt><dd><AnimatedStatValue value={stat.value} /></dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <section id="services" className="home-brief px-6">
            <div className="mx-auto max-w-[1280px]"><ProjectBrief /></div>
          </section>
        </>
      )}

      <section id="about" className="px-6 py-12 border-y border-[var(--color-surface-border)]">
        <div className="mx-auto flex max-w-[1280px] flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div><p className="section-kicker">Behind the work</p><h2 className="mt-3 text-2xl tracking-tight">A little more about the person building it.</h2></div>
          <Link href="/about" className="inline-flex shrink-0 items-center gap-4 self-start border-b border-current pb-2 text-sm sm:self-auto">Meet Lati <span aria-hidden="true">↗</span></Link>
        </div>
      </section>

      {testimonials.length > 0 && (
        <section
          id="feedback"
          className="px-6 py-20 border-y border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)]"
        >
          <div className="max-w-[1280px] mx-auto space-y-10">
            <div className="space-y-3">
              <p className="font-label text-[11px] uppercase tracking-[0.24em] text-[var(--color-electric-blue)]">
                Client feedback
              </p>
              <h2 className="font-heading text-[32px] text-[var(--color-on-surface)]">
                What clients say
              </h2>
              <p className="text-[16px] text-[var(--color-on-surface-variant)] max-w-[640px]">
                Trusted by growing businesses worldwide.
              </p>
            </div>
            <TestimonialsMarquee items={testimonials} />
          </div>
        </section>
      )}

      <section id="graphics" className="px-6 py-20">
        <div className="max-w-[1280px] mx-auto space-y-10">
          <div className="space-y-3">
            <p className="font-label text-[11px] uppercase tracking-[0.24em] text-[var(--color-electric-blue)]">
              {classic ? "04 / Graphics" : "Graphics"}
            </p>
            <h2 className="font-heading text-[32px] text-[var(--color-on-surface)]">
              Graphics & creative work
            </h2>
            <p className="text-[16px] text-[var(--color-on-surface-variant)] max-w-[640px]">
              A selection of posters, event banners, and brand visuals designed
              for community-driven initiatives.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
            {graphicsGalleryPreview.map((item) => (
              <Link
                key={item.src + item.title}
                href="/graphics"
                className="group relative aspect-[4/5] overflow-hidden rounded-lg border border-[var(--color-surface-border)] bg-[var(--color-surface-container-low)]"
              >
                <Image
                  src={item.src}
                  alt={item.title}
                  fill
                  loading="eager"
                  sizes="(min-width: 1024px) 260px, 45vw"
                  className="object-cover grayscale transition-[filter,transform] duration-300 ease-out group-hover:scale-[1.03] group-hover:grayscale-0"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-3.5 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                  <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-white/75">
                    {item.category}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-medium text-white">
                    {item.title}
                  </p>
                </div>
              </Link>
            ))}
          </div>
          <Link
            href="/graphics"
            className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-[var(--color-electric-blue)] hover:underline"
          >
            View full graphics gallery →
          </Link>
        </div>
      </section>

      {mostViewedPosts.length > 0 && (
        <section
          id="most-viewed-blog"
          className="border-t border-[var(--color-surface-border)] bg-[var(--color-surface-container-low)] px-6 py-20"
        >
          <div className="mx-auto max-w-[1280px] space-y-10">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="space-y-3">
                <p className="font-label text-[11px] uppercase tracking-[0.24em] text-[var(--color-electric-blue)]">
                  {classic ? "05 / Writing" : "Writing"}
                </p>
                <h2 className="font-heading text-[32px] text-[var(--color-on-surface)]">
                  Most viewed from the journal
                </h2>
                <p className="max-w-[600px] text-[16px] text-[var(--color-on-surface-variant)]">
                  Popular notes on Odoo engineering, full-stack architecture, and lessons from building in production.
                </p>
              </div>
              <Link
                href="/blog"
                className="inline-flex items-center gap-2 rounded-full border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] px-5 py-2.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-[var(--color-on-surface)] transition hover:border-[var(--color-on-surface)]"
              >
                All articles →
              </Link>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              {mostViewedPosts.map((post, index) => {
                const isFeatured = index === 0;
                const hasCoverImage =
                  !!post.coverImage?.trim() &&
                  post.coverImage.trim() !== "https://placehold.co/600x400@2x.png";
                const wordCount = post.detailsHtml
                  .replace(/<[^>]*>/g, " ")
                  .trim()
                  .split(/\s+/)
                  .filter(Boolean).length;
                const readingTime = Math.max(1, Math.ceil(wordCount / 220));
                const formattedDate = new Intl.DateTimeFormat("en-US", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                }).format(new Date(`${post.publishedAt}T00:00:00`));

                return (
                  <article
                    key={post.slug}
                    className={`writing-card group ${
                      isFeatured
                        ? mostViewedPosts.length === 1
                          ? "lg:col-span-12"
                          : mostViewedPosts.length === 3
                            ? "lg:col-span-7 lg:row-span-2"
                            : "lg:col-span-7"
                        : "lg:col-span-5"
                    }`}
                  >
                    <Link
                      href={`/blog/${post.slug}`}
                      className="flex h-full flex-col"
                    >
                      {isFeatured && hasCoverImage && (
                        <div className="relative aspect-[16/9] overflow-hidden border-b border-[var(--color-surface-border)] bg-[var(--color-surface-container-low)]">
                          <Image
                            src={post.coverImage}
                            alt={post.title}
                            fill
                            loading="eager"
                            sizes="(min-width: 1024px) 680px, 92vw"
                            className="object-cover transition duration-500 group-hover:scale-[1.03]"
                          />
                        </div>
                      )}
                      <div className="flex flex-1 flex-col p-6 md:p-8">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-label text-[10px] uppercase tracking-[0.16em] text-[var(--color-on-surface-variant)]">
                            <time dateTime={post.publishedAt}>{formattedDate}</time>
                            <span
                              className="h-1 w-1 rounded-full bg-[var(--color-electric-blue)]"
                              aria-hidden="true"
                            />
                            <span>{readingTime} min read</span>
                          </div>
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-surface-border)] bg-[var(--color-surface-container-low)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--color-on-surface)]">
                            <Icon name="visitor" size={11} />
                            {isFeatured ? "Most viewed · " : ""}
                            {(post.viewCount ?? 0).toLocaleString()}
                          </span>
                        </div>
                        <h3
                          className={`mt-4 font-heading leading-[1.2] tracking-[-0.025em] text-[var(--color-on-surface)] ${
                            isFeatured ? "text-[26px] md:text-[32px]" : "text-[21px]"
                          }`}
                        >
                          {post.title}
                        </h3>
                        <p className="mt-3 line-clamp-3 text-[14px] leading-[1.7] text-[var(--color-on-surface-variant)]">
                          {post.excerpt?.trim() ||
                            post.detailsHtml
                              .replace(/<[^>]*>/g, " ")
                              .replace(/[#>*`]/g, "")
                              .trim()
                              .slice(0, 150)}
                        </p>
                        {post.tags.length > 0 && (
                          <div className="mt-5 flex flex-wrap gap-1.5">
                            {post.tags.slice(0, 3).map((tag) => (
                              <span key={tag} className="tag-chip">
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="mt-auto flex items-center justify-between gap-4 pt-6 text-xs">
                          <span className="text-[var(--color-on-surface-variant)]">
                            By {post.authorName || "Lati Tibabu"}
                          </span>
                          <span className="shrink-0 font-semibold text-[var(--color-on-surface)] transition-transform duration-200 group-hover:translate-x-0.5">
                            Read article <span aria-hidden="true">↗</span>
                          </span>
                        </div>
                      </div>
                    </Link>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

    </div>
  );
}
