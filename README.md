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

Remote media uploads accept base64-encoded PNG, JPEG, GIF, or WebP images up to 3 MiB. Local stdio also accepts a file path or a direct HTTPS image URL.

## Database Migrations

Run `supabase/schema.sql` for fresh setups, or apply incremental files in `supabase/migrations/` (including `supabase/migrations/20261203_blog_views.sql` for blog post `view_count` tracking and the `increment_blog_view` RPC).
