import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { NOTE_COLUMNS, parseNoteCoverImageUrl } from "../notesShared";
import { createNoteFolder, isNoteFolderSchemaMissing, moveNoteToFolder, noteFolderName, readNoteFolders } from "../noteFolders";
import { noteFolderShareUrl, noteShareUrl, shareNameProblem } from "../noteLinks";
import { changeFolderShare, folderShareError } from "../noteFolderShares";
import { mcpFileSchema, readMcpPdf, readPdfFromBase64, readPdfFromUrl } from "../resume/mcpFile";
import { createResumeService, resumeMetadata } from "../resume/service";
import { RESUME_FILE_PATH } from "../resume/shared";
import { registerFinanceTools } from "./financeTools";
import { registerLearningReviewTools } from "./learningReviewTools";
import { registerMovieTools } from "./movieTools";
import { registerPlaylistTools } from "./playlistTools";
import { fetchPublicImage } from "./publicImageDownload";
import { registerWorkspaceTools } from "./workspaceTools";
import {
  decodeBase64Image,
  deleteAllProductAssets,
  deleteProductAsset,
  listProductAssets,
  MAX_MEDIA_BYTES as PRODUCT_MAX_MEDIA_BYTES,
  readImageFromUrl,
  resolveLinkedProduct,
  uploadProductMedia,
} from "../marketplace/media";
import {
  decodeBase64ProductFile,
  deleteAllProductFiles,
  deleteProductFile,
  listProductFiles,
  MAX_BASE64_PRODUCT_FILE_BYTES,
  MAX_PRODUCT_FILE_BYTES,
  readProductFileFromUrl,
  uploadProductFile,
} from "../marketplace/files";
import {
  PRODUCT_HTML_GUIDELINES,
  PRODUCT_MEDIA_FOLDER,
  validateProductHtml,
} from "../productHtml";

const DEFAULT_COVER_IMAGE = "https://placehold.co/600x400@2x.png";
const STORAGE_BUCKET = "portfolio-media";

const HTML_NOTE_GUIDELINES = [
  "When writing or editing HTML, design for the website's light and dark themes. The viewer already displays the title, tags and cover. Start with the main point and use descriptive h2 and h3 headings for sections.",
  "Include a tailored stylesheet. Keep the background transparent. Use var(--font-body) for 16–18px prose with 1.7 line height, var(--font-heading) for bold 22–28px section headings and var(--font-mono) for compact labels. Avoid body { font: inherit } because it resets the viewer font.",
  "Align sections, tables and callouts to a common reading column. Justify long paragraphs on wide screens. Set lang to the content language and include CSS like @media (min-width: 600px) { article > p { text-align: justify; hyphens: auto; text-align-last: start } }. Keep narrow columns, mobile prose, headings, lists and table cells start-aligned.",
  "Give the opening paragraph emphasis. Separate sections with generous spacing and fine rules. Use var(--portfolio-indigo-text) for links and section markers, var(--portfolio-accent) for small visual highlights. Use a tinted callout for the main recommendation. Avoid repeated card grids, pill tags and decorative badges.",
  "Choose a layout that explains the content. Show dated phases as a connected timeline, comparisons as labeled rows or tables, and tasks as a checklist with visible progress. For long notes, group related sections and make milestones easy to scan.",
  "Fit the auto-sized iframe (up to 820px wide). Stack columns on narrow screens, wrap controls and let wide tables or code scroll within their own containers. Avoid viewport-based heights.",
  "Use the CSS variables provided by the note viewer for all UI colors. Use var(--color-surface) or var(--color-surface-container-low) for panels, var(--color-on-surface) for text, var(--color-on-surface-variant) for muted text, var(--color-surface-border) for borders, and var(--color-primary) with var(--color-on-primary) for primary controls.",
  "Use those variables in custom controls and SVG charts as well. Avoid fixed color palettes, separate theme toggles, and prefers-color-scheme overrides. For theme-specific styles, use :root[data-theme=\"light\"] or :root[data-theme=\"dark\"]. If JavaScript draws the colors, read the current variables from getComputedStyle(document.documentElement) and redraw when data-theme changes.",
  "Keep text, links and focus indicators clearly visible in both themes. Underline links, label keyboard-accessible controls and pair color cues with text or symbols. Use JavaScript only for useful interactions.",
  "To remember progress or preferences across visits, use localStorage.getItem and localStorage.setItem. The note owner must turn on Allow persistent local storage in the website's Share settings for the published HTML note. Data stays in each visitor's browser and is scoped to that note. Handle unavailable storage gracefully so the private preview and readers with storage disabled can still use the note.",
].join("\n");

const getSiteUrl = () =>
  (process.env.NEXT_PUBLIC_SITE_URL || "https://latitibabu.com").replace(/\/+$/, "");

const getServiceClient = (): SupabaseClient => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.",
    );
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
};

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

const ensureUniqueSlug = async (
  client: SupabaseClient,
  table: string,
  initialSlug: string,
  excludeId?: string,
): Promise<string> => {
  const cleanBase = slugify(initialSlug) || "item";
  let counter = 1;
  let candidate = cleanBase;
  while (true) {
    let query = client.from(table).select("id").eq("slug", candidate).limit(1);
    if (excludeId) {
      query = query.neq("id", excludeId);
    }
    const { data, error } = await query;
    if (error) throw error;
    if (!data || data.length === 0) return candidate;
    counter += 1;
    candidate = `${cleanBase}-${counter}`;
  }
};

