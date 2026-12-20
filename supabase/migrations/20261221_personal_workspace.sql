begin;

-- Shared updated_at trigger helper for personal workspace tables.
create or replace function public.touch_personal_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Personal & client projects (distinct from app/projects/graphics and movie_projects).
create table if not exists public.personal_projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  kind text not null default 'personal' check (kind in ('client', 'personal', 'internal')),
  client_name text check (client_name is null or length(client_name) <= 120),
  status text not null default 'active' check (status in ('planned', 'active', 'waiting', 'on_hold', 'completed', 'archived')),
  health text not null default 'on_track' check (health in ('on_track', 'at_risk', 'blocked')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  summary text not null default '' check (length(summary) <= 8000),
  next_action text not null default '' check (length(next_action) <= 500),
  target_date date,
  repo_url text check (repo_url is null or length(repo_url) <= 2048),
  live_url text check (live_url is null or length(live_url) <= 2048),
  docs_url text check (docs_url is null or length(docs_url) <= 2048),
  linked_note_slugs text[] not null default '{}' check (cardinality(linked_note_slugs) <= 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_projects_status_idx
  on public.personal_projects (status, updated_at desc);

create table if not exists public.personal_project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.personal_projects(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  due_date date,
  done boolean not null default false,
  done_at timestamptz,
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_project_milestones_project_idx
  on public.personal_project_milestones (project_id, position asc, created_at asc);

create table if not exists public.personal_project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.personal_projects(id) on delete cascade,
  kind text not null default 'update' check (kind in ('update', 'decision', 'risk', 'milestone', 'client')),
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists personal_project_updates_project_idx
  on public.personal_project_updates (project_id, created_at desc);

-- Fast capture inbox with agent triage suggestions and conversion tracking.
create table if not exists public.personal_inbox_items (
  id uuid primary key default gen_random_uuid(),
  title text not null default '' check (length(title) <= 200),
  raw_text text not null check (length(btrim(raw_text)) between 1 and 12000),
  url text check (url is null or length(url) <= 2048),
  source text not null default 'manual' check (length(btrim(source)) between 1 and 80),
  status text not null default 'open' check (status in ('open', 'triaged', 'archived')),
  suggested_destination text check (suggested_destination is null or suggested_destination in ('task', 'follow_up', 'project', 'movie', 'book', 'note')),
  suggested_project_id uuid references public.personal_projects(id) on delete set null,
  suggested_title text check (suggested_title is null or length(suggested_title) <= 200),
  suggested_next_action text check (suggested_next_action is null or length(suggested_next_action) <= 500),
  suggested_due_date date,
  suggested_draft_reply text check (suggested_draft_reply is null or length(suggested_draft_reply) <= 8000),
  triage_rationale text check (triage_rationale is null or length(triage_rationale) <= 2000),
  converted_type text check (converted_type is null or converted_type in ('task', 'follow_up', 'project', 'movie', 'book', 'note')),
  converted_id text check (converted_id is null or length(converted_id) <= 200),
  converted_url text check (converted_url is null or length(converted_url) <= 500),
  triaged_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_inbox_items_status_idx
  on public.personal_inbox_items (status, created_at desc);

-- Lightweight personal tasks (also handles simple appointments/reminders via kind + due_time).
create table if not exists public.personal_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 200),
  notes text not null default '' check (length(notes) <= 8000),
  status text not null default 'todo' check (status in ('todo', 'doing', 'done', 'snoozed')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  kind text not null default 'task' check (kind in ('task', 'appointment', 'reminder')),
  due_date date,
  due_time time(0),
  snoozed_until date,
  project_id uuid references public.personal_projects(id) on delete set null,
  inbox_item_id uuid references public.personal_inbox_items(id) on delete set null,
  note_slug text check (note_slug is null or length(note_slug) <= 160),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_tasks_status_due_idx
  on public.personal_tasks (status, due_date asc nulls last, created_at desc);
create index if not exists personal_tasks_project_idx
  on public.personal_tasks (project_id);

-- Client follow-ups (proposals, questions, invoices, waiting on me/them).
create table if not exists public.personal_follow_ups (
  id uuid primary key default gen_random_uuid(),
  contact_name text not null check (length(btrim(contact_name)) between 1 and 160),
  context text not null check (length(btrim(context)) between 1 and 4000),
  topic text not null default 'general' check (length(btrim(topic)) between 1 and 80),
  waiting_on text not null default 'me' check (waiting_on in ('me', 'them')),
  status text not null default 'open' check (status in ('open', 'waiting', 'done')),
  next_follow_up_date date,
  last_contacted_at timestamptz,
  draft_reply text not null default '' check (length(draft_reply) <= 8000),
  related_url text check (related_url is null or length(related_url) <= 2048),
  note_slug text check (note_slug is null or length(note_slug) <= 160),
  project_id uuid references public.personal_projects(id) on delete set null,
  inbox_item_id uuid references public.personal_inbox_items(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_follow_ups_status_due_idx
  on public.personal_follow_ups (status, next_follow_up_date asc nulls last, updated_at desc);
create index if not exists personal_follow_ups_project_idx
  on public.personal_follow_ups (project_id);
create index if not exists personal_follow_ups_waiting_idx
  on public.personal_follow_ups (waiting_on, status);

-- updated_at triggers
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'personal_projects',
    'personal_project_milestones',
    'personal_inbox_items',
    'personal_tasks',
    'personal_follow_ups'
  ] loop
    execute format('drop trigger if exists %I_touch_updated_at on public.%I', tbl, tbl);
    execute format(
      'create trigger %I_touch_updated_at before update on public.%I for each row execute function public.touch_personal_updated_at()',
      tbl, tbl
    );
  end loop;
end;
$$;

-- Strict admin-only RLS: revoke everything from public/anon, allow authenticated admins + service_role.
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'personal_projects',
    'personal_project_milestones',
    'personal_project_updates',
    'personal_inbox_items',
    'personal_tasks',
    'personal_follow_ups'
  ] loop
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
