This is Lati Tibabu's personal portfolio, blog, graphics gallery, and Odoo marketplace CMS built with [Next.js](https://nextjs.org) (App Router), React 19, Tailwind CSS v4, and Supabase.

## Getting Started

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Portfolio MCP Server (Manage Blog & CMS from Any Agent)

This project exposes an MCP (Model Context Protocol) server backed by Supabase so AI agents can create/publish blog posts, upload media, and manage marketplace items, graphics, testimonials, hero content, stats, and dev journey entries.

### 1. Local Stdio MCP (Recommended for IDE / CLI Agents)

The repository includes `.mcp.json`, which launches the stdio MCP server via:

```bash
npm run mcp
```

Ensure `.env` has `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. For Antigravity, Claude Desktop, or Cursor, point your MCP config to:

```json
{
  "mcpServers": {
    "portfolio-cms": {
      "command": "npx",
      "args": ["tsx", "scripts/mcp-server.ts"],
      "cwd": "/path/to/my-portfolio"
    }
  }
}
```

### 2. Remote HTTP MCP Endpoint (`/api/mcp`)

For remote MCP clients over Streamable HTTP, use OAuth in Gemini Connected Apps. The server supports OAuth authorization code with PKCE, Dynamic Client Registration, token refresh, and revocation. Sign-in is limited to Supabase users whose `profiles.role` is `admin`.

1. Apply `supabase/migrations/20261203_mcp_oauth.sql` to the Supabase project.
2. Set `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in the hosting environment.
3. Add `https://your-domain.com/api/mcp` as a custom app URL in Gemini Connected Apps. Gemini discovers OAuth metadata and opens the portfolio admin sign-in.
4. Open `/admin#mcp` to check OAuth readiness and inspect the live tools, resources, and prompts.

Other clients can keep using `MCP_API_KEY` with `Authorization: Bearer <MCP_API_KEY>`. This shared-key mode remains optional and is not accepted as OAuth by Gemini.

If a reverse proxy or tunnel forwards the public URL to a different host, set
`MCP_PUBLIC_ORIGIN=https://portal.latitibabu.com` (or your public origin) in the
server environment. The MCP resource and OAuth issuer use that origin with
`/api/mcp`. The authorization metadata is served at
`/.well-known/oauth-authorization-server/api/mcp`.

Browser clients on additional origins require `MCP_ALLOWED_ORIGINS`, a comma-separated list of exact origins such as `https://tools.example.com`. Local loopback, the configured site URL, and the current Vercel deployment URLs are recognized automatically. Native MCP clients can connect without an Origin header.

`upload_media` accepts PNG, JPEG, GIF, or WebP images. Provide one of `file` (an attachment with `download_url` and `file_id`), `sourceUrl` (a direct HTTPS image download URL), or `base64Data`. Attachments and URLs support up to 10 MiB. Base64 and local stdio file paths support up to 3 MiB. For a note cover, upload to `folder: "note-covers"`, then pass the returned `imageUrl` to `set_note_cover_image` as `coverImageUrl`.

Use `get_marketplace_item` and `get_graphic` to fetch full entries by ID or slug. Set `featuredOnly: true` on `list_marketplace_items` to see the explicit homepage selection in display order. `set_featured_marketplace_items` replaces that selection with up to six product IDs in order. An empty list restores the homepage's newest-products fallback. Existing Supabase projects must apply `supabase/migrations/20261226_set_featured_marketplace_items.sql` to enable the write tool.

## Database Migrations

Run `supabase/schema.sql` for fresh setups, or apply incremental files in `supabase/migrations/` (including `supabase/migrations/20261203_blog_views.sql` for blog post `view_count` tracking and the `increment_blog_view` RPC).

## Resume management

The existing Supabase project stores resume versions in the private `portfolio-resumes` bucket and their metadata in `public.resume_versions`. The bucket accepts PDFs up to 10 MB (10 MiB). The server checks the filename, MIME type, size, PDF header, and end marker before publishing. Files use generated storage paths. A database transaction switches the active version after checking the replacement object exists. Older versions remain available for restore through the authenticated MCP server.

