-- Resume access relies on administrator roles being provisioned by trusted operators.
alter table public.profiles alter column role set default 'editor';
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();
drop policy if exists "Authenticated can insert own profile" on public.profiles;
drop policy if exists "Authenticated can insert own or admin profiles" on public.profiles;

-- Keep all PDFs in private Supabase Storage. Only the application serves the active file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-resumes', 'portfolio-resumes', false, 10485760, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.resume_versions (
  id uuid primary key,
  version integer generated always as identity unique,
  filename text not null check (char_length(filename) between 5 and 255),
  storage_path text not null unique check (storage_path ~ '^versions/[0-9a-f-]{36}[.]pdf$'),
  file_size integer not null check (file_size between 1 and 10485760),
  mime_type text not null default 'application/pdf' check (mime_type = 'application/pdf'),
  uploaded_at timestamptz not null default now(),
  active boolean not null default false
);

create unique index if not exists resume_versions_one_active
  on public.resume_versions (active) where active;

alter table public.resume_versions enable row level security;
revoke all on public.resume_versions from public, anon, authenticated;
grant select, insert, update on public.resume_versions to service_role;
grant usage on sequence public.resume_versions_version_seq to service_role;

-- Serialize publication and restore. Keep the previous active version until the
-- replacement object exists and the database transaction can commit.
create or replace function public.activate_resume_version(
  p_id uuid, p_storage_path text default null, p_filename text default null,
  p_file_size integer default null
)
returns public.resume_versions
language plpgsql
set search_path = ''
as $$
declare
  target public.resume_versions;
begin
  perform pg_catalog.pg_advisory_xact_lock(689200764123);
  select * into target from public.resume_versions where id = p_id;

  if p_storage_path is not null and target.id is not null then
    return target;
  end if;

  if p_storage_path is not null then
    insert into public.resume_versions (id, filename, storage_path, file_size)
      values (p_id, p_filename, p_storage_path, p_file_size) returning * into target;
  elsif target.id is null then
    raise no_data_found using message = 'Resume version not found.';
  end if;

  if not exists (
    select 1 from storage.objects
      where bucket_id = 'portfolio-resumes' and name = target.storage_path
        and metadata->>'size' = target.file_size::text
  ) then
    raise no_data_found using message = 'Resume PDF is missing or its size changed.';
  end if;

  update public.resume_versions set active = false where active and id <> target.id;
  update public.resume_versions set active = true where id = target.id returning * into target;
  return target;
end;
$$;

revoke execute on function public.activate_resume_version(uuid, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.activate_resume_version(uuid, text, text, integer) to service_role;
