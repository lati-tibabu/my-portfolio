begin;

-- Private markdown notes. Only admins (and the service role) can read or write.
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  content text not null default '',
  tags text[] not null default '{}',
  is_pinned boolean not null default false,
  -- Unguessable token enables a public read-only link; null means private.
  share_token text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.notes add column if not exists share_token text unique;

create index if not exists notes_updated_at_idx on public.notes (is_pinned desc, updated_at desc);

create or replace function public.touch_notes_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql set search_path = public;

drop trigger if exists notes_touch_updated_at on public.notes;
create trigger notes_touch_updated_at
  before update on public.notes
  for each row execute function public.touch_notes_updated_at();

alter table public.notes enable row level security;

drop policy if exists "Admins can read notes" on public.notes;
create policy "Admins can read notes" on public.notes
for select to authenticated using (public.is_admin_or_service_role());

drop policy if exists "Admins can insert notes" on public.notes;
create policy "Admins can insert notes" on public.notes
for insert to authenticated with check (public.is_admin_or_service_role());

drop policy if exists "Admins can update notes" on public.notes;
create policy "Admins can update notes" on public.notes
for update to authenticated
using (public.is_admin_or_service_role())
with check (public.is_admin_or_service_role());

drop policy if exists "Admins can delete notes" on public.notes;
create policy "Admins can delete notes" on public.notes
for delete to authenticated using (public.is_admin_or_service_role());

revoke all on public.notes from anon;

commit;
