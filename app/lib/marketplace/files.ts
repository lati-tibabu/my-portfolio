import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchPublicImage } from "../mcp/publicImageDownload";
import { PRODUCT_MEDIA_FOLDER, sanitizeProductFolderSlug } from "../productHtml";
import { MediaUploadError } from "./media";

export const PRODUCT_FILES_BUCKET = "product-files";
export const MAX_PRODUCT_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_BASE64_PRODUCT_FILE_BYTES = 10 * 1024 * 1024;

// Serve potentially active web files as octet-stream so downloads never execute markup inline.
const SAFE_FORCE_DOWNLOAD_EXTS = new Set([
  ".html",
  ".htm",
  ".xhtml",
  ".svg",
  ".js",
  ".mjs",
  ".cjs",
  ".xml",
]);

export type UploadedProductFile = {
  id: string;
  productId: string;
  filename: string;
  fileUrl: string;
  downloadUrl: string;
  filePath: string;
  bytes: number;
  contentType: string;
  htmlTag: string;
  createdAt: string | null;
};

function escapeHtmlAttribute(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtmlText(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function sanitizeProductFilename(raw: string | null | undefined): {
  displayName: string;
  safeBase: string;
  extension: string;
} {
  const leaf = (raw ?? "")
    .replace(/\\/g, "/")
    .split("/")
    .pop()
    ?.replace(/[\u0000-\u001f\u007f]/g, "")
    .trim() ?? "";

  const cleanDisplay = leaf.slice(0, 180) || "download.bin";
  const match = /^(.+?)(\.[A-Za-z0-9]{1,12})$/.exec(cleanDisplay);
  const rawBase = match ? match[1] : cleanDisplay;
  const rawExt = match ? match[2].toLowerCase() : "";

  const safeBase =
    rawBase
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^[._-]+|[._-]+$/g, "")
      .slice(0, 80) || "file";

  return {
    displayName: cleanDisplay,
    safeBase,
    extension: rawExt,
  };
}

export function resolveSafeFileContentType(
  provided: string | null | undefined,
  extension: string,
): string {
  if (SAFE_FORCE_DOWNLOAD_EXTS.has(extension)) {
    return "application/octet-stream";
  }
  const clean = (provided ?? "").split(";")[0].trim().toLowerCase();
  if (clean && /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(clean)) {
    return clean;
  }
  return "application/octet-stream";
}

function toDownloadHtmlTag(downloadUrl: string, filename: string) {
  return `<a href="${escapeHtmlAttribute(downloadUrl)}" download="${escapeHtmlAttribute(filename)}">Download ${escapeHtmlText(filename)}</a>`;
}

export function decodeBase64ProductFile(base64Data: string): Buffer {
  const cleaned = base64Data
    .replace(/^data:[^;,]+;base64,/, "")
    .replace(/\s/g, "");
  if (!cleaned || !/^[a-z0-9+/]+={0,2}$/i.test(cleaned) || cleaned.length % 4 === 1) {
    throw new MediaUploadError("Provide a valid base64 file.", 400);
  }
  const buffer = Buffer.from(cleaned, "base64");
  if (buffer.length <= 0) {
    throw new MediaUploadError("Uploaded file is empty.", 400);
  }
  if (buffer.length > MAX_BASE64_PRODUCT_FILE_BYTES) {
    throw new MediaUploadError("Base64 files must be 10 MiB or smaller. Use sourceUrl or multipart upload for larger files.", 413);
  }
  return buffer;
}

export async function readProductFileFromUrl(
  sourceUrl: string,
  { local = false } = {},
): Promise<{ buffer: Buffer; contentType: string; urlFilename?: string }> {
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    throw new MediaUploadError("Provide a valid HTTPS file URL.", 400);
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new MediaUploadError("Provide an HTTPS file URL.", 400);
  }
  const signal = AbortSignal.timeout(30_000);
  const response = local
    ? await fetch(url, { redirect: "error", signal })
    : await fetchPublicImage(url, signal);
  if (!response.ok || !response.body) {
    throw new MediaUploadError(`File download failed (HTTP ${response.status}).`, 502);
  }
  const contentLength = Number(response.headers.get("content-length"));
  if (contentLength > MAX_PRODUCT_FILE_BYTES) {
    throw new MediaUploadError("Product files must be 50 MiB or smaller.", 413);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_PRODUCT_FILE_BYTES) {
        throw new MediaUploadError("Product files must be 50 MiB or smaller.", 413);
      }
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  let urlFilename: string | undefined;
  try {
    const last = decodeURIComponent(url.pathname.split("/").pop() || "").trim();
    if (last) urlFilename = last;
  } catch {
    // Ignore decode issues.
  }

  return {
    buffer: Buffer.concat(chunks, bytes),
    contentType: response.headers.get("content-type") ?? "application/octet-stream",
    urlFilename,
  };
}

