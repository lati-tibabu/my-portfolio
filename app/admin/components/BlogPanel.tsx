"use client";

import ContentEditor from "./ContentEditor";

import { useEffect, useRef, useState } from "react";
import BlogContent from "../../components/BlogContent";
import Icon from "../../components/Icon";
import WorkspaceHeader from "./WorkspaceHeader";
import { useAdminStatus } from "./AdminWorkspace";
import { supabaseBrowser } from "../../lib/supabase/browser";
import { DEFAULT_PLACEHOLDER_IMAGE, inputClass } from "../lib/constants";
import { useConfirmDialog } from "../lib/useConfirmDialog";
import { useListState } from "../lib/useListState";
import {
  emptyBlogForm,
  joinList,
  slugify,
  splitList,
  textValue,
} from "../lib/forms";
import { ensureUniqueSlug, uploadContentImage } from "../lib/crud";
import type { BlogForm, BlogRecord } from "../lib/types";
import {
  Button,
  BulkActionBar,
  ConfirmDialog,
  EmptyState,
  FormField,
  ListCard,
  RowMenu,
  Pagination,
  StatusPill,
  Toolbar,
} from "./ui";

const PAGE_SIZE = 8;

function toBlogForm(item: BlogRecord): BlogForm {
  return {
    id: item.id,
    slug: item.slug,
    title: item.title,
    excerpt: item.excerpt,
    useCoverImage:
      textValue(item.cover_image_url).trim() !== DEFAULT_PLACEHOLDER_IMAGE,
    coverImageUrl: textValue(item.cover_image_url),
    publishedAt: item.published_at,
    tagsText: joinList(item.tags),
    detailsHtml: item.details_html,
    contentFormat: item.content_format ?? "html",
    isDraft: item.is_draft ?? false,
  };
}

export type BlogPanelProps = {
  initialDraft?: BlogRecord;
  records: BlogRecord[];
  reload: () => Promise<void>;
  busy: boolean;
  setBusy: (value: boolean) => void;
  setMessage: (value: string) => void;
  adminName: string;
};

