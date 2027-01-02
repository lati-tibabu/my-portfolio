import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchPublicImage } from "../mcp/publicImageDownload";
import { PRODUCT_MEDIA_FOLDER, sanitizeProductFolderSlug } from "../productHtml";

export const STORAGE_BUCKET = "portfolio-media";
export const MAX_MEDIA_BYTES = 3 * 1024 * 1024;
export const MAX_DOWNLOADED_MEDIA_BYTES = 10 * 1024 * 1024;

export type DetectedImageType = readonly [extension: string, contentType: string];

export class MediaUploadError extends Error {
  constructor(
    message: string,
    readonly status: number = 400,
  ) {
    super(message);
  }
}

export function detectImageType(buffer: Buffer): DetectedImageType {
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return ["png", "image/png"] as const;
  }
  if (buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) {
    return ["jpg", "image/jpeg"] as const;
  }
  if (
    buffer.toString("ascii", 0, 6) === "GIF87a" ||
    buffer.toString("ascii", 0, 6) === "GIF89a"
  ) {
    return ["gif", "image/gif"] as const;
  }
  if (
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return ["webp", "image/webp"] as const;
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 4, 8) === "ftyp" &&
    ["avif", "avis"].includes(buffer.toString("ascii", 8, 12))
  ) {
    return ["avif", "image/avif"] as const;
  }
  throw new MediaUploadError("Upload a PNG, JPEG, GIF, WebP, or AVIF image.", 415);
}

export function decodeBase64Image(base64Data: string): Buffer {
  const cleaned = base64Data
    .replace(/^data:[^;,]+;base64,/, "")
    .replace(/\s/g, "");
  if (!cleaned || !/^[a-z0-9+/]+={0,2}$/i.test(cleaned) || cleaned.length % 4 === 1) {
    throw new MediaUploadError("Provide a valid base64 image.", 400);
  }
  const buffer = Buffer.from(cleaned, "base64");
  if (buffer.length > MAX_MEDIA_BYTES) {
    throw new MediaUploadError("Base64 images must be 3 MiB or smaller.", 413);
  }
  return buffer;
}

export async function readImageFromUrl(
  sourceUrl: string,
  { local = false } = {},
): Promise<Buffer> {
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    throw new MediaUploadError("Provide a valid HTTPS image URL.", 400);
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new MediaUploadError("Provide an HTTPS image URL.", 400);
  }
  const signal = AbortSignal.timeout(10_000);
  const response = local
    ? await fetch(url, { redirect: "error", signal })
    : await fetchPublicImage(url, signal);
  if (!response.ok || !response.body) {
    throw new MediaUploadError(`Image download failed (HTTP ${response.status}).`, 502);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    if (Number(response.headers.get("content-length")) > MAX_DOWNLOADED_MEDIA_BYTES) {
      throw new MediaUploadError("Downloaded images must be 10 MiB or smaller.", 413);
    }
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, bytes);
      bytes += value.byteLength;
      if (bytes > MAX_DOWNLOADED_MEDIA_BYTES) {
        throw new MediaUploadError("Downloaded images must be 10 MiB or smaller.", 413);
      }
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export type UploadedProductMedia = {
  id?: string;
  productId?: string;
  filename: string;
  imageUrl: string;
  imagePath: string;
  alt: string;
  bytes: number;
  contentType: string;
  htmlTag: string;
  createdAt?: string | null;
};

export function sanitizeAssetFilename(
  raw: string | null | undefined,
  detectedExt: string,
): { displayName: string; safeBase: string } {
  const baseName = (raw ?? "")
    .replace(/\\/g, "/")
    .split("/")
    .pop()
    ?.trim() ?? "";

  const withoutExt = baseName
    .replace(/\.[^.]+$/, "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();

  const safeBase =
    withoutExt
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^[._-]+|[._-]+$/g, "")
      .slice(0, 80) || "image";

  const cleanDisplayBase = withoutExt.slice(0, 120) || "image";
  const displayName = `${cleanDisplayBase}.${detectedExt}`;

  return { displayName, safeBase };
}

function filenameFromPath(imagePath: string): string {
  return imagePath.split("/").pop() || imagePath;
}

export type LinkedProduct = {
  id: string;
  slug: string;
};

