begin;

-- Books, articles, and technical docs reading queue.
create table if not exists public.personal_reading_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 200),
  author_source text not null default '' check (length(author_source) <= 160),
  kind text not null default 'book' check (kind in ('book', 'article', 'doc')),
  url text check (url is null or length(url) <= 2048),
  status text not null default 'queued' check (status in ('queued', 'reading', 'finished', 'archived')),
  summary text not null default '' check (length(summary) <= 8000),
  practical_takeaway text not null default '' check (length(practical_takeaway) <= 4000),
  project_id uuid references public.personal_projects(id) on delete set null,
  note_slug text check (note_slug is null or length(note_slug) <= 160),
  inbox_item_id uuid references public.personal_inbox_items(id) on delete set null,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_reading_items_status_idx
  on public.personal_reading_items (status, updated_at desc);
create index if not exists personal_reading_items_project_idx
  on public.personal_reading_items (project_id);

-- Saveable weekly review snapshots.
create table if not exists public.personal_weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  week_start date not null unique,
  completed_summary text not null default '' check (length(completed_summary) <= 12000),
  open_slipping_summary text not null default '' check (length(open_slipping_summary) <= 12000),
  project_rollup jsonb not null default '[]'::jsonb,
  top_priorities text[] not null default '{}' check (cardinality(top_priorities) <= 5),
  reflection text not null default '' check (length(reflection) <= 12000),
  stats jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_weekly_reviews_week_idx
  on public.personal_weekly_reviews (week_start desc);

do $$
declare
  tbl text;
begin
  foreach tbl in array array['personal_reading_items', 'personal_weekly_reviews'] loop
    execute format('drop trigger if exists %I_touch_updated_at on public.%I', tbl, tbl);
    execute format(
      'create trigger %I_touch_updated_at before update on public.%I for each row execute function public.touch_personal_updated_at()',
      tbl, tbl
    );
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
