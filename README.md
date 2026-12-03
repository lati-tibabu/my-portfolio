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

For remote MCP clients over Streamable HTTP:

1. Set `MCP_API_KEY` in your `.env` / hosting environment variables.
2. Point your MCP client to `https://your-domain.com/api/mcp` with header `Authorization: Bearer <MCP_API_KEY>`.
3. Open `/admin#mcp` to check the endpoint, test your key, and inspect the live tools, resources, and prompts.

Browser clients on additional origins require `MCP_ALLOWED_ORIGINS`, a comma-separated list of exact origins such as `https://tools.example.com`. Local loopback, the configured site URL, and the current Vercel deployment URLs are recognized automatically. Native MCP clients can connect without an Origin header.

Remote media uploads accept base64-encoded PNG, JPEG, GIF, or WebP images up to 3 MiB. Local stdio also accepts a file path or a direct HTTPS image URL.

## Database Migrations

Run `supabase/schema.sql` for fresh setups, or apply incremental files in `supabase/migrations/` (including `supabase/migrations/20261203_blog_views.sql` for blog post `view_count` tracking and the `increment_blog_view` RPC).