function escapeHtmlAttribute(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function toHtmlTag(imageUrl: string, alt: string) {
  return `<img src="${escapeHtmlAttribute(imageUrl)}" alt="${escapeHtmlAttribute(alt.trim())}" />`;
}

export async function resolveLinkedProduct(
  client: SupabaseClient,
  {
    productId,
    slug,
  }: {
    productId?: string | null;
    slug?: string | null;
  },
): Promise<LinkedProduct> {
  const cleanId = productId?.trim();
  const cleanSlug = slug?.trim();

  if (!cleanId && !cleanSlug) {
    throw new MediaUploadError(
      "Save the product as a draft first before uploading images.",
      400,
    );
  }

  let query = client.from("marketplace_items").select("id,slug").limit(1);
  query = cleanId ? query.eq("id", cleanId) : query.eq("slug", cleanSlug!);

  const { data, error } = await query;
  if (error) {
    throw new MediaUploadError(error.message || "Could not look up product.", 502);
  }
  const found = data?.[0] as LinkedProduct | undefined;
  if (!found) {
    throw new MediaUploadError(
      "Product not found. Save the product as a draft first before uploading images.",
      404,
    );
  }
  return found;
}

export async function uploadProductMedia(
  client: SupabaseClient,
  {
    buffer,
    productId,
    slug,
    filename,
    alt = "",
    folder = PRODUCT_MEDIA_FOLDER,
  }: {
    buffer: Buffer;
    productId?: string | null;
    slug?: string | null;
    filename?: string | null;
    alt?: string;
    folder?: string;
  },
): Promise<UploadedProductMedia> {
  const [extension, contentType] = detectImageType(buffer);
  const { displayName, safeBase } = sanitizeAssetFilename(filename, extension);
  const safeSlug = sanitizeProductFolderSlug(slug);
  const prefix = safeSlug ? `${folder}/${safeSlug}` : folder;
  const imagePath = `${prefix}/${safeBase}-${randomUUID().slice(0, 8)}.${extension}`;

  const storage = client.storage.from(STORAGE_BUCKET);
  const { error } = await storage.upload(imagePath, buffer, {
    contentType,
    upsert: false,
  });
  if (error) {
    throw new MediaUploadError(error.message || "Failed to upload image.", 502);
  }

  const { data } = storage.getPublicUrl(imagePath);
  const imageUrl = data.publicUrl;
  const cleanAlt = alt.trim();

  let assetId: string | undefined;
  let createdAt: string | null = null;
  if (productId) {
    let { data: asset, error: assetError } = await client
      .from("product_assets")
      .insert({
        product_id: productId,
        image_url: imageUrl,
        image_path: imagePath,
        original_filename: displayName,
        alt: cleanAlt,
        content_type: contentType,
        size_bytes: buffer.length,
      })
      .select("id,created_at")
      .single();

    // Fall back gracefully if the original_filename column migration has not been applied yet.
    if (
      assetError &&
      (assetError.code === "PGRST204" || assetError.code === "42703") &&
      String(assetError.message).includes("original_filename")
    ) {
      const retry = await client
        .from("product_assets")
        .insert({
          product_id: productId,
          image_url: imageUrl,
          image_path: imagePath,
          alt: cleanAlt,
          content_type: contentType,
          size_bytes: buffer.length,
        })
        .select("id,created_at")
        .single();
      asset = retry.data;
      assetError = retry.error;
    }

    if (assetError) {
      await storage.remove([imagePath]).catch(() => undefined);
      if (assetError.code === "42P01" || assetError.code === "PGRST205") {
        throw new MediaUploadError(
          "Apply supabase/migrations/20270105_product_drafts_and_assets.sql to Supabase first.",
          503,
        );
      }
      throw new MediaUploadError(
        assetError.message || "Failed to link image to product.",
        502,
      );
    }
    if (asset) {
      assetId = asset.id;
      createdAt = asset.created_at ?? null;
    }
  }

  return {
    ...(assetId ? { id: assetId } : {}),
    ...(productId ? { productId } : {}),
    filename: displayName,
    imageUrl,
    imagePath,
    alt: cleanAlt,
    bytes: buffer.length,
    contentType,
    htmlTag: toHtmlTag(imageUrl, cleanAlt),
    createdAt,
  };
}

export async function listProductAssets(
  client: SupabaseClient,
  productId: string,
): Promise<UploadedProductMedia[]> {
  let { data, error } = await client
    .from("product_assets")
    .select("id,product_id,image_url,image_path,original_filename,alt,content_type,size_bytes,created_at")
    .eq("product_id", productId)
    .order("created_at", { ascending: false });

  if (error && (error.code === "42703" || String(error.message).includes("original_filename"))) {
    const fallback = await client
      .from("product_assets")
      .select("id,product_id,image_url,image_path,alt,content_type,size_bytes,created_at")
      .eq("product_id", productId)
      .order("created_at", { ascending: false });
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return [];
    }
    throw new MediaUploadError(error.message || "Failed to list product images.", 502);
  }

  return (data ?? []).map((row) => {
    const imagePath = row.image_path as string;
    const originalFilename = (row.original_filename as string | null | undefined)?.trim();
    const alt = (row.alt as string | null) ?? "";
    const imageUrl = row.image_url as string;
    return {
      id: row.id as string,
      productId: row.product_id as string,
      filename: originalFilename || filenameFromPath(imagePath),
      imageUrl,
      imagePath,
      alt,
      bytes: Number(row.size_bytes ?? 0),
      contentType: row.content_type as string,
      htmlTag: toHtmlTag(imageUrl, alt),
      createdAt: (row.created_at as string | null) ?? null,
    };
  });
}

