import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { AdminAccessError, getServiceRoleClient, requireAuth } from "../../../admin/lib/server";
import {
  decodeBase64ProductFile,
  deleteProductFile,
  listProductFiles,
  MAX_BASE64_PRODUCT_FILE_BYTES,
  MAX_PRODUCT_FILE_BYTES,
  readProductFileFromUrl,
  uploadProductFile,
} from "../../../lib/marketplace/files";
import { MediaUploadError, resolveLinkedProduct } from "../../../lib/marketplace/media";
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

const MAX_FILES_PER_REQUEST = 10;

const singleJsonSchema = z.object({
  base64Data: z
    .string()
    .max(Math.ceil(MAX_BASE64_PRODUCT_FILE_BYTES / 3) * 4 + 128)
    .optional(),
  sourceUrl: z.url().max(8192).optional(),
  filename: z.string().min(1).max(255).optional(),
  contentType: z.string().max(120).optional(),
  productId: z.string().uuid().optional(),
  slug: z.string().max(120).optional(),
  productSlug: z.string().max(120).optional(),
});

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
      { error: "Sign in or provide a valid bearer token to manage product files." },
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
    const files = await listProductFiles(getServiceRoleClient(), product.id);
    return withHeaders(
      request,
      Response.json({ productId: product.id, slug: product.slug, files }),
    );
  } catch (error) {
    if (error instanceof MediaUploadError) {
      return withHeaders(
        request,
        Response.json({ error: error.message }, { status: error.status }),
      );
    }
    console.error("Failed to list product files", error);
    return withHeaders(
      request,
      Response.json({ error: "Could not list product files." }, { status: 502 }),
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
    let entries: Array<{
      label: string;
      load: () => Promise<{ buffer: Buffer; filename: string; contentType: string }>;
    }> = [];

    if (/^multipart\/form-data\b/i.test(contentType)) {
      const formData = await request.formData();
      const uploadedFiles = [
        ...formData.getAll("files"),
        ...formData.getAll("file"),
      ].filter((entry): entry is File => entry instanceof File);

      if (uploadedFiles.length === 0) {
        throw new MediaUploadError("Attach one or more files in the 'files' or 'file' field.", 400);
      }
      if (uploadedFiles.length > MAX_FILES_PER_REQUEST) {
        throw new MediaUploadError(`Upload at most ${MAX_FILES_PER_REQUEST} files at once.`, 400);
      }

      const rawProductId = formData.get("productId");
      if (typeof rawProductId === "string" && rawProductId.trim()) {
        productId = rawProductId.trim();
      }
      const rawSlug = formData.get("slug") ?? formData.get("productSlug");
      if (typeof rawSlug === "string") slug = rawSlug;

      entries = uploadedFiles.map((file, index) => ({
        label: file.name || `file-${index + 1}`,
        load: async () => {
          if (file.size <= 0) {
            throw new MediaUploadError("Uploaded file is empty.", 400);
          }
          if (file.size > MAX_PRODUCT_FILE_BYTES) {
            throw new MediaUploadError("Product files must be 50 MiB or smaller.", 413);
          }
          return {
            buffer: Buffer.from(await file.arrayBuffer()),
            filename: file.name || `file-${index + 1}`,
            contentType: file.type || "application/octet-stream",
          };
        },
      }));
    } else if (/^application\/json\b/i.test(contentType)) {
      const parsed = singleJsonSchema.safeParse(await request.json().catch(() => null));
      if (!parsed.success) {
        throw new MediaUploadError("Invalid JSON file upload payload.", 400);
      }
      const { base64Data, sourceUrl, filename, contentType: mime } = parsed.data;
      if ([base64Data, sourceUrl].filter(Boolean).length !== 1) {
        throw new MediaUploadError("Provide exactly one of base64Data or sourceUrl.", 400);
      }
      productId = parsed.data.productId;
      slug = parsed.data.slug ?? parsed.data.productSlug;
      entries = [
        {
          label: filename || "file-1",
          load: async () => {
            if (base64Data) {
              if (!filename) {
                throw new MediaUploadError("filename is required with base64Data.", 400);
              }
              return {
                buffer: decodeBase64ProductFile(base64Data),
                filename,
                contentType: mime || "application/octet-stream",
              };
            }
            const fetched = await readProductFileFromUrl(sourceUrl!);
            return {
              buffer: fetched.buffer,
              filename: filename || fetched.urlFilename || "download.bin",
              contentType: mime || fetched.contentType,
            };
          },
        },
      ];
    } else {
      throw new MediaUploadError(
        "Send multipart/form-data with 'files'/'file' or application/json with base64Data or sourceUrl.",
        415,
      );
    }

    const linkedProduct = await resolveLinkedProduct(client, { productId, slug });

    if (entries.length === 1) {
      const loaded = await entries[0].load();
      const result = await uploadProductFile(client, {
        buffer: loaded.buffer,
        productId: linkedProduct.id,
        slug: linkedProduct.slug,
        filename: loaded.filename,
        contentType: loaded.contentType,
      });
      return withHeaders(
        request,
        Response.json(
          { ...result, productId: linkedProduct.id, slug: linkedProduct.slug, files: [result] },
          { status: 201 },
        ),
      );
    }

    const settled = await Promise.allSettled(
      entries.map(async (entry) => {
        const loaded = await entry.load();
        return uploadProductFile(client, {
          buffer: loaded.buffer,
          productId: linkedProduct.id,
          slug: linkedProduct.slug,
          filename: loaded.filename,
          contentType: loaded.contentType,
        });
      }),
    );

    const files = settled.flatMap((entry) =>
      entry.status === "fulfilled" ? [entry.value] : [],
    );
    const errors = settled.flatMap((entry, index) =>
      entry.status === "rejected"
        ? [
            {
              file: entries[index].label,
              error:
                entry.reason instanceof Error
                  ? entry.reason.message
                  : "File upload failed.",
            },
          ]
        : [],
    );

    if (files.length === 0) {
      const firstError = settled.find((entry) => entry.status === "rejected");
      const status =
        firstError?.status === "rejected" && firstError.reason instanceof MediaUploadError
          ? firstError.reason.status
          : 502;
      return withHeaders(
        request,
        Response.json(
          { error: errors[0]?.error || "All file uploads failed.", errors, files: [] },
          { status },
        ),
      );
    }

    return withHeaders(
      request,
      Response.json(
        { productId: linkedProduct.id, slug: linkedProduct.slug, files, errors, count: files.length },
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
    const message = error instanceof Error ? error.message : "File upload failed.";
    console.error("Product file upload failed", error);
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
    const fileId = new URL(request.url).searchParams.get("fileId")?.trim();
    if (!fileId || !z.string().uuid().safeParse(fileId).success) {
      throw new MediaUploadError("Provide a valid fileId UUID.", 400);
    }
    const result = await deleteProductFile(getServiceRoleClient(), fileId);
    return withHeaders(request, Response.json(result));
  } catch (error) {
    if (error instanceof MediaUploadError) {
      return withHeaders(
        request,
        Response.json({ error: error.message }, { status: error.status }),
      );
    }
    console.error("Failed to delete product file", error);
    return withHeaders(
      request,
      Response.json({ error: "Could not delete product file." }, { status: 502 }),
    );
  }
}
