import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { AdminAccessError, getServiceRoleClient, requireAuth } from "../../../admin/lib/server";
import {
  decodeBase64Image,
  deleteProductAsset,
  listProductAssets,
  MAX_DOWNLOADED_MEDIA_BYTES,
  MAX_MEDIA_BYTES,
  MediaUploadError,
  readImageFromUrl,
  resolveLinkedProduct,
  uploadProductMedia,
} from "../../../lib/marketplace/media";
import {
  bearerChallenge,
  findValidAccessToken,
  getMcpResource,
  getPublicOrigin,
  hasAdminMcpScope,
  isPortfolioAdmin,
} from "../../../lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const singleJsonUploadSchema = z.object({
  base64Data: z
    .string()
    .max(Math.ceil(MAX_MEDIA_BYTES / 3) * 4 + 128)
    .optional(),
  sourceUrl: z.url().max(8192).optional(),
  filename: z.string().max(255).optional(),
  productId: z.string().uuid().optional(),
  slug: z.string().max(120).optional(),
  productSlug: z.string().max(120).optional(),
  alt: z.string().max(240).optional(),
});

const batchJsonUploadSchema = z.object({
  images: z
    .array(
      z.object({
        base64Data: z
          .string()
          .max(Math.ceil(MAX_MEDIA_BYTES / 3) * 4 + 128)
          .optional(),
        sourceUrl: z.url().max(8192).optional(),
        filename: z.string().max(255).optional(),
        alt: z.string().max(240).optional(),
      }),
    )
    .min(1)
    .max(20),
  productId: z.string().uuid().optional(),
  slug: z.string().max(120).optional(),
  productSlug: z.string().max(120).optional(),
});

const MAX_FILES_PER_REQUEST = 20;

function isAllowedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin === null) return true;

  const host = request.headers.get("host");
  if (
    host &&
    /^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?$/i.test(host) &&
    origin === `${new URL(request.url).protocol}//${host}`
  ) {
    return true;
  }

  return [
    "https://gemini.google.com",
    getPublicOrigin(request),
    process.env.NEXT_PUBLIC_SITE_URL || "https://latitibabu.com",
    ...[
      process.env.VERCEL_URL,
      process.env.VERCEL_BRANCH_URL,
      process.env.VERCEL_PROJECT_PRODUCTION_URL,
    ]
      .filter(Boolean)
      .map((hostname) => `https://${hostname}`),
    ...(process.env.MCP_ALLOWED_ORIGINS ?? "").split(","),
  ].some((configured) => configured.trim().replace(/\/$/, "") === origin);
}

function withHeaders(request: Request, response: Response) {
  const headers = new Headers(response.headers);
  headers.append("Vary", "Origin");
  headers.set("Cache-Control", "no-store");
  const origin = request.headers.get("origin");
  if (origin && isAllowedOrigin(request)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    headers.set(
      "Access-Control-Allow-Headers",
      "Content-Type, Accept, Authorization, x-mcp-token",
    );
    headers.set("Access-Control-Expose-Headers", "WWW-Authenticate");
    headers.set("Access-Control-Max-Age", "600");
  }
  return new Response(response.body, { status: response.status, headers });
}