export async function deleteProductAsset(
  client: SupabaseClient,
  assetId: string,
): Promise<{ deleted: true; assetId: string; imagePath: string }> {
  const { data: existing, error: findError } = await client
    .from("product_assets")
    .select("id,image_path")
    .eq("id", assetId)
    .maybeSingle();

  if (findError) {
    throw new MediaUploadError(findError.message || "Failed to look up product image.", 502);
  }
  if (!existing) {
    throw new MediaUploadError("Product image not found.", 404);
  }

  const imagePath = existing.image_path as string;
  const { error: storageError } = await client.storage
    .from(STORAGE_BUCKET)
    .remove([imagePath]);
  if (storageError) {
    throw new MediaUploadError(
      storageError.message || "Failed to delete image from object storage.",
      502,
    );
  }

  const { error: deleteError } = await client
    .from("product_assets")
    .delete()
    .eq("id", assetId);
  if (deleteError) {
    throw new MediaUploadError(deleteError.message || "Failed to delete product image record.", 502);
  }

  return { deleted: true, assetId, imagePath };
}

export async function deleteAllProductAssets(
  client: SupabaseClient,
  productIds: string[],
): Promise<number> {
  if (productIds.length === 0) return 0;

  const { data, error } = await client
    .from("product_assets")
    .select("image_path")
    .in("product_id", productIds);

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return 0;
    throw new MediaUploadError(error.message || "Failed to list product images for deletion.", 502);
  }

  const paths = (data ?? [])
    .map((row) => row.image_path as string | null)
    .filter((value): value is string => Boolean(value));

  if (paths.length === 0) return 0;

  const { error: storageError } = await client.storage
    .from(STORAGE_BUCKET)
    .remove(paths);
  if (storageError) {
    throw new MediaUploadError(
      storageError.message || "Failed to delete product images from object storage.",
      502,
    );
  }

  return paths.length;
}

export async function listProductMedia(
  client: SupabaseClient,
  slug?: string | null,
) {
  const safeSlug = sanitizeProductFolderSlug(slug);
  const prefix = safeSlug ? `${PRODUCT_MEDIA_FOLDER}/${safeSlug}` : PRODUCT_MEDIA_FOLDER;
  const storage = client.storage.from(STORAGE_BUCKET);
  const { data, error } = await storage.list(prefix, {
    limit: 100,
    sortBy: { column: "created_at", order: "desc" },
  });
  if (error) {
    throw new MediaUploadError(error.message || "Failed to list product images.", 502);
  }
  return (data ?? [])
    .filter((entry) => entry.id && entry.name && !entry.name.startsWith("."))
    .map((entry) => {
      const imagePath = `${prefix}/${entry.name}`;
      const { data: pub } = storage.getPublicUrl(imagePath);
      return {
        name: entry.name,
        imagePath,
        imageUrl: pub.publicUrl,
        size: (entry.metadata as { size?: number } | null)?.size ?? null,
        createdAt: entry.created_at ?? null,
      };
    });
}
