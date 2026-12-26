import { AdminAccessError, getServiceRoleClient, requireAdminRole } from "../../../../admin/lib/server";
import { loadMcpConnections } from "../../../../lib/mcp/connections";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  if (!request.headers.get("cookie")) {
    return Response.json({ error: "Sign in to see MCP connections." }, { status: 401, headers });
  }

  try {
    await requireAdminRole();
    return Response.json(await loadMcpConnections(getServiceRoleClient()), { headers });
  } catch (error) {
    if (error instanceof AdminAccessError) {
      const message = error.status === 401
        ? "Sign in to see MCP connections."
        : "Only administrators can see MCP connections.";
      return Response.json({ error: message }, { status: error.status, headers });
    }
    return Response.json({ error: "Could not load MCP connections." }, { status: 503, headers });
  }
}
