import { createHash, timingSafeEqual } from "node:crypto";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createPortfolioMcpServer } from "../../lib/mcp/portfolioServer";
import { findValidApiKey, hasActiveApiKey, isApiKeyFormat, isApiKeyStorageReady } from "../../lib/mcp/apiKeys";
import { bearerChallenge, findValidAccessToken, getMcpResource, getPublicOrigin, hasAdminMcpScope, isOAuthStorageReady, isPortfolioAdmin } from "../../lib/mcp/oauth";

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
    "https://gemini.google.com",
    getPublicOrigin(request),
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
    headers.set("Access-Control-Allow-Methods", "GET, HEAD, POST, OPTIONS");
    headers.set("Access-Control-Expose-Headers", "WWW-Authenticate");
    headers.set("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization, x-mcp-token, mcp-protocol-version");
    headers.set("Access-Control-Max-Age", "600");
  }
  return new Response(response.body, { status: response.status, headers });
}

const forbidden = () => Response.json({ error: "Origin not allowed" }, { status: 403 });

async function authorizeRequest(request: Request): Promise<Response | null> {
  const authorization = request.headers.get("authorization")?.trim();
  const token = authorization
    ? /^Bearer\s+(.+)$/i.exec(authorization)?.[1]?.trim()
    : request.headers.get("x-mcp-token")?.trim();
  const key = process.env.MCP_API_KEY?.trim();
  if (token && key) {
    const hash = (value: string) => createHash("sha256").update(value).digest();
    if (timingSafeEqual(hash(token), hash(key))) return null;
  }
  if (token && isApiKeyFormat(token)) {
    try {
      const apiKey = await findValidApiKey(token);
      if (apiKey) return null;
    } catch {
      return Response.json({ error: "Authentication service unavailable." }, { status: 503 });
    }
  }
  if (token && /^Bearer\s+/i.test(authorization ?? "")) {
    try {
      const access = await findValidAccessToken(token, getMcpResource(request));
      if (access && hasAdminMcpScope(access.scope as string) && await isPortfolioAdmin(access.user_id)) return null;
    } catch {
      return Response.json({ error: "Authentication service unavailable." }, { status: 503 });
    }
  }
  return Response.json(
    { error: "unauthorized", error_description: "A valid bearer token is required." },
    { status: 401, headers: { "WWW-Authenticate": bearerChallenge(request) } },
  );
}

const unsupported = () =>
  new Response(null, { status: 405, headers: { Allow: "GET, HEAD, POST, OPTIONS" } });

export async function HEAD(request: Request) {
  if (!isAllowedOrigin(request)) return new Response(null, { status: 403 });
  const error = await authorizeRequest(request);
  return withCors(request, new Response(null, {
    status: error?.status ?? 200,
    headers: error?.headers,
  }));
}

export async function OPTIONS(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  return withCors(request, new Response(null, { status: 204 }));
}

export async function GET(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  if (request.headers.get("accept")?.includes("text/event-stream")) {
    return withCors(request, (await authorizeRequest(request)) ?? unsupported());
  }

  if (request.headers.has("authorization") || request.headers.has("x-mcp-token")) {
    const error = await authorizeRequest(request);
    if (error) return withCors(request, error);
  }

  const apiKeyEnvConfigured = Boolean(process.env.MCP_API_KEY?.trim());
  const oauthEnvConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() &&
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
  const [oauthStorageReady, apiKeysReady] = oauthEnvConfigured
    ? await Promise.all([isOAuthStorageReady(), isApiKeyStorageReady()])
    : [false, false];
  const hasDbApiKey = apiKeysReady ? await hasActiveApiKey() : false;
  return withCors(request, Response.json({
    mcpKeyConfigured: apiKeyEnvConfigured || hasDbApiKey,
    apiKeyEnvConfigured,
    apiKeysReady,
    apiKeysSetupNeeded: oauthEnvConfigured && !apiKeysReady,
    oauthConfigured: oauthEnvConfigured && oauthStorageReady,
    oauthSetupNeeded: oauthEnvConfigured && !oauthStorageReady,
  }));
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  const error = await authorizeRequest(request);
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
  return withCors(request, (await authorizeRequest(request)) ?? unsupported());
}
