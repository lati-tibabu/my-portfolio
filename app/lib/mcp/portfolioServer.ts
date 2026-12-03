import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

const DEFAULT_COVER_IMAGE = "https://placehold.co/600x400@2x.png";
const STORAGE_BUCKET = "portfolio-media";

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

export function createPortfolioMcpServer() {
  const server = new McpServer({
    name: "my-portfolio-cms",
    version: "1.0.0",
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
          // Graceful fallback if view_count column doesn't exist yet
          let fallbackQuery = client
            .from("blog_posts")
            .select(
              "id,slug,title,excerpt,cover_image_url,published_at,tags,content_format,is_draft,author_name,created_at,updated_at",
            )
            .order("published_at", { ascending: false })
            .limit(limit);
          if (status === "published") fallbackQuery = fallbackQuery.eq("is_draft", false);
          if (status === "draft") fallbackQuery = fallbackQuery.eq("is_draft", true);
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
      description: "List digital products / Odoo apps in the marketplace.",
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
          .from("marketplace_items")
          .select("*")
          .order("published_at", { ascending: false })
          .limit(limit);
        if (category) query = query.eq("category", category);
        const { data, error } = await query;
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

  server.registerTool(
    "create_marketplace_item",
    {
      title: "Create marketplace product",
      description: "Create a new Odoo app, theme, or digital product listing.",
      inputSchema: {
        name: z.string().min(1),
        description: z.string().min(1),
        price: z.string().min(1),
        category: z.string().min(1),
        version: z.string().min(1),
        license: z.string().min(1),
        technicalName: z.string().min(1),
        website: z.string().min(1),
        link: z.string().min(1),
        detailsHtml: z.string().min(1),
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
            description: args.description.trim(),
            price: args.price.trim(),
            category: args.category.trim(),
            cover_image_url: args.coverImageUrl?.trim() || DEFAULT_COVER_IMAGE,
            published_at:
              args.publishedAt || new Date().toISOString().slice(0, 10),
            details_html: args.detailsHtml,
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
          })
          .select("*")
          .single();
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
      description: "Update an existing marketplace item by id or slug.",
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
        let find = client.from("marketplace_items").select("id").limit(1);
        find = args.id ? find.eq("id", args.id) : find.eq("slug", args.slug!);
        const { data: found, error: findErr } = await find;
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
        let query = client.from("marketplace_items").delete();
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

  // ---------------------------------------------------------------------------
  // Media Upload
  // ---------------------------------------------------------------------------

  server.registerTool(
    "upload_media",
    {
      title: "Upload media image",
      description:
        "Upload a base64-encoded image into the portfolio-media Supabase Storage bucket and get back its public URL.",
      inputSchema: {
        filename: z.string().min(1),
        base64Data: z
          .string()
          .min(1)
          .describe("Base64 string (with or without data:image/...;base64, prefix)"),
        contentType: z.string().optional().default("image/png"),
        folder: z
          .enum(["blog", "graphics", "testimonials", "hero"])
          .optional()
          .default("blog"),
      },
    },
    async ({ filename, base64Data, contentType, folder }) => {
      try {
        const client = getServiceClient();
        const cleaned = base64Data.replace(/^data:[^;]+;base64,/, "");
        const buffer = Buffer.from(cleaned, "base64");
        const ext = filename.split(".").pop()?.replace(/[^a-z0-9]/gi, "") || "png";
        const filePath = `${folder}/${crypto.randomUUID()}.${ext}`;

        const { error: uploadError } = await client.storage
          .from(STORAGE_BUCKET)
          .upload(filePath, buffer, { contentType, upsert: true });

        if (uploadError) throw uploadError;

        const { data } = client.storage
          .from(STORAGE_BUCKET)
          .getPublicUrl(filePath);

        return jsonResult({
          imageUrl: data.publicUrl,
          imagePath: filePath,
        });
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  // ---------------------------------------------------------------------------
  // Prompt helper for authoring blog posts
  // ---------------------------------------------------------------------------

  server.registerPrompt(
    "write_blog_post",
    {
      title: "Write a portfolio blog post",
      description:
        "Guide for drafting and publishing a rich Markdown blog post using the portfolio MCP tools.",
      argsSchema: {
        topic: z.string().describe("Topic or rough notes for the blog post"),
        publishNow: z.string().optional().describe("yes or no (default no = draft)"),
      },
    },
    ({ topic, publishNow }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Draft a crisp, practical technical blog post for Lati Tibabu's portfolio about: "${topic}".
Use rich Markdown features supported by the site's renderer:
- Clear H2/H3 sections for the auto-generated Table of Contents
- Fenced code blocks with language tags (e.g. \`\`\`ts, \`\`\`python, \`\`\`bash)
- GitHub callouts where helpful (> [!TIP], > [!NOTE], > [!WARNING])
- Concise tables or checklists where appropriate
- A punchy 1-2 sentence excerpt

Then call create_blog_post with contentFormat: "md" and isDraft: ${publishNow === "yes" ? "false" : "true"}.`,
          },
        },
      ],
    }),
  );

  return server;
}

