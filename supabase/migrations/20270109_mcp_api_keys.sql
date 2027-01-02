begin;

-- Named, revocable API keys for Streamable HTTP MCP clients.
-- Only SHA-256 hashes are stored; all access goes through the service role.
create table if not exists public.mcp_api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80),
  key_prefix text not null check (length(key_prefix) between 4 and 24),
  key_hash text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists mcp_api_keys_created_idx
  on public.mcp_api_keys (created_at desc);

create index if not exists mcp_api_keys_active_expiry_idx
  on public.mcp_api_keys (expires_at)
  where revoked_at is null;

alter table public.mcp_api_keys enable row level security;
revoke all on public.mcp_api_keys from anon, authenticated;
grant all on public.mcp_api_keys to service_role;

commit;
