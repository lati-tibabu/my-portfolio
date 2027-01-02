"use client";

import WorkspaceHeader from "./WorkspaceHeader";
import ImageUploader from "./ImageUploader";
import ListInput from "./ListInput";
import ContentEditor from "./ContentEditor";
import FeaturedProducts from "./FeaturedProducts";
import ProductChromeDialog from "./ProductChromeDialog";
import ProductHtmlEditor, { ProductHtmlImageSidebar } from "./ProductHtmlEditor";
import { featuredInOrder, MAX_FEATURED, saveFeatured, supportsFeatured } from "../lib/featured";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { FiImage } from "react-icons/fi";
import { supabaseBrowser } from "../../lib/supabase/browser";
import { DEFAULT_PLACEHOLDER_IMAGE, inputClass, STORAGE_BUCKET } from "../lib/constants";
import { useConfirmDialog } from "../lib/useConfirmDialog";
import { useListState } from "../lib/useListState";
import {
  emptyMarketplaceForm,
  slugify,
  textValue,
} from "../lib/forms";
import { ensureUniqueSlug, uploadContentImage } from "../lib/crud";
import type { MarketplaceForm, MarketplaceRecord } from "../lib/types";
import {
  Button,
  BulkActionBar,
  ConfirmDialog,
  EmptyState,
  FormField,
  FormSection,
  ListCard,
  EditorHeader,
  RowMenu,
  Pagination,
  StatusPill,
  Toolbar,
} from "./ui";

const PAGE_SIZE = 8;

export type MarketplacePanelProps = {
  records: MarketplaceRecord[];
  reload: () => Promise<void>;
  busy: boolean;
  setBusy: (value: boolean) => void;
  setMessage: (value: string) => void;
  adminName: string;
};

