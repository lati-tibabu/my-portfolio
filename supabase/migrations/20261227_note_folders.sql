begin;

create table if not exists public.note_folders (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80 and name = btrim(name))
);

create unique index if not exists note_folders_name_idx on public.note_folders (lower(name));

alter table public.note_folders enable row level security;
revoke all on public.note_folders from public, anon;
grant select, insert, update, delete on public.note_folders to authenticated, service_role;

drop policy if exists "Admins manage note folders" on public.note_folders;
create policy "Admins manage note folders" on public.note_folders
  for all to authenticated
  using (public.is_admin_or_service_role())
  with check (public.is_admin_or_service_role());

alter table public.notes add column if not exists folder_id uuid references public.note_folders(id) on delete set null;
create index if not exists notes_folder_idx on public.notes (folder_id, is_pinned desc, updated_at desc);

create or replace function public.touch_notes_updated_at()
returns trigger as $$
begin
  -- Moving a note is a library action. Retain its edit date if only its folder changed.
  if new.folder_id is distinct from old.folder_id
    and (to_jsonb(new) - 'folder_id') = (to_jsonb(old) - 'folder_id') then
    return new;
  end if;
  new.updated_at = now();
  return new;
end;
$$ language plpgsql set search_path = public;

commit;