### Dashboard and API

Sign in with an account whose Supabase profile has the `admin` role. Open **Admin → Resume**, choose a PDF, and select **Publish resume** or **Replace resume**. The panel shows upload progress and the active file's metadata, with links to open or download it.

| Endpoint | Behavior |
| --- | --- |
| `GET /api/resume` | Current filename, MIME type, byte size, version, timestamp, active status, and public URL. Returns 404 when no resume is published. |
| `GET /api/resume/file` | Streams the active PDF for preview. Append `?download=1` to download it. |
| `POST /api/resume/upload` | Admin session required. Send JSON `{"action":"start","filename":"CV.pdf","mimeType":"application/pdf","fileSize":12345}`. PUT the PDF bytes to the returned `uploadUrl` with `Content-Type: application/pdf`. Then send JSON `{"action":"publish","id":"<upload UUID>","filename":"CV.pdf"}` to validate and publish. |

The dashboard sends bytes directly to Supabase using a scoped upload URL. This supports the full file limit on hosts with smaller request-body limits. The public endpoint streams the PDF and resolves the active version on every request. The home and About pages show resume buttons when a version exists. `/cv` and the previous PDF route resolve to the current PDF or the unavailable message.

### MCP tools

Use the existing authenticated `/api/mcp` connection. `upload_resume` accepts exactly one source: `file` (an agent file attachment; ChatGPT passes it via `openai/fileParams`), `sourceUrl` (any public https PDF link), or `contentBase64` (with `filename`). URLs are fetched server-side with a 10 MB limit and redirects disabled; hosts that resolve to private, loopback or link-local addresses are refused. `*.oaiusercontent.com` and hosts listed in `MCP_RESUME_FILE_HOSTS` (comma-separated, exact or `*.example.com`) skip the DNS check.

| Tool | Input | Result |
| --- | --- | --- |
| `upload_resume` | `file` with required `file_id` and `download_url`, and optional `file_name` and `mime_type`. Top-level `filename` can supply the original name when the attachment omits it. | Publishes the PDF and returns its metadata and public URL. |
| `get_current_resume` | None | Current resume metadata and public URL, or `{"resume":null}`. |
| `list_resume_versions` | None | Metadata for all saved versions, including each UUID and active status. |
| `restore_resume_version` | `{"versionId":"<version UUID>"}` | Publishes the stored version and returns its metadata and public URL. |

### Deploy and verify

1. Apply `supabase/migrations/20261215_resume_versions.sql` to the target Supabase project. Fresh databases can use `supabase/schema.sql`. Keep the resume bucket private and use the existing server-side `SUPABASE_SERVICE_ROLE_KEY` and public Supabase URL and anon key. Set `NEXT_PUBLIC_SITE_URL` to the deployed portfolio origin. Confirm that existing `admin` profiles belong to trusted operators. The migration disables automatic administrator provisioning and self-created profiles.
2. Deploy the app and publish the first PDF via **Admin → Resume** or the MCP tool. The migration creates an empty history. To reuse the previously bundled PDF, retrieve it from the pre-feature revision with `git show <previous-commit>:public/LatiTibabu_CV.pdf > /tmp/LatiTibabu_CV.pdf` and upload it as the first version.
3. Refresh the `My_Portfolio_MCP` tool list in ChatGPT and sign in with the portfolio admin account if prompted. Attach a PDF and ask ChatGPT to call `upload_resume` with it. Verify that the site's **Download CV** button serves the same file.
4. Run `npm run test:resume` for the MCP and HTTP tests. Run `psql -v ON_ERROR_STOP=1 -f scripts/resume-db.test.sql` against a disposable, migrated database with an empty resume history to verify transaction and permission behavior.

If a browser closes before publication, its temporary file can remain under `staging/`. That private prefix can be cleaned through the Supabase Storage API after the two-hour signed upload window. A storage object left by an interrupted publish can be removed after confirming no `resume_versions.storage_path` references it.
