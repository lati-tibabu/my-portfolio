"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { FiCheck, FiCopy, FiFile, FiTrash2 } from "react-icons/fi";
import ProductHtmlFrame from "../../components/ProductHtmlFrame";
import HtmlCodeJarEditor from "./HtmlCodeJarEditor";
import { MAX_PRODUCT_HTML_BYTES, PRODUCT_MEDIA_FOLDER, sanitizeProductFolderSlug } from "../../lib/productHtml";
import { supabaseBrowser } from "../../lib/supabase/browser";
import { Button, StatusPill } from "./ui";

const PRODUCT_FILES_BUCKET = "product-files";
const MAX_PRODUCT_FILE_BYTES = 50 * 1024 * 1024;
const FORCE_DOWNLOAD_EXTS = new Set([".html", ".htm", ".xhtml", ".svg", ".js", ".mjs", ".cjs", ".xml"]);

type UploadedProductFileItem = {
  id: string;
  filename: string;
  fileUrl: string;
  downloadUrl: string;
  filePath: string;
  bytes: number;
  htmlTag: string;
};

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function escapeAttr(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeText(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function makeDownloadTag(downloadUrl: string, filename: string) {
  return `<a href="${escapeAttr(downloadUrl)}" download="${escapeAttr(filename)}">Download ${escapeText(filename)}</a>`;
}

function cleanProductFilename(raw: string) {
  const leaf = raw.replace(/\\/g, "/").split("/").pop()?.trim() || "download.bin";
  const displayName = leaf.slice(0, 180);
  const match = /^(.+?)(\.[A-Za-z0-9]{1,12})$/.exec(displayName);
  const rawBase = match ? match[1] : displayName;
  const extension = match ? match[2].toLowerCase() : "";
  const safeBase =
    rawBase
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^[._-]+|[._-]+$/g, "")
      .slice(0, 80) || "file";
  return { displayName, safeBase, extension };
}

type UploadedAsset = {
  id?: string;
  filename?: string;
  imageUrl: string;
  imagePath: string;
  htmlTag: string;
};

type ProductHtmlEditorProps = {
  title: string;
  slug: string;
  titleError: boolean;
  isDraft: boolean;
  isSaved: boolean;
  html: string;
  disabled?: boolean;
  onTitleChange: (title: string) => void;
  onHtmlChange: (html: string) => void;
  onMessage?: (message: string) => void;
};

type ProductHtmlImageSidebarProps = {
  productId: string | null;
  slug: string;
  showSiteChrome: boolean;
  onShowSiteChromeChange: (show: boolean) => void;
  disabled?: boolean;
  savingDraft?: boolean;
  onSaveDraft?: () => Promise<void>;
  onMessage?: (message: string) => void;
};

export default function ProductHtmlEditor({
  title,
  slug,
  titleError,
  isDraft,
  isSaved,
  html,
  disabled,
  onTitleChange,
  onHtmlChange,
  onMessage,
}: ProductHtmlEditorProps) {
  const [showPreview, setShowPreview] = useState(false);

  const handleHtmlFile = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.html?$/i.test(file.name)) {
      onMessage?.("Choose an .html or .htm file.");
      return;
    }
    if (file.size > MAX_PRODUCT_HTML_BYTES) {
      onMessage?.("The HTML file must be 5 MiB or smaller.");
      return;
    }
    const text = await file.text();
    if (!text.trim()) {
      onMessage?.("That HTML file is empty.");
      return;
    }
    onHtmlChange(text);
    onMessage?.(`Loaded ${file.name}.`);
  };

  return (
    <section className="pw-card studio-blog-writing" aria-label="Single HTML product">
      <input
        aria-label="Product title"
        required
        aria-required="true"
        aria-invalid={titleError}
        placeholder="Product title"
        className="studio-blog-title"
        value={title}
        disabled={disabled}
        onChange={(event) => onTitleChange(event.target.value)}
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-on-surface-variant)]">
        <span className="font-mono">/marketplace/{slug || "product-slug"}</span>
        <div className="flex items-center gap-2">
          {titleError && (
            <span role="alert" className="font-medium text-rose-600 dark:text-rose-400">
              Title is required.
            </span>
          )}
          <StatusPill tone={isSaved && !isDraft ? "success" : "warning"}>
            {isSaved ? (isDraft ? "Draft" : "Published") : "Unsaved"}
          </StatusPill>
        </div>
      </div>

      <div className="studio-blog-body-heading">
        <h2 className="pw-section-title">Content</h2>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill>HTML</StatusPill>
          <Button
            size="sm"
            aria-pressed={showPreview}
            onClick={() => setShowPreview((current) => !current)}
          >
            {showPreview ? "Edit HTML" : "Preview"}
          </Button>
          <label className="pw-btn pw-btn-sm cursor-pointer">
            Upload HTML file
            <input
              type="file"
              accept=".html,.htm,text/html"
              className="hidden"
              disabled={disabled}
              onChange={(event) => {
                void handleHtmlFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        </div>
      </div>

      {showPreview ? (
        <div className="overflow-hidden rounded-lg border border-[var(--color-surface-border)] bg-[var(--color-background)]">
          {html.trim() ? (
            <ProductHtmlFrame
              source={html}
              title={title || "Product preview"}
              minHeight="460px"
            />
          ) : (
            <p className="pw-empty py-16">Paste or upload HTML to preview it here.</p>
          )}
        </div>
      ) : (
        <HtmlCodeJarEditor
          value={html}
          onChange={onHtmlChange}
          disabled={disabled}
          minHeight="480px"
        />
      )}

      <p className="pw-meta mt-2">
        Ctrl/⌘+S to save draft · Reacts automatically to light and dark themes.
      </p>
    </section>
  );
}