export async function uploadProductFile(
  client: SupabaseClient,
  {
    buffer,
    productId,
    slug,
    filename,
    contentType,
  }: {
    buffer: Buffer;
    productId: string;
    slug: string;
    filename: string;
    contentType?: string | null;
  },
): Promise<UploadedProductFile> {
  if (buffer.length <= 0) {
    throw new MediaUploadError("Uploaded file is empty.", 400);
  }
  if (buffer.length > MAX_PRODUCT_FILE_BYTES) {
    throw new MediaUploadError("Product files must be 50 MiB or smaller.", 413);
  }

  const { displayName, safeBase, extension } = sanitizeProductFilename(filename);
  const safeContentType = resolveSafeFileContentType(contentType, extension);
  const safeSlug = sanitizeProductFolderSlug(slug);
  const prefix = safeSlug ? `${PRODUCT_MEDIA_FOLDER}/${safeSlug}` : PRODUCT_MEDIA_FOLDER;
  const filePath = `${prefix}/${safeBase}-${randomUUID().slice(0, 8)}${extension}`;

  const storage = client.storage.from(PRODUCT_FILES_BUCKET);
  const { error: uploadError } = await storage.upload(filePath, buffer, {
    contentType: safeContentType,
    cacheControl: "3600",
    upsert: false,
  });
  if (uploadError) {
    throw new MediaUploadError(uploadError.message || "Failed to upload product file.", 502);
  }

  const fileUrl = storage.getPublicUrl(filePath).data.publicUrl;
  const downloadUrl = storage.getPublicUrl(filePath, { download: displayName }).data.publicUrl;

  const { data: row, error: dbError } = await client
    .from("product_files")
    .insert({
      product_id: productId,
      file_url: fileUrl,
      file_path: filePath,
      original_filename: displayName,
      content_type: safeContentType,
      size_bytes: buffer.length,
    })
    .select("id,created_at")
    .single();

  if (dbError) {
    await storage.remove([filePath]).catch(() => undefined);
    if (dbError.code === "42P01" || dbError.code === "PGRST205") {
      throw new MediaUploadError(
        "Apply supabase/migrations/20270107_product_files.sql to Supabase first.",
        503,
      );
    }
    throw new MediaUploadError(dbError.message || "Failed to link product file.", 502);
  }

  return {
    id: row.id as string,
    productId,
    filename: displayName,
    fileUrl,
    downloadUrl,
    filePath,
    bytes: buffer.length,
    contentType: safeContentType,
    htmlTag: toDownloadHtmlTag(downloadUrl, displayName),
    createdAt: (row.created_at as string | null) ?? null,
  };
}

export async function listProductFiles(
  client: SupabaseClient,
  productId: string,
): Promise<UploadedProductFile[]> {
  const { data, error } = await client
    .from("product_files")
    .select("id,product_id,file_url,file_path,original_filename,content_type,size_bytes,created_at")
    .eq("product_id", productId)
    .order("created_at", { ascending: false });

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return [];
    }
    throw new MediaUploadError(error.message || "Failed to list product files.", 502);
  }

  const storage = client.storage.from(PRODUCT_FILES_BUCKET);
  return (data ?? []).map((row) => {
    const filePath = row.file_path as string;
    const filename = (row.original_filename as string) || filePath.split("/").pop() || "download";
    const fileUrl = row.file_url as string;
    const downloadUrl = storage.getPublicUrl(filePath, { download: filename }).data.publicUrl;
    return {
      id: row.id as string,
      productId: row.product_id as string,
      filename,
      fileUrl,
      downloadUrl,
      filePath,
      bytes: Number(row.size_bytes ?? 0),
      contentType: (row.content_type as string) || "application/octet-stream",
      htmlTag: toDownloadHtmlTag(downloadUrl, filename),
      createdAt: (row.created_at as string | null) ?? null,
    };
  });
}

export async function deleteProductFile(
  client: SupabaseClient,
  fileId: string,
): Promise<{ deleted: true; fileId: string; filePath: string }> {
  const { data: existing, error: findError } = await client
    .from("product_files")
    .select("id,file_path")
    .eq("id", fileId)
    .maybeSingle();

  if (findError) {
    throw new MediaUploadError(findError.message || "Failed to look up product file.", 502);
  }
  if (!existing) {
    throw new MediaUploadError("Product file not found.", 404);
  }

  const filePath = existing.file_path as string;
  const { error: storageError } = await client.storage
    .from(PRODUCT_FILES_BUCKET)
    .remove([filePath]);
  if (storageError) {
    throw new MediaUploadError(
      storageError.message || "Failed to delete file from object storage.",
      502,
    );
  }

  const { error: deleteError } = await client
    .from("product_files")
    .delete()
    .eq("id", fileId);
  if (deleteError) {
    throw new MediaUploadError(deleteError.message || "Failed to delete product file record.", 502);
  }

  return { deleted: true, fileId, filePath };
}

export async function deleteAllProductFiles(
  client: SupabaseClient,
  productIds: string[],
): Promise<number> {
  if (productIds.length === 0) return 0;

  const { data, error } = await client
    .from("product_files")
    .select("file_path")
    .in("product_id", productIds);

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return 0;
    throw new MediaUploadError(error.message || "Failed to list product files for deletion.", 502);
  }

  const paths = (data ?? [])
    .map((row) => row.file_path as string | null)
    .filter((value): value is string => Boolean(value));

  if (paths.length === 0) return 0;

  const { error: storageError } = await client.storage
    .from(PRODUCT_FILES_BUCKET)
    .remove(paths);
  if (storageError) {
    throw new MediaUploadError(
      storageError.message || "Failed to delete product files from object storage.",
      502,
    );
  }

  return paths.length;
}
