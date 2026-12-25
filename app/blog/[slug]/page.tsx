import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import Icon from "../../components/Icon";
import BlogContent from "../../components/BlogContent";
import BlogComments from "../../components/BlogComments";
import BlogPdfButton from "../../components/BlogPdfButton";
import HeadingRail from "../../components/HeadingRail";
import BlogReadingProgress from "../../components/BlogReadingProgress";
import BlogShareButton from "../../components/BlogShareButton";
import HighlightQuote from "../../components/HighlightQuote";
import { loadBlogPosts } from "../../lib/content";

// CMS content lives in Supabase; always render fresh so admin edits appear immediately.
export const revalidate = 0;

type PageProps = {
  params: Promise<{ slug: string }>;
};
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://latitibabu.com";

const formatDate = (date: string) =>
  new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${date}T00:00:00`));

const formatCreatedDate = (date?: string) =>
  date
    ? new Intl.DateTimeFormat("en-US", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date(date))
    : "";

const getReadingTime = (content: string) => {
  const wordCount = content
    .replace(/<[^>]*>/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  return Math.max(1, Math.ceil(wordCount / 220));
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const blogPosts = await loadBlogPosts();
  const post = blogPosts.find((entry) => entry.slug === slug);

  if (!post) {
    return { title: "Blog Post — Lati Tibabu" };
  }

  return {
    title: `${post.title} — Lati Tibabu`,
    description: post.excerpt,
    alternates: {
      canonical: `/blog/${post.slug}`,
    },
    openGraph: {
      title: post.title,
      description: post.excerpt,
      url: `/blog/${post.slug}`,
      type: "article",
      images: post.coverImage ? [{ url: post.coverImage, alt: post.title }] : [],
      publishedTime: `${post.publishedAt}T00:00:00.000Z`,
      authors: ["Lati Tibabu"],
      tags: post.tags,
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.excerpt,
      images: post.coverImage ? [post.coverImage] : [],
    },
  };
}

export default async function BlogDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const blogPosts = await loadBlogPosts();
  const post = blogPosts.find((entry) => entry.slug === slug);

  if (!post) {
    notFound();
  }

  const readingTime = getReadingTime(post.detailsHtml);
  const articleUrl = `${siteUrl}/blog/${post.slug}`;
  const relatedPosts = blogPosts
    .filter((entry) => entry.slug !== post.slug)
    .slice(0, 2);
  const articleStructuredData = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.excerpt,
    datePublished: `${post.publishedAt}T00:00:00.000Z`,
    dateModified: `${post.publishedAt}T00:00:00.000Z`,
    author: {
      "@type": "Person",
      name: "Lati Tibabu",
    },
    publisher: {
      "@type": "Person",
      name: "Lati Tibabu",
    },
    mainEntityOfPage: articleUrl,
    image: post.coverImage ? [post.coverImage] : undefined,
  };
  const hasCoverImage =
    !!post.coverImage?.trim() &&
    post.coverImage.trim() !== "https://placehold.co/600x400@2x.png";

  const pdfInput = {
    title: post.title,
    excerpt: post.excerpt,
    authorName: post.authorName || "Lati Tibabu",
    publishedAt: formatDate(post.publishedAt),
    readingTime,
    tags: post.tags,
    content: post.detailsHtml,
    contentFormat: post.contentFormat ?? "html",
    coverImage: hasCoverImage ? post.coverImage : undefined,
    url: articleUrl,
  };

  return (
    <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-on-background)]">
      <BlogReadingProgress />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleStructuredData) }}
      />
      <article>
        <header className="portfolio-intro article-intro px-6 pb-10 pt-16 md:pb-14 md:pt-24">
          <div className="mx-auto max-w-[820px]">
            <div className="blog-actions-bar flex flex-wrap items-center justify-between gap-4">
              <Link
                href="/blog"
                className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--color-electric-blue)] transition hover:text-[var(--color-secondary)]"
              >
                <Icon name="arrow-left" size={15} />
                Back to blog
              </Link>
              <div className="flex flex-wrap items-center gap-2.5">
                <BlogPdfButton post={pdfInput} slug={post.slug} />
                <BlogShareButton
                  url={articleUrl}
                  title={post.title}
                  text={post.excerpt}
                />
              </div>
            </div>

            <div className="portfolio-eyebrow mt-10 flex flex-wrap items-center gap-x-3 gap-y-2 font-label text-[10px] uppercase tracking-[0.18em] text-[var(--color-on-surface-variant)]">
              <time dateTime={post.publishedAt}>
                {formatDate(post.publishedAt)}
              </time>
              <span
                className="h-1 w-1 rounded-full bg-[var(--color-electric-blue)]"
                aria-hidden="true"
              />
              <span>{readingTime} min read</span>
              <span
                className="h-1 w-1 rounded-full bg-[var(--color-outline)]"
                aria-hidden="true"
              />
              <span className="inline-flex items-center gap-1.5">
                <Icon name="visitor" size={12} />
                {(post.viewCount ?? 0).toLocaleString()} {(post.viewCount ?? 0) === 1 ? "view" : "views"}
              </span>
              <span
                className="h-1 w-1 rounded-full bg-[var(--color-outline)]"
                aria-hidden="true"
              />
              <span>By {post.authorName || "latitibabu"}</span>
              {post.createdAt && (
                <span>· Created {formatCreatedDate(post.createdAt)}</span>
              )}
            </div>

            <h1 className="portfolio-title mt-5 max-w-[800px] font-heading text-[40px] leading-[1.08] tracking-[-0.045em] text-[var(--color-on-surface)] sm:text-[52px] md:text-[64px]">
              {post.title}
            </h1>
            <p className="mt-6 max-w-[720px] text-[17px] leading-[1.75] text-[var(--color-on-surface-variant)] md:text-[19px]">
              {post.excerpt}
            </p>

            {post.tags.length > 0 && (
              <div className="mt-7 flex flex-wrap gap-2">
                {post.tags.map((tag) => (
                  <Link
                    key={tag}
                    href={`/blog?tag=${encodeURIComponent(tag)}`}
                    className="tag-chip transition hover:border-[var(--color-on-surface)] hover:text-[var(--color-on-surface)]"
                  >
                    {tag}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </header>

        {hasCoverImage && (
          <div className="article-cover px-4 sm:px-6">
            <div className="relative mx-auto aspect-[16/9] max-w-[1040px] overflow-hidden rounded-2xl border border-[var(--color-surface-border)] bg-[var(--color-surface-container-low)] shadow-[0_24px_60px_-32px_rgba(0,0,0,0.3)]">
              <Image
                src={post.coverImage}
                alt={post.title}
                fill
                priority
                sizes="(min-width: 1100px) 1040px, 94vw"
                className="object-cover"
              />
            </div>
          </div>
        )}

        <section className="px-6 pb-20 pt-12 md:pb-28 md:pt-16">
          <div className="mx-auto max-w-[720px]">
            <HighlightQuote
              url={articleUrl}
              title={post.title}
              author={post.authorName || "latitibabu"}
            >
              <div id="article-body">
                <BlogContent
                  content={post.detailsHtml}
                  format={post.contentFormat ?? "html"}
                  articleTitle={post.title}
                />
              </div>
            </HighlightQuote>

            <BlogComments postId={post.id} />

            <footer className="blog-actions-bar mt-14 border-t border-[var(--color-surface-border)] pt-7">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="font-label text-[10px] uppercase tracking-[0.2em] text-[var(--color-on-surface-variant)]">
                  Thanks for reading
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <BlogPdfButton post={pdfInput} slug={post.slug} />
                  <BlogShareButton
                    url={articleUrl}
                    title={post.title}
                    text={post.excerpt}
                  />
                </div>
              </div>

              {relatedPosts.length > 0 && (
                <div className="mt-10 border-t border-[var(--color-surface-border)] pt-8">
                  <p className="section-kicker text-[var(--color-on-surface-variant)]">
                    Keep reading
                  </p>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {relatedPosts.map((related) => (
                      <Link
                        key={related.slug}
                        href={`/blog/${related.slug}`}
                        className="group rounded-xl border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] p-5 transition hover:border-[var(--color-on-surface)]"
                      >
                        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--color-on-surface-variant)]">
                          {formatDate(related.publishedAt)}
                        </p>
                        <h3 className="mt-2 font-heading text-lg leading-snug text-[var(--color-on-surface)] group-hover:underline">
                          {related.title}
                        </h3>
                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--color-on-surface-variant)]">
                          {related.excerpt}
                        </p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <Link
                href="/blog"
                className="mt-6 inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--color-electric-blue)] transition hover:text-[var(--color-secondary)]"
              >
                <Icon name="arrow-left" size={16} />
                Browse more writing
              </Link>
            </footer>
          </div>
        </section>
      </article>
      {/* After the article, so its content is in place when the rail reads it. */}
      <HeadingRail targetId="article-body" />
    </div>
  );
}