export function ProductHtmlImageSidebar({
  productId,
  slug,
  showSiteChrome,
  onShowSiteChromeChange,
  disabled,
  savingDraft,
  onSaveDraft,
  onMessage,
}: ProductHtmlImageSidebarProps) {
  const [uploadingCount, setUploadingCount] = useState(0);
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [assets, setAssets] = useState<UploadedAsset[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const uploading = uploadingCount > 0;
  const locked = !productId;

  useEffect(() => {
    if (!productId) {
      setAssets([]);
      return;
    }
    let cancelled = false;
    setLoadingAssets(true);
    void fetch(`/api/marketplace/images?productId=${encodeURIComponent(productId)}`)
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json().catch(() => null)) as {
          images?: UploadedAsset[];
        } | null;
        if (!cancelled && Array.isArray(data?.images)) {
          setAssets(data.images);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingAssets(false);
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  const copy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleImageUpload = async (fileList: FileList | File[] | null | undefined) => {
    if (!productId) {
      onMessage?.("Save draft first before uploading images.");
      return;
    }
    const files = Array.from(fileList ?? []);
    if (files.length === 0) return;

    setUploadingCount(files.length);
    try {
      const formData = new FormData();
      formData.append("productId", productId);
      if (slug.trim()) formData.append("slug", slug.trim());
      for (const file of files) {
        formData.append("files", file);
      }

      const response = await fetch("/api/marketplace/images", {
        method: "POST",
        body: formData,
      });
      const data = (await response.json().catch(() => null)) as
        | (Partial<UploadedAsset> & {
            images?: UploadedAsset[];
            errors?: Array<{ file: string; error: string }>;
            error?: string;
          })
        | null;

      const uploaded = data?.images?.length
        ? data.images
        : data?.imageUrl && data.imagePath && data.htmlTag
          ? [{ id: data.id, filename: data.filename, imageUrl: data.imageUrl, imagePath: data.imagePath, htmlTag: data.htmlTag }]
          : [];

      if (!response.ok || uploaded.length === 0) {
        throw new Error(data?.error || `Upload failed (HTTP ${response.status}).`);
      }

      setAssets((current) => [...uploaded, ...current]);

      const failedCount = data?.errors?.length ?? 0;
      if (failedCount > 0) {
        onMessage?.(
          `Uploaded ${uploaded.length} image${uploaded.length === 1 ? "" : "s"}, ${failedCount} failed (${data!.errors![0].file}: ${data!.errors![0].error}).`,
        );
      } else {
        onMessage?.(
          uploaded.length === 1
            ? "Image uploaded and linked to this product."
            : `${uploaded.length} images uploaded and linked to this product.`,
        );
      }
    } catch (error) {
      onMessage?.(
        error instanceof Error ? error.message : "Could not upload images.",
      );
    } finally {
      setUploadingCount(0);
    }
  };

  const handleRemove = async (asset: UploadedAsset) => {
    if (!asset.id) return;
    setRemovingId(asset.id);
    try {
      const response = await fetch(
        `/api/marketplace/images?assetId=${encodeURIComponent(asset.id)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || "Could not remove image.");
      }
      setAssets((current) => current.filter((item) => item.id !== asset.id));
      onMessage?.("Image removed from this product.");
    } catch (error) {
      onMessage?.(error instanceof Error ? error.message : "Could not remove image.");
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="space-y-4">
    <section className="pw-card space-y-2.5" aria-label="Page display">
      <h2 className="pw-section-title">Display</h2>
      <label className="flex cursor-pointer items-center justify-between gap-3 text-sm text-[var(--color-on-surface)]">
        <span>Show header &amp; footer</span>
        <input
          type="checkbox"
          role="switch"
          className="toggle toggle-sm checked:bg-[var(--color-electric-blue)]"
          checked={showSiteChrome}
          disabled={disabled}
          onChange={(event) => onShowSiteChromeChange(event.target.checked)}
        />
      </label>
      <p className="pw-meta">
        {showSiteChrome
          ? "Sits between the site header and footer."
          : "Full page on its own — hides site header, footer, and grain."}
      </p>
    </section>

    <section className="pw-card space-y-3" aria-label="Product images">
      <div className="flex items-center justify-between gap-2">
        <h2 className="pw-section-title">Images</h2>
        {assets.length > 0 && (
          <span className="pw-meta">{assets.length}</span>
        )}
      </div>

      {locked ? (
        <div className="space-y-3">
          <p className="pw-meta">
            Save draft first to upload and link images to this product.
          </p>
          {onSaveDraft && (
            <Button
              size="sm"
              disabled={disabled || savingDraft}
              onClick={() => void onSaveDraft()}
            >
              {savingDraft ? "Saving…" : "Save draft"}
            </Button>
          )}
        </div>
      ) : (
        <>
          <label
            onDragOver={(event) => {
              if (uploading || disabled) return;
              event.preventDefault();
            }}
            onDrop={(event) => {
              if (uploading || disabled) return;
              event.preventDefault();
              void handleImageUpload(event.dataTransfer.files);
            }}
            className={`pw-btn w-full justify-center ${
              uploading || disabled ? "opacity-60" : "cursor-pointer"
            }`}
          >
            {uploading
              ? `Uploading ${uploadingCount}…`
              : "Upload images"}
            <input
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
              className="hidden"
              disabled={uploading || disabled}
              onChange={(event) => {
                void handleImageUpload(event.target.files);
                event.target.value = "";
              }}
            />
          </label>

          {loadingAssets && <p className="pw-meta">Loading…</p>}

          {assets.length > 1 && (
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                className="underline underline-offset-2 text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]"
                onClick={() => void copy("all:urls", assets.map((a) => a.imageUrl).join("\n"))}
              >
                {copiedKey === "all:urls" ? "Copied URLs" : "Copy all URLs"}
              </button>
              <button
                type="button"
                className="underline underline-offset-2 text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]"
                onClick={() => void copy("all:tags", assets.map((a) => a.htmlTag).join("\n"))}
              >
                {copiedKey === "all:tags" ? "Copied tags" : "Copy all <img>"}
              </button>
            </div>
          )}

          {assets.length > 0 && (
            <ul className="divide-y divide-[var(--color-surface-border)]">
              {assets.map((asset) => (
                <li key={asset.imagePath} className="space-y-1.5 py-2.5 first:pt-1 last:pb-0">
                  <div className="flex items-center gap-2.5">
                    <Image
                      src={asset.imageUrl}
                      alt={asset.filename || ""}
                      unoptimized
                      width={40}
                      height={30}
                      className="h-8 w-10 shrink-0 rounded border border-[var(--color-surface-border)] object-cover"
                    />
                    <span
                      className="min-w-0 flex-1 truncate text-xs text-[var(--color-on-surface)]"
                      title={asset.filename || asset.imagePath.split("/").pop()}
                    >
                      {asset.filename || asset.imagePath.split("/").pop()}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      onClick={() => void copy(`url:${asset.imagePath}`, asset.imageUrl)}
                    >
                      {copiedKey === `url:${asset.imagePath}` ? (
                        <FiCheck size={12} aria-hidden />
                      ) : (
                        <FiCopy size={12} aria-hidden />
                      )}
                      URL
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => void copy(`tag:${asset.imagePath}`, asset.htmlTag)}
                    >
                      {copiedKey === `tag:${asset.imagePath}` ? (
                        <FiCheck size={12} aria-hidden />
                      ) : (
                        <FiCopy size={12} aria-hidden />
                      )}
                      &lt;img&gt;
                    </Button>
                    {asset.id && (
                      <button
                        type="button"
                        onClick={() => void handleRemove(asset)}
                        disabled={removingId === asset.id || disabled}
                        aria-label="Remove image"
                        className="ml-auto p-1 text-[var(--color-on-surface-variant)] transition hover:text-rose-600 disabled:opacity-50"
                      >
                        <FiTrash2 size={13} aria-hidden />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>

    <ProductFilesSidebar
      productId={productId}
      slug={slug}
      disabled={disabled}
      onMessage={onMessage}
    />
    </div>
  );
}

function ProductFilesSidebar({
  productId,
  slug,
  disabled,
  onMessage,
}: {
  productId: string | null;
  slug: string;
  disabled?: boolean;
  onMessage?: (message: string) => void;
}) {
  const [files, setFiles] = useState<UploadedProductFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const uploading = uploadingCount > 0;
  const locked = !productId;

  useEffect(() => {
    if (!productId) {
      setFiles([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void fetch(`/api/marketplace/files?productId=${encodeURIComponent(productId)}`)
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json().catch(() => null)) as {
          files?: UploadedProductFileItem[];
        } | null;
        if (!cancelled && Array.isArray(data?.files)) {
          setFiles(data.files);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  const copy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleFileUpload = async (fileList: FileList | File[] | null | undefined) => {
    if (!productId) {
      onMessage?.("Save draft first before uploading files.");
      return;
    }
    const selected = Array.from(fileList ?? []);
    if (selected.length === 0) return;

    setUploadingCount(selected.length);
    const storage = supabaseBrowser.storage.from(PRODUCT_FILES_BUCKET);
    const safeSlug = sanitizeProductFolderSlug(slug);
    const prefix = safeSlug ? `${PRODUCT_MEDIA_FOLDER}/${safeSlug}` : PRODUCT_MEDIA_FOLDER;
    const uploaded: UploadedProductFileItem[] = [];
    const errors: string[] = [];

    try {
      for (const file of selected) {
        try {
          if (file.size <= 0) throw new Error(`${file.name}: empty file.`);
          if (file.size > MAX_PRODUCT_FILE_BYTES) {
            throw new Error(`${file.name}: exceeds 50 MB limit.`);
          }
          const { displayName, safeBase, extension } = cleanProductFilename(file.name);
          const filePath = `${prefix}/${safeBase}-${crypto.randomUUID().slice(0, 8)}${extension}`;
          const contentType = FORCE_DOWNLOAD_EXTS.has(extension)
            ? "application/octet-stream"
            : file.type || "application/octet-stream";

          const { error: uploadError } = await storage.upload(filePath, file, {
            contentType,
            cacheControl: "3600",
            upsert: false,
          });
          if (uploadError) throw new Error(`${file.name}: ${uploadError.message}`);

          const fileUrl = storage.getPublicUrl(filePath).data.publicUrl;
          const downloadUrl = storage.getPublicUrl(filePath, { download: displayName }).data.publicUrl;

          const { data: row, error: dbError } = await supabaseBrowser
            .from("product_files")
            .insert({
              product_id: productId,
              file_url: fileUrl,
              file_path: filePath,
              original_filename: displayName,
              content_type: contentType,
              size_bytes: file.size,
            })
            .select("id")
            .single();

          if (dbError) {
            await storage.remove([filePath]).catch(() => undefined);
            if (dbError.code === "42P01" || dbError.code === "PGRST205") {
              throw new Error("Run supabase/migrations/20270107_product_files.sql in Supabase first.");
            }
            throw new Error(`${file.name}: ${dbError.message}`);
          }

          uploaded.push({
            id: row.id as string,
            filename: displayName,
            fileUrl,
            downloadUrl,
            filePath,
            bytes: file.size,
            htmlTag: makeDownloadTag(downloadUrl, displayName),
          });
        } catch (err) {
          errors.push(err instanceof Error ? err.message : `${file.name}: upload failed.`);
        }
      }

      if (uploaded.length > 0) {
        setFiles((current) => [...uploaded, ...current]);
      }
      if (errors.length > 0) {
        onMessage?.(
          uploaded.length > 0
            ? `Uploaded ${uploaded.length} file${uploaded.length === 1 ? "" : "s"}; ${errors[0]}`
            : errors[0],
        );
      } else if (uploaded.length > 0) {
        onMessage?.(
          uploaded.length === 1
            ? "File uploaded and linked to this product."
            : `${uploaded.length} files uploaded and linked to this product.`,
        );
      }
    } finally {
      setUploadingCount(0);
    }
  };

  const handleRemove = async (file: UploadedProductFileItem) => {
    setRemovingId(file.id);
    try {
      const response = await fetch(
        `/api/marketplace/files?fileId=${encodeURIComponent(file.id)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || "Could not remove file.");
      }
      setFiles((current) => current.filter((item) => item.id !== file.id));
      onMessage?.("File deleted from storage and product.");
    } catch (err) {
      onMessage?.(err instanceof Error ? err.message : "Could not remove file.");
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <section className="pw-card space-y-3" aria-label="Product files">
      <div className="flex items-center justify-between gap-2">
        <h2 className="pw-section-title">Files</h2>
        {files.length > 0 && <span className="pw-meta">{files.length}</span>}
      </div>

      {locked ? (
        <p className="pw-meta">
          Save draft first to upload downloadable files.
        </p>
      ) : (
        <>
          <label
            onDragOver={(event) => {
              if (uploading || disabled) return;
              event.preventDefault();
            }}
            onDrop={(event) => {
              if (uploading || disabled) return;
              event.preventDefault();
              void handleFileUpload(event.dataTransfer.files);
            }}
            className={`pw-btn w-full justify-center ${
              uploading || disabled ? "opacity-60" : "cursor-pointer"
            }`}
          >
            {uploading ? `Uploading ${uploadingCount}…` : "Upload files"}
            <input
              type="file"
              multiple
              className="hidden"
              disabled={uploading || disabled}
              onChange={(event) => {
                void handleFileUpload(event.target.files);
                event.target.value = "";
              }}
            />
          </label>

          {loading && <p className="pw-meta">Loading…</p>}

          {files.length > 0 && (
            <ul className="divide-y divide-[var(--color-surface-border)]">
              {files.map((file) => (
                <li key={file.id} className="space-y-1.5 py-2.5 first:pt-1 last:pb-0">
                  <div className="flex items-center gap-2">
                    <FiFile size={14} className="shrink-0 text-[var(--color-on-surface-variant)]" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-xs text-[var(--color-on-surface)]" title={file.filename}>
                      {file.filename}
                    </span>
                    <span className="shrink-0 text-[11px] text-[var(--color-on-surface-variant)]">
                      {formatBytes(file.bytes)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      onClick={() => void copy(`furl:${file.id}`, file.downloadUrl)}
                    >
                      {copiedKey === `furl:${file.id}` ? (
                        <FiCheck size={12} aria-hidden />
                      ) : (
                        <FiCopy size={12} aria-hidden />
                      )}
                      URL
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => void copy(`ftag:${file.id}`, file.htmlTag)}
                    >
                      {copiedKey === `ftag:${file.id}` ? (
                        <FiCheck size={12} aria-hidden />
                      ) : (
                        <FiCopy size={12} aria-hidden />
                      )}
                      &lt;a&gt;
                    </Button>
                    <button
                      type="button"
                      onClick={() => void handleRemove(file)}
                      disabled={removingId === file.id || disabled}
                      aria-label="Remove file"
                      className="ml-auto p-1 text-[var(--color-on-surface-variant)] transition hover:text-rose-600 disabled:opacity-50"
                    >
                      <FiTrash2 size={13} aria-hidden />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
