begin;

alter table public.note_folders
  add column if not exists parent_id uuid references public.note_folders(id) on delete restrict;

create unique index if not exists note_folders_parent_name_idx
  on public.note_folders (parent_id, lower(name)) nulls not distinct;
drop index if exists public.note_folders_name_idx;

create or replace function public.check_note_folder_parent()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  ancestor_id uuid := new.parent_id;
begin
  while ancestor_id is not null loop
    if ancestor_id = new.id then
      raise check_violation using message = 'A folder cannot be inside itself or one of its subfolders.';
    end if;

    -- Keep each ancestor in place while validating this change.
    select folder.parent_id into ancestor_id
    from public.note_folders folder
    where folder.id = ancestor_id
    for share;

    if not found then
      raise foreign_key_violation using message = 'That parent folder is no longer available.';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists note_folders_check_parent on public.note_folders;
create trigger note_folders_check_parent
  before insert or update of parent_id on public.note_folders
  for each row execute function public.check_note_folder_parent();

commit;