async function authorizeRequest(request: Request): Promise<Response | null> {
  const authorization = request.headers.get("authorization")?.trim();
  const xMcpToken = request.headers.get("x-mcp-token")?.trim();
  const bearerToken = authorization
    ? /^Bearer\s+(.+)$/i.exec(authorization)?.[1]?.trim()
    : undefined;
  const token = bearerToken ?? xMcpToken;

  if (authorization || xMcpToken) {
    const key = process.env.MCP_API_KEY?.trim();
    if (token && key) {
      const hash = (value: string) => createHash("sha256").update(value).digest();
      if (timingSafeEqual(hash(token), hash(key))) return null;
    }
    if (bearerToken) {
      try {
        const access = await findValidAccessToken(bearerToken, getMcpResource(request));
        if (
          access &&
          hasAdminMcpScope(access.scope as string) &&
          (await isPortfolioAdmin(access.user_id))
        ) {
          return null;
        }
      } catch {
        return Response.json(
          { error: "Authentication service unavailable." },
          { status: 503 },
        );
      }
    }
    return Response.json(
      { error: "unauthorized", error_description: "A valid bearer token is required." },
      { status: 401, headers: { "WWW-Authenticate": bearerChallenge(request) } },
    );
  }

  if (!request.headers.get("cookie")) {
    return Response.json(
      { error: "Sign in or provide a valid bearer token to upload product images." },
      { status: 401 },
    );
  }

  try {
    const user = await requireAuth();
    const { data: profile, error } = await getServiceRoleClient()
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (error) {
      return Response.json({ error: "Could not verify user permissions." }, { status: 503 });
    }
    if (profile?.role !== "admin" && profile?.role !== "editor") {
      return Response.json({ error: "Forbidden." }, { status: 403 });
    }
    return null;
  } catch (error) {
    if (error instanceof AdminAccessError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Authentication service unavailable." }, { status: 503 });
  }
}

export async function OPTIONS(request: Request) {
  if (!isAllowedOrigin(request)) {
    return Response.json({ error: "Origin not allowed" }, { status: 403 });
  }
  return withHeaders(request, new Response(null, { status: 204 }));
}

export async function GET(request: Request) {
  if (!isAllowedOrigin(request)) {
    return Response.json({ error: "Origin not allowed" }, { status: 403 });
  }
  const authError = await authorizeRequest(request);
  if (authError) return withHeaders(request, authError);

  try {
    const params = new URL(request.url).searchParams;
    const product = await resolveLinkedProduct(getServiceRoleClient(), {
      productId: params.get("productId"),
      slug: params.get("slug") ?? params.get("productSlug"),
    });
    const images = await listProductAssets(getServiceRoleClient(), product.id);
    return withHeaders(
      request,
      Response.json({ productId: product.id, slug: product.slug, images }),
    );
  } catch (error) {
    if (error instanceof MediaUploadError) {
      return withHeaders(
        request,
        Response.json({ error: error.message }, { status: error.status }),
      );
    }
    console.error("Failed to list product images", error);
    return withHeaders(
      request,
      Response.json({ error: "Could not list product images." }, { status: 502 }),
    );
  }
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return Response.json({ error: "Origin not allowed" }, { status: 403 });
  }
  const authError = await authorizeRequest(request);
  if (authError) return withHeaders(request, authError);

  try {
    const contentType = request.headers.get("content-type") ?? "";
    const client = getServiceRoleClient();
    let productId: string | undefined;
    let slug: string | undefined;
    let items: Array<{ label: string; filename?: string; load: () => Promise<Buffer>; alt: string }> = [];

    if (/^multipart\/form-data\b/i.test(contentType)) {
      const formData = await request.formData();
      const files = [
        ...formData.getAll("files"),
        ...formData.getAll("file"),
        ...formData.getAll("images"),
        ...formData.getAll("image"),
      ].filter((entry): entry is File => entry instanceof File);

      if (files.length === 0) {
        throw new MediaUploadError("Attach one or more images in the 'files' or 'file' field.", 400);
      }
      if (files.length > MAX_FILES_PER_REQUEST) {
        throw new MediaUploadError(`Upload at most ${MAX_FILES_PER_REQUEST} images at once.`, 400);
      }

      const rawProductId = formData.get("productId");
      if (typeof rawProductId === "string" && rawProductId.trim()) {
        productId = rawProductId.trim();
      }
      const rawSlug = formData.get("slug") ?? formData.get("productSlug");
      if (typeof rawSlug === "string") slug = rawSlug;
      const alts = formData.getAll("alt").map((entry) => (typeof entry === "string" ? entry : ""));

      items = files.map((uploaded, index) => ({
        label: uploaded.name || `image-${index + 1}`,
        filename: uploaded.name || undefined,
        alt: alts[index] ?? (files.length === 1 ? alts[0] ?? "" : ""),
        load: async () => {
          if (uploaded.size <= 0) {
            throw new MediaUploadError("Uploaded file is empty.", 400);
          }
          if (uploaded.size > MAX_DOWNLOADED_MEDIA_BYTES) {
            throw new MediaUploadError("Images must be 10 MiB or smaller.", 413);
          }
          return Buffer.from(await uploaded.arrayBuffer());
        },
      }));
    } else if (/^application\/json\b/i.test(contentType)) {
      const rawBody = await request.json().catch(() => null);
      const batchParsed = batchJsonUploadSchema.safeParse(rawBody);

      if (batchParsed.success) {
        productId = batchParsed.data.productId;
        slug = batchParsed.data.slug ?? batchParsed.data.productSlug;
        items = batchParsed.data.images.map((entry, index) => {
          const urlName = entry.sourceUrl
            ? (() => {
                try {
                  return decodeURIComponent(new URL(entry.sourceUrl).pathname.split("/").pop() || "");
                } catch {
                  return "";
                }
              })()
            : "";
          const filename = entry.filename || urlName || undefined;
          return {
            label: filename || `image-${index + 1}`,
            filename,
            alt: entry.alt ?? "",
            load: async () => {
              if ([entry.base64Data, entry.sourceUrl].filter(Boolean).length !== 1) {
                throw new MediaUploadError("Provide exactly one of base64Data or sourceUrl.", 400);
              }
              return entry.base64Data
                ? decodeBase64Image(entry.base64Data)
                : readImageFromUrl(entry.sourceUrl!);
            },
          };
        });
      } else {
        const parsed = singleJsonUploadSchema.safeParse(rawBody);
        if (!parsed.success) {
          throw new MediaUploadError("Invalid JSON image upload payload.", 400);
        }
        const { base64Data, sourceUrl } = parsed.data;
        if ([base64Data, sourceUrl].filter(Boolean).length !== 1) {
          throw new MediaUploadError(
            "Provide exactly one of base64Data or sourceUrl.",
            400,
          );
        }
        productId = parsed.data.productId;
        slug = parsed.data.slug ?? parsed.data.productSlug;
        const urlName = sourceUrl
          ? (() => {
              try {
                return decodeURIComponent(new URL(sourceUrl).pathname.split("/").pop() || "");
              } catch {
                return "";
              }
            })()
          : "";
        const filename = parsed.data.filename || urlName || undefined;
        items = [
          {
            label: filename || "image-1",
            filename,
            alt: parsed.data.alt ?? "",
            load: async () =>
              base64Data
                ? decodeBase64Image(base64Data)
                : readImageFromUrl(sourceUrl!),
          },
        ];
      }
    } else {
      throw new MediaUploadError(
        "Send multipart/form-data with 'files'/'file' or application/json with base64Data, sourceUrl, or images[].",
        415,
      );
    }

    const linkedProduct = await resolveLinkedProduct(client, { productId, slug });

    if (items.length === 1) {
      const buffer = await items[0].load();
      const result = await uploadProductMedia(client, {
        buffer,
        productId: linkedProduct.id,
        slug: linkedProduct.slug,
        filename: items[0].filename,
        alt: items[0].alt,
      });
      return withHeaders(
        request,
        Response.json(
          { ...result, productId: linkedProduct.id, slug: linkedProduct.slug, images: [result] },
          { status: 201 },
        ),
      );
    }

    const settled = await Promise.allSettled(
      items.map(async (item) => {
        const buffer = await item.load();
        return uploadProductMedia(client, {
          buffer,
          productId: linkedProduct.id,
          slug: linkedProduct.slug,
          filename: item.filename,
          alt: item.alt,
        });
      }),
    );

    const images = settled.flatMap((entry) =>
      entry.status === "fulfilled" ? [entry.value] : [],
    );
    const errors = settled.flatMap((entry, index) =>
      entry.status === "rejected"
        ? [
            {
              file: items[index].label,
              error:
                entry.reason instanceof Error
                  ? entry.reason.message
                  : "Image upload failed.",
            },
          ]
        : [],
    );

    if (images.length === 0) {
      const firstError = settled.find((entry) => entry.status === "rejected");
      const status =
        firstError?.status === "rejected" && firstError.reason instanceof MediaUploadError
          ? firstError.reason.status
          : 502;
      return withHeaders(
        request,
        Response.json(
          { error: errors[0]?.error || "All image uploads failed.", errors, images: [] },
          { status },
        ),
      );
    }

    return withHeaders(
      request,
      Response.json(
        {
          productId: linkedProduct.id,
          slug: linkedProduct.slug,
          images,
          errors,
          count: images.length,
        },
        { status: 201 },
      ),
    );
  } catch (error) {
    if (error instanceof MediaUploadError) {
      return withHeaders(
        request,
        Response.json({ error: error.message }, { status: error.status }),
      );
    }
    const message = error instanceof Error ? error.message : "Image upload failed.";
    console.error("Product image upload failed", error);
    return withHeaders(request, Response.json({ error: message }, { status: 502 }));
  }
}

export async function DELETE(request: Request) {
  if (!isAllowedOrigin(request)) {
    return Response.json({ error: "Origin not allowed" }, { status: 403 });
  }
  const authError = await authorizeRequest(request);
  if (authError) return withHeaders(request, authError);

  try {
    const assetId = new URL(request.url).searchParams.get("assetId")?.trim();
    if (!assetId || !z.string().uuid().safeParse(assetId).success) {
      throw new MediaUploadError("Provide a valid assetId UUID.", 400);
    }
    const result = await deleteProductAsset(getServiceRoleClient(), assetId);
    return withHeaders(request, Response.json(result));
  } catch (error) {
    if (error instanceof MediaUploadError) {
      return withHeaders(
        request,
        Response.json({ error: error.message }, { status: error.status }),
      );
    }
    console.error("Failed to delete product image", error);
    return withHeaders(
      request,
      Response.json({ error: "Could not delete product image." }, { status: 502 }),
    );
  }
}
