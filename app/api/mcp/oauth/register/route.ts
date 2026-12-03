import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { getServiceClient, isSafeRedirectUri, baseHeaders } from "../../../../lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      ...baseHeaders(),
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_client_metadata" }, { status: 400, headers: baseHeaders() });
  }

  const redirects = body.redirect_uris;
  const clientName = typeof body.client_name === "string" ? body.client_name.trim().slice(0, 120) : "MCP client";
  if (
    !Array.isArray(redirects) || redirects.length < 1 || redirects.length > 20 ||
    redirects.some((uri) => typeof uri !== "string" || !isSafeRedirectUri(uri))
  ) {
    return Response.json({ error: "invalid_redirect_uri" }, { status: 400, headers: baseHeaders() });
  }

  try {
    const clientId = randomUUID();
    const { error } = await getServiceClient().from("mcp_oauth_clients").insert({
      client_id: clientId,
      client_name: clientName || "MCP client",
      redirect_uris: [...new Set(redirects as string[])],
    });
    if (error) throw error;
    return Response.json({
      client_id: clientId,
      client_name: clientName || "MCP client",
      redirect_uris: [...new Set(redirects as string[])],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      client_id_issued_at: Math.floor(Date.now() / 1000),
    }, { status: 201, headers: baseHeaders() });
  } catch {
    return Response.json({ error: "server_error" }, { status: 500, headers: baseHeaders() });
  }
}
