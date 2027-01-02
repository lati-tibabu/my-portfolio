import { AdminAccessError, getServiceRoleClient, requireAdminRole } from "../../../../admin/lib/server";
import {
  createApiKey,
  isApiKeyStorageReady,
  listApiKeys,
  normalizeKeyName,
  parseExpiresInDays,
} from "../../../../lib/mcp/apiKeys";
import { getPublicOrigin } from "../../../../lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };

function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  return origin === new URL(request.url).origin || origin === getPublicOrigin(request);
}

function accessErrorResponse(error: AdminAccessError, action: string) {
  const message = error.status === 401
    ? `Sign in to ${action}.`
    : `Only administrators can ${action}.`;
  return Response.json({ error: message }, { status: error.status, headers });
}

export async function GET(request: Request) {
  if (!request.headers.get("cookie")) {
    return Response.json({ error: "Sign in to manage MCP API keys." }, { status: 401, headers });
  }

  try {
    await requireAdminRole();
    const client = getServiceRoleClient();
    const storageReady = await isApiKeyStorageReady(client);
    if (!storageReady) {
      return Response.json({ keys: [], storageReady: false }, { headers });
    }
    const keys = await listApiKeys(client);
    return Response.json({ keys, storageReady: true }, { headers });
  } catch (error) {
    if (error instanceof AdminAccessError) {
      return accessErrorResponse(error, "manage MCP API keys");
    }
    return Response.json({ error: "Could not load MCP API keys." }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Origin not allowed." }, { status: 403, headers });
  }
  if (!request.headers.get("cookie")) {
    return Response.json({ error: "Sign in to create MCP API keys." }, { status: 401, headers });
  }

  try {
    const user = await requireAdminRole();
    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
      expiresInDays?: unknown;
    } | null;

    const name = normalizeKeyName(body?.name);
    if (!name) {
      return Response.json(
        { error: "Enter a key name between 1 and 80 characters." },
        { status: 400, headers },
      );
    }

    const expiration = parseExpiresInDays(body?.expiresInDays);
    if (!expiration.ok) {
      return Response.json({ error: expiration.error }, { status: 400, headers });
    }

    const client = getServiceRoleClient();
    if (!(await isApiKeyStorageReady(client))) {
      return Response.json(
        { error: "Apply supabase/migrations/20270109_mcp_api_keys.sql to enable database-backed API keys." },
        { status: 503, headers },
      );
    }

    const created = await createApiKey(client, {
      userId: user.id,
      name,
      expiresAt: expiration.expiresAt,
    });
    return Response.json(created, { status: 201, headers });
  } catch (error) {
    if (error instanceof AdminAccessError) {
      return accessErrorResponse(error, "create MCP API keys");
    }
    return Response.json({ error: "Could not create MCP API key." }, { status: 503, headers });
  }
}
