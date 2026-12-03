"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { FiSearch, FiX } from "react-icons/fi";
import type { BlogPost } from "../data/cms";
import CollectionEmptyState from "./CollectionEmptyState";
import Icon from "./Icon";

type BlogCatalogProps = {
  posts: BlogPost[];
  initialTag?: string;
};

const PAGE_SIZE = 6;
const DEFAULT_VISIBLE_TAGS = 7;

const formatDate = (date: string) =>
  new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${date}T00:00:00`));

const getReadingTime = (content: string) => {
  const words = content
    .replace(/<[^>]*>/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
};

export default function BlogCatalog({
  posts,
  initialTag = "",
}: BlogCatalogProps) {
  const [query, setQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState(initialTag);
  const [showAllTags, setShowAllTags] = useState(false);
  const [page, setPage] = useState(1);

  const rankedTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of posts) {
      for (const tag of post.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag, count]) => ({ tag, count }));
  }, [posts]);

  const topViewedSlug = useMemo(() => {
    if (!posts.length) return null;
    const sorted = [...posts].sort(
      (a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0),
    );
    return (sorted[0]?.viewCount ?? 0) > 0 ? sorted[0].slug : null;
  }, [posts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter((post) => {
      const matchesTag =
        !selectedTag ||
        post.tags.some((t) => t.toLowerCase() === selectedTag.toLowerCase());
      if (!matchesTag) return false;
      if (!q) return true;
      return `${post.title} ${post.excerpt} ${post.tags.join(" ")}`
        .toLowerCase()
        .includes(q);
    });
  }, [posts, query, selectedTag]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagePosts = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const visibleTags = useMemo(() => {
    const base = showAllTags
      ? rankedTags
      : rankedTags.slice(0, DEFAULT_VISIBLE_TAGS);
    if (
      selectedTag &&
      !base.some((t) => t.tag.toLowerCase() === selectedTag.toLowerCase())
    ) {
      const found = rankedTags.find(
        (t) => t.tag.toLowerCase() === selectedTag.toLowerCase(),
      );
      if (found) return [found, ...base];
    }
    return base;
  }, [rankedTags, showAllTags, selectedTag]);

  const hiddenTagsCount = Math.max(0, rankedTags.length - visibleTags.length);

  return (
    <section className="px-6 pb-24 pt-10">
      <div className="mx-auto mb-6 flex portfolio-frame max-w-[1120px] flex-wrap items-center justify-between gap-4 border-b border-[var(--color-surface-border)] pb-5">
        <div>
          <h2 className="section-kicker">The journal</h2>
          <p className="mt-1 text-xs text-[var(--color-on-surface-variant)]">
            {filtered.length} {filtered.length === 1 ? "article" : "articles"}
            {selectedTag ? ` tagged “${selectedTag}”` : ""}
            {query.trim() ? ` matching “${query.trim()}”` : ""}
          </p>
        </div>

        <label className="relative w-full sm:w-72">
          <FiSearch
            size={15}
            aria-hidden
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-on-surface-variant)]"
          />
          <input
            type="search"
            aria-label="Search blog articles"
            placeholder="Search articles or topics…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            className="portfolio-input w-full rounded-full border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] py-2.5 pl-10 pr-9 text-sm text-[var(--color-on-surface)] outline-none transition focus:border-[var(--color-on-surface)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setPage(1);
              }}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]"
            >
              <FiX size={14} />
            </button>
          )}
        </label>
      </div>

      {rankedTags.length > 0 && (
        <div className="mx-auto mb-8 flex portfolio-frame max-w-[1120px] flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={!selectedTag}
            onClick={() => {
              setSelectedTag("");
              setPage(1);
            }}
            className={`portfolio-topic rounded-full border px-3.5 py-1.5 text-xs font-medium transition active:scale-95 ${
              !selectedTag
                ? "border-[var(--color-on-surface)] bg-[var(--color-on-surface)] text-[var(--color-background)]"
                : "border-[var(--color-surface-border)] text-[var(--color-on-surface-variant)] hover:border-[var(--color-on-surface)] hover:text-[var(--color-on-surface)]"
            }`}
          >
            All ({posts.length})
          </button>
          {visibleTags.map(({ tag, count }) => {
            const active = tag.toLowerCase() === selectedTag.toLowerCase();
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSelectedTag(active ? "" : tag);
                  setPage(1);
                }}
                className={`portfolio-topic rounded-full border px-3.5 py-1.5 text-xs font-medium transition active:scale-95 ${
                  active
                    ? "border-[var(--color-on-surface)] bg-[var(--color-on-surface)] text-[var(--color-background)]"
                    : "border-[var(--color-surface-border)] text-[var(--color-on-surface-variant)] hover:border-[var(--color-on-surface)] hover:text-[var(--color-on-surface)]"
                }`}
              >
                {tag} <span className="opacity-55">{count}</span>
              </button>
            );
          })}
          {(hiddenTagsCount > 0 || showAllTags) &&
            rankedTags.length > DEFAULT_VISIBLE_TAGS && (
              <button
                type="button"
                onClick={() => setShowAllTags((v) => !v)}
                className="portfolio-topic rounded-full border border-dashed border-[var(--color-surface-border)] px-3.5 py-1.5 font-mono text-[11px] text-[var(--color-on-surface-variant)] transition hover:border-[var(--color-on-surface)] hover:text-[var(--color-on-surface)]"
              >
                {showAllTags ? "Show fewer" : `+${hiddenTagsCount} more topics`}
              </button>
            )}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="mx-auto portfolio-frame max-w-[1120px]">
          <CollectionEmptyState
            title={
              selectedTag || query
                ? "No matching articles"
                : "New notes are on the way"
            }
            description={
              selectedTag || query
                ? "Try clearing your search or selecting a different topic."
                : "Check back for articles on Odoo, web development, and the details behind the work."
            }
          />
          {(selectedTag || query) && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => {
                  setSelectedTag("");
                  setQuery("");
                  setPage(1);
                }}
                className="rounded-full border border-[var(--color-on-surface)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--color-on-surface)]"
              >
                Reset filters
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="mx-auto grid portfolio-frame max-w-[1120px] gap-6 md:grid-cols-2">
          {pagePosts.map((post) => {
            const hasCoverImage =
              !!post.coverImage?.trim() &&
              post.coverImage.trim() !== "https://placehold.co/600x400@2x.png";
            const isMostViewed = topViewedSlug === post.slug;
            const readingTime = getReadingTime(post.detailsHtml);
            const shownTags = post.tags.slice(0, 3);
            const extraTagCount = Math.max(0, post.tags.length - 3);

            return (
              <article key={post.slug} className="portfolio-card writing-card group">
                <Link
                  href={`/blog/${post.slug}`}
                  className="flex h-full flex-col"
                >
                  {hasCoverImage && (
                    <div className="relative aspect-[16/9] overflow-hidden border-b border-[var(--color-surface-border)] bg-[var(--color-surface-container-low)]">
                      <Image
                        src={post.coverImage}
                        alt={post.title}
                        fill
                        loading="eager"
                        sizes="(min-width: 1200px) 548px, (min-width: 768px) 46vw, 90vw"
                        className="object-cover transition duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                  )}
                  <div className="flex flex-1 flex-col p-6 md:p-8">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-label text-[10px] uppercase tracking-[0.16em] text-[var(--color-on-surface-variant)]">
                      <div className="flex items-center gap-2.5">
                        <time dateTime={post.publishedAt}>
                          {formatDate(post.publishedAt)}
                        </time>
                        <span
                          className="h-1 w-1 rounded-full bg-[var(--color-electric-blue)]"
                          aria-hidden="true"
                        />
                        <span>{readingTime} min read</span>
                      </div>
                      {isMostViewed && (
                        <span className="rounded-full border border-[var(--color-on-surface)] px-2.5 py-0.5 text-[9px] font-semibold text-[var(--color-on-surface)]">
                          Most viewed
                        </span>
                      )}
                    </div>

                    <h2 className="mt-4 font-heading text-[24px] leading-[1.22] tracking-[-0.025em] text-[var(--color-on-surface)] transition-colors md:text-[28px]">
                      {post.title}
                    </h2>

                    {post.excerpt && (
                      <p className="mt-3 line-clamp-3 text-[15px] leading-[1.72] text-[var(--color-on-surface-variant)]">
                        {post.excerpt}
                      </p>
                    )}

                    {shownTags.length > 0 && (
                      <div className="mt-5 flex flex-wrap items-center gap-1.5">
                        {shownTags.map((tag) => (
                          <span key={tag} className="tag-chip">
                            {tag}
                          </span>
                        ))}
                        {extraTagCount > 0 && (
                          <span className="font-mono text-[10px] text-[var(--color-on-surface-variant)]">
                            +{extraTagCount}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-auto flex items-center justify-between gap-4 pt-7 text-xs">
                      <span className="inline-flex items-center gap-3 text-[var(--color-on-surface-variant)]">
                        <span>By {post.authorName || "Lati Tibabu"}</span>
                        <span className="inline-flex items-center gap-1 opacity-75">
                          <Icon name="visitor" size={12} />
                          {(post.viewCount ?? 0).toLocaleString()}
                        </span>
                      </span>
                      <span className="shrink-0 font-medium text-[var(--color-on-surface)] transition-transform duration-200 group-hover:translate-x-0.5">
                        Read article <span aria-hidden="true">↗</span>
                      </span>
                    </div>
                  </div>
                </Link>
              </article>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <nav
          aria-label="Article pages"
          className="mx-auto mt-10 flex portfolio-frame max-w-[1120px] flex-wrap items-center justify-center gap-3 text-[12px] font-semibold uppercase tracking-[0.12em]"
        >
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-full border border-[var(--color-surface-border)] px-4 py-2 text-[var(--color-on-surface-variant)] transition hover:border-[var(--color-on-surface)] hover:text-[var(--color-on-surface)] disabled:pointer-events-none disabled:opacity-40"
          >
            ← Prev
          </button>
          {Array.from({ length: totalPages }, (_, index) => index + 1).map(
            (pageNumber) => (
              <button
                key={pageNumber}
                type="button"
                aria-current={pageNumber === safePage ? "page" : undefined}
                onClick={() => setPage(pageNumber)}
                className={`rounded-full border px-4 py-2 transition ${
                  pageNumber === safePage
                    ? "border-[var(--color-on-surface)] bg-[var(--color-on-surface)] text-[var(--color-background)]"
                    : "border-[var(--color-surface-border)] text-[var(--color-on-surface-variant)] hover:border-[var(--color-on-surface)] hover:text-[var(--color-on-surface)]"
                }`}
              >
                {pageNumber}
              </button>
            ),
          )}
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="rounded-full border border-[var(--color-surface-border)] px-4 py-2 text-[var(--color-on-surface-variant)] transition hover:border-[var(--color-on-surface)] hover:text-[var(--color-on-surface)] disabled:pointer-events-none disabled:opacity-40"
          >
            Next →
          </button>
        </nav>
      )}
    </section>
  );
}

