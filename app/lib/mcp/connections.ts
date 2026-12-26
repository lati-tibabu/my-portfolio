import type { SupabaseClient } from "@supabase/supabase-js";

export type McpConnections = {
  authorizedClients: number;
  clientsWithValidGrants: number;
  apps: Array<{
    name: string;
    endpoint: string;
    authorizedClients: number;
    clientsWithValidGrants: number;
  }>;
};

const pageSize = 200;

async function listGrants(client: SupabaseClient, validAt?: string) {
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    let query = client
      .from("mcp_oauth_tokens")
      .select("client_id,resource,mcp_oauth_clients!inner(client_name)")
      .order("created_at")
      .order("access_token_hash")
      .range(offset, offset + pageSize - 1);
    if (validAt) {
      query = query.is("revoked_at", null).or(
        `access_expires_at.gt.${validAt},and(refresh_token_hash.not.is.null,refresh_expires_at.gt.${validAt})`,
      );
    }
    const { data, error } = await query.returns<Array<{
      client_id: string;
      resource: string;
      mcp_oauth_clients: { client_name: string };
    }>>();
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

export async function loadMcpConnections(client: SupabaseClient): Promise<McpConnections> {
  const [history, valid] = await Promise.all([
    listGrants(client),
    listGrants(client, new Date().toISOString()),
  ]);

  const connectionKey = (id: string, endpoint: string) => JSON.stringify([id, endpoint]);
  const validGrants = new Set(valid.map((row) => connectionKey(row.client_id, row.resource)));
  const authorizedClients = new Set<string>();
  const clientsWithValidGrants = new Set<string>();
  const apps = new Map<string, {
    name: string;
    endpoint: string;
    clients: Set<string>;
    validClients: Set<string>;
  }>();
  for (const { client_id: id, resource: endpoint, mcp_oauth_clients: { client_name: name } } of history) {
    const key = JSON.stringify([name, endpoint]);
    let app = apps.get(key);
    if (!app) {
      app = { name, endpoint, clients: new Set(), validClients: new Set() };
      apps.set(key, app);
    }

    authorizedClients.add(id);
    app.clients.add(id);
    if (validGrants.has(connectionKey(id, endpoint))) {
      clientsWithValidGrants.add(id);
      app.validClients.add(id);
    }
  }

  return {
    authorizedClients: authorizedClients.size,
    clientsWithValidGrants: clientsWithValidGrants.size,
    apps: Array.from(apps.values(), ({ name, endpoint, clients, validClients }) => ({
      name,
      endpoint,
      authorizedClients: clients.size,
      clientsWithValidGrants: validClients.size,
    })).sort((a, b) => a.name.localeCompare(b.name) || a.endpoint.localeCompare(b.endpoint)),
  };
}