export default function MarketplacePanel({
  records,
  reload,
  busy,
  setBusy,
  setMessage,
  adminName,
}: MarketplacePanelProps) {
  const [form, setForm] = useState<MarketplaceForm>(emptyMarketplaceForm);
  const [file, setFile] = useState<File | null>(null);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [failedThumbnails, setFailedThumbnails] = useState<Record<string, boolean>>({});
  const [view, setView] = useState<"list" | "edit">("list");
  const [titleError, setTitleError] = useState(false);
  const [showChromeDialog, setShowChromeDialog] = useState(false);
  const saveDraftRef = useRef<() => void>(() => {});
  const { confirm, dialogProps } = useConfirmDialog();

  const list = useListState<MarketplaceRecord>({
    records,
    getId: (item) => item.id,
    match: (item, query) =>
      item.name.toLowerCase().includes(query) ||
      item.slug.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query),
    pageSize: PAGE_SIZE,
  });

  const canFeature = supportsFeatured(records);
  const canUseCustomHtml =
    records.length === 0 || records.some((item) => typeof item.page_mode === "string");
  const canUseDrafts =
    records.length === 0 || records.some((item) => typeof item.is_draft === "boolean");
  const canToggleChrome =
    records.length === 0 || records.some((item) => typeof item.show_site_chrome === "boolean");
  const featured = featuredInOrder(records);
  const featuredIds = featured.map((item) => item.id);
  // A product that is not yet featured can only take a slot if one is free.
  const slotsFull = featured.length >= MAX_FEATURED && !featuredIds.includes(form.id ?? "");
  const positions = Math.min(MAX_FEATURED, featuredIds.filter((id) => id !== form.id).length + 1);

  const changeFeatured = async (ids: string[]) => {
    setBusy(true);
    try {
      await saveFeatured(featuredIds, ids);
      setMessage("Home page products updated.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to update featured products.");
    } finally {
      await reload();
      setBusy(false);
    }
  };

  useEffect(() => {
    if (slugManuallyEdited) {
      return;
    }
    setForm((current) => ({ ...current, slug: slugify(current.name) }));
  }, [form.name, slugManuallyEdited]);

  useEffect(() => {
    if (view !== "edit" || form.pageMode !== "html") return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveDraftRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, form.pageMode]);

  const resetForm = () => {
    setFile(null);
    setTitleError(false);
    setForm(emptyMarketplaceForm());
    setSlugManuallyEdited(false);
    setView("list");
  };

  const startNew = () => {
    setFile(null);
    setTitleError(false);
    setForm(emptyMarketplaceForm());
    setSlugManuallyEdited(false);
    list.clearSelection();
    setView("edit");
  };

  const editRecord = (item: MarketplaceRecord) => {
    setFile(null);
    setTitleError(false);
    setForm({
      id: item.id,
      slug: item.slug,
      name: item.name,
      description: item.description,
      price: item.price,
      category: item.category,
      coverImageUrl: textValue(item.cover_image_url),
      publishedAt: item.published_at,
      detailsHtml: item.details_html,
      version: item.version,
      license: item.license,
      technicalName: item.technical_name,
      website: textValue(item.website),
      compatibility: textValue(item.compatibility),
      warning: textValue(item.warning),
      livePreview: textValue(item.live_preview),
      supportUrl: textValue(item.support_url),
      contactEmail: textValue(item.contact_email),
      link: item.link,
      downloads: textValue(item.downloads),
      upgradeUrl: textValue(item.upgrade_url),
      highlightsText: (item.highlights ?? []).join("\n"),
      screenshotsText: (item.screenshots ?? []).join("\n"),
      pageMode: item.page_mode === "html" ? "html" : "structured",
      customHtml: textValue(item.custom_html),
      showSiteChrome: item.show_site_chrome !== false,
      isDraft: Boolean(item.is_draft),
      isFeatured: Boolean(item.is_featured),
      featuredPosition: item.is_featured ? featuredIds.indexOf(item.id) + 1 : MAX_FEATURED,
    });
    setSlugManuallyEdited(true);
    list.clearSelection();
    setView("edit");
  };

  const duplicateRecord = (item: MarketplaceRecord) => {
    const name = `${item.name} (copy)`;
    setFile(null);
    setForm({
      id: null,
      slug: slugify(name),
      name,
      description: item.description,
      price: item.price,
      category: item.category,
      coverImageUrl: textValue(item.cover_image_url),
      publishedAt: item.published_at,
      detailsHtml: item.details_html,
      version: item.version,
      license: item.license,
      technicalName: item.technical_name,
      website: textValue(item.website),
      compatibility: textValue(item.compatibility),
      warning: textValue(item.warning),
      livePreview: textValue(item.live_preview),
      supportUrl: textValue(item.support_url),
      contactEmail: textValue(item.contact_email),
      link: item.link,
      downloads: textValue(item.downloads),
      upgradeUrl: textValue(item.upgrade_url),
      highlightsText: (item.highlights ?? []).join("\n"),
      screenshotsText: (item.screenshots ?? []).join("\n"),
      pageMode: item.page_mode === "html" ? "html" : "structured",
      customHtml: textValue(item.custom_html),
      showSiteChrome: item.show_site_chrome !== false,
      isDraft: true,
      isFeatured: false,
      featuredPosition: MAX_FEATURED,
    });
    setSlugManuallyEdited(false);
    list.clearSelection();
    setView("edit");
  };

  const save = async ({
    asDraft,
    showSiteChromeOverride,
  }: {
    asDraft: boolean;
    showSiteChromeOverride?: boolean;
  }) => {
    const trimmedName = form.name.trim();
    const baseSlug = slugify(form.slug || trimmedName);
    if (!trimmedName || !baseSlug) {
      setTitleError(true);
      setMessage("Product title is required.");
      return;
    }
    setTitleError(false);
    if (!asDraft && form.pageMode === "html" && !form.customHtml.trim()) {
      setMessage("Single HTML products need HTML content before publishing.");
      return;
    }
    const nextShowSiteChrome = showSiteChromeOverride ?? form.showSiteChrome;
    setBusy(true);
    try {
      let coverImageUrl = form.coverImageUrl;
      if (file) {
        const uploaded = await uploadContentImage(file, "products");
        coverImageUrl = uploaded.imageUrl;
        setForm((current) => ({ ...current, coverImageUrl }));
        setFile(null);
      }
      const uniqueSlug = await ensureUniqueSlug(
        supabaseBrowser,
        "marketplace_items",
        baseSlug,
        form.id ?? undefined,
      );
      const isHtmlMode = form.pageMode === "html";
      const payload = {
        slug: uniqueSlug,
        name: form.name.trim(),
        description: form.description.trim() || (isHtmlMode ? form.name.trim() : ""),
        price: form.price.trim() || (isHtmlMode ? "Free" : ""),
        category: form.category.trim() || (isHtmlMode ? "Digital Product" : ""),
        cover_image_url:
          coverImageUrl.trim() || DEFAULT_PLACEHOLDER_IMAGE,
        published_at: form.publishedAt,
        details_html: form.detailsHtml || (isHtmlMode ? `<p>${form.name.trim()}</p>` : ""),
        author_name: adminName.trim() || "latitibabu",
        version: form.version,
        license: form.license,
        technical_name: form.technicalName,
        website: form.website,
        compatibility: form.compatibility,
        warning: form.warning,
        live_preview: form.livePreview,
        support_url: form.supportUrl,
        contact_email: form.contactEmail,
        link: form.link,
        downloads: form.downloads,
        upgrade_url: form.upgradeUrl,
        highlights: form.highlightsText.split("\n").map((item) => item.trim()).filter(Boolean),
        screenshots: form.screenshotsText.split("\n").map((item) => item.trim()).filter(Boolean),
        ...(canUseCustomHtml || form.pageMode === "html"
          ? {
              page_mode: form.pageMode,
              custom_html: form.pageMode === "html" ? form.customHtml : form.customHtml || null,
            }
          : {}),
        ...(canUseDrafts || asDraft ? { is_draft: asDraft } : {}),
        ...(canToggleChrome || showSiteChromeOverride !== undefined
          ? { show_site_chrome: nextShowSiteChrome }
          : {}),
      };

      const query = form.id
        ? supabaseBrowser
            .from("marketplace_items")
            .update(payload)
            .eq("id", form.id)
        : supabaseBrowser.from("marketplace_items").insert(payload);

      const { data: saved, error } = await query.select("id").single();
      if (error) {
        throw new Error(error.message);
      }

      if (canFeature) {
        const next = featuredIds.filter((id) => id !== saved.id);
        if (form.isFeatured) {
          if (next.length >= MAX_FEATURED) {
            throw new Error(`Saved, but not featured: ${MAX_FEATURED} products are already featured.`);
          }
          next.splice(form.featuredPosition - 1, 0, saved.id);
        }
        if (next.join() !== featuredIds.join()) await saveFeatured(featuredIds, next);
      }

      if (asDraft) {
        setForm((current) => ({
          ...current,
          id: saved.id,
          slug: uniqueSlug,
          isDraft: true,
          showSiteChrome: nextShowSiteChrome,
        }));
        setSlugManuallyEdited(true);
        setMessage(`Draft saved (${uniqueSlug}). You can now upload images linked to this product.`);
        await reload();
        return;
      }

      setMessage(
        form.id
          ? `Product published (${uniqueSlug}).`
          : `Product created and published (${uniqueSlug}).`,
      );
      resetForm();
      await reload();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Failed to save product.",
      );
    } finally {
      setBusy(false);
    }
  };

  saveDraftRef.current = () => {
    if (!busy) void save({ asDraft: true });
  };

  const removeStoredAssets = async (productIds: string[]) => {
    if (productIds.length === 0) return;

    const removeFromBucket = async (table: "product_assets" | "product_files", column: "image_path" | "file_path", bucket: string) => {
      const { data, error } = await supabaseBrowser
        .from(table)
        .select(column)
        .in("product_id", productIds);
      if (error) {
        if (error.code === "42P01" || error.code === "PGRST205") return;
        throw new Error(error.message);
      }
      const paths = (data ?? [])
        .map((row) => (row as Record<string, string | null>)[column])
        .filter((value): value is string => Boolean(value));
      if (paths.length === 0) return;
      const { error: storageError } = await supabaseBrowser.storage
        .from(bucket)
        .remove(paths);
      if (storageError) throw new Error(storageError.message);
    };

    await Promise.all([
      removeFromBucket("product_assets", "image_path", STORAGE_BUCKET),
      removeFromBucket("product_files", "file_path", "product-files"),
    ]);
  };

  const remove = (item: MarketplaceRecord) => {
    confirm({
      title: "Delete product?",
      message: `"${item.name}" and its uploaded images will be removed.`,
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          await removeStoredAssets([item.id]);
        } catch (err) {
          setMessage(err instanceof Error ? err.message : "Could not delete product images from storage.");
          return;
        }
        const { error } = await supabaseBrowser
          .from("marketplace_items")
          .delete()
          .eq("id", item.id);
        if (error) {
          setMessage(error.message);
          return;
        }
        setMessage("Product deleted.");
        await reload();
      },
    });
  };

  const removeSelected = () => {
    const ids = list.selectedIds;
    if (ids.length === 0) return;
    confirm({
      title: `Delete ${ids.length} product${ids.length === 1 ? "" : "s"}?`,
      message: "The selected products and their uploaded images will be removed.",
      confirmLabel: "Delete selected",
      onConfirm: async () => {
        try {
          await removeStoredAssets(ids);
        } catch (err) {
          setMessage(err instanceof Error ? err.message : "Could not delete product images from storage.");
          return;
        }
        const { error } = await supabaseBrowser
          .from("marketplace_items")
          .delete()
          .in("id", ids);
        if (error) {
          setMessage(error.message);
          return;
        }
        list.clearSelection();
        setMessage(`${ids.length} product${ids.length === 1 ? "" : "s"} deleted.`);
        await reload();
      },
    });
  };

  return (
    <div className="space-y-4">
      {view === "list" && (
        <WorkspaceHeader activeTab="marketplace" count={records.length} actions={<Button variant="primary" onClick={startNew}>Add product</Button>} />
      )}

      {view === "list" ? (
        <div className="studio-split">
          <div className="space-y-4">
            <Toolbar
              query={list.query}
              onQueryChange={list.setQuery}
              resultCount={list.filtered.length}
              total={records.length}
              placeholder="Search products…"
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
              {canFeature && (
                <Button
                  size="sm"
                  className="studio-mobile-lineup"
                  onClick={() => {
                    const lineup = document.getElementById("featured-products");
                    lineup?.focus({ preventScroll: true });
                    lineup?.scrollIntoView({ block: "start" });
                  }}
                >
                  Homepage lineup
                </Button>
              )}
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
                  title="No products yet"
                  description="Add apps, themes, templates, and other digital products to the catalog."
                />
              ) : (
                <EmptyState
                  title="No matches"
                  description={`No products match "${list.query}". Try a different search.`}
                />
              )
            ) : (
              <div className="studio-record-list">
                {list.paged.map((item) => (
                  <ListCard
                    key={item.id}
                    title={item.name}
                    meta={`${item.price} · ${item.slug}`}
                    pills={
                      <>
                        {item.is_draft && <StatusPill tone="warning">Draft</StatusPill>}
                        <StatusPill>{item.category}</StatusPill>
                        {item.page_mode === "html" && <StatusPill>Single HTML</StatusPill>}
                        {item.is_featured && <StatusPill tone="success">Featured #{featuredIds.indexOf(item.id) + 1}</StatusPill>}
                      </>
                    }
                    thumbnail={
                      item.cover_image_url?.trim() &&
                      item.cover_image_url.trim() !== DEFAULT_PLACEHOLDER_IMAGE &&
                      !failedThumbnails[item.id] ? (
                        <Image
                          src={item.cover_image_url.trim()}
                          alt={item.name}
                          unoptimized
                          width={56}
                          height={56}
                          onError={() =>
                            setFailedThumbnails((current) => ({
                              ...current,
                              [item.id]: true,
                            }))
                          }
                          className="h-14 w-14 rounded-md border border-[var(--color-surface-border)] object-cover"
                        />
                      ) : (
                        <span className="studio-record-image-empty" aria-label="No image" role="img"><FiImage size={18} aria-hidden /></span>
                      )
                    }
                    selectable
                    selected={list.selected.has(item.id)}
                    onSelectChange={(checked) => list.setSelected(item.id, checked)}
                    onOpen={() => editRecord(item)}
                    actions={
                      <>
                        {canFeature && (
                          <Button
                            size="sm"
                            aria-pressed={Boolean(item.is_featured)}
                            disabled={busy || (!item.is_featured && featured.length >= MAX_FEATURED)}
                            title={!item.is_featured && featured.length >= MAX_FEATURED ? `${MAX_FEATURED} products are already featured` : undefined}
                            onClick={() => changeFeatured(item.is_featured ? featuredIds.filter((id) => id !== item.id) : [...featuredIds, item.id])}
                          >
                            {item.is_featured ? "Unfeature" : "Feature"}
                          </Button>
                        )}
                        <Button size="sm" onClick={() => editRecord(item)}>Edit</Button>
                        <RowMenu label={item.name}>
                          <a href={`/marketplace/${item.slug}`} target="_blank" rel="noreferrer">View listing ↗</a>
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
          <aside className="min-w-0">
            {canFeature ? (
              <FeaturedProducts items={featured} busy={busy} onChange={changeFeatured} />
            ) : records.length > 0 ? (
              <p role="note" className="rounded-xl border border-[var(--color-surface-border)] p-4 text-xs">
                To choose which products appear on the home page, run <code>supabase/migrations/20261225_featured_products.sql</code> in the Supabase SQL editor.
              </p>
            ) : null}
          </aside>
        </div>
      ) : (
        <div className="studio-blog studio-edit-view">
          <EditorHeader tab="marketplace" title={form.id ? "Edit product" : "New product"}>
            <div
              role="group"
              aria-label="Product page mode"
              className="inline-flex rounded-lg border border-[var(--color-surface-border)] bg-[var(--color-surface-container-low)] p-0.5"
            >
              {([
                ["structured", "Classic"],
                ["html", "Single HTML"],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={form.pageMode === value}
                  onClick={() => setForm({ ...form, pageMode: value })}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                    form.pageMode === value
                      ? "bg-[var(--color-surface-container-lowest)] text-[var(--color-on-surface)] shadow-xs"
                      : "text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <Button onClick={() => void save({ asDraft: true })} disabled={busy}>
              Save draft
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                if (form.pageMode === "html") {
                  if (!form.name.trim()) {
                    setTitleError(true);
                    setMessage("Product title is required.");
                    return;
                  }
                  if (!form.customHtml.trim()) {
                    setMessage("Single HTML products need HTML content before publishing.");
                    return;
                  }
                  setShowChromeDialog(true);
                  return;
                }
                void save({ asDraft: false });
              }}
              disabled={busy}
            >
              {form.id && !form.isDraft ? "Save & publish" : "Publish"}
            </Button>
            <Button onClick={resetForm} disabled={busy}>Cancel</Button>
            {form.id && (
              <RowMenu label="product">
                <Button
                  size="sm"
                  onClick={() => {
                    const existing = records.find((record) => record.id === form.id);
                    if (existing) duplicateRecord(existing);
                  }}
                  disabled={busy}
                >
                  Duplicate
                </Button>
              </RowMenu>
            )}
          </EditorHeader>

          {form.pageMode === "html" ? (
            <div className="space-y-4">
              {!canUseCustomHtml && (
                <p role="note" className="rounded-xl border border-[var(--color-surface-border)] p-3 text-xs">
                  Run <code>supabase/migrations/20270104_product_custom_html.sql</code> in Supabase to save Single HTML products.
                </p>
              )}
              {!canUseDrafts && (
                <p role="note" className="rounded-xl border border-[var(--color-surface-border)] p-3 text-xs">
                  Run <code>supabase/migrations/20270105_product_drafts_and_assets.sql</code> in Supabase to enable drafts and linked images.
                </p>
              )}

              <div className="studio-blog-layout studio-editor-columns">
                <ProductHtmlEditor
                  title={form.name}
                  slug={form.slug}
                  titleError={titleError}
                  isDraft={form.isDraft}
                  isSaved={Boolean(form.id)}
                  html={form.customHtml}
                  disabled={busy}
                  onTitleChange={(name) => {
                    if (titleError && name.trim()) setTitleError(false);
                    setForm({ ...form, name });
                  }}
                  onHtmlChange={(customHtml) => setForm({ ...form, customHtml })}
                  onMessage={setMessage}
                />
                <aside className="studio-blog-details">
                  <ProductHtmlImageSidebar
                    productId={form.id}
                    slug={form.slug}
                    disabled={busy}
                    savingDraft={busy}
                    onSaveDraft={() => save({ asDraft: true })}
                    onMessage={setMessage}
                  />
                </aside>
              </div>
            </div>
          ) : (
          <div className="studio-split studio-editor-columns">
            <div className="space-y-4">
              <FormSection
                title="Listing content"
                description="Core listing content shown on the product page."
              >
                <FormField label="Product name">
                  <input
                    className={inputClass}
                    value={form.name}
                    onChange={(event) =>
                      setForm({ ...form, name: event.target.value })
                    }
                  />
                </FormField>
                <FormField
                  label="Slug"
                  hint="Auto-generated from the name. A numeric suffix is added on conflict when saving."
                >
                  <input
                    className={inputClass}
                    value={form.slug}
                    onChange={(event) => {
                      setSlugManuallyEdited(true);
                      setForm({ ...form, slug: slugify(event.target.value) });
                    }}
                  />
                </FormField>
                <FormField label="Description">
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={form.description}
                    onChange={(event) =>
                      setForm({ ...form, description: event.target.value })
                    }
                  />
                </FormField>
                <FormField label="Detailed content">
                  <ContentEditor key={form.id ?? "new"} value={form.detailsHtml} onChange={(detailsHtml) => setForm({ ...form, detailsHtml })} />
                </FormField>
              </FormSection>

              <FormSection
                title="Technical"
                columns={2}
                collapsible
                defaultOpen={!form.id}
                description="Versioning and compatibility metadata."
              >
                <FormField label="Version">
                  <input
                    className={inputClass}
                    value={form.version}
                    onChange={(event) =>
                      setForm({ ...form, version: event.target.value })
                    }
                  />
                </FormField>
                <FormField label="License">
                  <input
                    className={inputClass}
                    value={form.license}
                    onChange={(event) =>
                      setForm({ ...form, license: event.target.value })
                    }
                  />
                </FormField>
                <FormField label="Technical name">
                  <input
                    className={inputClass}
                    value={form.technicalName}
                    onChange={(event) =>
                      setForm({ ...form, technicalName: event.target.value })
                    }
                  />
                </FormField>
                <FormField label="Website">
                  <input
                    className={inputClass}
                    value={form.website}
                    onChange={(event) =>
                      setForm({ ...form, website: event.target.value })
                    }
                  />
                </FormField>
                <FormField label="Compatibility">
                  <input
                    className={inputClass}
                    value={form.compatibility}
                    onChange={(event) =>
                      setForm({ ...form, compatibility: event.target.value })
                    }
                  />
                </FormField>
                <FormField label="Warning">
                  <input
                    className={inputClass}
                    value={form.warning}
                    onChange={(event) =>
                      setForm({ ...form, warning: event.target.value })
                    }
                  />
                </FormField>
              </FormSection>

              <FormSection
                title="Links & support"
                columns={2}
                collapsible
                defaultOpen={!form.id}
                description="External links shown on the product page."
              >
                <FormField label="Live preview URL">
                  <input
                    className={inputClass}
                    value={form.livePreview}
                    onChange={(event) =>
                      setForm({ ...form, livePreview: event.target.value })
                    }
                  />
                </FormField>
                <FormField label="Support URL">
                  <input
                    className={inputClass}
                    value={form.supportUrl}
                    onChange={(event) =>
                      setForm({ ...form, supportUrl: event.target.value })
                    }
                  />
                </FormField>
                <FormField label="Contact email">
                  <input
                    className={inputClass}
                    value={form.contactEmail}
                    onChange={(event) =>
                      setForm({ ...form, contactEmail: event.target.value })
                    }
                  />
                </FormField>
                <FormField label="Listing URL">
                  <input
                    className={inputClass}
                    value={form.link}
                    onChange={(event) =>
                      setForm({ ...form, link: event.target.value })
                    }
                  />
                </FormField>
                <FormField label="Downloads">
                  <input
                    className={inputClass}
                    value={form.downloads}
                    onChange={(event) =>
                      setForm({ ...form, downloads: event.target.value })
                    }
                  />
                </FormField>
                <FormField label="Upgrade URL">
                  <input
                    className={inputClass}
                    value={form.upgradeUrl}
                    onChange={(event) =>
                      setForm({ ...form, upgradeUrl: event.target.value })
                    }
                  />
                </FormField>
              </FormSection>

              <FormSection
                title="Highlights & screenshots"
                collapsible
                defaultOpen={false}
                description="Add a feature or preview image in each row."
              >
                <FormField label="Highlights">
                  <ListInput key={`${form.id}-highlightsText`} label="Highlight" placeholder="e.g. Easy to customize" value={form.highlightsText} onChange={(highlightsText) => setForm({ ...form, highlightsText })} />
                </FormField>
                <FormField label="Screenshots">
                  <ListInput key={`${form.id}-screenshotsText`} label="Screenshot" placeholder="https://…" value={form.screenshotsText} onChange={(screenshotsText) => setForm({ ...form, screenshotsText })} />
                </FormField>
              </FormSection>
            </div>
            <aside className="space-y-4">
              <FormSection title="Product settings">
                <FormField label="Price" hint="For example: Free or $29.99.">
                  <input
                    className={inputClass}
                    value={form.price}
                    onChange={(event) =>
                      setForm({ ...form, price: event.target.value })
                    }
                  />
                </FormField>
                <FormField label="Category">
                  <input
                    className={inputClass}
                    value={form.category}
                    onChange={(event) =>
                      setForm({ ...form, category: event.target.value })
                    }
                  />
                </FormField>
                <FormField label="Published date">
                  <input
                    className={inputClass}
                    type="date"
                    value={form.publishedAt}
                    onChange={(event) =>
                      setForm({ ...form, publishedAt: event.target.value })
                    }
                  />
                </FormField>
              </FormSection>

              <FormSection title="Cover image">
                <ImageUploader
                  file={file}
                  onFileChange={setFile}
                  imageUrl={form.coverImageUrl}
                  onImageUrlChange={(coverImageUrl) => setForm({ ...form, coverImageUrl })}
                  title={form.name || "Product cover"}
                  description={form.description}
                />
              </FormSection>

              {canFeature && (
                <FormSection
                  title="Home page"
                  columns={2}
                  description={`Up to ${MAX_FEATURED} products can be featured.`}
                >
                  <label className="flex items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      role="switch"
                      className="h-5 w-5 accent-[var(--color-electric-blue)]"
                      checked={form.isFeatured}
                      disabled={slotsFull}
                      onChange={(event) =>
                        setForm({ ...form, isFeatured: event.target.checked })
                      }
                    />
                    {slotsFull ? `All ${MAX_FEATURED} slots are taken. Unfeature one first.` : "Feature on the home page"}
                  </label>
                  {form.isFeatured && (
                    <FormField label="Position" hint="1 is shown first. Others shift to make room.">
                      <select
                        className={inputClass}
                        value={Math.min(form.featuredPosition, positions)}
                        onChange={(event) =>
                          setForm({ ...form, featuredPosition: Number(event.target.value) })
                        }
                      >
                        {Array.from({ length: positions }, (_, index) => (
                          <option key={index} value={index + 1}>{index + 1}</option>
                        ))}
                      </select>
                    </FormField>
                  )}
                </FormSection>
              )}
            </aside>
          </div>
          )}
        </div>
      )}

      <ConfirmDialog {...dialogProps} />
      {showChromeDialog && (
        <ProductChromeDialog
          current={form.showSiteChrome}
          onCancel={() => setShowChromeDialog(false)}
          onChoose={(showSiteChrome) => {
            setShowChromeDialog(false);
            setForm((current) => ({ ...current, showSiteChrome }));
            void save({ asDraft: false, showSiteChromeOverride: showSiteChrome });
          }}
        />
      )}
    </div>
  );
}
