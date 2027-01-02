import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getServiceClient, isPortfolioAdmin } from "./oauth";

export const MCP_API_KEY_PREFIX = "pmcp_";
const API_KEY_PATTERN = /^pmcp_[0-9a-f]{64}$/i;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LAST_USED_UPDATE_INTERVAL_MS = 60_000;

export type McpApiKeyRecord = {
  id: string;
  name: string;
  key_prefix: string;
  expires_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
};

const KEY_SELECT_COLUMNS = "id,name,key_prefix,expires_at,last_used_at,revoked_at,created_at";

export function hashApiKey(rawKey: string): string {
  return createHash("sha256").update(rawKey.toLowerCase()).digest("hex");
}

export function isApiKeyFormat(value: string): boolean {
  return API_KEY_PATTERN.test(value);
}

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function generateApiKey() {
  const rawKey = `${MCP_API_KEY_PREFIX}${randomBytes(32).toString("hex")}`;
  return {
    rawKey,
    keyPrefix: rawKey.slice(0, MCP_API_KEY_PREFIX.length + 8),
    keyHash: hashApiKey(rawKey),
  };
}

export function normalizeKeyName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (trimmed.length < 1 || trimmed.length > 80) return null;
  return trimmed;
}

export function parseExpiresInDays(
  raw: unknown,
): { ok: true; expiresAt: string | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined || raw === "" || raw === "never") {
    return { ok: true, expiresAt: null };
  }
  const days = typeof raw === "string" ? Number(raw) : raw;
  if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > 3650) {
    return { ok: false, error: "Expiration must be between 1 and 3650 days, or empty for no expiration." };
  }
  const expiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
  return { ok: true, expiresAt };
}

export async function isApiKeyStorageReady(client: SupabaseClient = getServiceClient()) {
  try {
    const { error } = await client
      .from("mcp_api_keys")
      .select("id")
      .limit(0);
    return !error;
  } catch {
    return false;
  }
}

export async function hasActiveApiKey(client: SupabaseClient = getServiceClient()) {
  try {
    const now = new Date().toISOString();
    const { data, error } = await client
      .from("mcp_api_keys")
      .select("id")
      .is("revoked_at", null)
      .or(`expires_at.is.null,expires_at.gt.${now}`)
      .limit(1);
    if (error) return false;
    return (data?.length ?? 0) > 0;
  } catch {
    return false;
  }
}

export async function listApiKeys(client: SupabaseClient): Promise<McpApiKeyRecord[]> {
  const { data, error } = await client
    .from("mcp_api_keys")
    .select(KEY_SELECT_COLUMNS)
    .order("created_at", { ascending: false })
    .returns<McpApiKeyRecord[]>();
  if (error) throw error;
  return data ?? [];
}

export async function createApiKey(
  client: SupabaseClient,
  input: { userId: string; name: string; expiresAt: string | null },
): Promise<{ key: McpApiKeyRecord; rawKey: string }> {
  const generated = generateApiKey();
  const { data, error } = await client
    .from("mcp_api_keys")
    .insert({
      name: input.name,
      key_prefix: generated.keyPrefix,
      key_hash: generated.keyHash,
      user_id: input.userId,
      expires_at: input.expiresAt,
    })
    .select(KEY_SELECT_COLUMNS)
    .single<McpApiKeyRecord>();
  if (error) throw error;
  return { key: data, rawKey: generated.rawKey };
}

export async function revokeApiKey(
  client: SupabaseClient,
  id: string,
): Promise<McpApiKeyRecord | null> {
  const { data, error } = await client
    .from("mcp_api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .is("revoked_at", null)
    .select(KEY_SELECT_COLUMNS)
    .maybeSingle<McpApiKeyRecord>();
  if (error) throw error;
  if (data) return data;

  const { data: existing, error: fetchError } = await client
    .from("mcp_api_keys")
    .select(KEY_SELECT_COLUMNS)
    .eq("id", id)
    .maybeSingle<McpApiKeyRecord>();
  if (fetchError) throw fetchError;
  return existing ?? null;
}

export async function deleteRevokedApiKey(
  client: SupabaseClient,
  id: string,
): Promise<"deleted" | "not_found" | "active"> {
  const { data: existing, error: fetchError } = await client
    .from("mcp_api_keys")
    .select("id,revoked_at")
    .eq("id", id)
    .maybeSingle<{ id: string; revoked_at: string | null }>();
  if (fetchError) throw fetchError;
  if (!existing) return "not_found";
  if (!existing.revoked_at) return "active";

  const { error: deleteError } = await client
    .from("mcp_api_keys")
    .delete()
    .eq("id", id)
    .not("revoked_at", "is", null);
  if (deleteError) throw deleteError;
  return "deleted";
}

export async function findValidApiKey(
  rawKey: string,
  client: SupabaseClient = getServiceClient(),
): Promise<{ id: string; user_id: string } | null> {
  if (!isApiKeyFormat(rawKey)) return null;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const { data, error } = await client
    .from("mcp_api_keys")
    .select("id,user_id,expires_at,last_used_at")
    .eq("key_hash", hashApiKey(rawKey))
    .is("revoked_at", null)
    .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
    .maybeSingle<{
      id: string;
      user_id: string;
      expires_at: string | null;
      last_used_at: string | null;
    }>();
  if (error) throw error;
  if (!data) return null;

  if (!(await isPortfolioAdmin(data.user_id))) return null;

  const lastUsedMs = data.last_used_at ? Date.parse(data.last_used_at) : 0;
  if (!lastUsedMs || nowMs - lastUsedMs >= LAST_USED_UPDATE_INTERVAL_MS) {
    try {
      await client
        .from("mcp_api_keys")
        .update({ last_used_at: nowIso })
        .eq("id", data.id);
    } catch {
      // Do not fail an authenticated MCP request if updating last_used_at fails.
    }
  }

  return { id: data.id, user_id: data.user_id };
}
