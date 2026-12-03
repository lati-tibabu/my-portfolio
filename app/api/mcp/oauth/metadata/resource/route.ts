import { protectedResourceMetadata, baseHeaders } from "../../../../../lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestedPath = new URL(request.url).searchParams.get("path");
  if (requestedPath && requestedPath !== "api/mcp") {
    return Response.json({ error: "not_found" }, { status: 404, headers: baseHeaders() });
  }
  return Response.json(protectedResourceMetadata(request), {
    headers: { ...baseHeaders(), "Access-Control-Allow-Methods": "GET, OPTIONS" },
  });
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: { ...baseHeaders(), "Access-Control-Allow-Methods": "GET, OPTIONS" } });
}
