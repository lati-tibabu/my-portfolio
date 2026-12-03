import { oauthMetadata, baseHeaders } from "../../../../../lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return Response.json(oauthMetadata(request), { headers: { ...baseHeaders(), "Access-Control-Allow-Methods": "GET, OPTIONS" } });
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: { ...baseHeaders(), "Access-Control-Allow-Methods": "GET, OPTIONS" } });
}