const deriveExcerpt = (content: string, maxLength = 180) => {
  const plain = content
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/^[#>*\-\d.\s]+/gm, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!plain) return "Read the full article on the blog.";
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength - 1).trimEnd()}…`;
};

const jsonResult = (data: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
});

const errorResult = (error: unknown) => {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error && "message" in error
        ? String((error as { message: unknown }).message)
        : String(error);
  return {
    content: [{ type: "text" as const, text: `Error: ${message}` }],
    isError: true as const,
  };
};

const catalogTarget = {
  id: z.string().uuid().optional(),
  slug: z.string().trim().min(1).optional(),
};

async function resolveCatalogItem(
  table: "graphics_items" | "marketplace_items",
  { id, slug }: { id?: string; slug?: string },
) {
  const identifier = id ?? slug;
  if (!identifier || (id && slug)) throw new Error("Provide exactly one ID or slug.");
  const { data, error } = await getServiceClient()
    .from(table)
    .select("*")
    .eq(id ? "id" : "slug", identifier)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error(`Item not found (${identifier}).`);
  return data;
}

const resolveBlogTarget = async (
  client: SupabaseClient,
  id?: string,
  slug?: string,
) => {
  if (!id && !slug) {
    throw new Error("Provide either id or slug.");
  }
  let query = client.from("blog_posts").select("*").limit(1);
  if (id) query = query.eq("id", id);
  else if (slug) query = query.eq("slug", slug);

  const { data, error } = await query;
  if (error) throw error;
  if (!data?.length) {
    throw new Error(`Blog post not found (${id ?? slug}).`);
  }
  return data[0] as Record<string, unknown>;
};

const MAX_MEDIA_BYTES = 3 * 1024 * 1024;
const MAX_DOWNLOADED_MEDIA_BYTES = 10 * 1024 * 1024;

function getImageType(buffer: Buffer) {
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return ["png", "image/png"] as const;
  }
  if (buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return ["jpg", "image/jpeg"] as const;
  if (buffer.toString("ascii", 0, 6) === "GIF87a" || buffer.toString("ascii", 0, 6) === "GIF89a") {
    return ["gif", "image/gif"] as const;
  }
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
    return ["webp", "image/webp"] as const;
  }
  throw new Error("Upload a PNG, JPEG, GIF, or WebP image.");
}

async function readImageUrl(sourceUrl: string, { local = false } = {}) {
  const url = new URL(sourceUrl);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Provide an HTTPS image URL.");
  }
  const signal = AbortSignal.timeout(10_000);
  const response = local
    ? await fetch(url, { redirect: "error", signal })
    : await fetchPublicImage(url, signal);
  if (!response.ok || !response.body) throw new Error(`Image download failed (HTTP ${response.status}).`);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    if (Number(response.headers.get("content-length")) > MAX_DOWNLOADED_MEDIA_BYTES) {
      throw new Error("Downloaded images must be 10 MiB or smaller.");
    }
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, bytes);
      bytes += value.byteLength;
      if (bytes > MAX_DOWNLOADED_MEDIA_BYTES) throw new Error("Downloaded images must be 10 MiB or smaller.");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export function createPortfolioMcpServer({
  transport = "stdio",
}: { transport?: "http" | "stdio" } = {}) {
  const local = transport === "stdio";
  const server = new McpServer({
    name: "my-portfolio-cms",
    version: "1.1.0",
  });

  server.registerTool("upload_resume", {
    title: "Upload resume",
    description:
      "Publish a PDF as the current portfolio resume (the previous version is kept). Provide exactly one source: `file` (an agent file attachment), `sourceUrl` (a public https link to the PDF), or `contentBase64` (the PDF bytes, base64, up to 10 MB; requires `filename`).",
    inputSchema: {
      file: mcpFileSchema.optional(),
      sourceUrl: z.url().max(8192).optional().describe("Public https URL of the PDF."),
      contentBase64: z.string().optional().describe("Base64-encoded PDF bytes."),
      filename: z.string().max(255).optional().describe("PDF filename; required with contentBase64, otherwise used when the source omits it."),
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    _meta: { "openai/fileParams": ["file"] },
  }, async ({ file, sourceUrl, contentBase64, filename }) => {
    try {
      const sources = [file, sourceUrl, contentBase64].filter(Boolean).length;
      if (sources !== 1) throw new Error("Provide exactly one of file, sourceUrl, or contentBase64.");
      let pdf;
      if (file) pdf = await readMcpPdf(file, filename);
      else if (sourceUrl) pdf = await readPdfFromUrl(sourceUrl, { filenameOverride: filename });
      else {
        if (!filename) throw new Error("filename is required with contentBase64.");
        pdf = readPdfFromBase64(contentBase64!, filename);
      }
      const resume = await createResumeService(getServiceClient()).publish(pdf.filename, pdf.mimeType, pdf.bytes);
      return jsonResult({ ...resume, publicUrl: getSiteUrl() + RESUME_FILE_PATH });
    } catch (error) {
      return errorResult(error);
    }
  });

  server.registerTool("get_current_resume", {
    title: "Get current resume",
    description: "Get metadata and the public URL for the currently published portfolio resume.",
    annotations: { readOnlyHint: true },
  }, async () => {
    try {
      const row = await createResumeService(getServiceClient()).current();
      return jsonResult({ resume: row ? { ...resumeMetadata(row), publicUrl: getSiteUrl() + RESUME_FILE_PATH } : null });
    } catch (error) {
      return errorResult(error);
    }
  });

  server.registerTool("list_resume_versions", {
    title: "List resume versions",
    description: "List the portfolio resume version history, including each version ID and active status.",
    annotations: { readOnlyHint: true },
  }, async () => {
    try {
      return jsonResult({ versions: await createResumeService(getServiceClient()).list() });
    } catch (error) {
      return errorResult(error);
    }
  });

  server.registerTool("restore_resume_version", {
    title: "Restore resume version",
    description: "Publish a saved resume version by ID. All versions are kept.",
    inputSchema: { versionId: z.uuid() },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  }, async ({ versionId }) => {
    try {
      const resume = await createResumeService(getServiceClient()).restore(versionId);
      return jsonResult({ ...resume, publicUrl: getSiteUrl() + RESUME_FILE_PATH });
    } catch (error) {
      return errorResult(error);
    }
  });

  // ---------------------------------------------------------------------------
  // Blog Tools
  // ---------------------------------------------------------------------------

  server.registerTool(
    "list_blog_posts",
    {
      title: "List blog posts",
      description:
        "List blog posts from the portfolio CMS (published, drafts, or all) with view counts and URLs.",
      inputSchema: {
        status: z
          .enum(["all", "published", "draft"])
          .optional()
          .default("all"),
        tag: z.string().optional(),
        limit: z.number().int().min(1).max(100).optional().default(25),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ status, tag, limit }) => {
      try {
        const client = getServiceClient();
        let query = client
          .from("blog_posts")
          .select(
            "id,slug,title,excerpt,cover_image_url,published_at,tags,content_format,is_draft,view_count,author_name,created_at,updated_at",
          )
          .order("published_at", { ascending: false })
          .limit(limit);

        if (status === "published") query = query.eq("is_draft", false);
        if (status === "draft") query = query.eq("is_draft", true);
        if (tag) query = query.contains("tags", [tag]);

        let { data, error } = await query;
        if (error) {
          let fallbackQuery = client
            .from("blog_posts")
            .select(
              "id,slug,title,excerpt,cover_image_url,published_at,tags,content_format,is_draft,author_name,created_at,updated_at",
            )
            .order("published_at", { ascending: false })
            .limit(limit);
          if (status === "published")
            fallbackQuery = fallbackQuery.eq("is_draft", false);
          if (status === "draft")
            fallbackQuery = fallbackQuery.eq("is_draft", true);
          if (tag) fallbackQuery = fallbackQuery.contains("tags", [tag]);
          const fallback = await fallbackQuery;
          data = fallback.data as typeof data;
          error = fallback.error;
        }
        if (error) throw error;

        const siteUrl = getSiteUrl();
        const items = (data ?? []).map((row) => ({
          ...row,
          url: `${siteUrl}/blog/${row.slug}`,
        }));
        return jsonResult({ count: items.length, posts: items });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "get_blog_post",
    {
      title: "Get blog post",
      description:
        "Fetch a single blog post by slug or id, including its full markdown/HTML content.",
      inputSchema: {
        slug: z.string().optional(),
        id: z.string().uuid().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ slug, id }) => {
      try {
        const client = getServiceClient();
        const post = await resolveBlogTarget(client, id, slug);
        return jsonResult({
          ...post,
          url: `${getSiteUrl()}/blog/${post.slug}`,
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "create_blog_post",
    {
      title: "Create blog post",
      description:
        "Create and optionally publish a new blog post (defaults to Markdown format and published immediately unless isDraft is true).",
      inputSchema: {
        title: z.string().min(1),
        content: z.string().min(1).describe("Markdown or HTML body"),
        excerpt: z.string().optional(),
        contentFormat: z.enum(["md", "html"]).optional().default("md"),
        slug: z.string().optional(),
        tags: z.array(z.string()).optional().default([]),
        coverImageUrl: z.string().optional(),
        publishedAt: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
          .optional(),
        isDraft: z.boolean().optional().default(false),
        authorName: z.string().optional().default("latitibabu"),
      },
    },
    async (args) => {
      try {
        const client = getServiceClient();
        const uniqueSlug = await ensureUniqueSlug(
          client,
          "blog_posts",
          args.slug || args.title,
        );
        const excerpt = args.excerpt?.trim() || deriveExcerpt(args.content);
        const cover = args.coverImageUrl?.trim() || DEFAULT_COVER_IMAGE;
        const publishedAt =
          args.publishedAt || new Date().toISOString().slice(0, 10);

        const { data, error } = await client
          .from("blog_posts")
          .insert({
            slug: uniqueSlug,
            title: args.title.trim(),
            excerpt,
            cover_image_url: cover,
            published_at: publishedAt,
            tags: args.tags,
            details_html: args.content,
            content_format: args.contentFormat,
            is_draft: args.isDraft,
            author_name: args.authorName.trim() || "latitibabu",
          })
          .select("*")
          .single();

        if (error) throw error;
        return jsonResult({
          message: args.isDraft ? "Blog draft created." : "Blog post published.",
          url: `${getSiteUrl()}/blog/${data.slug}`,
          post: data,
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "update_blog_post",
    {
      title: "Update blog post",
      description:
        "Update an existing blog post identified by id or slug. Only provided fields are updated.",
      inputSchema: {
        id: z.string().uuid().optional(),
        slug: z.string().optional(),
        title: z.string().min(1).optional(),
        newSlug: z.string().min(1).optional(),
        excerpt: z.string().optional(),
        content: z.string().optional(),
        contentFormat: z.enum(["md", "html"]).optional(),
        tags: z.array(z.string()).optional(),
        coverImageUrl: z.string().optional(),
        publishedAt: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        isDraft: z.boolean().optional(),
        authorName: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const client = getServiceClient();
        const existing = await resolveBlogTarget(client, args.id, args.slug);
        const existingId = String(existing.id);

        const updates: Record<string, unknown> = {
          updated_at: new Date().toISOString(),
        };
        if (args.title !== undefined) updates.title = args.title.trim();
        if (args.newSlug !== undefined) {
          updates.slug = await ensureUniqueSlug(
            client,
            "blog_posts",
            args.newSlug,
            existingId,
          );
        }
        if (args.excerpt !== undefined) updates.excerpt = args.excerpt.trim();
        if (args.content !== undefined) updates.details_html = args.content;
        if (args.contentFormat !== undefined)
          updates.content_format = args.contentFormat;
        if (args.tags !== undefined) updates.tags = args.tags;
        if (args.coverImageUrl !== undefined) {
          updates.cover_image_url =
            args.coverImageUrl.trim() || DEFAULT_COVER_IMAGE;
        }
        if (args.publishedAt !== undefined)
          updates.published_at = args.publishedAt;
        if (args.isDraft !== undefined) updates.is_draft = args.isDraft;
        if (args.authorName !== undefined)
          updates.author_name = args.authorName.trim() || "latitibabu";

        const { data, error } = await client
          .from("blog_posts")
          .update(updates)
          .eq("id", existingId)
          .select("*")
          .single();

        if (error) throw error;
        return jsonResult({
          message: "Blog post updated.",
          url: `${getSiteUrl()}/blog/${data.slug}`,
          post: data,
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "set_blog_publish_state",
    {
      title: "Publish or unpublish blog post",
      description: "Toggle whether a blog post is a draft or published.",
      inputSchema: {
        id: z.string().uuid().optional(),
        slug: z.string().optional(),
        isDraft: z.boolean(),
      },
    },
    async ({ id, slug, isDraft }) => {
      try {
        const client = getServiceClient();
        const existing = await resolveBlogTarget(client, id, slug);
        const { data, error } = await client
          .from("blog_posts")
          .update({ is_draft: isDraft, updated_at: new Date().toISOString() })
          .eq("id", String(existing.id))
          .select("id,slug,title,is_draft,published_at")
          .single();

        if (error) throw error;
        return jsonResult({
          message: isDraft ? "Moved blog post to drafts." : "Blog post published.",
          url: `${getSiteUrl()}/blog/${data.slug}`,
          post: data,
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "delete_blog_post",
    {
      title: "Delete blog post",
      description: "Permanently delete a blog post by id or slug.",
      inputSchema: {
        id: z.string().uuid().optional(),
        slug: z.string().optional(),
      },
      annotations: { destructiveHint: true },
    },
    async ({ id, slug }) => {
      try {
        const client = getServiceClient();
        const existing = await resolveBlogTarget(client, id, slug);
        const { error } = await client
          .from("blog_posts")
          .delete()
          .eq("id", String(existing.id));
        if (error) throw error;
        return jsonResult({
          deleted: true,
          id: existing.id,
          slug: existing.slug,
          title: existing.title,
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "get_most_viewed_blogs",
    {
      title: "Get most viewed blog posts",
      description: "Return top published blog posts ranked by view_count.",
      inputSchema: {
        limit: z.number().int().min(1).max(20).optional().default(5),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ limit }) => {
      try {
        const client = getServiceClient();
        const { data, error } = await client
          .from("blog_posts")
          .select("id,slug,title,excerpt,published_at,tags,view_count")
          .eq("is_draft", false)
          .order("view_count", { ascending: false })
          .order("published_at", { ascending: false })
          .limit(limit);

        if (error) throw error;
        const siteUrl = getSiteUrl();
        return jsonResult({
          posts: (data ?? []).map((row) => ({
            ...row,
            url: `${siteUrl}/blog/${row.slug}`,
          })),
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  // ---------------------------------------------------------------------------
  // Blog Comments Moderation
  // ---------------------------------------------------------------------------

  server.registerTool(
    "list_blog_comments",
    {
      title: "List blog comments",
      description: "List comments for a blog post (or latest comments across all posts).",
      inputSchema: {
        blogPostId: z.string().uuid().optional(),
        limit: z.number().int().min(1).max(100).optional().default(30),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ blogPostId, limit }) => {
      try {
        const client = getServiceClient();
        let query = client
          .from("blog_comments")
          .select("id,blog_post_id,name,body,is_approved,created_at")
          .order("created_at", { ascending: false })
          .limit(limit);
        if (blogPostId) query = query.eq("blog_post_id", blogPostId);
        const { data, error } = await query;
        if (error) throw error;
        return jsonResult({ count: data?.length ?? 0, comments: data ?? [] });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "moderate_blog_comment",
    {
      title: "Moderate or delete blog comment",
      description: "Approve, hide, or permanently delete a blog comment by id.",
      inputSchema: {
        id: z.string().uuid(),
        action: z.enum(["approve", "hide", "delete"]),
      },
    },
    async ({ id, action }) => {
      try {
        const client = getServiceClient();
        if (action === "delete") {
          const { error } = await client
            .from("blog_comments")
            .delete()
            .eq("id", id);
          if (error) throw error;
          return jsonResult({ deleted: true, id });
        }
        const { data, error } = await client
          .from("blog_comments")
          .update({ is_approved: action === "approve" })
          .eq("id", id)
          .select("*")
          .single();
        if (error) throw error;
        return jsonResult({ comment: data });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  // ---------------------------------------------------------------------------
  // Graphics Tools
  // ---------------------------------------------------------------------------

  server.registerTool(
    "list_graphics",
    {
      title: "List graphics items",
      description: "List graphics portfolio items.",
      inputSchema: {
        category: z.string().optional(),
        limit: z.number().int().min(1).max(100).optional().default(30),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ category, limit }) => {
      try {
        const client = getServiceClient();
        let query = client
          .from("graphics_items")
          .select("*")
          .order("published_at", { ascending: false })
          .limit(limit);
        if (category) query = query.eq("category", category);
        const { data, error } = await query;
        if (error) throw error;
        return jsonResult({ count: data?.length ?? 0, items: data ?? [] });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool("get_graphic", {
    title: "Get graphics item",
    description: "Fetch a graphics entry by ID or slug, including its image and full HTML.",
    inputSchema: catalogTarget,
    annotations: { readOnlyHint: true },
  }, async (target) => {
    try {
      const item = await resolveCatalogItem("graphics_items", target);
      return jsonResult({ item, galleryUrl: `${getSiteUrl()}/graphics` });
    } catch (err) {
      return errorResult(err);
    }
  });

  server.registerTool(
    "create_graphic",
    {
      title: "Create graphics item",
      description: "Create a new graphics portfolio entry.",
      inputSchema: {
        title: z.string().min(1),
        description: z.string().min(1),
        category: z.string().min(1),
        imageUrl: z.string().optional(),
        detailsHtml: z.string().optional(),
        slug: z.string().optional(),
        publishedAt: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        authorName: z.string().optional().default("latitibabu"),
      },
    },
    async (args) => {
      try {
        const client = getServiceClient();
        const uniqueSlug = await ensureUniqueSlug(
          client,
          "graphics_items",
          args.slug || args.title,
        );
        const { data, error } = await client
          .from("graphics_items")
          .insert({
            slug: uniqueSlug,
            title: args.title.trim(),
            description: args.description.trim(),
            category: args.category.trim(),
            image_url: args.imageUrl?.trim() || DEFAULT_COVER_IMAGE,
            published_at:
              args.publishedAt || new Date().toISOString().slice(0, 10),
            details_html:
              args.detailsHtml?.trim() || `<p>${args.description.trim()}</p>`,
            author_name: args.authorName.trim() || "latitibabu",
          })
          .select("*")
          .single();
        if (error) throw error;
        return jsonResult({ message: "Graphic created.", item: data });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "update_graphic",
    {
      title: "Update graphics item",
      description: "Update an existing graphic item by id or slug.",
      inputSchema: {
        id: z.string().uuid().optional(),
        slug: z.string().optional(),
        title: z.string().optional(),
        description: z.string().optional(),
        category: z.string().optional(),
        imageUrl: z.string().optional(),
        detailsHtml: z.string().optional(),
        publishedAt: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
      },
    },
    async (args) => {
      try {
        const client = getServiceClient();
        if (!args.id && !args.slug) throw new Error("Provide id or slug.");
        let find = client.from("graphics_items").select("id").limit(1);
        find = args.id ? find.eq("id", args.id) : find.eq("slug", args.slug!);
        const { data: found, error: findErr } = await find;
        if (findErr) throw findErr;
        if (!found?.length) throw new Error("Graphic item not found.");

        const updates: Record<string, unknown> = {
          updated_at: new Date().toISOString(),
        };
        if (args.title !== undefined) updates.title = args.title.trim();
        if (args.description !== undefined)
          updates.description = args.description.trim();
        if (args.category !== undefined) updates.category = args.category.trim();
        if (args.imageUrl !== undefined)
          updates.image_url = args.imageUrl.trim() || DEFAULT_COVER_IMAGE;
        if (args.detailsHtml !== undefined)
          updates.details_html = args.detailsHtml;
        if (args.publishedAt !== undefined)
          updates.published_at = args.publishedAt;

        const { data, error } = await client
          .from("graphics_items")
          .update(updates)
          .eq("id", found[0].id)
          .select("*")
          .single();
        if (error) throw error;
        return jsonResult({ message: "Graphic updated.", item: data });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "delete_graphic",
    {
      title: "Delete graphics item",
      description: "Delete a graphics item by id or slug.",
      inputSchema: {
        id: z.string().uuid().optional(),
        slug: z.string().optional(),
      },
      annotations: { destructiveHint: true },
    },
    async ({ id, slug }) => {
      try {
        const client = getServiceClient();
        if (!id && !slug) throw new Error("Provide id or slug.");
        let query = client.from("graphics_items").delete();
        query = id ? query.eq("id", id) : query.eq("slug", slug!);
        const { error } = await query;
        if (error) throw error;
        return jsonResult({ deleted: true, id: id ?? null, slug: slug ?? null });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  // ---------------------------------------------------------------------------
  // Marketplace Tools
  // ---------------------------------------------------------------------------

  server.registerTool(
    "list_marketplace_items",
    {
      title: "List marketplace products",
      description: "List marketplace products, or inspect the homepage selection in display order with featuredOnly.",
      inputSchema: {
        category: z.string().optional(),
        featuredOnly: z.boolean().optional().describe("Return explicitly featured products in homepage order."),
        isDraft: z.boolean().optional().describe("Filter by draft state when supported."),
        limit: z.number().int().min(1).max(100).optional().default(30),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ category, featuredOnly, isDraft, limit }) => {
      try {
        const client = getServiceClient();
        let query = client
          .from("marketplace_items")
          .select("*");
        if (featuredOnly) {
          query = query.eq("is_featured", true).order("featured_order", { ascending: true, nullsFirst: false });
        }
        if (category) query = query.eq("category", category);
        if (isDraft !== undefined) query = query.eq("is_draft", isDraft);
        const { data, error } = await query.order("published_at", { ascending: false }).limit(limit);
        if (error) throw error;
        const siteUrl = getSiteUrl();
        return jsonResult({
          count: data?.length ?? 0,
          items: (data ?? []).map((row) => ({
            ...row,
            url: `${siteUrl}/marketplace/${row.slug}`,
          })),
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool("get_marketplace_item", {
    title: "Get marketplace product",
    description: "Fetch a product by ID or slug, including its full listing, linked uploaded images (`assets`), downloadable files (`files`), and featured status when available.",
    inputSchema: catalogTarget,
    annotations: { readOnlyHint: true },
  }, async (target) => {
    try {
      const item = await resolveCatalogItem("marketplace_items", target);
      const client = getServiceClient();
      const [assets, files] = await Promise.all([
        listProductAssets(client, item.id as string).catch(() => []),
        listProductFiles(client, item.id as string).catch(() => []),
      ]);
      return jsonResult({ item, assets, files, url: `${getSiteUrl()}/marketplace/${item.slug}` });
    } catch (err) {
      return errorResult(err);
    }
  });

  server.registerTool("set_featured_marketplace_items", {
    title: "Set homepage featured products",
    description: "Replace the complete homepage product selection in the supplied order. Pass up to six product IDs, or an empty list to restore the newest-products fallback. Only call when the user asks to change the homepage selection.",
    inputSchema: {
      ids: z.array(z.string().uuid()).max(6).describe("Marketplace product IDs in homepage display order."),
    },
    annotations: { destructiveHint: true, idempotentHint: true },
  }, async ({ ids }) => {
    try {
      if (new Set(ids.map((id) => id.toLowerCase())).size !== ids.length) {
        throw new Error("Product IDs must be distinct.");
      }
      const { data, error } = await getServiceClient().rpc("set_featured_marketplace_items", { p_ids: ids });
      if (error?.code === "PGRST202") {
        throw new Error("Apply 20261226_set_featured_marketplace_items.sql to Supabase first.");
      }
      if (error) throw error;
      return jsonResult({ items: data, usesNewestFallback: ids.length === 0 });
    } catch (err) {
      return errorResult(err);
    }
  });

  server.registerTool(
    "create_marketplace_item",
    {
      title: "Create marketplace product",
      description: [
        "Create a new Odoo app, theme, or digital product listing. Supports either structured listing fields or a contained single-HTML product page (`pageMode: 'html'` with `customHtml`).",
        "Set `isDraft: true` to save a draft without publishing. Save a draft first before uploading linked images via `upload_product_image` / `upload_product_images` (or `POST /api/marketplace/images`).",
        PRODUCT_HTML_GUIDELINES,
      ].join("\n\n"),
      inputSchema: {
        name: z.string().min(1),
        description: z.string().min(1),
        price: z.string().min(1).optional().default("Free"),
        category: z.string().min(1).optional().default("Digital Product"),
        version: z.string().optional().default("1.0.0"),
        license: z.string().optional().default(""),
        technicalName: z.string().optional().default(""),
        website: z.string().optional().default(""),
        link: z.string().optional().default(""),
        detailsHtml: z.string().optional(),
        pageMode: z.enum(["structured", "html"]).optional().default("structured"),
        customHtml: z.string().optional(),
        showSiteChrome: z.boolean().optional().default(true).describe("When false on a single-HTML page, hides the portfolio header, footer, and grain overlay."),
        isDraft: z.boolean().optional().default(false),
        coverImageUrl: z.string().optional(),
        compatibility: z.string().optional(),
        warning: z.string().optional(),
        livePreview: z.string().optional(),
        supportUrl: z.string().optional(),
        contactEmail: z.string().optional(),
        downloads: z.string().optional(),
        upgradeUrl: z.string().optional(),
        highlights: z.array(z.string()).optional().default([]),
        screenshots: z.array(z.string()).optional().default([]),
        slug: z.string().optional(),
        publishedAt: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        authorName: z.string().optional().default("latitibabu"),
      },
    },
    async (args) => {
      try {
        const client = getServiceClient();
        const isHtmlMode = args.pageMode === "html";
        if (isHtmlMode && !args.isDraft) {
          validateProductHtml(args.customHtml ?? "");
        } else if (isHtmlMode && args.customHtml?.trim()) {
          validateProductHtml(args.customHtml);
        } else if (!isHtmlMode && !args.detailsHtml?.trim() && !args.isDraft) {
          throw new Error("Provide detailsHtml for structured listings, or set pageMode to 'html' with customHtml (or save as isDraft: true).");
        }
        const uniqueSlug = await ensureUniqueSlug(
          client,
          "marketplace_items",
          args.slug || args.name,
        );
        const payload: Record<string, unknown> = {
          slug: uniqueSlug,
          name: args.name.trim(),
          description: args.description.trim(),
          price: args.price.trim(),
          category: args.category.trim(),
          cover_image_url: args.coverImageUrl?.trim() || DEFAULT_COVER_IMAGE,
          published_at:
            args.publishedAt || new Date().toISOString().slice(0, 10),
          details_html: args.detailsHtml?.trim() || `<p>${args.description.trim()}</p>`,
          version: args.version.trim(),
          license: args.license.trim(),
          technical_name: args.technicalName.trim(),
          website: args.website.trim(),
          compatibility: args.compatibility ?? null,
          warning: args.warning ?? null,
          live_preview: args.livePreview ?? null,
          support_url: args.supportUrl ?? null,
          contact_email: args.contactEmail ?? null,
          link: args.link.trim(),
          downloads: args.downloads ?? null,
          upgrade_url: args.upgradeUrl ?? null,
          highlights: args.highlights,
          screenshots: args.screenshots,
          author_name: args.authorName.trim() || "latitibabu",
          ...(isHtmlMode || args.customHtml !== undefined
            ? { page_mode: args.pageMode, custom_html: args.customHtml ?? null }
            : {}),
          ...(args.isDraft ? { is_draft: true } : {}),
          ...(args.showSiteChrome === false ? { show_site_chrome: false } : {}),
        };
        const { data, error } = await client
          .from("marketplace_items")
          .insert(payload)
          .select("*")
          .single();
        if (error?.code === "PGRST204" && String(error.message).includes("show_site_chrome")) {
          throw new Error("Apply supabase/migrations/20270108_product_site_chrome.sql to Supabase first.");
        }
        if (error?.code === "PGRST204" && String(error.message).includes("is_draft")) {
          throw new Error("Apply supabase/migrations/20270105_product_drafts_and_assets.sql to Supabase first.");
        }
        if (error?.code === "PGRST204" && String(error.message).includes("page_mode")) {
          throw new Error("Apply supabase/migrations/20270104_product_custom_html.sql to Supabase first.");
        }
        if (error) throw error;
        return jsonResult({
          message: "Marketplace item created.",
          url: `${getSiteUrl()}/marketplace/${data.slug}`,
          item: data,
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "update_marketplace_item",
    {
      title: "Update marketplace product",
      description: [
        "Update an existing marketplace item by id or slug, including switching between structured and contained single-HTML product pages, or toggling `isDraft`.",
        PRODUCT_HTML_GUIDELINES,
      ].join("\n\n"),
      inputSchema: {
        id: z.string().uuid().optional(),
        slug: z.string().optional(),
        name: z.string().optional(),
        description: z.string().optional(),
        price: z.string().optional(),
        category: z.string().optional(),
        version: z.string().optional(),
        license: z.string().optional(),
        technicalName: z.string().optional(),
        website: z.string().optional(),
        link: z.string().optional(),
        detailsHtml: z.string().optional(),
        pageMode: z.enum(["structured", "html"]).optional(),
        customHtml: z.string().nullable().optional(),
        showSiteChrome: z.boolean().optional().describe("When false on a single-HTML page, hides the portfolio header, footer, and grain overlay."),
        isDraft: z.boolean().optional(),
        coverImageUrl: z.string().optional(),
        compatibility: z.string().nullable().optional(),
        warning: z.string().nullable().optional(),
        livePreview: z.string().nullable().optional(),
        supportUrl: z.string().nullable().optional(),
        contactEmail: z.string().nullable().optional(),
        downloads: z.string().nullable().optional(),
        upgradeUrl: z.string().nullable().optional(),
        highlights: z.array(z.string()).optional(),
        screenshots: z.array(z.string()).optional(),
      },
    },
    async (args) => {
      try {
        const client = getServiceClient();
        if (!args.id && !args.slug) throw new Error("Provide id or slug.");
        let find = client.from("marketplace_items").select("id,custom_html").limit(1);
        find = args.id ? find.eq("id", args.id) : find.eq("slug", args.slug!);
        const { data: found, error: findErr } = await find;
        if (findErr?.code === "42703") {
          const fallback = await (args.id
            ? client.from("marketplace_items").select("id").eq("id", args.id).limit(1)
            : client.from("marketplace_items").select("id").eq("slug", args.slug!).limit(1));
          if (fallback.error) throw fallback.error;
          if (!fallback.data?.length) throw new Error("Marketplace item not found.");
          if (args.pageMode !== undefined || args.customHtml !== undefined) {
            throw new Error("Apply supabase/migrations/20270104_product_custom_html.sql to Supabase first.");
          }
          const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
          if (args.name !== undefined) updates.name = args.name.trim();
          if (args.description !== undefined) updates.description = args.description.trim();
          if (args.price !== undefined) updates.price = args.price.trim();
          if (args.category !== undefined) updates.category = args.category.trim();
          if (args.version !== undefined) updates.version = args.version.trim();
          if (args.license !== undefined) updates.license = args.license.trim();
          if (args.technicalName !== undefined) updates.technical_name = args.technicalName.trim();
          if (args.website !== undefined) updates.website = args.website.trim();
          if (args.link !== undefined) updates.link = args.link.trim();
          if (args.detailsHtml !== undefined) updates.details_html = args.detailsHtml;
          if (args.coverImageUrl !== undefined) updates.cover_image_url = args.coverImageUrl.trim() || DEFAULT_COVER_IMAGE;
          if (args.compatibility !== undefined) updates.compatibility = args.compatibility;
          if (args.warning !== undefined) updates.warning = args.warning;
          if (args.livePreview !== undefined) updates.live_preview = args.livePreview;
          if (args.supportUrl !== undefined) updates.support_url = args.supportUrl;
          if (args.contactEmail !== undefined) updates.contact_email = args.contactEmail;
          if (args.downloads !== undefined) updates.downloads = args.downloads;
          if (args.upgradeUrl !== undefined) updates.upgrade_url = args.upgradeUrl;
          if (args.highlights !== undefined) updates.highlights = args.highlights;
          if (args.screenshots !== undefined) updates.screenshots = args.screenshots;
          const { data, error } = await client.from("marketplace_items").update(updates).eq("id", fallback.data[0].id).select("*").single();
          if (error) throw error;
          return jsonResult({ message: "Marketplace item updated.", url: `${getSiteUrl()}/marketplace/${data.slug}`, item: data });
        }
        if (findErr) throw findErr;
        if (!found?.length) throw new Error("Marketplace item not found.");

        const updates: Record<string, unknown> = {
          updated_at: new Date().toISOString(),
        };
        if (args.name !== undefined) updates.name = args.name.trim();
        if (args.description !== undefined)
          updates.description = args.description.trim();
        if (args.price !== undefined) updates.price = args.price.trim();
        if (args.category !== undefined) updates.category = args.category.trim();
        if (args.version !== undefined) updates.version = args.version.trim();
        if (args.license !== undefined) updates.license = args.license.trim();
        if (args.technicalName !== undefined)
          updates.technical_name = args.technicalName.trim();
        if (args.website !== undefined) updates.website = args.website.trim();
        if (args.link !== undefined) updates.link = args.link.trim();
        if (args.detailsHtml !== undefined)
          updates.details_html = args.detailsHtml;
        if (args.customHtml !== undefined) {
          updates.custom_html = args.customHtml === null ? null : validateProductHtml(args.customHtml);
        }
        if (args.pageMode !== undefined) {
          if (args.pageMode === "html" && args.isDraft !== true) {
            const candidate = (args.customHtml !== undefined ? args.customHtml : found[0].custom_html) ?? "";
            validateProductHtml(String(candidate));
          }
          updates.page_mode = args.pageMode;
        }
        if (args.isDraft !== undefined) updates.is_draft = args.isDraft;
        if (args.showSiteChrome !== undefined) updates.show_site_chrome = args.showSiteChrome;
        if (args.coverImageUrl !== undefined)
          updates.cover_image_url =
            args.coverImageUrl.trim() || DEFAULT_COVER_IMAGE;
        if (args.compatibility !== undefined)
          updates.compatibility = args.compatibility;
        if (args.warning !== undefined) updates.warning = args.warning;
        if (args.livePreview !== undefined)
          updates.live_preview = args.livePreview;
        if (args.supportUrl !== undefined) updates.support_url = args.supportUrl;
        if (args.contactEmail !== undefined)
          updates.contact_email = args.contactEmail;
        if (args.downloads !== undefined) updates.downloads = args.downloads;
        if (args.upgradeUrl !== undefined) updates.upgrade_url = args.upgradeUrl;
        if (args.highlights !== undefined) updates.highlights = args.highlights;
        if (args.screenshots !== undefined)
          updates.screenshots = args.screenshots;

        const { data, error } = await client
          .from("marketplace_items")
          .update(updates)
          .eq("id", found[0].id)
          .select("*")
          .single();
        if (error) throw error;
        return jsonResult({
          message: "Marketplace item updated.",
          url: `${getSiteUrl()}/marketplace/${data.slug}`,
          item: data,
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  const loadProductImageBuffer = async (
    {
      file,
      sourceUrl,
      base64Data,
      filePath,
    }: {
      file?: z.infer<typeof mcpFileSchema>;
      sourceUrl?: string;
      base64Data?: string;
      filePath?: unknown;
    },
  ): Promise<Buffer> => {
    if ([file, sourceUrl, base64Data, filePath].filter(Boolean).length !== 1) {
      throw new Error(`Provide exactly one of file, sourceUrl, base64Data${local ? ", or filePath" : ""}.`);
    }
    if (file) {
      return readImageFromUrl(file.download_url);
    }
    if (sourceUrl) {
      return readImageFromUrl(sourceUrl, { local });
    }
    if (local && typeof filePath === "string" && filePath) {
      const handle = await fs.open(filePath, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
      try {
        const stat = await handle.stat();
        if (!stat.isFile() || stat.size > PRODUCT_MAX_MEDIA_BYTES) {
          throw new Error("Select an image file 3 MiB or smaller.");
        }
        const { buffer: data, bytesRead } = await handle.read({ buffer: Buffer.alloc(PRODUCT_MAX_MEDIA_BYTES + 1) });
        return data.subarray(0, bytesRead);
      } finally {
        await handle.close();
      }
    }
    if (base64Data) {
      return decodeBase64Image(base64Data);
    }
    throw new Error("Provide an image source.");
  };

  const inferProductImageFilename = ({
    filename,
    file,
    sourceUrl,
    filePath,
  }: {
    filename?: string;
    file?: z.infer<typeof mcpFileSchema>;
    sourceUrl?: string;
    filePath?: unknown;
  }): string | undefined => {
    if (filename?.trim()) return filename.trim();
    if (file?.file_name?.trim()) return file.file_name.trim();
    if (sourceUrl) {
      try {
        const last = decodeURIComponent(new URL(sourceUrl).pathname.split("/").pop() || "").trim();
        if (last) return last;
      } catch {
        // Ignore malformed URLs; URL loader handles validation.
      }
    }
    if (typeof filePath === "string" && filePath.trim()) {
      return path.basename(filePath.trim());
    }
    return undefined;
  };

  server.registerTool(
    "upload_product_image",
    {
      title: "Upload product page image",
      description: `Upload a PNG, JPEG, GIF, WebP, or AVIF image linked to an existing draft or published product (stored in portfolio-media under products/<slug>/<original-name>-<id>.<ext> and recorded in product_assets with original_filename). Provide productId or productSlug of a saved product (save a draft first!), and exactly one source: file, sourceUrl, base64Data${local ? ", or filePath" : ""}. Use upload_product_images to upload multiple images in one call.`,
      inputSchema: z.object({
        productId: z.string().uuid().optional().describe("ID of an existing draft or published product to link this image to."),
        productSlug: z.string().max(120).optional().describe("Slug of an existing draft or published product to link this image to."),
        filename: z.string().max(255).optional().describe("Original filename to preserve with the uploaded image."),
        alt: z.string().max(240).optional().describe("Optional alt text for the returned htmlTag."),
        file: mcpFileSchema.optional().describe("An attached image with its HTTPS download URL."),
        sourceUrl: z.url().max(8192).optional().describe("A direct HTTPS image download URL."),
        base64Data: z.string().max(Math.ceil(PRODUCT_MAX_MEDIA_BYTES / 3) * 4 + 128).optional(),
        ...(local ? { filePath: z.string().optional() } : {}),
      }).strict(),
      _meta: { "openai/fileParams": ["file"] },
    },
    async ({ productId, productSlug, filename, alt, file, sourceUrl, base64Data, filePath }) => {
      try {
        const client = getServiceClient();
        const product = await resolveLinkedProduct(client, { productId, slug: productSlug });
        const buffer = await loadProductImageBuffer({ file, sourceUrl, base64Data, filePath });
        const uploaded = await uploadProductMedia(client, {
          buffer,
          productId: product.id,
          slug: product.slug,
          filename: inferProductImageFilename({ filename, file, sourceUrl, filePath }),
          alt,
          folder: PRODUCT_MEDIA_FOLDER,
        });
        return jsonResult(uploaded);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "upload_product_images",
    {
      title: "Upload multiple product page images",
      description: `Upload up to 20 PNG, JPEG, GIF, WebP, or AVIF images in one batch linked to an existing draft or published product (stored in portfolio-media under products/<slug>/<original-name>-<id>.<ext> and recorded in product_assets with original_filename). Provide productId or productSlug of a saved product (save a draft first!), and for each entry in images provide exactly one source: file, sourceUrl, base64Data${local ? ", or filePath" : ""}. Partial failures are reported in errors without discarding successful uploads.`,
      inputSchema: z.object({
        productId: z.string().uuid().optional().describe("ID of an existing draft or published product to link these images to."),
        productSlug: z.string().max(120).optional().describe("Slug of an existing draft or published product to link these images to."),
        images: z
          .array(
            z.object({
              filename: z.string().max(255).optional().describe("Original filename to preserve with the uploaded image."),
              alt: z.string().max(240).optional().describe("Optional alt text for the returned htmlTag."),
              file: mcpFileSchema.optional().describe("An attached image with its HTTPS download URL."),
              sourceUrl: z.url().max(8192).optional().describe("A direct HTTPS image download URL."),
              base64Data: z.string().max(Math.ceil(PRODUCT_MAX_MEDIA_BYTES / 3) * 4 + 128).optional(),
              ...(local ? { filePath: z.string().optional() } : {}),
            }).strict(),
          )
          .min(1)
          .max(20)
          .describe("Batch of 1 to 20 images to upload."),
      }).strict(),
    },
    async ({ productId, productSlug, images }) => {
      try {
        const client = getServiceClient();
        const product = await resolveLinkedProduct(client, { productId, slug: productSlug });
        const settled = await Promise.allSettled(
          images.map(async (entry) => {
            const buffer = await loadProductImageBuffer(entry);
            return uploadProductMedia(client, {
              buffer,
              productId: product.id,
              slug: product.slug,
              filename: inferProductImageFilename(entry),
              alt: entry.alt,
              folder: PRODUCT_MEDIA_FOLDER,
            });
          }),
        );

        const uploaded = settled.flatMap((result) =>
          result.status === "fulfilled" ? [result.value] : [],
        );
        const errors = settled.flatMap((result, index) =>
          result.status === "rejected"
            ? [
                {
                  index,
                  error:
                    result.reason instanceof Error
                      ? result.reason.message
                      : "Image upload failed.",
                },
              ]
            : [],
        );

        if (uploaded.length === 0) {
          throw new Error(errors[0]?.error || "All image uploads failed.");
        }

        return jsonResult({
          productId: product.id,
          slug: product.slug,
          count: uploaded.length,
          images: uploaded,
          errors,
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "delete_product_image",
    {
      title: "Delete product page image",
      description: "Delete a linked product image from both the `portfolio-media` object storage bucket and `public.product_assets`.",
      inputSchema: {
        assetId: z.string().uuid().describe("ID of the product_assets record to delete."),
      },
      annotations: { destructiveHint: true },
    },
    async ({ assetId }) => {
      try {
        const result = await deleteProductAsset(getServiceClient(), assetId);
        return jsonResult(result);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "upload_product_file",
    {
      title: "Upload downloadable product file",
      description: `Upload a downloadable file (APK, ZIP, PDF, installer, etc., up to 50 MiB) linked to an existing draft or published product in the public \`product-files\` bucket. Preserves the original filename and returns \`fileUrl\`, \`downloadUrl\` (with Content-Disposition attachment), and a ready-to-paste \`htmlTag\`. Provide \`productId\` or \`productSlug\` of a saved product (save a draft first!), and exactly one source: \`file\`, \`sourceUrl\`, \`base64Data\` (up to 10 MiB, requires \`filename\`)${local ? ", or `filePath`" : ""}.`,
      inputSchema: z.object({
        productId: z.string().uuid().optional().describe("ID of an existing draft or published product to link this file to."),
        productSlug: z.string().max(120).optional().describe("Slug of an existing draft or published product to link this file to."),
        filename: z.string().max(255).optional().describe("Original filename to preserve (required with base64Data)."),
        contentType: z.string().max(120).optional().describe("Optional MIME type."),
        file: mcpFileSchema.optional().describe("An attached file with its HTTPS download URL."),
        sourceUrl: z.url().max(8192).optional().describe("A direct HTTPS download URL (up to 50 MiB)."),
        base64Data: z.string().max(Math.ceil(MAX_BASE64_PRODUCT_FILE_BYTES / 3) * 4 + 128).optional(),
        ...(local ? { filePath: z.string().optional() } : {}),
      }).strict(),
      _meta: { "openai/fileParams": ["file"] },
    },
    async ({ productId, productSlug, filename, contentType, file, sourceUrl, base64Data, filePath }) => {
      try {
        if ([file, sourceUrl, base64Data, filePath].filter(Boolean).length !== 1) {
          throw new Error(`Provide exactly one of file, sourceUrl, base64Data${local ? ", or filePath" : ""}.`);
        }
        const client = getServiceClient();
        const product = await resolveLinkedProduct(client, { productId, slug: productSlug });

        let buffer: Buffer;
        let resolvedFilename: string;
        let resolvedContentType = contentType || "application/octet-stream";

        if (file) {
          const fetched = await readProductFileFromUrl(file.download_url);
          buffer = fetched.buffer;
          resolvedFilename = filename?.trim() || file.file_name?.trim() || fetched.urlFilename || "download.bin";
          resolvedContentType = contentType || file.mime_type || fetched.contentType;
        } else if (sourceUrl) {
          const fetched = await readProductFileFromUrl(sourceUrl, { local });
          buffer = fetched.buffer;
          resolvedFilename = filename?.trim() || fetched.urlFilename || "download.bin";
          resolvedContentType = contentType || fetched.contentType;
        } else if (local && typeof filePath === "string" && filePath.trim()) {
          const handle = await fs.open(filePath.trim(), fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
          try {
            const stat = await handle.stat();
            if (!stat.isFile() || stat.size > MAX_PRODUCT_FILE_BYTES) {
              throw new Error("Select a file 50 MiB or smaller.");
            }
            buffer = await handle.readFile();
            resolvedFilename = filename?.trim() || path.basename(filePath.trim());
          } finally {
            await handle.close();
          }
        } else if (base64Data) {
          if (!filename?.trim()) {
            throw new Error("filename is required with base64Data.");
          }
          buffer = decodeBase64ProductFile(base64Data);
          resolvedFilename = filename.trim();
        } else {
          throw new Error("Provide a file source.");
        }

        const uploaded = await uploadProductFile(client, {
          buffer,
          productId: product.id,
          slug: product.slug,
          filename: resolvedFilename,
          contentType: resolvedContentType,
        });
        return jsonResult(uploaded);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "delete_product_file",
    {
      title: "Delete downloadable product file",
      description: "Delete a linked downloadable product file from both the `product-files` object storage bucket and `public.product_files`.",
      inputSchema: {
        fileId: z.string().uuid().describe("ID of the product_files record to delete."),
      },
      annotations: { destructiveHint: true },
    },
    async ({ fileId }) => {
      try {
        const result = await deleteProductFile(getServiceClient(), fileId);
        return jsonResult(result);
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "publish_product_html",
    {
      title: "Publish or save draft HTML product page",
      description: [
        "Create or update a marketplace product with a contained single-HTML page that fills the entire space between the site header and footer, keeps its own styling, and reacts live to the light/dark theme toggle.",
        "Pass `isDraft: true` to save a draft without publishing (HTML may be empty when saving the initial draft so you can upload linked images first, then update HTML and set `isDraft: false` to publish).",
        PRODUCT_HTML_GUIDELINES,
      ].join("\n\n"),
      inputSchema: {
        id: z.string().uuid().optional().describe("Existing product ID to update."),
        slug: z.string().trim().min(1).optional().describe("Product slug. If it matches an existing product, that product is updated; otherwise a new product is created with this slug."),
        name: z.string().min(1).optional().describe("Product name (required when creating)."),
        description: z.string().optional().describe("Short summary used for catalog cards and SEO metadata (defaults to name for drafts)."),
        html: z.string().optional().describe("Complete self-contained HTML5 document for the product page (required when publishing, optional when saving a draft)."),
        showSiteChrome: z.boolean().optional().describe("When true, keeps the portfolio header and footer. When false, renders edge-to-edge without site header, footer, or grain overlay."),
        isDraft: z.boolean().optional().default(false).describe("When true, saves the product as a hidden draft without publishing."),
        price: z.string().optional(),
        category: z.string().optional(),
        coverImageUrl: z.string().optional(),
        version: z.string().optional(),
        license: z.string().optional(),
        technicalName: z.string().optional(),
        website: z.string().optional(),
        link: z.string().optional(),
        publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        authorName: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const html = args.html !== undefined && args.html.trim()
          ? validateProductHtml(args.html)
          : args.isDraft
            ? ""
            : validateProductHtml(args.html ?? "");
        const client = getServiceClient();

        let existing: { id: string; slug: string } | null = null;
        if (args.id) {
          const { data, error } = await client
            .from("marketplace_items")
            .select("id,slug")
            .eq("id", args.id)
            .maybeSingle();
          if (error) throw error;
          if (!data) throw new Error(`Product not found (${args.id}).`);
          existing = data;
        } else if (args.slug) {
          const cleanSlug = slugify(args.slug);
          const { data, error } = await client
            .from("marketplace_items")
            .select("id,slug")
            .eq("slug", cleanSlug)
            .maybeSingle();
          if (error) throw error;
          if (data) existing = data;
        }

        if (existing) {
          const updates: Record<string, unknown> = {
            page_mode: "html",
            is_draft: Boolean(args.isDraft),
            updated_at: new Date().toISOString(),
          };
          if (args.html !== undefined) updates.custom_html = html;
          if (args.showSiteChrome !== undefined) updates.show_site_chrome = args.showSiteChrome;
          if (args.name !== undefined) updates.name = args.name.trim();
          if (args.description !== undefined) updates.description = args.description.trim();
          if (args.price !== undefined) updates.price = args.price.trim();
          if (args.category !== undefined) updates.category = args.category.trim();
          if (args.coverImageUrl !== undefined) updates.cover_image_url = args.coverImageUrl.trim() || DEFAULT_COVER_IMAGE;
          if (args.version !== undefined) updates.version = args.version.trim();
          if (args.license !== undefined) updates.license = args.license.trim();
          if (args.technicalName !== undefined) updates.technical_name = args.technicalName.trim();
          if (args.website !== undefined) updates.website = args.website.trim();
          if (args.link !== undefined) updates.link = args.link.trim();
          if (args.publishedAt !== undefined) updates.published_at = args.publishedAt;
          if (args.authorName !== undefined) updates.author_name = args.authorName.trim() || "latitibabu";

          const { data, error } = await client
            .from("marketplace_items")
            .update(updates)
            .eq("id", existing.id)
            .select("*")
            .single();
          if (error?.code === "PGRST204" && String(error.message).includes("show_site_chrome")) {
            throw new Error("Apply supabase/migrations/20270108_product_site_chrome.sql to Supabase first.");
          }
          if (error?.code === "PGRST204" && String(error.message).includes("is_draft")) {
            throw new Error("Apply supabase/migrations/20270105_product_drafts_and_assets.sql to Supabase first.");
          }
          if (error?.code === "PGRST204" || error?.code === "42703") {
            throw new Error("Apply supabase/migrations/20270104_product_custom_html.sql to Supabase first.");
          }
          if (error) throw error;
          return jsonResult({
            message: args.isDraft ? "Product HTML draft updated." : "Product HTML page published.",
            action: "updated",
            isDraft: Boolean(args.isDraft),
            showSiteChrome: data.show_site_chrome !== false,
            url: `${getSiteUrl()}/marketplace/${data.slug}`,
            item: data,
          });
        }

        if (!args.name?.trim()) {
          throw new Error("Provide name when creating a new HTML product page.");
        }
        const description = args.description?.trim() || (args.isDraft ? args.name.trim() : "");
        if (!description) {
          throw new Error("Provide description when publishing a new HTML product page.");
        }

        const uniqueSlug = await ensureUniqueSlug(
          client,
          "marketplace_items",
          args.slug || args.name,
        );
        const { data, error } = await client
          .from("marketplace_items")
          .insert({
            slug: uniqueSlug,
            name: args.name.trim(),
            description,
            price: args.price?.trim() || "Free",
            category: args.category?.trim() || "Digital Product",
            cover_image_url: args.coverImageUrl?.trim() || DEFAULT_COVER_IMAGE,
            published_at: args.publishedAt || new Date().toISOString().slice(0, 10),
            details_html: `<p>${description}</p>`,
            version: args.version?.trim() || "1.0.0",
            license: args.license?.trim() || "",
            technical_name: args.technicalName?.trim() || uniqueSlug,
            website: args.website?.trim() || "",
            link: args.link?.trim() || "",
            highlights: [],
            screenshots: [],
            author_name: args.authorName?.trim() || "latitibabu",
            page_mode: "html",
            custom_html: html,
            show_site_chrome: args.showSiteChrome ?? true,
            is_draft: Boolean(args.isDraft),
          })
          .select("*")
          .single();
        if (error?.code === "PGRST204" && String(error.message).includes("show_site_chrome")) {
          throw new Error("Apply supabase/migrations/20270108_product_site_chrome.sql to Supabase first.");
        }
        if (error?.code === "PGRST204" && String(error.message).includes("is_draft")) {
          throw new Error("Apply supabase/migrations/20270105_product_drafts_and_assets.sql to Supabase first.");
        }
        if (error?.code === "PGRST204" || error?.code === "42703") {
          throw new Error("Apply supabase/migrations/20270104_product_custom_html.sql to Supabase first.");
        }
        if (error) throw error;
        return jsonResult({
          message: args.isDraft ? "Product HTML draft saved." : "Product HTML page published.",
          action: "created",
          isDraft: Boolean(args.isDraft),
          showSiteChrome: data.show_site_chrome !== false,
          url: `${getSiteUrl()}/marketplace/${data.slug}`,
          item: data,
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "delete_marketplace_item",
    {
      title: "Delete marketplace product",
      description: "Delete a marketplace item by id or slug.",
      inputSchema: {
        id: z.string().uuid().optional(),
        slug: z.string().optional(),
      },
      annotations: { destructiveHint: true },
    },
    async ({ id, slug }) => {
      try {
        const client = getServiceClient();
        if (!id && !slug) throw new Error("Provide id or slug.");
        let findQuery = client.from("marketplace_items").select("id,slug").limit(1);
        findQuery = id ? findQuery.eq("id", id) : findQuery.eq("slug", slug!);
        const { data: found, error: findError } = await findQuery;
        if (findError) throw findError;
        if (!found?.length) throw new Error("Marketplace item not found.");

        const targetId = found[0].id as string;
        const [deletedAssets, deletedFiles] = await Promise.all([
          deleteAllProductAssets(client, [targetId]),
          deleteAllProductFiles(client, [targetId]),
        ]);
        const { error } = await client.from("marketplace_items").delete().eq("id", targetId);
        if (error) throw error;
        return jsonResult({
          deleted: true,
          id: targetId,
          slug: found[0].slug ?? slug ?? null,
          deletedAssets,
          deletedFiles,
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  // ---------------------------------------------------------------------------
  // Site Sections: Hero, Testimonials, Dev Journey, Stats, Certifications
  // ---------------------------------------------------------------------------

  server.registerTool(
    "get_hero_content",
    {
      title: "Get hero content",
      description: "Read the homepage hero section configuration.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const client = getServiceClient();
        const { data, error } = await client
          .from("hero_content")
          .select("*")
          .order("updated_at", { ascending: false })
          .limit(1);
        if (error) throw error;
        return jsonResult({ hero: data?.[0] ?? null });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "update_hero_content",
    {
      title: "Update hero content",
      description: "Update fields in the homepage hero section.",
      inputSchema: {
        eyebrow: z.string().optional(),
        headline: z.string().optional(),
        bodyMd: z.string().optional(),
        cta1Label: z.string().nullable().optional(),
        cta1Href: z.string().nullable().optional(),
        cta2Label: z.string().nullable().optional(),
        cta2Href: z.string().nullable().optional(),
        cta3Label: z.string().nullable().optional(),
        cta3Href: z.string().nullable().optional(),
        imageEnabled: z.boolean().optional(),
        imageUrl: z.string().nullable().optional(),
        imageAlt: z.string().nullable().optional(),
        layout: z
          .enum(["text-left-image-right", "image-left-text-right", "centered"])
          .optional(),
        availabilityLabel: z.string().nullable().optional(),
        availabilityValue: z.string().nullable().optional(),
      },
    },
    async (args) => {
      try {
        const client = getServiceClient();
        const { data: rows, error: readErr } = await client
          .from("hero_content")
          .select("*")
          .order("updated_at", { ascending: false })
          .limit(1);
        if (readErr) throw readErr;

        const existing = rows?.[0];
        const updates: Record<string, unknown> = {
          updated_at: new Date().toISOString(),
        };
        if (args.eyebrow !== undefined) updates.eyebrow = args.eyebrow;
        if (args.headline !== undefined) updates.headline = args.headline;
        if (args.bodyMd !== undefined) updates.body_md = args.bodyMd;
        if (args.cta1Label !== undefined) updates.cta1_label = args.cta1Label;
        if (args.cta1Href !== undefined) updates.cta1_href = args.cta1Href;
        if (args.cta2Label !== undefined) updates.cta2_label = args.cta2Label;
        if (args.cta2Href !== undefined) updates.cta2_href = args.cta2Href;
        if (args.cta3Label !== undefined) updates.cta3_label = args.cta3Label;
        if (args.cta3Href !== undefined) updates.cta3_href = args.cta3Href;
        if (args.imageEnabled !== undefined)
          updates.image_enabled = args.imageEnabled;
        if (args.imageUrl !== undefined) updates.image_url = args.imageUrl;
        if (args.imageAlt !== undefined) updates.image_alt = args.imageAlt;
        if (args.layout !== undefined) updates.layout = args.layout;
        if (args.availabilityLabel !== undefined)
          updates.availability_label = args.availabilityLabel;
        if (args.availabilityValue !== undefined)
          updates.availability_value = args.availabilityValue;

        if (existing) {
          const { data, error } = await client
            .from("hero_content")
            .update(updates)
            .eq("id", existing.id)
            .select("*")
            .single();
          if (error) throw error;
          return jsonResult({ message: "Hero updated.", hero: data });
        }

        const { data, error } = await client
          .from("hero_content")
          .insert({
            eyebrow: args.eyebrow ?? "Full Stack & Odoo ERP Developer",
            headline: args.headline ?? "Building products people rely on.",
            body_md: args.bodyMd ?? "",
            ...updates,
          })
          .select("*")
          .single();
        if (error) throw error;
        return jsonResult({ message: "Hero created.", hero: data });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "list_testimonials",
    {
      title: "List client testimonials",
      description: "List testimonials from the CMS.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const client = getServiceClient();
        const { data, error } = await client
          .from("client_testimonials")
          .select("*")
          .order("created_at", { ascending: false });
        if (error) throw error;
        return jsonResult({ testimonials: data ?? [] });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "create_testimonial",
    {
      title: "Create testimonial",
      description: "Add a client testimonial (supports markdown in quoteMd).",
      inputSchema: {
        name: z.string().min(1),
        role: z.string().optional(),
        quoteMd: z.string().min(1),
        photoUrl: z.string().optional(),
        isPublished: z.boolean().optional().default(true),
      },
    },
    async (args) => {
      try {
        const client = getServiceClient();
        const { data, error } = await client
          .from("client_testimonials")
          .insert({
            name: args.name.trim(),
            role: args.role?.trim() || null,
            quote_md: args.quoteMd,
            photo_url: args.photoUrl?.trim() || null,
            is_published: args.isPublished,
          })
          .select("*")
          .single();
        if (error) throw error;
        return jsonResult({ message: "Testimonial created.", testimonial: data });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "update_testimonial",
    {
      title: "Update testimonial",
      description: "Update an existing testimonial by id.",
      inputSchema: {
        id: z.string().uuid(),
        name: z.string().optional(),
        role: z.string().nullable().optional(),
        quoteMd: z.string().optional(),
        photoUrl: z.string().nullable().optional(),
        isPublished: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const client = getServiceClient();
        const updates: Record<string, unknown> = {
          updated_at: new Date().toISOString(),
        };
        if (args.name !== undefined) updates.name = args.name.trim();
        if (args.role !== undefined) updates.role = args.role;
        if (args.quoteMd !== undefined) updates.quote_md = args.quoteMd;
        if (args.photoUrl !== undefined) updates.photo_url = args.photoUrl;
        if (args.isPublished !== undefined)
          updates.is_published = args.isPublished;

        const { data, error } = await client
          .from("client_testimonials")
          .update(updates)
          .eq("id", args.id)
          .select("*")
          .single();
        if (error) throw error;
        return jsonResult({ message: "Testimonial updated.", testimonial: data });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "delete_testimonial",
    {
      title: "Delete testimonial",
      description: "Delete a client testimonial by id.",
      inputSchema: { id: z.string().uuid() },
      annotations: { destructiveHint: true },
    },
    async ({ id }) => {
      try {
        const client = getServiceClient();
        const { error } = await client
          .from("client_testimonials")
          .delete()
          .eq("id", id);
        if (error) throw error;
        return jsonResult({ deleted: true, id });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "list_stats",
    {
      title: "List homepage stats",
      description: "List the work-in-numbers stat cards.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const client = getServiceClient();
        const { data, error } = await client
          .from("stats")
          .select("*")
          .order("sort_order", { ascending: true });
        if (error) throw error;
        return jsonResult({ stats: data ?? [] });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "upsert_stat",
    {
      title: "Create or update homepage stat",
      description: "Create a stat card or update one if id is given.",
      inputSchema: {
        id: z.string().uuid().optional(),
        label: z.string().min(1),
        value: z.string().min(1),
        sortOrder: z.number().int().optional().default(0),
      },
    },
    async ({ id, label, value, sortOrder }) => {
      try {
        const client = getServiceClient();
        if (id) {
          const { data, error } = await client
            .from("stats")
            .update({
              label,
              value,
              sort_order: sortOrder,
              updated_at: new Date().toISOString(),
            })
            .eq("id", id)
            .select("*")
            .single();
          if (error) throw error;
          return jsonResult({ stat: data });
        }
        const { data, error } = await client
          .from("stats")
          .insert({ label, value, sort_order: sortOrder })
          .select("*")
          .single();
        if (error) throw error;
        return jsonResult({ stat: data });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "delete_stat",
    {
      title: "Delete homepage stat",
      description: "Delete a stat card by id.",
      inputSchema: { id: z.string().uuid() },
      annotations: { destructiveHint: true },
    },
    async ({ id }) => {
      try {
        const client = getServiceClient();
        const { error } = await client.from("stats").delete().eq("id", id);
        if (error) throw error;
        return jsonResult({ deleted: true, id });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "list_dev_journey",
    {
      title: "List project journey items",
      description: "List selected work / dev journey items.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const client = getServiceClient();
        const { data, error } = await client
          .from("dev_journey_items")
          .select("*")
          .order("sort_order", { ascending: true });
        if (error) throw error;
        return jsonResult({ items: data ?? [] });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "upsert_dev_journey",
    {
      title: "Create or update project journey item",
      description: "Create or update a project in the dev journey section.",
      inputSchema: {
        id: z.string().uuid().optional(),
        title: z.string().min(1),
        description: z.string().min(1),
        links: z
          .array(
            z.object({
              label: z.string().optional(),
              url: z.string().url(),
            }),
          )
          .optional()
          .default([]),
        sortOrder: z.number().int().optional().default(0),
      },
    },
    async ({ id, title, description, links, sortOrder }) => {
      try {
        const client = getServiceClient();
        if (id) {
          const { data, error } = await client
            .from("dev_journey_items")
            .update({
              title,
              description,
              links,
              sort_order: sortOrder,
              updated_at: new Date().toISOString(),
            })
            .eq("id", id)
            .select("*")
            .single();
          if (error) throw error;
          return jsonResult({ item: data });
        }
        const { data, error } = await client
          .from("dev_journey_items")
          .insert({ title, description, links, sort_order: sortOrder })
          .select("*")
          .single();
        if (error) throw error;
        return jsonResult({ item: data });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "delete_dev_journey",
    {
      title: "Delete project journey item",
      description: "Delete a project journey item by id.",
      inputSchema: { id: z.string().uuid() },
      annotations: { destructiveHint: true },
    },
    async ({ id }) => {
      try {
        const client = getServiceClient();
        const { error } = await client
          .from("dev_journey_items")
          .delete()
          .eq("id", id);
        if (error) throw error;
        return jsonResult({ deleted: true, id });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "list_certifications",
    {
      title: "List certifications",
      description: "List certifications shown on the About page.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const client = getServiceClient();
        const { data, error } = await client
          .from("certifications")
          .select("*")
          .order("sort_order", { ascending: true });
        if (error) throw error;
        return jsonResult({ certifications: data ?? [] });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "upsert_certification",
    {
      title: "Create or update certification",
      description: "Create a certification or update one by id.",
      inputSchema: {
        id: z.string().uuid().optional(),
        title: z.string().min(1),
        issuer: z.string().nullable().optional(),
        url: z.string().nullable().optional(),
        issuedAt: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .nullable()
          .optional(),
        sortOrder: z.number().int().optional().default(0),
      },
    },
    async ({ id, title, issuer, url, issuedAt, sortOrder }) => {
      try {
        const client = getServiceClient();
        const row = {
          title: title.trim(),
          issuer: issuer ?? null,
          url: url ?? null,
          issued_at: issuedAt ?? null,
          sort_order: sortOrder,
          updated_at: new Date().toISOString(),
        };
        if (id) {
          const { data, error } = await client
            .from("certifications")
            .update(row)
            .eq("id", id)
            .select("*")
            .single();
          if (error) throw error;
          return jsonResult({ certification: data });
        }
        const { data, error } = await client
          .from("certifications")
          .insert(row)
          .select("*")
          .single();
        if (error) throw error;
        return jsonResult({ certification: data });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "delete_certification",
    {
      title: "Delete certification",
      description: "Delete a certification by id.",
      inputSchema: { id: z.string().uuid() },
      annotations: { destructiveHint: true },
    },
    async ({ id }) => {
      try {
        const client = getServiceClient();
        const { error } = await client
          .from("certifications")
          .delete()
          .eq("id", id);
        if (error) throw error;
        return jsonResult({ deleted: true, id });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  // ---------------------------------------------------------------------------
  // Search & Analytics
  // ---------------------------------------------------------------------------

  server.registerTool(
    "search_portfolio_content",
    {
      title: "Search all portfolio content",
      description:
        "Search across blog posts, marketplace products, graphics, and dev journey projects.",
      inputSchema: {
        query: z.string().min(1),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ query }) => {
      try {
        const client = getServiceClient();
        const pattern = JSON.stringify(`%${query.trim().replace(/[\\%_]/g, "\\$&")}%`);
        const [blogs, products, graphics, projects] = await Promise.all([
          client
            .from("blog_posts")
            .select("id,slug,title,excerpt,is_draft,published_at")
            .or(`title.ilike.${pattern},excerpt.ilike.${pattern}`)
            .limit(10),
          client
            .from("marketplace_items")
            .select("id,slug,name,description,category,price")
            .or(`name.ilike.${pattern},description.ilike.${pattern}`)
            .limit(10),
          client
            .from("graphics_items")
            .select("id,slug,title,description,category")
            .or(`title.ilike.${pattern},description.ilike.${pattern}`)
            .limit(10),
          client
            .from("dev_journey_items")
            .select("id,title,description")
            .or(`title.ilike.${pattern},description.ilike.${pattern}`)
            .limit(10),
        ]);

        const error = [blogs, products, graphics, projects].find((result) => result.error)?.error;
        if (error) throw error;
        return jsonResult({
          query,
          blogs: blogs.data ?? [],
          products: products.data ?? [],
          graphics: graphics.data ?? [],
          projects: projects.data ?? [],
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "get_portfolio_analytics",
    {
      title: "Get visitor and blog analytics",
      description:
        "Summarize recent visitor traffic (page views, unique visitors, top pages, top countries, devices) and top blog posts.",
      inputSchema: {
        days: z.number().int().min(1).max(365).optional().default(30),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ days }) => {
      try {
        const client = getServiceClient();
        const since = new Date();
        since.setDate(since.getDate() - days);

        const [eventsRes, blogsRes] = await Promise.all([
          client
            .from("visitor_events")
            .select("visitor_id,session_id,page,country,browser,device,visited_at", { count: "exact" })
            .gte("visited_at", since.toISOString())
            .order("visited_at", { ascending: false })
            .limit(1000),
          client
            .from("blog_posts")
            .select("slug,title,view_count,published_at,is_draft")
            .eq("is_draft", false)
            .order("view_count", { ascending: false })
            .limit(10),
        ]);

        if (eventsRes.error) throw eventsRes.error;
        if (blogsRes.error) throw blogsRes.error;
        const events = eventsRes.data ?? [];
        const uniqueVisitors = new Set(
          events.map((e) => e.visitor_id).filter(Boolean),
        ).size;
        const sessions = new Set(
          events.map((e) => e.session_id).filter(Boolean),
        ).size;

        const tally = (key: "page" | "country" | "device" | "browser") => {
          const map = new Map<string, number>();
          for (const e of events) {
            const val = String(e[key] || "Unknown");
            map.set(val, (map.get(val) ?? 0) + 1);
          }
          return [...map.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([name, count]) => ({ name, count }));
        };

        return jsonResult({
          windowDays: days,
          totalPageViews: eventsRes.count ?? events.length,
          sampledPageViews: events.length,
          uniqueVisitors,
          sessions,
          topPages: tally("page"),
          topCountries: tally("country"),
          devices: tally("device"),
          browsers: tally("browser"),
          topBlogs: blogsRes.data ?? [],
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  // ---------------------------------------------------------------------------
  // Media upload
  // ---------------------------------------------------------------------------

  server.registerTool(
    "upload_media",
    {
      title: "Upload media image",
      description:
        `Upload a PNG, JPEG, GIF, or WebP image from one source: a file attachment, a direct HTTPS sourceUrl, or base64Data${local ? ", or a local filePath" : ""}. Downloaded images can be up to 10 MiB. Base64 data is limited to 3 MiB. Returns the public imageUrl. Use folder note-covers for images intended for set_note_cover_image.`,
      inputSchema: z.object({
        filename: z.string().optional(),
        contentType: z.string().optional(),
        file: mcpFileSchema.optional().describe("An attached image with its HTTPS download URL."),
        sourceUrl: z.url().max(8192).optional().describe("A direct HTTPS image download URL, including a time-limited attachment link."),
        base64Data: z.string().max(Math.ceil(MAX_MEDIA_BYTES / 3) * 4 + 128).optional(),
        ...(local ? { filePath: z.string().optional() } : {}),
        folder: z.enum(["blog", "graphics", "testimonials", "hero", "note-covers", "products"]).default("blog"),
      }).strict(),
      _meta: { "openai/fileParams": ["file"] },
    },
    async ({ base64Data, file, sourceUrl, filePath, folder }) => {
      try {
        if ([base64Data, file, sourceUrl, filePath].filter(Boolean).length !== 1) {
          throw new Error(`Provide exactly one of file, sourceUrl, base64Data${local ? ", or filePath" : ""}.`);
        }

        let buffer: Buffer;
        if (file) {
          buffer = await readImageUrl(file.download_url);
        } else if (sourceUrl) {
          buffer = await readImageUrl(sourceUrl, { local });
        } else if (local && typeof filePath === "string" && filePath) {
          const file = await fs.open(filePath, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
          try {
            const stat = await file.stat();
            if (!stat.isFile() || stat.size > MAX_MEDIA_BYTES) {
              throw new Error("Select an image file 3 MiB or smaller.");
            }
            const { buffer: data, bytesRead } = await file.read({ buffer: Buffer.alloc(MAX_MEDIA_BYTES + 1) });
            buffer = data.subarray(0, bytesRead);
          } finally {
            await file.close();
          }
        } else if (base64Data) {
          const cleaned = base64Data.replace(/^data:[^;,]+;base64,/, "").replace(/\s/g, "");
          if (!/^[a-z0-9+/]+={0,2}$/i.test(cleaned) || cleaned.length % 4 === 1) {
            throw new Error("Provide a valid base64 image.");
          }
          buffer = Buffer.from(cleaned, "base64");
        } else {
          throw new Error("Provide base64Data.");
        }

        if (!file && !sourceUrl && buffer.length > MAX_MEDIA_BYTES) throw new Error("Images must be 3 MiB or smaller.");
        const [extension, contentType] = getImageType(buffer);
        const storagePath = `${folder}/${randomUUID()}.${extension}`;
        const storage = getServiceClient().storage.from(STORAGE_BUCKET);
        const { error } = await storage.upload(storagePath, buffer, { contentType });
        if (error) throw error;

        const { data } = storage.getPublicUrl(storagePath);
        return jsonResult({
          imageUrl: data.publicUrl,
          imagePath: storagePath,
          bytes: buffer.length,
          contentType,
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  // ---------------------------------------------------------------------------
  // MCP Resources
  // ---------------------------------------------------------------------------

  server.registerResource(
    "portfolio-overview",
    "portfolio://overview",
    {
      title: "Portfolio Overview",
      description: "Live summary of hero content and CMS collection counts.",
      mimeType: "application/json",
    },
    async (uri) => {
      const client = getServiceClient();
      const [hero, blogs, products, graphics, projects, stats] =
        await Promise.all([
          client
            .from("hero_content")
            .select("eyebrow,headline,availability_label,availability_value")
            .limit(1),
          client
            .from("blog_posts")
            .select("id,is_draft", { count: "exact" }),
          client.from("marketplace_items").select("id", { count: "exact" }),
          client.from("graphics_items").select("id", { count: "exact" }),
          client.from("dev_journey_items").select("id", { count: "exact" }),
          client.from("stats").select("label,value").order("sort_order"),
        ]);

      const error = [hero, blogs, products, graphics, projects, stats].find((result) => result.error)?.error;
      if (error) throw new Error(error.message);
      const blogRows = blogs.data ?? [];
      const payload = {
        siteUrl: getSiteUrl(),
        hero: hero.data?.[0] ?? null,
        stats: stats.data ?? [],
        counts: {
          blogPublished: blogRows.filter((b) => !b.is_draft).length,
          blogDrafts: blogRows.filter((b) => b.is_draft).length,
          marketplace: products.count ?? 0,
          graphics: graphics.count ?? 0,
          devJourney: projects.count ?? 0,
        },
      };
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    "blog-index",
    "portfolio://blog/index",
    {
      title: "Blog Post Index",
      description: "Compact list of all blog posts (slugs, titles, tags, views, drafts).",
      mimeType: "application/json",
    },
    async (uri) => {
      const client = getServiceClient();
      const { data, error } = await client
        .from("blog_posts")
        .select("slug,title,tags,is_draft,published_at,view_count")
        .order("published_at", { ascending: false });
      if (error) throw new Error(error.message);
      const siteUrl = getSiteUrl();
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(
              (data ?? []).map((p) => ({
                ...p,
                url: `${siteUrl}/blog/${p.slug}`,
              })),
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.registerResource(
    "blog-markdown-guidelines",
    "portfolio://guidelines/blog-markdown",
    {
      title: "Blog Markdown Authoring Guide",
      description:
        "Formatting features supported by the portfolio blog renderer and PDF exporter.",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: `# Portfolio Blog Markdown Guide

- **Do not duplicate the title H1 or cover image** at the top of the markdown body; the page header and PDF masthead render them automatically from \`title\`, \`excerpt\`, and \`coverImageUrl\`.
- **Headings**: Use \`##\` and \`###\` sections so the auto-generated Table of Contents and PDF section bars work cleanly.
- **Code Blocks**: Always specify a language tag (e.g. \`\`\`ts, \`\`\`python, \`\`\`bash) for syntax highlighting in both the web renderer and PDF export.
- **Callouts**: Supported GitHub admonitions:
  - \`> [!NOTE]\`
  - \`> [!TIP]\`
  - \`> [!IMPORTANT]\`
  - \`> [!WARNING]\`
  - \`> [!CAUTION]\`
- **Images**: Prefer permanent URLs in \`portfolio-media\` (use \`upload_media\` with a file attachment, direct HTTPS URL, or base64 data; local stdio also supports a file path).
- **Tags**: Keep to 2-5 concise topic tags for clean display on cards and PDF cover pills.
`,
        },
      ],
    }),
  );

  server.registerResource(
    "product-html-guidelines",
    "portfolio://guidelines/product-html",
    {
      title: "Product Single-HTML Authoring Guide",
      description:
        "How to author contained single-HTML product pages that fill the space between header and footer, react to theme changes, and embed uploaded images.",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: `# Contained Single-HTML Product Page Guide

${PRODUCT_HTML_GUIDELINES}

## Workflow
1. Save a draft product first by calling \`publish_product_html\` (with \`name\`, optional \`slug\`, and \`isDraft: true\`; \`html\` can be empty initially) — or \`create_marketplace_item\` with \`isDraft: true\`.
2. Upload images via \`upload_product_image\` (single) or \`upload_product_images\` (batch, up to 20), and attach downloadable files (APKs, ZIPs, PDFs, up to 50 MiB) via \`upload_product_file\` — passing the saved product's \`productId\` or \`productSlug\`.
3. Embed returned image \`imageUrl\` values in \`<img src="...">\` and file \`downloadUrl\` values in \`<a href="..." download>\`.
4. Call \`publish_product_html\` with the complete HTML5 document and \`isDraft: false\` to publish.
`,
        },
      ],
    }),
  );

  // ---------------------------------------------------------------------------
  // MCP Prompts
  // ---------------------------------------------------------------------------

  server.registerPrompt(
    "write_blog_post",
    {
      title: "Write a portfolio blog post",
      description:
        "Draft and publish a rich Markdown blog post using portfolio MCP tools.",
      argsSchema: {
        topic: z.string().describe("Topic or rough notes for the blog post"),
        publishNow: z
          .string()
          .optional()
          .describe("yes or no (default no = draft)"),
      },
    },
    ({ topic, publishNow }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Draft a crisp, practical technical blog post for Lati Tibabu's portfolio about: "${topic}".
Follow the formatting guidelines in portfolio://guidelines/blog-markdown:
- Start directly with an intro paragraph or ## section (do NOT repeat the title as an H1).
- Use ## and ### headings for the Table of Contents.
- Always tag fenced code blocks (e.g. \`\`\`ts, \`\`\`python, \`\`\`bash).
- Include helpful callouts (> [!TIP], > [!NOTE], > [!WARNING]) or tables where useful.
- Provide 2-5 focused tags and a sharp 1-2 sentence excerpt.

Then call create_blog_post with contentFormat: "md" and isDraft: ${publishNow === "yes" ? "false" : "true"}.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "project_to_case_study",
    {
      title: "Turn a project into a blog case study",
      description:
        "Fetch a project from dev_journey or marketplace and draft an engineering case study post.",
      argsSchema: {
        projectName: z.string().describe("Name or keyword of the project"),
      },
    },
    ({ projectName }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Search for "${projectName}" using search_portfolio_content, inspect its details, and write an engineering case study blog post covering:
1. Context & bottleneck
2. Architecture & technical trade-offs
3. Implementation highlights (with tagged code blocks)
4. Measurable impact & takeaways

Save it as a Markdown draft via create_blog_post (isDraft: true) and share the draft preview details.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "audit_blog_post",
    {
      title: "Audit and polish an existing blog post",
      description:
        "Inspect an existing post for duplicate headings, untagged code blocks, broken images, or tag clutter.",
      argsSchema: {
        slug: z.string().describe("Slug of the blog post to audit"),
      },
    },
    ({ slug }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Fetch the blog post "${slug}" via get_blog_post, review it against portfolio://guidelines/blog-markdown (check for duplicate title H1, missing excerpt, untagged code blocks, excessive tags, or external image URLs that should be mirrored via upload_media), and propose or apply clean updates with update_blog_post.`,
          },
        },
      ],
    }),
  );

  // ---- Private notes ----
  const noteCoverUrl = z.string().trim()
    .refine((url) => parseNoteCoverImageUrl(url) !== null, "Use a public HTTPS image URL.")
    .nullable()
    .describe("Public HTTPS image URL for the shared link preview. Set to null to remove the cover.");
  const showCoverOnNote = z.boolean().optional()
    .describe("Show the cover on private and shared note pages. Link previews always use the cover.");
  const shareUrlOf = (token: unknown, name?: unknown) =>
    token ? noteShareUrl(String(token), name ? String(name) : null) : null;
  const noteUrl = (slug: unknown) => `${getSiteUrl()}/notes/${slug}`;
  const folderErrorResult = (error: unknown) => errorResult(isNoteFolderSchemaMissing(error)
    ? new Error("Note folders require the 20261227_note_folders.sql Supabase migration.")
    : error);
  const resolveNote = async (client: SupabaseClient, id?: string, slug?: string) => {
    if (!id && !slug) throw new Error("Provide either id or slug.");
    let query = client.from("notes").select(NOTE_COLUMNS).limit(1);
    query = id ? query.eq("id", id) : query.eq("slug", slug as string);
    const { data, error } = await query;
    if (error) throw error;
    if (!data?.length) throw new Error(`Note not found (${id ?? slug}).`);
    return data[0] as Record<string, unknown> & { id: string; slug: string; content: string };
  };

  server.registerTool(
    "list_notes",
    {
      title: "List notes",
      description:
        "List private notes (pinned first, then most recently updated). Optionally search title/content or filter by tag and folder. Content is omitted; use get_note for the body.",
      inputSchema: {
        query: z.string().optional().describe("Case-insensitive text to find in title or content"),
        tag: z.string().optional(),
        folderId: z.uuid().nullable().optional().describe("Filter to a folder from list_note_folders. Use null for Unfiled, or omit for all notes."),
        limit: z.number().int().min(1).max(100).optional().default(25),
        offset: z.number().int().min(0).optional().default(0),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ query, tag, folderId, limit, offset }) => {
      try {
        const client = getServiceClient();
        let request = client
          .from("notes")
          .select("id,slug,title,tags,is_pinned,share_token,cover_image_url,show_cover_on_note,created_at,updated_at", { count: "exact" })
          .order("is_pinned", { ascending: false })
          .order("updated_at", { ascending: false })
          .range(offset, offset + limit - 1);
        const cleaned = (query ?? "").replace(/[%,()*\\]/g, " ").trim();
        if (cleaned) request = request.or(`title.ilike.%${cleaned}%,content.ilike.%${cleaned}%`);
        if (tag) request = request.contains("tags", [tag]);
        if (folderId === null) request = request.is("folder_id", null);
        else if (folderId) request = request.eq("folder_id", folderId);
        const { data, count, error } = await request;
        if (error) throw error;
        return jsonResult({
          total: count ?? 0,
          count: data?.length ?? 0,
          notes: (data ?? []).map((row) => ({ ...row, url: noteUrl(row.slug), shareUrl: shareUrlOf(row.share_token) })),
        });
      } catch (err) {
        return folderId === undefined ? errorResult(err) : folderErrorResult(err);
      }
    },
  );

  server.registerTool("list_note_folders", {
    title: "List note folders",
    description: "List private note folders with their names, IDs and parent IDs. A null parent_id marks a top-level folder. Use folder IDs with create_note_folder, list_notes, or move_note_to_folder.",
    inputSchema: {},
    annotations: { readOnlyHint: true },
  }, async () => {
    try {
      return jsonResult({ folders: await readNoteFolders(getServiceClient()) });
    } catch (error) {
      return folderErrorResult(error);
    }
  });

  server.registerTool("create_note_folder", {
    title: "Create note folder",
    description: "Create a private folder or subfolder. Names are case-insensitively unique within the same parent. Returns the folder ID for organizing notes or creating deeper subfolders.",
    inputSchema: {
      name: noteFolderName,
      parentId: z.uuid().nullable().optional().describe("Parent folder ID from list_note_folders. Omit or pass null for a top-level folder."),
    },
    annotations: { destructiveHint: false },
  }, async ({ name, parentId }) => {
    try {
      return jsonResult({ folder: await createNoteFolder(getServiceClient(), name, parentId) });
    } catch (error) {
      return folderErrorResult(error);
    }
  });

  server.registerTool("move_note_to_folder", {
    title: "Move note to folder",
    description: "Move one private note by ID or slug. Use list_note_folders to find the destination ID or pass null to move the note to Unfiled.",
    inputSchema: {
      id: z.uuid().optional(),
      slug: z.string().trim().min(1).optional(),
      folderId: z.uuid().nullable(),
    },
    annotations: { destructiveHint: false, idempotentHint: true },
  }, async ({ id, slug, folderId }) => {
    try {
      if (Boolean(id) === Boolean(slug)) throw new Error("Provide exactly one note ID or slug.");
      const client = getServiceClient();
      const note = await resolveNote(client, id, slug);
      const moved = note.folder_id === folderId
        ? { id: note.id, slug: note.slug, title: note.title, folder_id: folderId }
        : await moveNoteToFolder(client, note.id, folderId);
      return jsonResult({ note: moved, url: noteUrl(moved.slug) });
    } catch (error) {
      return folderErrorResult(error);
    }
  });

  server.registerTool("set_note_folder_sharing", {
    title: "Share or unshare a note folder",
    description: "Enable or revoke a read-only link for a note folder by ID from list_note_folders. Anyone with the link can read the folder and its subfolders, including notes added later. Only enable when the user asks to share the whole folder. Individual note links are managed separately.",
    inputSchema: { id: z.uuid(), enabled: z.boolean() },
    annotations: { idempotentHint: true },
  }, async ({ id, enabled }) => {
    try {
      const token = await changeFolderShare(getServiceClient(), id, enabled ? "enable" : "disable");
      return jsonResult({ shareUrl: token ? noteFolderShareUrl(token) : null });
    } catch (error) {
      return errorResult(new Error(folderShareError(error)));
    }
  });

  server.registerTool(
    "get_note",
    {
      title: "Get note",
      description: "Fetch one private note, including its Markdown or HTML source, by slug or id.",
      inputSchema: { slug: z.string().optional(), id: z.string().uuid().optional() },
      annotations: { readOnlyHint: true },
    },
    async ({ slug, id }) => {
      try {
        const note = await resolveNote(getServiceClient(), id, slug);
        return jsonResult({ ...note, url: noteUrl(note.slug), shareUrl: shareUrlOf(note.share_token, note.share_name) });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "create_note",
    {
      title: "Create note",
      description: [
        "Create a private Markdown or interactive HTML note. Start a full HTML document with <!DOCTYPE html>, or start a fragment with a block tag such as <div>. HTML, CSS, and JavaScript run in a sandboxed iframe. Markdown supports GFM and Mermaid.",
        HTML_NOTE_GUIDELINES,
      ].join("\n\n"),
      inputSchema: {
        title: z.string().min(1),
        content: z.string().describe("Markdown body, or a full HTML document / HTML fragment (starting with a tag) for an interactive note"),
        coverImageUrl: noteCoverUrl.optional(),
        showCoverOnNote,
        tags: z.array(z.string()).optional().default([]),
        isPinned: z.boolean().optional().default(false),
        slug: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const client = getServiceClient();
        const slug = await ensureUniqueSlug(client, "notes", args.slug || args.title);
        const { data, error } = await client
          .from("notes")
          .insert({
            slug,
            title: args.title.trim(),
            content: args.content,
            cover_image_url: args.coverImageUrl ?? null,
            show_cover_on_note: args.showCoverOnNote ?? true,
            tags: args.tags,
            is_pinned: args.isPinned,
          })
          .select(NOTE_COLUMNS)
          .single();
        if (error) throw error;
        return jsonResult({ message: "Note created.", url: noteUrl(data.slug), note: data });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "update_note",
    {
      title: "Update note",
      description: [
        "Update a private note by slug or id. Only provided fields change. Use content to replace the body, or appendContent to add to the end without resending it. When editing a full HTML document, use content to keep edits inside the document.",
        HTML_NOTE_GUIDELINES,
      ].join("\n\n"),
      inputSchema: {
        slug: z.string().optional(),
        id: z.string().uuid().optional(),
        title: z.string().min(1).optional(),
        content: z.string().optional(),
        appendContent: z.string().optional().describe("Source appended after a blank line. For full HTML documents, use content to edit markup inside the document."),
        coverImageUrl: noteCoverUrl.optional(),
        showCoverOnNote,
        tags: z.array(z.string()).optional(),
        isPinned: z.boolean().optional(),
        newSlug: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const client = getServiceClient();
        const existing = await resolveNote(client, args.id, args.slug);
        const patch: Record<string, unknown> = {};
        if (args.title !== undefined) patch.title = args.title.trim();
        if (args.tags !== undefined) patch.tags = args.tags;
        if (args.isPinned !== undefined) patch.is_pinned = args.isPinned;
        if (args.content !== undefined) patch.content = args.content;
        if (args.coverImageUrl !== undefined) patch.cover_image_url = args.coverImageUrl;
        if (args.showCoverOnNote !== undefined) patch.show_cover_on_note = args.showCoverOnNote;
        if (args.appendContent) {
          const base = (patch.content as string | undefined) ?? existing.content ?? "";
          patch.content = `${base.replace(/\s+$/, "")}\n\n${args.appendContent}`;
        }
        if (args.newSlug) {
          patch.slug = await ensureUniqueSlug(client, "notes", args.newSlug, existing.id);
        }
        if (!Object.keys(patch).length) throw new Error("Nothing to update.");
        const { data, error } = await client
          .from("notes")
          .update(patch)
          .eq("id", existing.id)
          .select(NOTE_COLUMNS)
          .single();
        if (error) throw error;
        return jsonResult({ message: "Note updated.", url: noteUrl(data.slug), note: data });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "set_note_cover_image",
    {
      title: "Set note cover image",
      description:
        "Add, replace, or remove the image shown in a note's public link preview. Identify the note by its slug or ID. Use a public HTTPS image URL, such as the URL returned by upload_media, or pass null to remove the cover.",
      inputSchema: {
        slug: z.string().trim().min(1).optional(),
        id: z.string().uuid().optional(),
        coverImageUrl: noteCoverUrl,
        showCoverOnNote,
      },
    },
    async ({ slug, id, coverImageUrl, showCoverOnNote }) => {
      try {
        const identifier = id ?? slug;
        if (!identifier || (id && slug)) throw new Error("Provide exactly one note ID or slug.");
        const client = getServiceClient();
        const cover = coverImageUrl === null ? null : parseNoteCoverImageUrl(coverImageUrl);
        const { data, error } = await client.from("notes")
          .update({ cover_image_url: cover, show_cover_on_note: showCoverOnNote })
          .eq(id ? "id" : "slug", identifier)
          .select("id,slug,cover_image_url,show_cover_on_note,share_token")
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error(`Note not found (${identifier}).`);

        return jsonResult({
          id: data.id,
          slug: data.slug,
          coverImageUrl: data.cover_image_url,
          showCoverOnNote: data.show_cover_on_note,
          url: noteUrl(data.slug),
          shareUrl: shareUrlOf(data.share_token),
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "set_note_sharing",
    {
      title: "Share or unshare note",
      description:
        "Turn a note's public read-only share link on or off, and choose whether to show its header. Anyone with the link can read the note while sharing is enabled. Notes are private by default, so only enable sharing when the user asks. To let a published HTML note save progress in each visitor's browser using localStorage, turn on Allow persistent local storage in the website's Share settings.",
      inputSchema: {
        slug: z.string().optional(),
        id: z.string().uuid().optional(),
        enabled: z.boolean(),
        regenerate: z.boolean().optional().default(false).describe("Issue a new link, invalidating the old one"),
        showHeader: z.boolean().optional()
          .describe("Show the title section, site bar and footer on the shared page. False shares only the note itself. Omit to keep the current setting."),
        customName: z.string().trim().nullable().optional()
          .describe("Readable link name such as exam-schedule (lowercase letters, numbers, dashes). Easy to guess, so only for notes the user is happy for anyone to find. Null returns to a random private link; omit to keep the current setting."),
      },
    },
    async ({ slug, id, enabled, regenerate, showHeader, customName }) => {
      try {
        const problem = customName ? shareNameProblem(customName) : null;
        if (problem) throw new Error(`Custom name: ${problem}`);
        const nextName = customName === undefined ? undefined : customName || null;
        const client = getServiceClient();
        const existing = await resolveNote(client, id, slug);
        let token: string | null = null;
        if (enabled) {
          token = (!regenerate && (existing.share_token as string | null)) || randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, "").slice(0, 8);
        }
        const { error } = await client.from("notes").update({ share_token: token, share_show_header: showHeader, share_name: nextName }).eq("id", existing.id);
        if (error) throw error;
        return jsonResult({
          message: enabled ? "Note is now shared publicly." : "Sharing disabled; the link no longer works.",
          shareUrl: shareUrlOf(token, nextName === undefined ? existing.share_name : nextName),
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "delete_note",
    {
      title: "Delete note",
      description: "Permanently delete a private note by slug or id. This cannot be undone.",
      inputSchema: { slug: z.string().optional(), id: z.string().uuid().optional() },
      annotations: { destructiveHint: true },
    },
    async ({ slug, id }) => {
      try {
        const client = getServiceClient();
        const existing = await resolveNote(client, id, slug);
        const { error } = await client.from("notes").delete().eq("id", existing.id);
        if (error) throw error;
        return jsonResult({ message: "Note deleted.", id: existing.id, slug: existing.slug });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  registerMovieTools(server, getServiceClient, getSiteUrl);
  registerWorkspaceTools(server, getServiceClient, getSiteUrl);
  registerLearningReviewTools(server, getServiceClient, getSiteUrl);
  registerPlaylistTools(server, getServiceClient, getSiteUrl);
  registerFinanceTools(server, getServiceClient, getSiteUrl);

  return server;
}
