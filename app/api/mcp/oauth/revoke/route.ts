import { NextRequest } from "next/server";
import { getServiceClient, hashToken, baseHeaders } from "../../../../lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const form = new URLSearchParams(await request.text());
  const token = form.get("token");
  const clientId = form.get("client_id");
  if (token && clientId) {
    try {
      const client = getServiceClient();
      const digest = hashToken(token);
      const now = new Date().toISOString();
      await client.from("mcp_oauth_tokens").update({ revoked_at: now })
        .eq("client_id", clientId)
        .or(`access_token_hash.eq.${digest},refresh_token_hash.eq.${digest}`)
        .is("revoked_at", null);
    } catch {
      // RFC 7009 keeps unknown tokens indistinguishable from successfully revoked tokens.
    }
  }
  return new Response(null, { status: 200, headers: baseHeaders() });
}
