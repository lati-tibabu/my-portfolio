import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const MCP_OAUTH_SCOPES = ["mcp:read", "mcp:write", "offline_access", "ACCESS_VIEW_MANAGE_MCP_CONTENT"] as const;
export const MCP_RESOURCE_PATH = "/api/mcp";

export function getPublicOrigin(request: Request) {
  const configured = process.env.MCP_PUBLIC_ORIGIN?.trim();
  return new URL(configured || request.url).origin;
}

export function getMcpResource(request: Request) {
  return `${getPublicOrigin(request)}${MCP_RESOURCE_PATH}`;
}

export function getOAuthIssuer(request: Request) {
  return getMcpResource(request);
}

export function getServiceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) throw new Error("MCP OAuth requires Supabase URL and service role key.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function getAuthClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) throw new Error("MCP OAuth requires Supabase URL and anon key.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function isOAuthStorageReady() {
  try {
    const { error } = await getServiceClient()
      .from("mcp_oauth_clients")
      .select("client_id")
      .limit(0);
    return !error;
  } catch {
    return false;
  }
}

export function randomToken() {
  return randomBytes(32).toString("base64url");
}

export function hashToken(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function matchesConstantTime(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function isSafeRedirectUri(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password && !url.hash) return true;
    return (
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
      !url.username && !url.password &&
      !url.hash
    );
  } catch {
    return false;
  }
}

export function parseRequestedScopes(raw: string | null) {
  const requested = raw?.trim() ? [...new Set(raw.trim().split(/\s+/))] : ["mcp:read", "mcp:write"];
  if (requested.some((scope) => !(MCP_OAUTH_SCOPES as readonly string[]).includes(scope))) return null;
  const hasGeminiScope = requested.includes("ACCESS_VIEW_MANAGE_MCP_CONTENT");
  if (!hasGeminiScope && !(requested.includes("mcp:read") && requested.includes("mcp:write"))) return null;
  return requested.join(" ");
}

export function hasAdminMcpScope(scope: string) {
  const scopes = scope.split(/\s+/);
  return scopes.includes("ACCESS_VIEW_MANAGE_MCP_CONTENT") ||
    (scopes.includes("mcp:read") && scopes.includes("mcp:write"));
}

export function oauthMetadata(request: Request) {
  const endpoint = `${getMcpResource(request)}/oauth`;
  return {
    issuer: getOAuthIssuer(request),
    authorization_endpoint: `${endpoint}/authorize`,
    token_endpoint: `${endpoint}/token`,
    registration_endpoint: `${endpoint}/register`,
    revocation_endpoint: `${endpoint}/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    authorization_response_iss_parameter_supported: true,
    scopes_supported: [...MCP_OAUTH_SCOPES],
    client_id_metadata_document_supported: false,
  };
}

export function protectedResourceMetadata(request: Request) {
  const origin = getPublicOrigin(request);
  return {
    resource: getMcpResource(request),
    authorization_servers: [getOAuthIssuer(request)],
    scopes_supported: [...MCP_OAUTH_SCOPES],
    bearer_methods_supported: ["header"],
    resource_documentation: `${origin}/admin#mcp`,
  };
}

export async function findValidAccessToken(token: string, resource: string) {
  const { data, error } = await getServiceClient()
    .from("mcp_oauth_tokens")
    .select("user_id,client_id,scope,access_expires_at")
    .eq("access_token_hash", hashToken(token))
    .eq("resource", resource)
    .is("revoked_at", null)
    .gt("access_expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw error;
  return data;
}

export function bearerChallenge(request: Request) {
  const metadataUrl = `${getPublicOrigin(request)}/.well-known/oauth-protected-resource/api/mcp`;
  return `Bearer resource_metadata="${metadataUrl}", scope="mcp:read mcp:write"`;
}

export function htmlEscape(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]!);
}

export function secureHtml(html: string, status = 200) {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      // Same-origin form submissions need a usable Origin header.
      "Referrer-Policy": "same-origin",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}

export async function isPortfolioAdmin(userId: string) {
  const { data, error } = await getServiceClient()
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data?.role === "admin";
}

export function baseHeaders() {
  return { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" };
}
