begin;

create table if not exists public.movies (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 200),
  release_year smallint check (release_year between 1888 and 2200),
  runtime_minutes smallint check (runtime_minutes between 1 and 1440),
  genres text[] not null default '{}',
  synopsis text not null default '',
  notes text not null default '',
  rating smallint check (rating between 1 and 10),
  poster_url text,
  banner_url text,
  trailer_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.movie_projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 200),
  description text not null default '',
  starts_on date not null,
  cadence text not null check (cadence in ('daily', 'weekly')),
  weekdays smallint[] not null default '{5}',
  watch_times time(0)[] not null default '{20:00}',
  timezone text not null default 'Africa/Addis_Ababa',
  archived boolean not null default false,
  queue_revision integer not null default 0,
  created_at timestamptz not null default now(),
  check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  check (cardinality(watch_times) between 1 and 12 and array_position(watch_times, null) is null)
);

create table if not exists public.movie_project_items (
  project_id uuid references public.movie_projects(id) on delete cascade,
  movie_id uuid references public.movies(id) on delete cascade,
  position integer not null check (position >= 0),
  primary key (project_id, movie_id)
);

create table if not exists public.movie_viewings (
  id uuid primary key default gen_random_uuid(),
  movie_id uuid not null references public.movies(id) on delete cascade,
  project_id uuid,
  watched_on date,
  created_at timestamptz not null default now(),
  unique (project_id, movie_id),
  foreign key (project_id, movie_id) references public.movie_project_items(project_id, movie_id)
    on delete set null (project_id)
);

create index if not exists movies_created_idx on public.movies (created_at desc, id);
create index if not exists movie_projects_created_idx on public.movie_projects (archived, created_at desc, id);
create index if not exists movie_project_items_movie_idx on public.movie_project_items (movie_id);
create index if not exists movie_viewings_movie_idx on public.movie_viewings (movie_id, watched_on desc);

do $$
declare
  relation text;
begin
  foreach relation in array array['movies', 'movie_projects', 'movie_project_items', 'movie_viewings'] loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('drop policy if exists "Admins manage private movies" on public.%I', relation);
    execute format(
      'create policy "Admins manage private movies" on public.%I for all to authenticated using (public.is_admin_or_service_role()) with check (public.is_admin_or_service_role())',
      relation
    );
    execute format('revoke all on public.%I from public, anon', relation);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', relation);
  end loop;
end;
$$;

create or replace view public.movie_library with (security_invoker = true) as
select m.*, summary.watch_count, summary.last_watched_on
from public.movies m
cross join lateral (
  select count(*)::integer as watch_count, max(v.watched_on) as last_watched_on
  from public.movie_viewings v where v.movie_id = m.id
) summary;

create or replace view public.movie_project_progress with (security_invoker = true) as
select p.*, summary.movie_count, summary.watched_count
from public.movie_projects p
cross join lateral (
  select count(*)::integer as movie_count, count(v.id)::integer as watched_count
  from public.movie_project_items i
  left join public.movie_viewings v using (project_id, movie_id)
  where i.project_id = p.id
) summary;

create or replace view public.movie_project_queue with (security_invoker = true) as
select i.project_id, i.movie_id, i.position, m.title, m.poster_url, m.runtime_minutes,
       v.id as viewing_id, v.watched_on
from public.movie_project_items i
join public.movies m on m.id = i.movie_id
left join public.movie_viewings v using (project_id, movie_id);

revoke all on public.movie_library, public.movie_project_progress, public.movie_project_queue from public, anon;
grant select on public.movie_library, public.movie_project_progress, public.movie_project_queue to authenticated, service_role;

-- An editor replaces the queue atomically. Reject stale order changes from another tab or MCP client.
create or replace function public.replace_movie_project_queue(p_project_id uuid, p_movie_ids uuid[], p_revision integer)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  next_revision integer;
begin
  if p_movie_ids is null or cardinality(p_movie_ids) > 500
     or cardinality(p_movie_ids) <> (select count(distinct movie_id) from unnest(p_movie_ids) as movies(movie_id)) then
    raise exception 'Provide up to 500 distinct movie IDs.';
  end if;

  update public.movie_projects
  set queue_revision = queue_revision + 1
  where id = p_project_id and queue_revision = p_revision
  returning queue_revision into next_revision;

  if next_revision is null then
    raise exception 'The project was changed or removed. Reload its queue and try again.';
  end if;

  delete from public.movie_project_items
  where project_id = p_project_id and not (movie_id = any(p_movie_ids));

  insert into public.movie_project_items (project_id, movie_id, position)
  select p_project_id, movie_id, (place - 1)::integer
  from unnest(p_movie_ids) with ordinality as movies(movie_id, place)
  on conflict (project_id, movie_id) do update set position = excluded.position;

  return next_revision;
end;
$$;

revoke all on function public.replace_movie_project_queue(uuid, uuid[], integer) from public, anon;
grant execute on function public.replace_movie_project_queue(uuid, uuid[], integer) to authenticated, service_role;

commit;
