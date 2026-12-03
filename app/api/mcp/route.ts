import { createHash, timingSafeEqual } from "node:crypto";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createPortfolioMcpServer } from "../../lib/mcp/portfolioServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    process.env.NEXT_PUBLIC_SITE_URL || "https://latitibabu.com",
    ...[process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
      .filter(Boolean)
      .map((hostname) => `https://${hostname}`),
    ...(process.env.MCP_ALLOWED_ORIGINS ?? "").split(","),
  ].some((configured) => configured.trim().replace(/\/$/, "") === origin);
}

function withCors(request: Request, response: Response) {
  const headers = new Headers(response.headers);
  headers.append("Vary", "Origin");
  headers.set("Cache-Control", "no-store");
  const origin = request.headers.get("origin");
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization, x-mcp-token, mcp-protocol-version");
    headers.set("Access-Control-Max-Age", "600");
  }
  return new Response(response.body, { status: response.status, headers });
}

const forbidden = () => Response.json({ error: "Origin not allowed" }, { status: 403 });

function authorizeRequest(request: Request): Response | null {
  const key = process.env.MCP_API_KEY?.trim();
  if (!key) {
    return Response.json({ error: "Set MCP_API_KEY to enable HTTP MCP access." }, { status: 503 });
  }

  const authorization = request.headers.get("authorization")?.trim();
  const token = authorization
    ? /^Bearer\s+(.+)$/i.exec(authorization)?.[1]?.trim()
    : request.headers.get("x-mcp-token")?.trim();

  const hash = (value: string) => createHash("sha256").update(value).digest();
  return token && timingSafeEqual(hash(token), hash(key))
    ? null
    : Response.json({ error: "Unauthorized" }, { status: 401 });
}

const unsupported = () =>
  new Response(null, { status: 405, headers: { Allow: "GET, POST, OPTIONS" } });

export async function OPTIONS(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  return withCors(request, new Response(null, { status: 204 }));
}

export async function GET(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  if (request.headers.get("accept")?.includes("text/event-stream")) {
    return withCors(request, authorizeRequest(request) ?? unsupported());
  }

  if (request.headers.has("authorization") || request.headers.has("x-mcp-token")) {
    const error = authorizeRequest(request);
    if (error) return withCors(request, error);
  }

  return withCors(request, Response.json({
    mcpKeyConfigured: Boolean(process.env.MCP_API_KEY?.trim()),
  }));
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  const error = authorizeRequest(request);
  if (error) return withCors(request, error);

  const server = createPortfolioMcpServer({ transport: "http" });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    return withCors(request, await transport.handleRequest(request));
  } finally {
    await server.close();
  }
}

export async function DELETE(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  return withCors(request, authorizeRequest(request) ?? unsupported());
}
