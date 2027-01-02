import { AdminAccessError, getServiceRoleClient, requireAdminRole } from "../../../../../admin/lib/server";
import { deleteRevokedApiKey, isUuid, revokeApiKey } from "../../../../../lib/mcp/apiKeys";
import { getPublicOrigin } from "../../../../../lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };

function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  return origin === new URL(request.url).origin || origin === getPublicOrigin(request);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Origin not allowed." }, { status: 403, headers });
  }
  if (!request.headers.get("cookie")) {
    return Response.json({ error: "Sign in to revoke MCP API keys." }, { status: 401, headers });
  }

  const { id } = await context.params;
  if (!isUuid(id)) {
    return Response.json({ error: "Invalid API key ID." }, { status: 400, headers });
  }

  const permanent = new URL(request.url).searchParams.get("permanent") === "true";

  try {
    await requireAdminRole();
    const client = getServiceRoleClient();

    if (permanent) {
      const result = await deleteRevokedApiKey(client, id);
      if (result === "not_found") {
        return Response.json({ error: "API key not found." }, { status: 404, headers });
      }
      if (result === "active") {
        return Response.json(
          { error: "Revoke this API key before deleting it." },
          { status: 409, headers },
        );
      }
      return Response.json({ deleted: true, id }, { headers });
    }

    const revoked = await revokeApiKey(client, id);
    if (!revoked) {
      return Response.json({ error: "API key not found." }, { status: 404, headers });
    }
    return Response.json({ key: revoked }, { headers });
  } catch (error) {
    if (error instanceof AdminAccessError) {
      const message = error.status === 401
        ? "Sign in to revoke MCP API keys."
        : "Only administrators can revoke MCP API keys.";
      return Response.json({ error: message }, { status: error.status, headers });
    }
    return Response.json({ error: "Could not revoke MCP API key." }, { status: 503, headers });
  }
}
