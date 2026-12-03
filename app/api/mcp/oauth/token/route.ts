import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import {
  getMcpResource,
  getServiceClient,
  hashToken,
  matchesConstantTime,
  randomToken,
  baseHeaders,
} from "../../../../lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACCESS_TTL = 60 * 60;
const REFRESH_TTL = 60 * 60 * 24 * 30;

function oauthError(error: string, status = 400) {
  return Response.json({ error }, { status, headers: baseHeaders() });
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      ...baseHeaders(),
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  });
}

export async function POST(request: NextRequest) {
  let form: URLSearchParams;
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/x-www-form-urlencoded")) {
      form = new URLSearchParams(await request.text());
    } else {
      form = new URLSearchParams(await request.text());
    }
  } catch {
    return oauthError("invalid_request");
  }

  const clientId = form.get("client_id") ?? "";
  const grantType = form.get("grant_type") ?? "";
  const resource = form.get("resource") ?? getMcpResource(request);
  if (!clientId || resource !== getMcpResource(request)) return oauthError("invalid_request");

  try {
    const client = getServiceClient();
    if (grantType === "authorization_code") {
      const code = form.get("code") ?? "";
      const redirectUri = form.get("redirect_uri") ?? "";
      const verifier = form.get("code_verifier") ?? "";
      if (!code || !redirectUri || !verifier || verifier.length < 43 || verifier.length > 128 || !/^[A-Za-z0-9._~-]+$/.test(verifier)) {
        return oauthError("invalid_grant");
      }
      const { data: authCode, error } = await client
        .from("mcp_oauth_codes")
        .select("user_id,scope,code_challenge")
        .eq("code_hash", hashToken(code))
        .eq("client_id", clientId)
        .eq("redirect_uri", redirectUri)
        .eq("resource", resource)
        .is("used_at", null)
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();
      if (error) throw error;
      if (!authCode) return oauthError("invalid_grant");

      const computedChallenge = createHash("sha256").update(verifier).digest("base64url");
      if (!matchesConstantTime(computedChallenge, authCode.code_challenge as string)) return oauthError("invalid_grant");

      const { data: consumed, error: consumeError } = await client
        .from("mcp_oauth_codes")
        .update({ used_at: new Date().toISOString() })
        .eq("code_hash", hashToken(code))
        .eq("client_id", clientId)
        .eq("redirect_uri", redirectUri)
        .eq("resource", resource)
        .is("used_at", null)
        .gt("expires_at", new Date().toISOString())
        .select("code_hash")
        .maybeSingle();
      if (consumeError) throw consumeError;
      if (!consumed) return oauthError("invalid_grant");

      const accessToken = randomToken();
      const refreshToken = randomToken();
      const now = Date.now();
      const { error: insertError } = await client.from("mcp_oauth_tokens").insert({
        access_token_hash: hashToken(accessToken),
        refresh_token_hash: hashToken(refreshToken),
        client_id: clientId,
        user_id: authCode.user_id,
        scope: authCode.scope,
        resource,
        access_expires_at: new Date(now + ACCESS_TTL * 1000).toISOString(),
        refresh_expires_at: new Date(now + REFRESH_TTL * 1000).toISOString(),
      });
      if (insertError) throw insertError;
      return Response.json({
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: ACCESS_TTL,
        refresh_token: refreshToken,
        refresh_token_expires_in: REFRESH_TTL,
        scope: authCode.scope,
      }, { headers: baseHeaders() });
    }

    if (grantType === "refresh_token") {
      const refreshToken = form.get("refresh_token") ?? "";
      if (!refreshToken) return oauthError("invalid_grant");
      const accessToken = randomToken();
      const nextRefreshToken = randomToken();
      const now = Date.now();
      const { data: rotated, error } = await client
        .from("mcp_oauth_tokens")
        .update({
          access_token_hash: hashToken(accessToken),
          refresh_token_hash: hashToken(nextRefreshToken),
          access_expires_at: new Date(now + ACCESS_TTL * 1000).toISOString(),
          refresh_expires_at: new Date(now + REFRESH_TTL * 1000).toISOString(),
        })
        .eq("refresh_token_hash", hashToken(refreshToken))
        .eq("client_id", clientId)
        .eq("resource", resource)
        .is("revoked_at", null)
        .gt("refresh_expires_at", new Date(now).toISOString())
        .select("scope")
        .maybeSingle();
      if (error) throw error;
      if (!rotated) return oauthError("invalid_grant");
      return Response.json({
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: ACCESS_TTL,
        refresh_token: nextRefreshToken,
        refresh_token_expires_in: REFRESH_TTL,
        scope: rotated.scope,
      }, { headers: baseHeaders() });
    }

    return oauthError("unsupported_grant_type");
  } catch {
    return oauthError("server_error", 500);
  }
}
