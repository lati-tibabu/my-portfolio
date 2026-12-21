begin;

-- Private YouTube music playlists. Only admins (and service_role) can access directly.
-- Public read-only access is granted only via unguessable share_token handled server-side.
create table if not exists public.personal_playlists (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  name text not null check (length(btrim(name)) between 1 and 160),
  purpose text not null default '' check (length(purpose) <= 120),
  description text not null default '' check (length(description) <= 4000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  cover_image_url text check (cover_image_url is null or length(cover_image_url) <= 2048),
  share_token text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_playlists_updated_idx
  on public.personal_playlists (updated_at desc);

create table if not exists public.personal_playlist_tracks (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.personal_playlists(id) on delete cascade,
  youtube_video_id text not null check (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  youtube_url text not null check (length(btrim(youtube_url)) between 1 and 2048),
  title text not null check (length(btrim(title)) between 1 and 200),
  artist text not null default '' check (length(artist) <= 160),
  duration_seconds integer check (duration_seconds is null or (duration_seconds >= 1 and duration_seconds <= 86400)),
  notes text not null default '' check (length(notes) <= 2000),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now()
);

create index if not exists personal_playlist_tracks_playlist_idx
  on public.personal_playlist_tracks (playlist_id, position asc, created_at asc);

drop trigger if exists personal_playlists_touch_updated_at on public.personal_playlists;
create trigger personal_playlists_touch_updated_at
  before update on public.personal_playlists
  for each row execute function public.touch_personal_updated_at();

do $$
declare
  tbl text;
begin
  foreach tbl in array array['personal_playlists', 'personal_playlist_tracks'] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('drop policy if exists "Admins manage personal workspace" on public.%I', tbl);
    execute format(
      'create policy "Admins manage personal workspace" on public.%I for all to authenticated using (public.is_admin_or_service_role()) with check (public.is_admin_or_service_role())',
      tbl
    );
    execute format('revoke all on public.%I from public, anon', tbl);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', tbl);
  end loop;
end;
$$;

commit;