export default function BlogPanel({
  initialDraft,
  records,
  reload,
  busy,
  setBusy,
  setMessage,
  adminName,
}: BlogPanelProps) {
  const message = useAdminStatus();
  const [form, setForm] = useState<BlogForm>(() => initialDraft ? toBlogForm(initialDraft) : emptyBlogForm());
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(!!initialDraft);
  const [view, setView] = useState<"list" | "edit">(initialDraft ? "edit" : "list");
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const previewButton = useRef<HTMLButtonElement>(null);
  const { confirm, dialogProps } = useConfirmDialog();

  const list = useListState<BlogRecord>({
    records,
    getId: (item) => item.id,
    match: (item, query) =>
      item.title.toLowerCase().includes(query) ||
      item.slug.toLowerCase().includes(query) ||
      (item.tags ?? []).some((tag) => tag.toLowerCase().includes(query)),
    pageSize: PAGE_SIZE,
  });

  useEffect(() => {
    if (slugManuallyEdited) {
      return;
    }
    setForm((current) => ({ ...current, slug: slugify(current.title) }));
  }, [form.title, slugManuallyEdited]);

  useEffect(() => {
    if (view === "edit") window.scrollTo(0, 0);
  }, [view]);

  useEffect(() => {
    if (showPreview) {
      previewHeading.current?.focus({ preventScroll: true });
      previewHeading.current?.scrollIntoView({ block: "nearest" });
    }
  }, [showPreview]);

  const resetForm = () => {
    setForm(emptyBlogForm());
    setImageFile(null);
    setShowPreview(false);
    setSlugManuallyEdited(false);
    setView("list");
  };

  const startNew = () => {
    setForm(emptyBlogForm());
    setImageFile(null);
    setShowPreview(false);
    setSlugManuallyEdited(false);
    list.clearSelection();
    setView("edit");
  };

  const editRecord = (item: BlogRecord) => {
    setForm(toBlogForm(item));
    setImageFile(null);
    setSlugManuallyEdited(true);
    setShowPreview(false);
    list.clearSelection();
    setView("edit");
  };

  const duplicateRecord = (item: BlogRecord) => {
    const title = `${item.title} (copy)`;
    setForm({
      id: null,
      slug: slugify(title),
      title,
      excerpt: item.excerpt,
      useCoverImage:
        textValue(item.cover_image_url).trim() !== DEFAULT_PLACEHOLDER_IMAGE,
      coverImageUrl: textValue(item.cover_image_url),
      publishedAt: item.published_at,
      tagsText: joinList(item.tags),
      detailsHtml: item.details_html,
      contentFormat: item.content_format ?? "html",
      isDraft: true,
    });
    setImageFile(null);
    setSlugManuallyEdited(false);
    setShowPreview(false);
    list.clearSelection();
    setView("edit");
  };

  const save = async (publishNow = false, unpublishNow = false) => {
    const baseSlug = slugify(form.slug || form.title);
    if (!baseSlug || !form.title) {
      setMessage("Blog posts need a title.");
      return;
    }
    setBusy(true);
    try {
      const uniqueSlug = await ensureUniqueSlug(
        supabaseBrowser,
        "blog_posts",
        baseSlug,
        form.id ?? undefined,
      );
      let coverImageUrl = form.coverImageUrl;
      if (imageFile) {
        const uploaded = await uploadContentImage(imageFile, "blog");
        coverImageUrl = uploaded.imageUrl;
      }
      const payload = {
        slug: uniqueSlug,
        title: form.title,
        excerpt: form.excerpt,
        cover_image_url:
          form.useCoverImage || imageFile
            ? coverImageUrl.trim() || DEFAULT_PLACEHOLDER_IMAGE
            : DEFAULT_PLACEHOLDER_IMAGE,
        published_at: form.publishedAt,
        tags: splitList(form.tagsText),
        details_html: form.detailsHtml,
        content_format: form.contentFormat,
        is_draft: publishNow ? false : unpublishNow ? true : form.isDraft,
        author_name: adminName.trim() || "latitibabu",
      };

      const query = form.id
        ? supabaseBrowser
            .from("blog_posts")
            .update(payload)
            .eq("id", form.id)
        : supabaseBrowser.from("blog_posts").insert(payload);

      const { error } = await query;
      if (error) {
        throw error;
      }

      setMessage(
        publishNow
          ? `Blog post published (${uniqueSlug}).`
          : unpublishNow
            ? `Blog post unpublished (${uniqueSlug}).`
            : form.isDraft
              ? `Blog draft saved (${uniqueSlug}).`
              : form.id
                ? `Blog post updated and published (${uniqueSlug}).`
                : `Blog post published (${uniqueSlug}).`,
      );
      resetForm();
      await reload();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Failed to save blog post.",
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = (item: BlogRecord) => {
    confirm({
      title: "Delete blog post?",
      message: `"${item.title}" will be permanently removed.`,
      confirmLabel: "Delete",
      onConfirm: async () => {
        const { error } = await supabaseBrowser
          .from("blog_posts")
          .delete()
          .eq("id", item.id);
        if (error) {
          setMessage(error.message);
          return;
        }
        setMessage("Blog post deleted.");
        await reload();
      },
    });
  };

  const removeSelected = () => {
    const ids = list.selectedIds;
    if (ids.length === 0) return;
    confirm({
      title: `Delete ${ids.length} blog post${ids.length === 1 ? "" : "s"}?`,
      message: "The selected posts will be permanently removed.",
      confirmLabel: "Delete selected",
      onConfirm: async () => {
        const { error } = await supabaseBrowser
          .from("blog_posts")
          .delete()
          .in("id", ids);
        if (error) {
          setMessage(error.message);
          return;
        }
        list.clearSelection();
        setMessage(`${ids.length} post${ids.length === 1 ? "" : "s"} deleted.`);
        await reload();
      },
    });
  };

  return (
    <div className="space-y-4">
      {view === "list" ? (
        <>
          <WorkspaceHeader
            activeTab="blog"
            count={records.length}
            actions={<Button variant="primary" onClick={startNew}>New post</Button>}
          />
          <div className="space-y-4">
            <Toolbar
              query={list.query}
              onQueryChange={list.setQuery}
              resultCount={list.filtered.length}
              total={records.length}
              placeholder="Search title, slug, or tags..."
            >
              <label className="flex items-center gap-2 text-xs text-[var(--color-on-surface-variant)]">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--color-electric-blue)]"
                  checked={list.allSelected}
                  onChange={() =>
                    list.allSelected ? list.clearSelection() : list.selectAll()
                  }
                  disabled={list.filtered.length === 0}
                />
                Select all
              </label>
            </Toolbar>

            <BulkActionBar
              selectedCount={list.selectedCount}
              onClear={list.clearSelection}
            >
              <Button variant="danger" size="sm" onClick={removeSelected}>
                Delete selected
              </Button>
            </BulkActionBar>

            {list.filtered.length === 0 ? (
              records.length === 0 ? (
                <EmptyState
                  title="No blog posts yet"
                  description="Write articles and updates for the blog."
                />
              ) : (
                <EmptyState
                  title="No matches"
                  description={`No posts match "${list.query}". Try a different search.`}
                />
              )
            ) : (
              <div className="studio-record-list">
                {list.paged.map((item) => (
                  <ListCard
                    key={item.id}
                    title={item.title}
                    meta={item.slug}
                    pills={
                      <>
                        <StatusPill tone="neutral">
                          {item.content_format === "md" ? "Markdown" : "HTML"}
                        </StatusPill>
                        <StatusPill tone={item.is_draft ? "neutral" : "success"}>
                          {item.is_draft ? "Draft" : "Published"}
                        </StatusPill>
                        <StatusPill tone="neutral">
                          {(item.view_count ?? 0).toLocaleString()} views
                        </StatusPill>
                      </>
                    }
                    selectable
                    selected={list.selected.has(item.id)}
                    onSelectChange={(checked) => list.setSelected(item.id, checked)}
                    onOpen={() => editRecord(item)}
                    actions={
                      <>
                        <Button size="sm" onClick={() => editRecord(item)}>Edit</Button>
                        <RowMenu label={item.title}>
                          {!item.is_draft && <a href={`/blog/${item.slug}`} target="_blank" rel="noreferrer">View post ↗</a>}
                          <Button size="sm" onClick={() => duplicateRecord(item)}>Duplicate</Button>
                          <Button size="sm" variant="danger" onClick={() => remove(item)}>Delete</Button>
                        </RowMenu>
                      </>
                    }
                  />
                ))}
              </div>
            )}

            <Pagination
              page={list.page}
              pageCount={list.pageCount}
              onPageChange={list.setPage}
            />
          </div>
        </>
      ) : (
        <div className="studio-blog">
          <header className="studio-blog-header">
            <div>
              <p className="pw-kicker">Blog</p>
              <h1 className="pw-title">{form.id ? "Edit post" : "New post"}</h1>
            </div>
            <div className="studio-blog-actions" role="group" aria-label="Post actions">
              <Button variant="primary" onClick={() => save()} disabled={busy}>
                {form.isDraft ? "Save draft" : form.id ? "Update & publish" : "Publish"}
              </Button>
              <Button onClick={() => save(true)} disabled={busy}>
                <Icon name="rocket" size={14} />
                Publish now
              </Button>
              <Button
                ref={previewButton}
                aria-expanded={showPreview}
                aria-controls={showPreview ? "studio-blog-preview" : undefined}
                onClick={() => setShowPreview((current) => !current)}
              >
                {showPreview ? "Close preview" : "Open preview"}
              </Button>
              <Button onClick={resetForm} disabled={busy}>Cancel</Button>
              {form.id && !form.isDraft && (
                <Button onClick={() => save(false, true)} disabled={busy}>Unpublish</Button>
              )}
              {form.id && (
                <Button
                  onClick={() => {
                    const editing = records.find((record) => record.id === form.id);
                    if (editing) duplicateRecord(editing);
                  }}
                  disabled={busy}
                >
                  Duplicate
                </Button>
              )}
            </div>
            <p role="status" className="studio-blog-status pw-meta">{message}</p>
          </header>

          <div className={`studio-blog-layout ${showPreview ? "studio-blog-layout-preview" : ""}`}>
            <section className="pw-card studio-blog-writing" aria-labelledby="studio-blog-writing">
              <h2 id="studio-blog-writing" className="sr-only">Post content</h2>
              <FormField label="Title">
                <input
                  className="studio-blog-title"
                  placeholder="Enter post title"
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                />
              </FormField>
              <div className="studio-blog-body-heading">
                <h3 className="pw-section-title">Content</h3>
                <div className="flex flex-wrap gap-1" role="group" aria-label="Content format">
                  {(["html", "md"] as const).map((format) => (
                    <Button
                      key={format}
                      size="sm"
                      aria-pressed={form.contentFormat === format}
                      variant={form.contentFormat === format ? "primary" : "secondary"}
                      onClick={() => setForm({ ...form, contentFormat: format })}
                    >
                      {format === "md" ? "Markdown" : "HTML"}
                    </Button>
                  ))}
                </div>
              </div>
              {form.contentFormat === "html" ? (
                <ContentEditor
                  key={form.id ?? "new"}
                  label="Post content"
                  value={form.detailsHtml}
                  onChange={(detailsHtml) => setForm({ ...form, detailsHtml })}
                />
              ) : (
                <textarea
                  aria-label="Markdown content"
                  className={`${inputClass} studio-blog-markdown`}
                  placeholder="Write your post in Markdown…"
                  value={form.detailsHtml}
                  onChange={(event) => setForm({ ...form, detailsHtml: event.target.value })}
                />
              )}
            </section>

            <div className="studio-blog-details">
              {showPreview && (
                <section id="studio-blog-preview" className="pw-card studio-blog-preview" aria-labelledby="studio-blog-preview-title">
                  <div className="pw-section-head">
                    <h2 id="studio-blog-preview-title" ref={previewHeading} tabIndex={-1} className="pw-section-title">Preview</h2>
                    <Button
                      size="sm"
                      onClick={() => {
                        setShowPreview(false);
                        previewButton.current?.focus();
                      }}
                    >
                      Close
                    </Button>
                  </div>
                  <article className="min-w-0 break-words [&_img]:max-w-full [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto">
                    <div className="flex flex-wrap gap-2">
                      <span className="pw-badge">
                        {form.contentFormat === "md" ? "Markdown" : "HTML"}
                      </span>
                      <span className="pw-badge">
                        {form.isDraft ? "Draft preview" : "Publish preview"}
                      </span>
                    </div>
                    <h3 className="mt-5 font-heading text-[30px] leading-[1.15] tracking-[-0.03em] text-[var(--color-on-surface)]">
                      {form.title || "Untitled blog post"}
                    </h3>
                    {form.excerpt && (
                      <p className="mt-3 text-[15px] leading-[1.7] text-[var(--color-on-surface-variant)]">
                        {form.excerpt}
                      </p>
                    )}
                    <div className="mt-6 border-t border-[var(--color-surface-border)] pt-6">
                      {form.detailsHtml ? (
                        <BlogContent
                          content={form.detailsHtml}
                          format={form.contentFormat}
                        />
                      ) : (
                        <p className="text-sm text-[var(--color-on-surface-variant)]">
                          Start writing to preview the post content.
                        </p>
                      )}
                    </div>
                  </article>
                </section>
              )}
              <section className="pw-card studio-blog-settings" aria-labelledby="studio-blog-settings">
                <h2 id="studio-blog-settings" className="pw-section-title">Post settings</h2>
                <FormField label="Slug" hint="Generated from the title. You can edit it here.">
                  <input
                    className={`${inputClass} font-mono`}
                    value={form.slug}
                    onChange={(event) => {
                      setSlugManuallyEdited(true);
                      setForm({ ...form, slug: slugify(event.target.value) });
                    }}
                  />
                </FormField>
                <FormField label="Excerpt">
                  <textarea
                    className="pw-textarea"
                    rows={3}
                    value={form.excerpt}
                    onChange={(event) => setForm({ ...form, excerpt: event.target.value })}
                  />
                </FormField>
                <FormField label="Tags" hint="Comma separated.">
                  <input
                    className={inputClass}
                    value={form.tagsText}
                    onChange={(event) => setForm({ ...form, tagsText: event.target.value })}
                  />
                </FormField>
                <FormField label="Published date">
                  <input
                    className={inputClass}
                    type="date"
                    value={form.publishedAt}
                    onChange={(event) => setForm({ ...form, publishedAt: event.target.value })}
                  />
                </FormField>
                <label className="studio-blog-check">
                  <input
                    type="checkbox"
                    checked={form.isDraft}
                    onChange={(event) => setForm({ ...form, isDraft: event.target.checked })}
                  />
                  Save as draft
                </label>
              </section>

              <section className="pw-card studio-blog-settings" aria-labelledby="studio-blog-cover">
                <h2 id="studio-blog-cover" className="pw-section-title">Cover image</h2>
                <label className="studio-blog-check">
                  <input
                    type="checkbox"
                    checked={form.useCoverImage}
                    onChange={(event) => {
                      const useCoverImage = event.target.checked;
                      setForm({ ...form, useCoverImage });
                      if (!useCoverImage) setImageFile(null);
                    }}
                  />
                  Include cover image
                </label>
                {form.useCoverImage && (
                  <>
                    <FormField label="Cover image URL">
                      <input
                        className={inputClass}
                        value={form.coverImageUrl}
                        onChange={(event) => setForm({ ...form, coverImageUrl: event.target.value })}
                      />
                    </FormField>
                    <FormField label="Upload cover image" hint="PNG, JPG, WEBP, or GIF. Uploaded when you save.">
                      <input
                        className="pw-input cursor-pointer file:mr-2 file:rounded-md file:border-0 file:bg-[var(--cd-surface-container)] file:px-2 file:py-1 file:text-[var(--cd-on-surface)]"
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={(event) => setImageFile(event.target.files?.[0] ?? null)}
                      />
                    </FormField>
                  </>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog {...dialogProps} />
    </div>
  );
}
