begin;

-- Per-device keys for the Android SMS sync app. Only SHA-256 hashes are stored.
create table if not exists public.personal_finance_device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null unique check (length(device_id) between 8 and 80),
  device_name text not null default '' check (length(device_name) <= 120),
  token_hash text not null unique,
  previous_token_hash text,
  expires_at timestamptz not null,
  rotated_at timestamptz not null default now(),
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

-- No policies: only the server (service role) may read or write these rows.
alter table public.personal_finance_device_tokens enable row level security;
revoke all on public.personal_finance_device_tokens from anon, authenticated;

commit;
